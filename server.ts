import http from 'http';
import path from 'path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';
import { getBmwCar, BMW_CAR_MAP } from './src/game/cars';
import {
  checkCoinPickups,
  computeAiInput,
  computeStandings,
  createEmptyInput,
  createGridRacers,
  generateTrackCoins,
  resolveCarCollisions,
  sanitizeInput,
  stepRacerPhysics,
} from './src/game/physics';
import {
  DRAG_FINISH_DISTANCE,
  getTrackForMode,
  sanitizeCountryRoad,
  sanitizeDragDistance,
  sanitizeTrafficMode,
  TRACK_MAP,
} from './src/game/tracks';
import {
  generateTrafficCars,
  resolveTrafficCollisions,
  stepTrafficCars,
} from './src/game/traffic';
import {
  BmwModelId,
  ClientMessage,
  CoinItem,
  ControlInput,
  CountryRoadId,
  PlayerRole,
  PlayMode,
  PublicRoomInfo,
  RacerState,
  RacerSyncPayload,
  RoomPhase,
  RoomSnapshot,
  ServerMessage,
  TrackId,
  TrafficCarState,
  TrafficMode,
} from './src/game/types';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_PLAYERS_PER_ROOM = 6;
const TICK_MS = 50; // 20 Hz server authoritative sync
const COUNTDOWN_DURATION_MS = 3200;

interface ConnectedPlayer {
  id: string;
  ws: WebSocket;
  name: string;
  carId: BmwModelId;
  role: PlayerRole;
  ready: boolean;
  input: ControlInput;
  lastInputSeq: number;
  roomCode: string | null;
}

interface RoomState {
  code: string;
  hostId: string;
  phase: RoomPhase;
  trackId: TrackId;
  laps: number;
  playMode: PlayMode;
  dragDistance: number;
  country: CountryRoadId;
  trafficMode: TrafficMode;
  fillWithAi: boolean;
  players: Map<string, ConnectedPlayer>;
  racers: RacerState[];
  coins: CoinItem[];
  traffic: TrafficCarState[];
  countdownRemainingMs: number;
  raceTimeMs: number;
  lastTickAt: number;
  tickTimer: NodeJS.Timeout | null;
}

const rooms = new Map<string, RoomState>();
const clients = new Map<string, ConnectedPlayer>();

function generateRoomCode(): string {
  let code = '';
  for (let attempt = 0; attempt < 20; attempt++) {
    code = '';
    for (let i = 0; i < 4; i++) {
      code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(2).toString('hex').toUpperCase();
}

function sanitizeDriverName(raw: unknown): string {
  if (typeof raw !== 'string') return 'BMW DRIVER';
  const trimmed = raw.replace(/[^\w\s.\-]/g, '').trim().toUpperCase().slice(0, 14);
  return trimmed || 'BMW DRIVER';
}

function sanitizeCarId(raw: unknown): BmwModelId {
  if (typeof raw === 'string' && raw in BMW_CAR_MAP) {
    return raw as BmwModelId;
  }
  return 'e30-m3';
}

function sanitizeTrackId(raw: unknown): TrackId {
  if (typeof raw === 'string' && raw in TRACK_MAP) {
    return raw as TrackId;
  }
  return 'black-forest';
}

function sanitizePlayMode(raw: unknown): PlayMode {
  return raw === 'cops' ? 'cops' : raw === 'drag' ? 'drag' : 'race';
}

function sanitizeRole(raw: unknown): PlayerRole {
  return raw === 'cop' ? 'cop' : 'racer';
}

function send(ws: WebSocket, msg: ServerMessage) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function buildPublicRoomsList(): PublicRoomInfo[] {
  return Array.from(rooms.values())
    .map((r) => {
      const host = r.players.get(r.hostId);
      return {
        code: r.code,
        hostName: host?.name || 'HOST',
        trackId: r.trackId,
        laps: r.laps,
        playMode: r.playMode,
        dragDistance: r.dragDistance,
        country: r.country,
        trafficMode: r.trafficMode,
        playerCount: r.players.size,
        maxPlayers: MAX_PLAYERS_PER_ROOM,
        phase: r.phase,
      };
    })
    .sort((a, b) => {
      if (a.phase === 'lobby' && b.phase !== 'lobby') return -1;
      if (b.phase === 'lobby' && a.phase !== 'lobby') return 1;
      return b.playerCount - a.playerCount;
    });
}

function broadcastRoomsList() {
  const encoded = JSON.stringify({
    type: 'rooms:list',
    rooms: buildPublicRoomsList(),
  } satisfies ServerMessage);
  for (const client of clients.values()) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(encoded);
    }
  }
}

