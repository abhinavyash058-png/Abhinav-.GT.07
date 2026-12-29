import { useCallback, useEffect, useRef, useState } from 'react';
import { Flag, Flame, Play, Shield, Users, Wrench } from 'lucide-react';
import { BmwEmblem } from './components/BmwEmblem';
import { GaragePanel } from './components/GaragePanel';
import { LobbyPanel } from './components/LobbyPanel';
import { buildHudSnapshot, HudSnapshot, RaceHud } from './components/RaceHud';
import { ResultsModal } from './components/ResultsModal';
import { RetroAudioEngine } from './game/audio';
import { getBmwCar } from './game/cars';
import { ConnectionStatus, MultiplayerClient } from './game/multiplayer';
import {
  checkCoinPickups,
  computeAiInput,
  computeGearAndRpm,
  computeStandings,
  createGridRacers,
  generateTrackCoins,
  resolveCarCollisions,
  speedToKmh,
  stepRacerPhysics,
} from './game/physics';
import { BmwRoad3DRenderer } from './game/renderer3d';
import {
  DRAG_FINISH_DISTANCE,
  getCountryMeta,
  getTrackForMode,
  sanitizeCountryRoad,
  sanitizeDragDistance,
  sanitizeTrafficMode,
} from './game/tracks';
import {
  generateTrafficCars,
  resolveTrafficCollisions,
  stepTrafficCars,
} from './game/traffic';
import {
  BmwModelId,
  CAMERA_MODES,
  CameraMode,
  CoinItem,
  ControlInput,
  COUNTRY_ROADS,
  CountryRoadId,
  GameMode,
  PlayerRole,
  PlayMode,
  PublicRoomInfo,
  RacerState,
  RacerSyncPayload,
  RoomSnapshot,
  ServerMessage,
  StandingEntry,
  TrackId,
  TrafficCarState,
  TrafficMode,
} from './game/types';

const STORAGE_NAME_KEY = 'bayerngp_driver_name';
const STORAGE_CAR_KEY = 'bayerngp_car_id';
const STORAGE_CAMERA_KEY = 'bayerngp_camera_mode';
const STORAGE_DRAG_DIST_KEY = 'bayerngp_drag_distance';
const STORAGE_COUNTRY_KEY = 'bayerngp_country_road';
const STORAGE_TRAFFIC_KEY = 'bayerngp_traffic_mode';

function loadSavedCountry(): CountryRoadId {
  try {
    const raw = localStorage.getItem(STORAGE_COUNTRY_KEY);
    if (raw) return sanitizeCountryRoad(raw);
  } catch {
    // ignore
  }
  return 'india';
}

function loadSavedTrafficMode(): TrafficMode {
  try {
    const raw = localStorage.getItem(STORAGE_TRAFFIC_KEY);
    if (raw) return sanitizeTrafficMode(raw);
  } catch {
    // ignore
  }
  return 'race';
}

function loadSavedDragDistance(): number {
  try {
    const raw = localStorage.getItem(STORAGE_DRAG_DIST_KEY);
    if (raw) return sanitizeDragDistance(raw);
  } catch {
    // ignore
  }
  return DRAG_FINISH_DISTANCE;
}

function loadSavedCameraMode(): CameraMode {
  try {
    const raw = localStorage.getItem(STORAGE_CAMERA_KEY) as CameraMode | null;
    if (raw && CAMERA_MODES.some((m) => m.id === raw)) return raw;
  } catch {
    // ignore
  }
  return 'chase';
}

function loadSavedName(): string {
  try {
    return localStorage.getItem(STORAGE_NAME_KEY) || 'BMW DRIVER';
  } catch {
    return 'BMW DRIVER';
  }
}

function loadSavedCar(): BmwModelId {
  try {
    const raw = localStorage.getItem(STORAGE_CAR_KEY) as BmwModelId | null;
    if (raw) return getBmwCar(raw).id;
  } catch {
    // ignore
  }
  return 'e30-m3';
}