function buildRoomSnapshot(room: RoomState): RoomSnapshot {
  return {
    code: room.code,
    phase: room.phase,
    trackId: room.trackId,
    laps: room.laps,
    playMode: room.playMode,
    dragDistance: room.dragDistance,
    country: room.country,
    trafficMode: room.trafficMode,
    fillWithAi: room.fillWithAi,
    hostId: room.hostId,
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      carId: p.carId,
      isHost: p.id === room.hostId,
      ready: p.id === room.hostId ? true : p.ready,
      role: p.role,
    })),
    countdownSec: Math.ceil(Math.max(0, room.countdownRemainingMs) / 1000),
    raceTimeMs: Math.round(room.raceTimeMs),
  };
}

function serializeRacer(r: RacerState): RacerSyncPayload {
  return {
    id: r.id,
    name: r.name,
    carId: r.carId,
    isAi: r.isAi,
    x: Number(r.x.toFixed(4)),
    z: Number(r.z.toFixed(3)),
    speed: Number(r.speed.toFixed(3)),
    lap: r.lap,
    totalProgress: Number(r.totalProgress.toFixed(3)),
    steerVisual: Number(r.steerVisual.toFixed(3)),
    driftFactor: Number(r.driftFactor.toFixed(3)),
    isDrifting: r.isDrifting,
    nitro: Number(r.nitro.toFixed(1)),
    isBoosting: r.isBoosting,
    isBraking: r.isBraking,
    isOffRoad: r.isOffRoad,
    bumpTimer: Number(r.bumpTimer.toFixed(2)),
    finished: r.finished,
    finishTimeMs: r.finishTimeMs,
    bestLapMs: r.bestLapMs,
    crashed: Boolean(r.crashed),
    crashReason: r.crashReason ?? null,
    isCop: Boolean(r.isCop),
    score: r.score ?? 0,
    busts: r.busts ?? 0,
    knockdownTimer: Number((r.knockdownTimer ?? 0).toFixed(2)),
    knockdownDir: r.knockdownDir ?? 1,
    knockdownY: Number((r.knockdownY ?? 0).toFixed(2)),
    knockdownPitch: Number((r.knockdownPitch ?? 0).toFixed(2)),
    knockdownRoll: Number((r.knockdownRoll ?? 0).toFixed(2)),
    knockdownYaw: Number((r.knockdownYaw ?? 0).toFixed(2)),
    lastInputSeq: r.lastInputSeq,
  };
}

function broadcastRoom(room: RoomState, msg: ServerMessage) {
  const encoded = JSON.stringify(msg);
  for (const player of room.players.values()) {
    if (player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(encoded);
    }
  }
}

function broadcastPresence() {
  const encoded = JSON.stringify({
    type: 'presence:update',
    onlinePlayers: clients.size,
    activeRooms: rooms.size,
  } satisfies ServerMessage);
  for (const client of clients.values()) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(encoded);
    }
  }
}

function stopRoomLoop(room: RoomState) {
  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = null;
  }
}

function startRoomRace(room: RoomState) {
  stopRoomLoop(room);
  const humanList = Array.from(room.players.values()).map((p) => ({
    id: p.id,
    name: p.name,
    carId: p.carId,
    isHost: p.id === room.hostId,
    role: p.role,
  }));

  const track = getTrackForMode(room.trackId, room.playMode, room.dragDistance, room.country);
  const targetGrid =
    room.playMode === 'drag' && room.players.size <= 1 ? 2 : MAX_PLAYERS_PER_ROOM;
  room.racers = createGridRacers(
    humanList,
    track,
    room.fillWithAi,
    targetGrid,
    room.playMode
  );
  room.coins = room.playMode === 'cops' ? generateTrackCoins(track) : [];
  room.traffic = room.trafficMode === 'traffic' ? generateTrafficCars(track, room.country) : [];
  room.phase = 'countdown';
  room.countdownRemainingMs = COUNTDOWN_DURATION_MS;
  room.raceTimeMs = 0;
  room.lastTickAt = Date.now();

  for (const player of room.players.values()) {
    player.input = createEmptyInput();
    player.lastInputSeq = 0;
  }

  broadcastRoom(room, {
    type: 'race:start',
    room: buildRoomSnapshot(room),
    racers: room.racers.map(serializeRacer),
    coins: room.coins,
    traffic: room.trafficMode === 'traffic' ? room.traffic : undefined,
    serverTime: Date.now(),
  });
  broadcastRoomsList();

  room.tickTimer = setInterval(() => tickRoom(room), TICK_MS);
}