export default function App() {
  const urlParams = useRef(new URLSearchParams(window.location.search));
  const initialRoomParam = (urlParams.current.get('room') || '').toUpperCase().slice(0, 4);
  const autoStartParam = urlParams.current.get('autostart') === '1';

  const [mode, setMode] = useState<GameMode>(() =>
    autoStartParam ? 'playing' : initialRoomParam ? 'lobby' : 'title'
  );
  const [selectedCarId, setSelectedCarId] = useState<BmwModelId>(loadSavedCar);
  const [selectedTrackId, setSelectedTrackId] = useState<TrackId>('black-forest');
  const [selectedLaps, setSelectedLaps] = useState<number>(2);
  const [playMode, setPlayMode] = useState<PlayMode>('race');
  const [dragDistance, setDragDistance] = useState<number>(loadSavedDragDistance);
  const [countryRoad, setCountryRoad] = useState<CountryRoadId>(loadSavedCountry);
  const [trafficMode, setTrafficMode] = useState<TrafficMode>(loadSavedTrafficMode);
  const [playerRole, setPlayerRole] = useState<PlayerRole>('racer');
  const [driverName, setDriverName] = useState<string>(loadSavedName);
  const [muted, setMuted] = useState<boolean>(false);
  const [scanlinesEnabled, setScanlinesEnabled] = useState<boolean>(false);
  const [cameraMode, setCameraMode] = useState<CameraMode>(loadSavedCameraMode);

  // Multiplayer state
  const [connStatus, setConnStatus] = useState<ConnectionStatus>('disconnected');
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [youId, setYouId] = useState<string>('local-p1');
  const [mpError, setMpError] = useState<string | null>(null);
  const [isMultiplayerRace, setIsMultiplayerRace] = useState<boolean>(false);
  const [onlinePlayers, setOnlinePlayers] = useState<number>(0);
  const [activeRooms, setActiveRooms] = useState<number>(0);
  const [publicRooms, setPublicRooms] = useState<PublicRoomInfo[]>([]);

  // Race UI state (updated throttled from loop)
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [standings, setStandings] = useState<StandingEntry[]>([]);

  // Core mutable simulation refs (decoupled from React 60Hz re-renders)
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<BmwRoad3DRenderer | null>(null);
  const audioRef = useRef<RetroAudioEngine | null>(null);
  const mpClientRef = useRef<MultiplayerClient | null>(null);

  const modeRef = useRef<GameMode>(mode);
  const carIdRef = useRef<BmwModelId>(selectedCarId);
  const trackIdRef = useRef<TrackId>(selectedTrackId);
  const lapsRef = useRef<number>(selectedLaps);
  const playModeRef = useRef<PlayMode>(playMode);
  const dragDistanceRef = useRef<number>(dragDistance);
  const countryRoadRef = useRef<CountryRoadId>(countryRoad);
  const trafficModeRef = useRef<TrafficMode>(trafficMode);
  const playerRoleRef = useRef<PlayerRole>(playerRole);
  const driverNameRef = useRef<string>(driverName);
  const cameraModeRef = useRef<CameraMode>(cameraMode);
  const isMpRaceRef = useRef<boolean>(false);
  const youIdRef = useRef<string>('local-p1');
  const roomRef = useRef<RoomSnapshot | null>(null);

  const racersRef = useRef<RacerState[]>([]);
  const coinsRef = useRef<CoinItem[]>([]);
  const trafficRef = useRef<TrafficCarState[]>([]);
  const countdownMsRef = useRef<number>(0);
  const lastBeepSecRef = useRef<number>(4);
  const raceTimeMsRef = useRef<number>(0);
  const screenShakeRef = useRef<number>(0);
  const flashBannerRef = useRef<string | null>(null);
  const flashTimerRef = useRef<number>(0);
  const inputSeqRef = useRef<number>(0);
  const lastNetSendRef = useRef<number>(0);
  const lastHudEmitRef = useRef<number>(0);
  const simTimeSecRef = useRef<number>(0);
  const hitstopRef = useRef<number>(0);

  const keysHeldRef = useRef<Set<string>>(new Set());
  const touchInputRef = useRef<{
    left: boolean;
    right: boolean;
    throttle: boolean;
    drift: boolean;
    nitro: boolean;
  }>({ left: false, right: false, throttle: false, drift: false, nitro: false });

  useEffect(() => {
    modeRef.current = mode;
    document.body.dataset.state =
      mode === 'garage' || mode === 'lobby' ? 'title' : mode;
    document.body.dataset.screen = mode;
  }, [mode]);

  useEffect(() => {
    carIdRef.current = selectedCarId;
    try {
      localStorage.setItem(STORAGE_CAR_KEY, selectedCarId);
    } catch {
      // ignore
    }
  }, [selectedCarId]);

  useEffect(() => {
    trackIdRef.current = selectedTrackId;
  }, [selectedTrackId]);

  useEffect(() => {
    lapsRef.current = selectedLaps;
  }, [selectedLaps]);

  useEffect(() => {
    playModeRef.current = playMode;
  }, [playMode]);

  useEffect(() => {
    dragDistanceRef.current = dragDistance;
    try {
      localStorage.setItem(STORAGE_DRAG_DIST_KEY, String(dragDistance));
    } catch {
      // ignore
    }
  }, [dragDistance]);

  useEffect(() => {
    countryRoadRef.current = countryRoad;
    try {
      localStorage.setItem(STORAGE_COUNTRY_KEY, countryRoad);
    } catch {
      // ignore
    }
  }, [countryRoad]);

  useEffect(() => {
    trafficModeRef.current = trafficMode;
    try {
      localStorage.setItem(STORAGE_TRAFFIC_KEY, trafficMode);
    } catch {
      // ignore
    }
  }, [trafficMode]);

  useEffect(() => {
    playerRoleRef.current = playerRole;
  }, [playerRole]);

  useEffect(() => {
    driverNameRef.current = driverName;
    try {
      localStorage.setItem(STORAGE_NAME_KEY, driverName);
    } catch {
      // ignore
    }
  }, [driverName]);

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  useEffect(() => {
    cameraModeRef.current = cameraMode;
    try {
      localStorage.setItem(STORAGE_CAMERA_KEY, cameraMode);
    } catch {
      // ignore
    }
  }, [cameraMode]);

  const setBanner = useCallback((text: string, durationSec = 1.6) => {
    flashBannerRef.current = text;
    flashTimerRef.current = durationSec;
  }, []);

  const handleCycleCamera = useCallback(() => {
    const idx = CAMERA_MODES.findIndex((m) => m.id === cameraModeRef.current);
    const next = CAMERA_MODES[(idx + 1) % CAMERA_MODES.length];
    cameraModeRef.current = next.id;
    setCameraMode(next.id);
    setBanner(`CAM: ${next.label}`, 0.9);
  }, [setBanner]);

  const readCurrentInput = useCallback((): ControlInput => {
    const keys = keysHeldRef.current;
    const touch = touchInputRef.current;
    const left = keys.has('ArrowLeft') || keys.has('KeyA') || touch.left;
    const right = keys.has('ArrowRight') || keys.has('KeyD') || touch.right;
    const throttle = keys.has('ArrowUp') || keys.has('KeyW') || touch.throttle;
    const brake = keys.has('ArrowDown') || keys.has('KeyS');
    const drift = keys.has('Space') || touch.drift;
    const nitro =
      keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyE') || touch.nitro;

    return {
      throttle,
      brake,
      steer: (right ? 1 : 0) - (left ? 1 : 0),
      drift,
      nitro,
    };
  }, []);

  const setupDemoGrid = useCallback(() => {
    const track = getTrackForMode(trackIdRef.current, 'race', dragDistanceRef.current, countryRoadRef.current);
    const demoRacers = createGridRacers(
      [{ id: 'local-p1', name: 'DEMO', carId: carIdRef.current }],
      track,
      true,
      6
    );
    // Start demo already rolling smoothly
    for (const r of demoRacers) {
      r.speed = 92;
      r.isAi = true;
    }
    racersRef.current = demoRacers;
    coinsRef.current = [];
    trafficRef.current =
      trafficModeRef.current === 'traffic'
        ? generateTrafficCars(track, countryRoadRef.current, 10)
        : [];
    youIdRef.current = 'local-p1';
    countdownMsRef.current = 0;
    raceTimeMsRef.current = 0;
    screenShakeRef.current = 0;
    flashBannerRef.current = null;
  }, []);

  const startSoloRace = useCallback(
    (
      skipCountdown = false,
      fromUserGesture = true,
      modeOverride?: PlayMode,
      roleOverride?: PlayerRole
    ) => {
      if (fromUserGesture) {
        audioRef.current?.unlock();
      }
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      keysHeldRef.current.clear();

      const activePlayMode = modeOverride ?? playModeRef.current;
      const activeRole = roleOverride ?? playerRoleRef.current;
      if (modeOverride) {
        setPlayMode(modeOverride);
        playModeRef.current = modeOverride;
      }
      if (roleOverride) {
        setPlayerRole(roleOverride);
        playerRoleRef.current = roleOverride;
      }

      const track = getTrackForMode(
        trackIdRef.current,
        activePlayMode,
        dragDistanceRef.current,
        countryRoadRef.current
      );
      const grid = createGridRacers(
        [
          {
            id: 'local-p1',
            name: driverNameRef.current || 'YOU',
            carId: carIdRef.current,
            role: activeRole,
          },
        ],
        track,
        true,
        activePlayMode === 'drag' ? 2 : 6,
        activePlayMode
      );
      racersRef.current = grid;
      coinsRef.current = activePlayMode === 'cops' ? generateTrackCoins(track) : [];
      trafficRef.current =
        trafficModeRef.current === 'traffic'
          ? generateTrafficCars(track, countryRoadRef.current)
          : [];
      youIdRef.current = 'local-p1';
      isMpRaceRef.current = false;
      setIsMultiplayerRace(false);
      countdownMsRef.current = skipCountdown ? 0 : 2800;
      lastBeepSecRef.current = 4;
      raceTimeMsRef.current = 0;
      screenShakeRef.current = 0;
      rendererRef.current?.clearParticles();
      setStandings([]);
      if (skipCountdown) {
        setBanner(
          activePlayMode === 'cops'
            ? activeRole === 'cop'
              ? 'POLIZEI GO!'
              : 'COLLECT & RUN!'
            : activePlayMode === 'drag'
            ? 'LAUNCH!'
            : 'GO!',
          1.0
        );
      } else {
        flashBannerRef.current = null;
      }
      setMode('playing');
    },
    [setBanner]
  );

  const mergeServerRacers = useCallback((serverList: RacerSyncPayload[]) => {
    const existing = new Map(racersRef.current.map((r) => [r.id, r]));
    const nextList: RacerState[] = [];
    for (const s of serverList) {
      const prev = existing.get(s.id);
      const isLocal = s.id === youIdRef.current;
      if (prev && isLocal && modeRef.current === 'playing') {
        // Gentle authoritative reconciliation for local player to prevent jitter
        const dzErr = s.z - prev.z;
        const wrapTrack = getTrackForMode(
          trackIdRef.current,
          playModeRef.current,
          dragDistanceRef.current,
          countryRoadRef.current
        ).totalLength;
        const wrappedErr =
          Math.abs(dzErr) > wrapTrack * 0.5
            ? dzErr - Math.sign(dzErr) * wrapTrack
            : dzErr;

        prev.x += (s.x - prev.x) * (Math.abs(s.x - prev.x) > 0.3 ? 0.55 : 0.16);
        prev.z = (prev.z + wrappedErr * (Math.abs(wrappedErr) > 12 ? 0.65 : 0.18) + wrapTrack) % wrapTrack;
        prev.speed += (s.speed - prev.speed) * 0.25;
        prev.lap = s.lap;
        prev.totalProgress = Math.max(prev.totalProgress, s.totalProgress);
        prev.nitro = s.nitro;
        prev.finished = s.finished;
        prev.finishTimeMs = s.finishTimeMs;
        prev.bestLapMs = s.bestLapMs;
        prev.crashed = Boolean(s.crashed);
        prev.crashReason = s.crashReason ?? null;
        prev.isCop = Boolean(s.isCop);
        const wasKnockedLocal = (prev.knockdownTimer ?? 0) > 0;
        const nowKnockedLocal = (s.knockdownTimer ?? 0) > 0;
        prev.knockdownTimer = s.knockdownTimer ?? 0;
        prev.knockdownDir = s.knockdownDir ?? 1;
        prev.knockdownY = s.knockdownY ?? 0;
        prev.knockdownPitch = s.knockdownPitch ?? 0;
        prev.knockdownRoll = s.knockdownRoll ?? 0;
        prev.knockdownYaw = s.knockdownYaw ?? 0;
        if (!wasKnockedLocal && nowKnockedLocal) {
          audioRef.current?.playTakedown();
          rendererRef.current?.triggerTakedownForRacer(s.id, s.knockdownDir ?? 1);
          screenShakeRef.current = Math.max(screenShakeRef.current, 1.2);
          hitstopRef.current = 0.075;
          setBanner('WRECKED!', 1.0);
        }
        if ((s.score ?? 0) > (prev.score ?? 0)) {
          const diff = (s.score ?? 0) - (prev.score ?? 0);
          if (diff >= 500) {
            if ((s.busts ?? 0) > (prev.busts ?? 0)) {
              audioRef.current?.playTakedown();
              setBanner('BUST TAKEDOWN!', 1.25);
            } else {
              audioRef.current?.playTakedown();
              setBanner('TAKEDOWN! +500', 1.25);
            }
            screenShakeRef.current = Math.max(screenShakeRef.current, 1.2);
            hitstopRef.current = 0.085;
          } else {
            audioRef.current?.playCoin();
            setBanner('+100 COIN', 0.6);
          }
        }
        prev.score = s.score ?? 0;
        prev.busts = s.busts ?? 0;
        nextList.push(prev);
      } else if (prev) {
        // Smooth blend for remote opponents / AI
        prev.x += (s.x - prev.x) * 0.45;
        prev.z = s.z;
        prev.speed = s.speed;
        prev.lap = s.lap;
        prev.totalProgress = s.totalProgress;
        prev.steerVisual = s.steerVisual;
        prev.driftFactor = s.driftFactor;
        prev.isDrifting = s.isDrifting;
        prev.nitro = s.nitro;
        prev.isBoosting = s.isBoosting;
        prev.isBraking = s.isBraking;
        prev.isOffRoad = s.isOffRoad;
        prev.bumpTimer = Math.max(prev.bumpTimer, s.bumpTimer);
        prev.finished = s.finished;
        prev.finishTimeMs = s.finishTimeMs;
        prev.bestLapMs = s.bestLapMs;
        prev.crashed = Boolean(s.crashed);
        prev.crashReason = s.crashReason ?? null;
        prev.isCop = Boolean(s.isCop);
        const wasKnockedRemote = (prev.knockdownTimer ?? 0) > 0;
        const nowKnockedRemote = (s.knockdownTimer ?? 0) > 0;
        prev.knockdownTimer = s.knockdownTimer ?? 0;
        prev.knockdownDir = s.knockdownDir ?? 1;
        prev.knockdownY = s.knockdownY ?? 0;
        prev.knockdownPitch = s.knockdownPitch ?? 0;
        prev.knockdownRoll = s.knockdownRoll ?? 0;
        prev.knockdownYaw = s.knockdownYaw ?? 0;
        if (!wasKnockedRemote && nowKnockedRemote) {
          rendererRef.current?.triggerTakedownForRacer(s.id, s.knockdownDir ?? 1);
        }
        prev.score = s.score ?? 0;
        prev.busts = s.busts ?? 0;
        prev.name = s.name;
        prev.carId = s.carId;
        prev.isAi = s.isAi;
        nextList.push(prev);
      } else {
        nextList.push({
          ...s,
          crashed: Boolean(s.crashed),
          crashReason: s.crashReason ?? null,
          isCop: Boolean(s.isCop),
          score: s.score ?? 0,
          busts: s.busts ?? 0,
          knockdownTimer: s.knockdownTimer ?? 0,
          knockdownDir: s.knockdownDir ?? 1,
          knockdownY: s.knockdownY ?? 0,
          knockdownPitch: s.knockdownPitch ?? 0,
          knockdownRoll: s.knockdownRoll ?? 0,
          knockdownYaw: s.knockdownYaw ?? 0,
          driftChargeAccum: 0,
          hitCooldown: 0,
          lastLapStartMs: 0,
        });
      }
    }
    racersRef.current = nextList;
  }, []);

  // Initialize Multiplayer WebSocket client once
  useEffect(() => {
    const client = new MultiplayerClient({
      onStatusChange: (status) => setConnStatus(status),
      onMessage: (msg: ServerMessage) => {
        switch (msg.type) {
          case 'welcome':
            setYouId(msg.clientId);
            youIdRef.current = msg.clientId;
            break;
          case 'error':
            setMpError(msg.message);
            break;
          case 'room:joined':
            setMpError(null);
            setRoom(msg.room);
            setYouId(msg.youId);
            youIdRef.current = msg.youId;
            setSelectedTrackId(msg.room.trackId);
            setSelectedLaps(msg.room.laps);
            setPlayMode(msg.room.playMode);
            playModeRef.current = msg.room.playMode;
            if (msg.room.dragDistance !== undefined) {
              const clean = sanitizeDragDistance(msg.room.dragDistance);
              setDragDistance(clean);
              dragDistanceRef.current = clean;
            }
            if (msg.room.country !== undefined) {
              const cleanC = sanitizeCountryRoad(msg.room.country);
              setCountryRoad(cleanC);
              countryRoadRef.current = cleanC;
            }
            if (msg.room.trafficMode !== undefined) {
              const cleanT = sanitizeTrafficMode(msg.room.trafficMode);
              setTrafficMode(cleanT);
              trafficModeRef.current = cleanT;
            }
            break;
          case 'room:updated':
            setRoom(msg.room);
            setSelectedTrackId(msg.room.trackId);
            setSelectedLaps(msg.room.laps);
            setPlayMode(msg.room.playMode);
            playModeRef.current = msg.room.playMode;
            if (msg.room.dragDistance !== undefined) {
              const clean = sanitizeDragDistance(msg.room.dragDistance);
              setDragDistance(clean);
              dragDistanceRef.current = clean;
            }
            if (msg.room.country !== undefined) {
              const cleanC = sanitizeCountryRoad(msg.room.country);
              setCountryRoad(cleanC);
              countryRoadRef.current = cleanC;
            }
            if (msg.room.trafficMode !== undefined) {
              const cleanT = sanitizeTrafficMode(msg.room.trafficMode);
              setTrafficMode(cleanT);
              trafficModeRef.current = cleanT;
            }
            if (msg.room.phase === 'lobby' && (modeRef.current === 'gameover' || modeRef.current === 'playing')) {
              setMode('lobby');
              isMpRaceRef.current = false;
              setIsMultiplayerRace(false);
            }
            break;
          case 'race:start':
            setMpError(null);
            setRoom(msg.room);
            setSelectedTrackId(msg.room.trackId);
            trackIdRef.current = msg.room.trackId;
            setSelectedLaps(msg.room.laps);
            lapsRef.current = msg.room.laps;
            setPlayMode(msg.room.playMode);
            playModeRef.current = msg.room.playMode;
            if (msg.room.dragDistance !== undefined) {
              const clean = sanitizeDragDistance(msg.room.dragDistance);
              setDragDistance(clean);
              dragDistanceRef.current = clean;
            }
            if (msg.room.country !== undefined) {
              const cleanC = sanitizeCountryRoad(msg.room.country);
              setCountryRoad(cleanC);
              countryRoadRef.current = cleanC;
            }
            if (msg.room.trafficMode !== undefined) {
              const cleanT = sanitizeTrafficMode(msg.room.trafficMode);
              setTrafficMode(cleanT);
              trafficModeRef.current = cleanT;
            }
            isMpRaceRef.current = true;
            setIsMultiplayerRace(true);
            racersRef.current = [];
            coinsRef.current = msg.coins || [];
            trafficRef.current = msg.traffic || [];
            mergeServerRacers(msg.racers);
            countdownMsRef.current = msg.room.countdownSec * 1000;
            lastBeepSecRef.current = 4;
            raceTimeMsRef.current = 0;
            rendererRef.current?.clearParticles();
            setStandings([]);
            audioRef.current?.unlock();
            keysHeldRef.current.clear();
            setMode('playing');
            break;
          case 'state:sync':
            if (isMpRaceRef.current) {
              raceTimeMsRef.current = msg.raceTimeMs;
              const prevSec = Math.ceil(countdownMsRef.current / 1000);
              countdownMsRef.current = msg.phase === 'countdown' ? msg.countdownSec * 1000 : 0;
              if (msg.phase === 'countdown' && msg.countdownSec < lastBeepSecRef.current && msg.countdownSec > 0) {
                lastBeepSecRef.current = msg.countdownSec;
                audioRef.current?.playBeep(false);
              }
              if (prevSec > 0 && msg.phase === 'racing') {
                audioRef.current?.playBeep(true);
                setBanner('GO!', 0.9);
              }
              if (msg.coins) {
                coinsRef.current = msg.coins;
              }
              if (msg.traffic) {
                const prevTraffic = new Map(trafficRef.current.map((t) => [t.id, t]));
                for (const nt of msg.traffic) {
                  const pt = prevTraffic.get(nt.id);
                  if (pt && (pt.knockdownTimer ?? 0) <= 0 && (nt.knockdownTimer ?? 0) > 0) {
                    rendererRef.current?.triggerTakedownForTraffic(nt.id, nt.knockdownDir ?? 1);
                  }
                }
                trafficRef.current = msg.traffic;
              }
              mergeServerRacers(msg.racers);
            }
            break;
          case 'race:finished':
            setRoom(msg.room);
            setStandings(msg.standings);
            audioRef.current?.playFinishFanfare();
            setMode('gameover');
            break;
          case 'presence:update':
            setOnlinePlayers(msg.onlinePlayers);
            setActiveRooms(msg.activeRooms);
            break;
          case 'rooms:list':
            setPublicRooms(msg.rooms);
            break;
        }
      },
    });

    mpClientRef.current = client;
    client.connect();
    return () => {
      client.disconnect();
      mpClientRef.current = null;
    };
  }, [mergeServerRacers]);

  // Mount Three.js 3D PBR renderer, audio engine & main animation loop once
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const renderer = new BmwRoad3DRenderer(mountEl);
    rendererRef.current = renderer;

    const onResize = () => renderer.handleResize();
    window.addEventListener('resize', onResize);

    const audio = new RetroAudioEngine();
    audioRef.current = audio;

    if (autoStartParam) {
      startSoloRace(true, false);
    } else {
      setupDemoGrid();
    }

    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    let lastTs = performance.now();
    let overlayFrameRendered = false;

    const scheduleNext = () => {
      if (disposed) return;
      if (renderer.isSoftwareGl) {
        timerId = renderer.scheduleAfterDraw(frame);
      } else {
        rafId = requestAnimationFrame(frame);
      }
    };

    const frame = () => {
      if (disposed) return;
      const now = performance.now();
      const rawDt = (now - lastTs) / 1000;
      lastTs = now;
      const dt = Math.max(0.001, Math.min(rawDt, 0.05));
      simTimeSecRef.current += dt;

      const currentMode = modeRef.current;
      const track =
        currentMode === 'title'
          ? getTrackForMode(trackIdRef.current, 'race', dragDistanceRef.current, countryRoadRef.current)
          : getTrackForMode(
              trackIdRef.current,
              playModeRef.current,
              dragDistanceRef.current,
              countryRoadRef.current
            );
      const dragFinishDist =
        playModeRef.current === 'drag' ? dragDistanceRef.current : undefined;
      const racers = racersRef.current;

      // Throttle background redraw behind opaque Garage/Lobby modals so UI & software render stay crisp and instant
      if (currentMode === 'garage' || currentMode === 'lobby') {
        audio.updateDriving(false, 0, 1, false, false, false);
        if (!overlayFrameRendered) {
          overlayFrameRendered = true;
          const focus = racers.find((r) => r.id === youIdRef.current) ?? racers[0];
          if (focus) {
            renderer.render({
              track,
              racers,
              focusRacerId: focus.id,
              timeSec: simTimeSecRef.current,
              countdownSec: 0,
              isDemoMode: true,
              screenShake: 0,
              localSpeedRatio: 0,
              isLocalBoosting: false,
            });
          }
        }
        scheduleNext();
        return;
      }
      overlayFrameRendered = false;

      if (flashTimerRef.current > 0) {
        flashTimerRef.current = Math.max(0, flashTimerRef.current - dt);
        if (flashTimerRef.current <= 0) flashBannerRef.current = null;
      }

      screenShakeRef.current = Math.max(0, screenShakeRef.current - dt * 3.8);

      // Pause freezes sim & silences engine loop
      if (currentMode === 'paused') {
        audio.updateDriving(false, 0, 1, false, false, false);
        const focus = racers.find((r) => r.id === youIdRef.current) ?? racers[0];
        if (focus) {
          renderer.render({
            track,
            racers,
            focusRacerId: focus.id,
            timeSec: simTimeSecRef.current,
            countdownSec: Math.ceil(countdownMsRef.current / 1000),
            isDemoMode: false,
            screenShake: 0,
            localSpeedRatio: 0,
            isLocalBoosting: false,
          });
        }
        scheduleNext();
        return;
      }

      // Hitstop freezes physics briefly on hard bumps while shake ticks
      const hitstopActive = hitstopRef.current > 0;
      if (hitstopActive) {
        hitstopRef.current = Math.max(0, hitstopRef.current - dt);
      }

      const simDt = hitstopActive ? 0 : dt;

      if (currentMode === 'title') {
        // Live demo race cruise behind menus
        for (const r of racers) {
          const aiInput = computeAiInput(r, racers, track, simDt);
          stepRacerPhysics(r, aiInput, track, simDt, raceTimeMsRef.current, 99, true);
        }
        const demoHits = resolveCarCollisions(racers, track);
        for (const hit of demoHits) {
          if (hit.victimId) {
            renderer.triggerTakedownForRacer(hit.victimId, hit.impactDir ?? 1);
          }
        }
        if (trafficModeRef.current === 'traffic' && trafficRef.current.length > 0) {
          stepTrafficCars(trafficRef.current, track, simDt);
          resolveTrafficCollisions(racers, trafficRef.current, track);
        }
        renderer.updateParticles(dt, undefined);
        audio.updateDriving(false, 0, 1, false, false, false);
      } else if (currentMode === 'playing') {
        const localInput = readCurrentInput();

        if (isMpRaceRef.current) {
          // Send player input to server at 20Hz
          if (now - lastNetSendRef.current >= 50) {
            lastNetSendRef.current = now;
            inputSeqRef.current += 1;
            mpClientRef.current?.sendInput(inputSeqRef.current, localInput);
          }

          // Local optimistic client prediction for silky 60fps response
          const localRacer = racers.find((r) => r.id === youIdRef.current);
          const allowMove = countdownMsRef.current <= 0;
          if (localRacer) {
            const ev = stepRacerPhysics(
              localRacer,
              localInput,
              track,
              simDt,
              raceTimeMsRef.current,
              lapsRef.current,
              allowMove,
              dragFinishDist
            );
            if (ev.crashedOffRoad) {
              audio.playCrash();
              screenShakeRef.current = 1.0;
              hitstopRef.current = 0.06;
              setStandings(computeStandings(racers));
              setMode('gameover');
            }
            if (ev.crossedLap && !ev.justFinished) {
              audio.playLapChime();
              setBanner(
                localRacer.lap === lapsRef.current ? 'FINAL LAP' : `LAP ${localRacer.lap}`,
                1.5
              );
            }
          }
        } else {
          // Solo race simulation
          if (countdownMsRef.current > 0) {
            countdownMsRef.current = Math.max(0, countdownMsRef.current - dt * 1000);
            const sec = Math.ceil(countdownMsRef.current / 1000);
            if (sec > 0 && sec < lastBeepSecRef.current) {
              lastBeepSecRef.current = sec;
              audio.playBeep(false);
            }
            if (countdownMsRef.current <= 0) {
              audio.playBeep(true);
              setBanner(playModeRef.current === 'drag' ? 'LAUNCH!' : 'GO!', 0.9);
            }
          } else {
            raceTimeMsRef.current += simDt * 1000;
          }

          const allowMove = countdownMsRef.current <= 0;
          for (const r of racers) {
            if (r.id === youIdRef.current) {
              const ev = stepRacerPhysics(
                r,
                localInput,
                track,
                simDt,
                raceTimeMsRef.current,
                lapsRef.current,
                allowMove,
                dragFinishDist
              );
              if (ev.crashedOffRoad) {
                audio.playCrash();
                screenShakeRef.current = 1.0;
                hitstopRef.current = 0.06;
                setStandings(computeStandings(racers));
                setMode('gameover');
              }
              if (ev.offRoadImpact) {
                screenShakeRef.current = Math.max(screenShakeRef.current, 0.45);
              }
              if (ev.crossedLap && !ev.justFinished) {
                audio.playLapChime();
                setBanner(r.lap === lapsRef.current ? 'FINAL LAP' : `LAP ${r.lap}`, 1.6);
              }
              if (ev.justFinished) {
                audio.playFinishFanfare();
                setStandings(computeStandings(racers));
                setMode('gameover');
              }
            } else {
              const aiInput = computeAiInput(r, racers, track, simDt);
              stepRacerPhysics(
                r,
                aiInput,
                track,
                simDt,
                raceTimeMsRef.current,
                lapsRef.current,
                allowMove,
                dragFinishDist
              );
            }
          }

          const hits = resolveCarCollisions(racers, track);
          for (const hit of hits) {
            if (hit.takedownById && hit.victimId) {
              renderer.triggerTakedownForRacer(hit.victimId, hit.impactDir ?? 1);
              if (hit.takedownById === youIdRef.current) {
                audio.playTakedown();
                setBanner(hit.bustById ? 'BUST TAKEDOWN!' : 'TAKEDOWN! +500', 1.25);
                screenShakeRef.current = Math.max(screenShakeRef.current, 1.2);
                hitstopRef.current = 0.085;
              } else if (hit.victimId === youIdRef.current) {
                audio.playTakedown();
                setBanner('WRECKED!', 1.0);
                screenShakeRef.current = Math.max(screenShakeRef.current, 1.2);
                hitstopRef.current = 0.075;
              }
              continue;
            }
            if (hit.bustById === youIdRef.current) {
              audio.playBust();
              setBanner('BUST +500', 0.9);
            }
            if (hit.a === youIdRef.current || hit.b === youIdRef.current) {
              audio.playBump();
              screenShakeRef.current = Math.max(screenShakeRef.current, 0.75 * hit.intensity);
              hitstopRef.current = 0.032;
            }
          }

          if (trafficModeRef.current === 'traffic' && allowMove && trafficRef.current.length > 0) {
            stepTrafficCars(trafficRef.current, track, simDt);
            const tHits = resolveTrafficCollisions(racers, trafficRef.current, track);
            for (const th of tHits) {
              if (th.knockdown) {
                renderer.triggerTakedownForTraffic(th.trafficId, th.impactDir);
              }
              if (th.racerId === youIdRef.current) {
                if (th.knockdown) {
                  audio.playTakedown();
                  setBanner('TRAFFIC SMASH +250', 1.0);
                  screenShakeRef.current = Math.max(screenShakeRef.current, 1.0);
                  hitstopRef.current = 0.06;
                } else {
                  audio.playBump();
                  screenShakeRef.current = Math.max(screenShakeRef.current, 0.55);
                }
              }
            }
          }

          if (playModeRef.current === 'cops' && allowMove && coinsRef.current.length > 0) {
            const pickups = checkCoinPickups(racers, coinsRef.current, track, simDt);
            for (const p of pickups) {
              if (p.racerId === youIdRef.current) {
                audio.playCoin();
                setBanner('+100 COIN', 0.6);
              }
            }
          }
        }

        // Engine audio sync
        const localRacer = racers.find((r) => r.id === youIdRef.current);
        if (localRacer) {
          const carSpec = getBmwCar(localRacer.carId);
          const { gear, rpm } = computeGearAndRpm(localRacer.speed, carSpec.maxSpeed);
          audio.updateDriving(
            true,
            rpm,
            gear,
            localInput.throttle || countdownMsRef.current > 0 && localInput.throttle,
            localRacer.isDrifting,
            localRacer.isBoosting
          );
          renderer.updateParticles(dt, localRacer);

          // Throttled HUD update (~15Hz) so React stays lightweight
          if (now - lastHudEmitRef.current >= 66) {
            lastHudEmitRef.current = now;
            const liveStandings = computeStandings(racers);
            const pos = liveStandings.find((s) => s.id === localRacer.id)?.position ?? 1;
            setHud(
              buildHudSnapshot(
                localRacer,
                racers,
                pos,
                lapsRef.current,
                raceTimeMsRef.current,
                Math.ceil(countdownMsRef.current / 1000),
                flashBannerRef.current,
                speedToKmh(localRacer.speed),
                gear,
                rpm,
                carSpec.shortName,
                (cid) => getBmwCar(cid).primaryColor,
                playModeRef.current,
                dragDistanceRef.current
              )
            );
          }
        }
      } else {
        audio.updateDriving(false, 0, 1, false, false, false);
        renderer.updateParticles(dt, undefined);
      }

      const focusRacer = racers.find((r) => r.id === youIdRef.current) ?? racers[0];
      if (focusRacer) {
        const carSpec = getBmwCar(focusRacer.carId);
        renderer.render({
          track,
          racers,
          coins: playModeRef.current === 'cops' ? coinsRef.current : undefined,
          traffic: trafficModeRef.current === 'traffic' ? trafficRef.current : undefined,
          focusRacerId: focusRacer.id,
          timeSec: simTimeSecRef.current,
          countdownSec: currentMode === 'playing' ? Math.ceil(countdownMsRef.current / 1000) : 0,
          isDemoMode: currentMode !== 'playing',
          screenShake: screenShakeRef.current,
          localSpeedRatio: focusRacer.speed / Math.max(1, carSpec.maxSpeed),
          isLocalBoosting: focusRacer.isBoosting,
          cameraMode: cameraModeRef.current,
        });
      }

      scheduleNext();
    };

    // Draw frame 0 immediately so Title Screen showcases the 3D PBR scene right away
    frame();
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      rendererRef.current = null;
      audio.dispose();
    };
  }, [autoStartParam, readCurrentInput, setBanner, setupDemoGrid, startSoloRace]);

  // Global keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT';

      if (!isTyping) {
        if (
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'ArrowLeft' ||
          e.code === 'ArrowRight' ||
          e.code === 'Space'
        ) {
          e.preventDefault();
        }
      }

      if (e.code === 'KeyM' && !isTyping) {
        audioRef.current?.unlock();
        const nextMuted = audioRef.current?.toggleMute() ?? !muted;
        setMuted(nextMuted);
        return;
      }

      if (e.code === 'KeyC' && !isTyping && (modeRef.current === 'playing' || modeRef.current === 'paused')) {
        handleCycleCamera();
        return;
      }

      if (modeRef.current === 'playing' && !isTyping) {
        audioRef.current?.unlock();
      }

      if (modeRef.current === 'title' && !isTyping) {
        if (e.code === 'Enter' || e.code === 'Space') {
          startSoloRace(false);
          return;
        }
      }

      if (modeRef.current === 'playing' && !isTyping) {
        if (e.code === 'KeyP' || e.code === 'Escape') {
          setMode('paused');
          keysHeldRef.current.clear();
          return;
        }
        if (e.code === 'KeyR' && !isMpRaceRef.current) {
          startSoloRace(false);
          return;
        }
      } else if (modeRef.current === 'paused' && !isTyping) {
        if (e.code === 'KeyP' || e.code === 'Escape') {
          setMode('playing');
          return;
        }
      }

      keysHeldRef.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysHeldRef.current.delete(e.code);
    };

    const clearKeys = () => {
      keysHeldRef.current.clear();
      touchInputRef.current = {
        left: false,
        right: false,
        throttle: false,
        drift: false,
        nitro: false,
      };
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);
    document.addEventListener('visibilitychange', clearKeys);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
      document.removeEventListener('visibilitychange', clearKeys);
    };
  }, [handleCycleCamera, muted, startSoloRace]);

  const handleToggleMute = () => {
    audioRef.current?.unlock();
    const nextMuted = audioRef.current?.toggleMute() ?? !muted;
    setMuted(nextMuted);
  };

  const handleOpenMultiplayer = () => {
    audioRef.current?.unlock();
    setMpError(null);
    mpClientRef.current?.connect();
    setMode('lobby');
  };

  const handleCreateRoom = () => {
    mpClientRef.current?.createRoom(
      driverName,
      selectedCarId,
      selectedTrackId,
      selectedLaps,
      playMode,
      playerRole,
      dragDistance,
      countryRoad,
      trafficMode
    );
  };

  const handleJoinRoom = (code: string) => {
    setMpError(null);
    mpClientRef.current?.joinRoom(code, driverName, selectedCarId, playerRole);
  };

  const handleLeaveRoom = () => {
    mpClientRef.current?.leaveRoom();
    setRoom(null);
    isMpRaceRef.current = false;
    setIsMultiplayerRace(false);
    setMode('title');
  };

  const handleSelectCar = (carId: BmwModelId) => {
    setSelectedCarId(carId);
    if (roomRef.current) {
      mpClientRef.current?.updateProfile(undefined, carId);
    }
    const localDemo = racersRef.current.find((r) => r.id === youIdRef.current);
    if (localDemo && modeRef.current !== 'playing') {
      localDemo.carId = carId;
    }
  };

  const handleSelectName = (name: string) => {
    const clean = name.slice(0, 14);
    setDriverName(clean);
    if (roomRef.current) {
      mpClientRef.current?.updateProfile(clean, undefined);
    }
  };

  const handleChangeRole = (role: PlayerRole) => {
    setPlayerRole(role);
    playerRoleRef.current = role;
    if (roomRef.current) {
      mpClientRef.current?.updateProfile(undefined, undefined, role);
    }
  };

  const handleChangePlayMode = (nextMode: PlayMode) => {
    setPlayMode(nextMode);
    playModeRef.current = nextMode;
    if (roomRef.current) {
      mpClientRef.current?.updateSettings({ playMode: nextMode });
    }
  };

  const handleChangeDragDistance = (nextDist: number) => {
    const clean = sanitizeDragDistance(nextDist);
    setDragDistance(clean);
    dragDistanceRef.current = clean;
    if (roomRef.current && roomRef.current.hostId === youIdRef.current) {
      mpClientRef.current?.updateSettings({ dragDistance: clean });
    }
  };

  const handleChangeCountry = (nextCountry: CountryRoadId) => {
    const clean = sanitizeCountryRoad(nextCountry);
    setCountryRoad(clean);
    countryRoadRef.current = clean;
    if (modeRef.current === 'title' && trafficModeRef.current === 'traffic') {
      const demoTrack = getTrackForMode(trackIdRef.current, 'race', dragDistanceRef.current, clean);
      trafficRef.current = generateTrafficCars(demoTrack, clean, 10);
    }
    if (roomRef.current && roomRef.current.hostId === youIdRef.current) {
      mpClientRef.current?.updateSettings({ country: clean });
    }
  };

  const handleChangeTrafficMode = (nextTraffic: TrafficMode) => {
    const clean = sanitizeTrafficMode(nextTraffic);
    setTrafficMode(clean);
    trafficModeRef.current = clean;
    if (modeRef.current === 'title') {
      if (clean === 'traffic') {
        const demoTrack = getTrackForMode(
          trackIdRef.current,
          'race',
          dragDistanceRef.current,
          countryRoadRef.current
        );
        trafficRef.current = generateTrafficCars(demoTrack, countryRoadRef.current, 10);
      } else {
        trafficRef.current = [];
      }
    }
    if (roomRef.current && roomRef.current.hostId === youIdRef.current) {
      mpClientRef.current?.updateSettings({ trafficMode: clean });
    }
  };

  const handleReturnToTitle = () => {
    if (roomRef.current) {
      mpClientRef.current?.leaveRoom();
      setRoom(null);
    }
    isMpRaceRef.current = false;
    setIsMultiplayerRace(false);
    setupDemoGrid();
    setMode('title');
  };

  const handleTouchControl = (
    key: 'left' | 'right' | 'throttle' | 'drift' | 'nitro',
    active: boolean
  ) => {
    audioRef.current?.unlock();
    touchInputRef.current[key] = active;
  };

  const activeTrack =
    mode === 'title'
      ? getTrackForMode(selectedTrackId, 'race', dragDistance, countryRoad)
      : getTrackForMode(selectedTrackId, playMode, dragDistance, countryRoad);
  const activeCountryMeta = getCountryMeta(countryRoad);
  const activeCar = getBmwCar(selectedCarId);
  const isHost = Boolean(room && youId && room.hostId === youId);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0d1117]">
      {/* Isolated Three.js 3D PBR WebGL Viewport */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full overflow-hidden"
      />

      {/* Lightweight CRT Scanline Overlay */}
      {scanlinesEnabled && <div className="fixed inset-0 z-[5] crt-scanlines" aria-hidden="true" />}

      {/* Title Screen Overlay (Live World Autopilot Behind) */}
      {mode === 'title' && (
        <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10 md:p-14 bg-gradient-to-r from-[#070a0f]/86 via-[#070a0f]/45 to-transparent">
          <div className="flex items-center justify-between gap-4">
            <div
              className="flex items-center gap-2 font-pixel text-[10px] sm:text-[11px] text-[#f4f1ea] hud-text-shadow tabular-nums"
              data-testid="home-online-players"
            >
              <span
                className="inline-block w-2 h-2 rounded-full shrink-0"
                style={{
                  backgroundColor:
                    connStatus === 'connected'
                      ? '#39d98a'
                      : connStatus === 'connecting'
                      ? '#f59e0b'
                      : '#d9252a',
                }}
                aria-hidden="true"
              />
              <span>
                {connStatus === 'connected'
                  ? `${onlinePlayers} Online`
                  : connStatus === 'connecting'
                  ? 'Connecting...'
                  : 'Offline'}
              </span>
              {connStatus === 'connected' && (
                <>
                  <span className="text-[#9eb0c7]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[#cfd8e3]">
                    {activeRooms} {activeRooms === 1 ? 'Room' : 'Rooms'}
                  </span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setScanlinesEnabled((v) => !v)}
              className="font-pixel text-[10px] text-[#cfd8e3] hover:text-[#f4f1ea] cursor-pointer hud-text-shadow whitespace-nowrap"
            >
              CRT: {scanlinesEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="flex flex-col items-start gap-2.5 max-w-lg my-auto">
            <BmwEmblem />

            <div className="flex flex-col gap-1.5 w-full max-w-[320px]">
              {/* Country Road Selector (Live 3D Highway Preview!) */}
              <div className="bg-[#0b1017]/88 border-2 border-[#253042] p-1.5 flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <span className="font-pixel text-[8px] text-[#9eb0c7]">ROAD</span>
                  <span
                    className="font-pixel text-[8px]"
                    style={{ color: activeCountryMeta.accent }}
                    data-testid="active-country-label"
                  >
                    {activeCountryMeta.roadName.toUpperCase()}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {COUNTRY_ROADS.map((c) => {
                    const active = countryRoad === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        data-testid={`country-road-${c.id}`}
                        onClick={() => handleChangeCountry(c.id)}
                        className={`overflow-hidden border cursor-pointer text-center transition-colors ${
                          active
                            ? 'bg-[#192333] text-[#f4f1ea]'
                            : 'bg-[#0f1621] border-[#253042] text-[#8f9fb5] hover:border-[#495a73]'
                        }`}
                        style={{ borderColor: active ? c.accent : undefined }}
                      >
                        <div className="flex h-1.5 w-full">
                          <span className="flex-1" style={{ backgroundColor: c.flagColors[0] }} />
                          <span className="flex-1" style={{ backgroundColor: c.flagColors[1] }} />
                          <span className="flex-1" style={{ backgroundColor: c.flagColors[2] }} />
                        </div>
                        <div className="py-1 font-pixel text-[8px]">{c.label}</div>
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {(['race', 'traffic'] as TrafficMode[]).map((tm) => (
                    <button
                      key={tm}
                      type="button"
                      data-testid={`traffic-mode-${tm}`}
                      onClick={() => handleChangeTrafficMode(tm)}
                      className={`py-1 font-pixel text-[8px] border cursor-pointer ${
                        trafficMode === tm
                          ? tm === 'traffic'
                            ? 'bg-[#332208] border-[#f59e0b] text-[#fde68a]'
                            : 'bg-[#192333] border-[#0093d0] text-[#f4f1ea]'
                          : 'bg-[#0f1621] border-[#253042] text-[#8f9fb5]'
                      }`}
                    >
                      {tm === 'traffic' ? 'TRAFFIC ON' : 'RACE ONLY'}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                data-start="true"
                onClick={() => startSoloRace(false, true, 'race')}
                className="retro-button-primary px-5 py-2 text-sm font-pixel flex items-center justify-between gap-3 cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Play size={16} />
                  Quick Race
                </span>
                <Flag size={15} />
              </button>

              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  data-testid="btn-cops-chase"
                  onClick={() => startSoloRace(false, true, 'cops', playerRole)}
                  className="bg-[#132645] border-2 border-[#3b82f6] hover:bg-[#1a335c] text-[#f4f1ea] px-5 py-2 text-sm font-pixel flex items-center justify-between gap-3 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Shield size={16} className="text-[#60a5fa]" />
                    Cops Chase
                  </span>
                  <span className="text-[10px] text-[#fde68a]">COINS</span>
                </button>
                <div className="grid grid-cols-2 gap-1">
                  {(['racer', 'cop'] as PlayerRole[]).map((roleOpt) => (
                    <button
                      key={roleOpt}
                      type="button"
                      onClick={() => handleChangeRole(roleOpt)}
                      className={`py-1 font-pixel text-[9px] border-2 cursor-pointer ${
                        playerRole === roleOpt
                          ? roleOpt === 'cop'
                            ? 'bg-[#132645] border-[#3b82f6] text-[#93c5fd]'
                            : 'bg-[#36260d] border-[#f59e0b] text-[#fde68a]'
                          : 'bg-[#0c1118]/80 border-[#253042] text-[#9eb0c7]'
                      }`}
                    >
                      {roleOpt === 'cop' ? 'Play as Cop' : 'Play as Racer'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  data-testid="btn-drag-race"
                  onClick={() => startSoloRace(false, true, 'drag')}
                  className="bg-[#3b1c08] border-2 border-[#f97316] hover:bg-[#52260a] text-[#f4f1ea] px-5 py-2 text-sm font-pixel flex items-center justify-between gap-3 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Flame size={16} className="text-[#fb923c]" />
                    Drag Race
                  </span>
                  <span className="text-[10px] text-[#fed7aa] tabular-nums">
                    {dragDistance}M
                  </span>
                </button>
                <div className="bg-[#180d06]/85 border border-[#f97316]/45 px-2.5 py-1.5 flex flex-col gap-1">
                  <div className="grid grid-cols-4 gap-1">
                    {[400, 800, 1200, 1500].map((d) => (
                      <button
                        key={d}
                        type="button"
                        data-testid={`drag-dist-${d}`}
                        onClick={() => handleChangeDragDistance(d)}
                        className={`py-1 font-pixel text-[8px] border cursor-pointer tabular-nums ${
                          dragDistance === d
                            ? 'bg-[#52260a] border-[#f97316] text-[#fed7aa]'
                            : 'bg-[#0c1118]/80 border-[#253042] text-[#9eb0c7]'
                        }`}
                      >
                        {d}M
                      </button>
                    ))}
                  </div>
                  <input
                    type="range"
                    aria-label="Drag race distance in meters"
                    data-testid="drag-dist-slider"
                    min={400}
                    max={1500}
                    step={50}
                    value={dragDistance}
                    onChange={(e) => handleChangeDragDistance(Number(e.target.value))}
                    className="w-full h-1.5 accent-[#f97316] cursor-pointer"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleOpenMultiplayer}
                className="retro-button-blue px-5 py-2 text-sm font-pixel flex items-center justify-between gap-3 cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Users size={16} />
                  Multiplayer
                </span>
                <span className="text-[10px] opacity-85">
                  {activeRooms > 0 ? `${activeRooms} LIVE` : '6P'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setMode('garage')}
                className="retro-button-secondary px-5 py-2 text-sm font-pixel flex items-center justify-between gap-3 cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Wrench size={16} />
                  Garage
                </span>
                <span className="text-[10px] text-[#9eb0c7] truncate max-w-[96px]">
                  {activeCar.shortName}
                </span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="font-pixel text-[10px] sm:text-[11px] text-[#d5dee9] hud-text-shadow">
              WASD / Arrows Drive · Space Drift · Shift Nitro · C Cam · P Pause · M Mute
            </p>
            <p className="font-pixel text-[10px] text-[#9eb0c7] hud-text-shadow hidden sm:block">
              {activeCountryMeta.label} · {activeTrack.name}{trafficMode === 'traffic' ? ' · Traffic' : ''} · {activeCar.name}
            </p>
          </div>
        </div>
      )}

      {/* Garage Panel */}
      {mode === 'garage' && (
        <GaragePanel
          selectedCarId={selectedCarId}
          selectedTrackId={selectedTrackId}
          selectedLaps={selectedLaps}
          selectedCountry={countryRoad}
          trafficMode={trafficMode}
          onSelectCar={handleSelectCar}
          onSelectTrack={setSelectedTrackId}
          onSelectLaps={setSelectedLaps}
          onSelectCountry={handleChangeCountry}
          onSelectTrafficMode={handleChangeTrafficMode}
          onStartRace={() => startSoloRace(false)}
          onBack={() => setMode('title')}
        />
      )}

      {/* Multiplayer Lobby Panel */}
      {mode === 'lobby' && (
        <LobbyPanel
          connectionStatus={connStatus}
          room={room}
          youId={youId}
          driverName={driverName}
          selectedCarId={selectedCarId}
          playMode={playMode}
          dragDistance={dragDistance}
          countryRoad={countryRoad}
          trafficMode={trafficMode}
          playerRole={playerRole}
          publicRooms={publicRooms}
          errorMessage={mpError}
          initialJoinCode={initialRoomParam}
          onChangeName={handleSelectName}
          onSelectCar={handleSelectCar}
          onChangePlayMode={handleChangePlayMode}
          onChangeDragDistance={handleChangeDragDistance}
          onChangeCountry={handleChangeCountry}
          onChangeTrafficMode={handleChangeTrafficMode}
          onChangeRole={handleChangeRole}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onLeaveRoom={handleLeaveRoom}
          onUpdateSettings={(s) => mpClientRef.current?.updateSettings(s)}
          onToggleReady={(ready) => mpClientRef.current?.setReady(ready)}
          onStartRace={() => mpClientRef.current?.startRace()}
          onBack={handleReturnToTitle}
        />
      )}

      {/* Active Playing HUD */}
      {(mode === 'playing' || mode === 'paused') && hud && (
        <RaceHud
          hud={hud}
          track={activeTrack}
          muted={muted}
          cameraMode={cameraMode}
          isMultiplayer={isMultiplayerRace}
          onToggleMute={handleToggleMute}
          onCycleCamera={handleCycleCamera}
          onPause={() => setMode((m) => (m === 'paused' ? 'playing' : 'paused'))}
          onRestart={() => startSoloRace(false)}
          onTouchControl={handleTouchControl}
        />
      )}

      {/* Pause Modal */}
      {mode === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#070a0f]/75">
          <div className="retro-panel w-full max-w-sm p-6 flex flex-col gap-4 text-center">
            <h2 className="text-2xl text-[#f4f1ea]">Race Paused</h2>
            <p className="font-pixel text-[10px] text-[#9eb0c7]">
              {activeTrack.name} · {activeCar.shortName}
            </p>
            <div className="flex flex-col gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setMode('playing')}
                className="retro-button-primary py-3 text-xs font-pixel cursor-pointer"
              >
                Resume
              </button>
              {!isMultiplayerRace && (
                <button
                  type="button"
                  onClick={() => startSoloRace(false)}
                  className="retro-button-secondary py-2.5 text-xs font-pixel cursor-pointer"
                >
                  Restart Race
                </button>
              )}
              <button
                type="button"
                onClick={handleReturnToTitle}
                className="retro-button-secondary py-2.5 text-xs font-pixel cursor-pointer"
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Results / Checkered Flag Modal */}
      {mode === 'gameover' && (
        <ResultsModal
          standings={standings}
          youId={youId}
          trackName={activeTrack.name}
          countryLabel={activeCountryMeta.label}
          trafficMode={trafficMode}
          playMode={playMode}
          dragDistance={dragDistance}
          isMultiplayer={isMultiplayerRace}
          isHost={isHost}
          onRaceAgain={() => {
            if (isMultiplayerRace) {
              mpClientRef.current?.startRace();
            } else {
              startSoloRace(false);
            }
          }}
          onBackToLobby={() => {
            if (isHost) {
              mpClientRef.current?.rematch();
            }
            setMode('lobby');
          }}
          onGarage={() => setMode('garage')}
          onTitle={handleReturnToTitle}
        />
      )}
    </div>
  );
}