function tickRoom(room: RoomState) {
  if (room.players.size === 0) {
    stopRoomLoop(room);
    rooms.delete(room.code);
    broadcastPresence();
    broadcastRoomsList();
    return;
  }

  const now = Date.now();
  const rawDt = (now - room.lastTickAt) / 1000;
  room.lastTickAt = now;
  const clampedDt = Math.max(0.005, Math.min(rawDt, 0.08));

  const track = getTrackForMode(room.trackId, room.playMode, room.dragDistance, room.country);
  const finishDist = room.playMode === 'drag' ? room.dragDistance || DRAG_FINISH_DISTANCE : undefined;

  if (room.phase === 'countdown') {
    room.countdownRemainingMs = Math.max(0, room.countdownRemainingMs - clampedDt * 1000);
    // Allow steering/brake visual updates during countdown
    for (const racer of room.racers) {
      if (!racer.isAi) {
        const player = room.players.get(racer.id);
        const inp = player ? player.input : createEmptyInput();
        racer.lastInputSeq = player?.lastInputSeq ?? racer.lastInputSeq;
        stepRacerPhysics(racer, inp, track, clampedDt, 0, room.laps, false, finishDist);
      }
    }
    if (room.countdownRemainingMs <= 0) {
      room.phase = 'racing';
      room.raceTimeMs = 0;
    }
  } else if (room.phase === 'racing') {
    // Sub-step physics for accuracy at 20Hz network tick (3 x ~16ms)
    const subSteps = 3;
    const subDt = clampedDt / subSteps;
    for (let s = 0; s < subSteps; s++) {
      room.raceTimeMs += subDt * 1000;
      for (const racer of room.racers) {
        if (racer.isAi) {
          const aiInput = computeAiInput(racer, room.racers, track, subDt);
          stepRacerPhysics(racer, aiInput, track, subDt, room.raceTimeMs, room.laps, true, finishDist);
        } else {
          const player = room.players.get(racer.id);
          if (player) {
            racer.lastInputSeq = player.lastInputSeq;
            stepRacerPhysics(racer, player.input, track, subDt, room.raceTimeMs, room.laps, true, finishDist);
          } else {
            // Disconnected human finishes smoothly via AI cruise
            const aiInput = computeAiInput(racer, room.racers, track, subDt);
            stepRacerPhysics(racer, aiInput, track, subDt, room.raceTimeMs, room.laps, true, finishDist);
          }
        }
      }
      resolveCarCollisions(room.racers, track);
      if (room.trafficMode === 'traffic' && room.traffic.length > 0) {
        stepTrafficCars(room.traffic, track, subDt);
        resolveTrafficCollisions(room.racers, room.traffic, track);
      }
      if (room.playMode === 'cops' && room.coins.length > 0) {
        checkCoinPickups(room.racers, room.coins, track, subDt);
      }
    }

    const humanRacers = room.racers.filter((r) => !r.isAi);
    const allHumansDone =
      humanRacers.length > 0 && humanRacers.every((r) => r.finished || r.crashed);
    if (allHumansDone || room.raceTimeMs > 600000) {
      room.phase = 'finished';
      stopRoomLoop(room);
      broadcastRoom(room, {
        type: 'race:finished',
        room: buildRoomSnapshot(room),
        standings: computeStandings(room.racers),
      });
      broadcastRoomsList();
      return;
    }
  }

  broadcastRoom(room, {
    type: 'state:sync',
    phase: room.phase,
    countdownSec: Math.ceil(Math.max(0, room.countdownRemainingMs) / 1000),
    raceTimeMs: Math.round(room.raceTimeMs),
    racers: room.racers.map(serializeRacer),
    coins: room.playMode === 'cops' ? room.coins : undefined,
    traffic: room.trafficMode === 'traffic' ? room.traffic : undefined,
    serverTime: now,
  });
}

function removePlayerFromRoom(player: ConnectedPlayer) {
  if (!player.roomCode) return;
  const room = rooms.get(player.roomCode);
  player.roomCode = null;
  if (!room) return;

  room.players.delete(player.id);
  if (room.players.size === 0) {
    stopRoomLoop(room);
    rooms.delete(room.code);
    broadcastPresence();
    broadcastRoomsList();
    return;
  }

  // Promote next connected player if host left
  if (room.hostId === player.id) {
    const nextHost = room.players.values().next().value as ConnectedPlayer | undefined;
    if (nextHost) {
      room.hostId = nextHost.id;
      nextHost.ready = true;
    }
  }

  // Convert departed racer into AI during active race so pack continues cleanly
  const racer = room.racers.find((r) => r.id === player.id);
  if (racer && room.phase === 'racing') {
    racer.isAi = true;
    racer.aiSkill = 0.88;
  }

  broadcastRoom(room, { type: 'room:updated', room: buildRoomSnapshot(room) });
  broadcastRoomsList();
}

function handleMessage(player: ConnectedPlayer, raw: string) {
  let msg: ClientMessage;
  try {
    msg = JSON.parse(raw) as ClientMessage;
  } catch {
    send(player.ws, { type: 'error', message: 'Invalid message format.' });
    return;
  }

  switch (msg.type) {
    case 'room:create': {
      removePlayerFromRoom(player);
      player.name = sanitizeDriverName(msg.name);
      player.carId = sanitizeCarId(msg.carId);
      player.role = sanitizeRole(msg.role);
      player.ready = true;

      const code = generateRoomCode();
      const room: RoomState = {
        code,
        hostId: player.id,
        phase: 'lobby',
        trackId: sanitizeTrackId(msg.trackId),
        laps: Math.max(1, Math.min(3, Number(msg.laps || 2))),
        playMode: sanitizePlayMode(msg.playMode),
        dragDistance: sanitizeDragDistance(msg.dragDistance),
        country: sanitizeCountryRoad(msg.country),
        trafficMode: sanitizeTrafficMode(msg.trafficMode),
        fillWithAi: true,
        players: new Map([[player.id, player]]),
        racers: [],
        coins: [],
        traffic: [],
        countdownRemainingMs: 0,
        raceTimeMs: 0,
        lastTickAt: Date.now(),
        tickTimer: null,
      };
      rooms.set(code, room);
      player.roomCode = code;
      broadcastPresence();
      broadcastRoomsList();

      send(player.ws, {
        type: 'room:joined',
        room: buildRoomSnapshot(room),
        youId: player.id,
      });
      break;
    }

    case 'room:join': {
      const code = String(msg.code || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        send(player.ws, { type: 'error', message: `Room ${code || '?'} not found.` });
        return;
      }
      if (room.players.size >= MAX_PLAYERS_PER_ROOM && !room.players.has(player.id)) {
        send(player.ws, { type: 'error', message: 'Room is full (max 6 BMW drivers).' });
        return;
      }
      if (room.phase === 'racing' || room.phase === 'countdown') {
        send(player.ws, { type: 'error', message: 'Race already in progress. Try after finish.' });
        return;
      }
      if (player.roomCode !== code) {
        removePlayerFromRoom(player);
      }
      player.name = sanitizeDriverName(msg.name);
      player.carId = sanitizeCarId(msg.carId);
      if (msg.role !== undefined) player.role = sanitizeRole(msg.role);
      player.ready = false;
      player.roomCode = code;
      room.players.set(player.id, player);

      send(player.ws, {
        type: 'room:joined',
        room: buildRoomSnapshot(room),
        youId: player.id,
      });
      broadcastRoom(room, { type: 'room:updated', room: buildRoomSnapshot(room) });
      broadcastRoomsList();
      break;
    }

    case 'room:leave': {
      removePlayerFromRoom(player);
      break;
    }

    case 'room:update_profile': {
      if (msg.name !== undefined) player.name = sanitizeDriverName(msg.name);
      if (msg.carId !== undefined) player.carId = sanitizeCarId(msg.carId);
      if (msg.role !== undefined) player.role = sanitizeRole(msg.role);
      if (player.roomCode) {
        const room = rooms.get(player.roomCode);
        if (room) {
          broadcastRoom(room, { type: 'room:updated', room: buildRoomSnapshot(room) });
        }
      }
      break;
    }

    case 'room:update_settings': {
      if (!player.roomCode) return;
      const room = rooms.get(player.roomCode);
      if (!room || room.hostId !== player.id || room.phase !== 'lobby') return;
      if (msg.trackId !== undefined) room.trackId = sanitizeTrackId(msg.trackId);
      if (msg.laps !== undefined) room.laps = Math.max(1, Math.min(3, Math.round(msg.laps)));
      if (msg.fillWithAi !== undefined) room.fillWithAi = Boolean(msg.fillWithAi);
      if (msg.playMode !== undefined) room.playMode = sanitizePlayMode(msg.playMode);
      if (msg.dragDistance !== undefined) room.dragDistance = sanitizeDragDistance(msg.dragDistance);
      if (msg.country !== undefined) room.country = sanitizeCountryRoad(msg.country);
      if (msg.trafficMode !== undefined) room.trafficMode = sanitizeTrafficMode(msg.trafficMode);
      broadcastRoom(room, { type: 'room:updated', room: buildRoomSnapshot(room) });
      broadcastRoomsList();
      break;
    }

    case 'room:set_ready': {
      if (!player.roomCode) return;
      const room = rooms.get(player.roomCode);
      if (!room || room.phase !== 'lobby') return;
      player.ready = Boolean(msg.ready);
      broadcastRoom(room, { type: 'room:updated', room: buildRoomSnapshot(room) });
      break;
    }

    case 'room:start': {
      if (!player.roomCode) return;
      const room = rooms.get(player.roomCode);
      if (!room || room.hostId !== player.id) return;
      if (room.phase !== 'lobby' && room.phase !== 'finished') return;
      // Validate car spec exists before starting
      for (const p of room.players.values()) {
        p.carId = getBmwCar(p.carId).id;
      }
      startRoomRace(room);
      break;
    }

    case 'room:rematch': {
      if (!player.roomCode) return;
      const room = rooms.get(player.roomCode);
      if (!room || room.hostId !== player.id) return;
      stopRoomLoop(room);
      room.phase = 'lobby';
      room.racers = [];
      room.coins = [];
      room.traffic = [];
      room.raceTimeMs = 0;
      room.countdownRemainingMs = 0;
      for (const p of room.players.values()) {
        p.ready = p.id === room.hostId;
        p.input = createEmptyInput();
      }
      broadcastRoom(room, { type: 'room:updated', room: buildRoomSnapshot(room) });
      broadcastRoomsList();
      break;
    }

    case 'input:send': {
      if (!player.roomCode) return;
      player.input = sanitizeInput(msg.input);
      player.lastInputSeq = Number(msg.seq) || 0;
      break;
    }
  }
}

async function boot() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size, players: clients.size });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const clientId = crypto.randomUUID().slice(0, 8);
    const player: ConnectedPlayer = {
      id: clientId,
      ws,
      name: 'BMW DRIVER',
      carId: 'e30-m3',
      role: 'racer',
      ready: false,
      input: createEmptyInput(),
      lastInputSeq: 0,
      roomCode: null,
    };
    clients.set(clientId, player);
    send(ws, { type: 'welcome', clientId });
    send(ws, { type: 'rooms:list', rooms: buildPublicRoomsList() });
    broadcastPresence();

    ws.on('message', (data) => {
      handleMessage(player, data.toString());
    });

    ws.on('close', () => {
      removePlayerFromRoom(player);
      clients.delete(clientId);
      broadcastPresence();
    });

    ws.on('error', () => {
      removePlayerFromRoom(player);
      clients.delete(clientId);
      broadcastPresence();
    });
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Bayern GP '92 server listening on http://localhost:${PORT}`);
  });
}

boot().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
