export type CarBrand = 'bmw' | 'ferrari' | 'lamborghini';

export type BmwModelId =
  | 'e30-m3'
  | 'e36-m3'
  | 'e46-gtr'
  | 'm1-e26'
  | 'e39-m5'
  | 'e92-gts'
  | 'e31-850'
  | 'f80-m3'
  | 'g82-csl'
  | 'ferrari-f40'
  | 'ferrari-testarossa'
  | 'ferrari-enzo'
  | 'ferrari-458'
  | 'ferrari-laferrari'
  | 'ferrari-488-pista'
  | 'ferrari-sf90'
  | 'lambo-countach'
  | 'lambo-diablo'
  | 'lambo-murcielago'
  | 'lambo-aventador'
  | 'lambo-huracan'
  | 'lambo-centenario'
  | 'lambo-revuelto';

export type TrackId = 'black-forest' | 'autobahn' | 'nurburg';

export type GameMode = 'title' | 'garage' | 'lobby' | 'playing' | 'paused' | 'gameover';

export type PlayMode = 'race' | 'cops' | 'drag';

export type CountryRoadId = 'india' | 'japan' | 'usa' | 'china';

export type TrafficMode = 'race' | 'traffic';

export const COUNTRY_ROADS: ReadonlyArray<{
  id: CountryRoadId;
  label: string;
  shortLabel: string;
  roadName: string;
  flagColors: [string, string, string];
  accent: string;
}> = [
  {
    id: 'india',
    label: 'INDIA',
    shortLabel: 'IND',
    roadName: 'NH-48 Golden Express',
    flagColors: ['#ff9933', '#f8fafc', '#138808'],
    accent: '#ff9933',
  },
  {
    id: 'japan',
    label: 'JAPAN',
    shortLabel: 'JPN',
    roadName: 'Shuto Expressway',
    flagColors: ['#f8fafc', '#dc2626', '#f8fafc'],
    accent: '#fb7185',
  },
  {
    id: 'usa',
    label: 'USA',
    shortLabel: 'USA',
    roadName: 'Route 66 Canyon',
    flagColors: ['#1d4ed8', '#f8fafc', '#dc2626'],
    accent: '#60a5fa',
  },
  {
    id: 'china',
    label: 'CHINA',
    shortLabel: 'CHN',
    roadName: 'Dragon Ring Highway',
    flagColors: ['#dc2626', '#facc15', '#dc2626'],
    accent: '#f59e0b',
  },
];

export type PlayerRole = 'racer' | 'cop';

export type RoomPhase = 'lobby' | 'countdown' | 'racing' | 'finished';

export type CameraMode = 'chase' | 'far' | 'hood' | 'bumper' | 'overhead' | 'side';

export const CAMERA_MODES: ReadonlyArray<{ id: CameraMode; label: string }> = [
  { id: 'chase', label: 'CHASE' },
  { id: 'far', label: 'WIDE' },
  { id: 'hood', label: 'HOOD' },
  { id: 'bumper', label: 'BUMPER' },
  { id: 'overhead', label: 'TOP' },
  { id: 'side', label: 'SIDE' },
];

export interface BmwCarSpec {
  id: BmwModelId;
  brand?: CarBrand;
  bodyStyle?: 'coupe' | 'sedan' | 'supercar' | 'hypercar';
  price?: number;
  rank?: number;
  name: string;
  shortName: string;
  year: number;
  chassis: string;
  engine: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  stripeStyle:
    | 'm-classic'
    | 'm-clean'
    | 'gtr-side'
    | 'm1-wedge'
    | 'm5-exec'
    | 'gts-roof'
    | 'e31-gt'
    | 'f80-cs'
    | 'csl-red'
    | 'italian-stripe'
    | 'aero-trim'
    | 'carbon-blade'
    | 'clean-exotic';
  wingStyle: 'tall-box' | 'lip-sport' | 'gt-carbon' | 'louver' | 'subtle' | 'gts-wing' | 'ducktail';
  exhaustCount: 2 | 4;
  // Normalized gameplay tuning (used by physics.ts)
  maxSpeed: number; // world units / sec (roughly mapped to ~km/h)
  accel: number;
  handling: number;
  grip: number;
  nitroPower: number;
  // Display ratings (1-10)
  stats: {
    speed: number;
    accel: number;
    handling: number;
    drift: number;
  };
}

export interface ControlInput {
  throttle: boolean;
  brake: boolean;
  steer: number; // -1 left .. 0 .. 1 right
  drift: boolean;
  nitro: boolean;
}

export interface RacerState {
  id: string;
  name: string;
  carId: BmwModelId;
  isAi: boolean;
  isHost?: boolean;
  ready?: boolean;
  // Position on track
  x: number; // lateral offset (-2.2 .. +2.2; road edges are -1..+1)
  z: number; // distance along current lap (0 .. trackLength)
  speed: number; // world units / sec
  lap: number; // 1-indexed current lap
  totalProgress: number; // monotonic progress across laps for sorting
  steerVisual: number; // smoothed -1 .. 1 for sprite turning frame
  driftFactor: number; // -1 .. 1 drift tail slip
  isDrifting: boolean;
  driftChargeAccum: number; // visual bonus meter during continuous drift
  nitro: number; // 0 .. 100
  isBoosting: boolean;
  isOffRoad: boolean;
  isBraking: boolean;
  bumpTimer: number; // collision shake/flash timer
  hitCooldown: number;
  lastLapStartMs: number;
  bestLapMs: number | null;
  finished: boolean;
  finishTimeMs: number | null;
  crashed?: boolean;
  crashReason?: 'off-road' | 'crowd' | null;
  crowdContactTimer?: number;
  isCop?: boolean;
  score?: number;
  busts?: number;
  knockdownTimer?: number;
  knockdownDir?: number;
  knockdownY?: number;
  knockdownVy?: number;
  knockdownPitch?: number;
  knockdownRoll?: number;
  knockdownYaw?: number;
  aiTargetLane?: number;
  aiLaneTimer?: number;
  aiSkill?: number;
  lastInputSeq?: number;
}

export type PropType =
  | 'pine'
  | 'palm'
  | 'tree-sakura'
  | 'cactus'
  | 'lantern-arch'
  | 'lamp'
  | 'billboard-bavaria'
  | 'billboard-mpower'
  | 'billboard-turbo'
  | 'marker-100'
  | 'marker-50'
  | 'tire-stack'
  | 'grandstand'
  | 'sign-arrow-l'
  | 'sign-arrow-r'
  | 'gantry-highway';

export interface RoadProp {
  type: PropType;
  offset: number; // lateral offset from center (negative left, positive right)
}

export interface TrackSegment {
  index: number;
  p1: { z: number; y: number };
  p2: { z: number; y: number };
  curve: number; // horizontal curvature scalar
  isStartFinish: boolean;
  props: RoadProp[];
  colorScheme: 'light' | 'dark';
}

export interface TrackPalette {
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  sunColor: string;
  sunGlow: string;
  mountainFar: string;
  mountainNear: string;
  fog: string;
  roadLight: string;
  roadDark: string;
  grassLight: string;
  grassDark: string;
  rumbleLight: string;
  rumbleDark: string;
  laneLight: string;
  laneDark: string;
  ambientGlow: boolean;
}

export interface TrackDefinition {
  id: TrackId;
  name: string;
  subtitle: string;
  difficulty: 'Classic' | 'Fast' | 'Technical' | 'Drag';
  defaultLaps: number;
  segmentLength: number;
  roadWidth: number;
  totalLength: number;
  palette: TrackPalette;
  segments: TrackSegment[];
  minimapPoints: Array<{ x: number; y: number }>;
  dragDistanceM?: number;
  country?: CountryRoadId;
}

export type TrafficVehicleKind = 'sedan' | 'taxi' | 'van' | 'truck' | 'kei';

export interface TrafficCarState {
  id: string;
  kind: TrafficVehicleKind;
  lane: number;
  x: number;
  z: number;
  speed: number;
  color: string;
  accentColor: string;
  knockdownTimer?: number;
  knockdownDir?: number;
  knockdownY?: number;
  knockdownVy?: number;
  knockdownPitch?: number;
  knockdownRoll?: number;
  knockdownYaw?: number;
  hitCooldown?: number;
}

export interface CoinItem {
  id: number;
  x: number;
  z: number;
  active: boolean;
  respawnTimer: number;
}

export interface StandingEntry {
  id: string;
  name: string;
  carId: BmwModelId;
  isAi: boolean;
  position: number;
  lap: number;
  totalProgress: number;
  finished: boolean;
  finishTimeMs: number | null;
  bestLapMs: number | null;
  gapMs: number;
  crashed?: boolean;
  crashReason?: 'off-road' | 'crowd' | null;
  isCop?: boolean;
  score?: number;
  busts?: number;
}

export interface LobbyPlayerInfo {
  id: string;
  name: string;
  carId: BmwModelId;
  isHost: boolean;
  ready: boolean;
  role: PlayerRole;
}

export interface PublicRoomInfo {
  code: string;
  hostName: string;
  trackId: TrackId;
  laps: number;
  playMode: PlayMode;
  dragDistance?: number;
  country?: CountryRoadId;
  trafficMode?: TrafficMode;
  playerCount: number;
  maxPlayers: number;
  phase: RoomPhase;
}

export interface RoomSnapshot {
  code: string;
  phase: RoomPhase;
  trackId: TrackId;
  laps: number;
  playMode: PlayMode;
  dragDistance?: number;
  country?: CountryRoadId;
  trafficMode?: TrafficMode;
  fillWithAi: boolean;
  hostId: string;
  players: LobbyPlayerInfo[];
  countdownSec: number;
  raceTimeMs: number;
}

export interface RacerSyncPayload {
  id: string;
  name: string;
  carId: BmwModelId;
  isAi: boolean;
  x: number;
  z: number;
  speed: number;
  lap: number;
  totalProgress: number;
  steerVisual: number;
  driftFactor: number;
  isDrifting: boolean;
  nitro: number;
  isBoosting: boolean;
  isBraking: boolean;
  isOffRoad: boolean;
  bumpTimer: number;
  finished: boolean;
  finishTimeMs: number | null;
  bestLapMs: number | null;
  crashed?: boolean;
  crashReason?: 'off-road' | 'crowd' | null;
  crowdContactTimer?: number;
  isCop?: boolean;
  score?: number;
  busts?: number;
  knockdownTimer?: number;
  knockdownDir?: number;
  knockdownY?: number;
  knockdownPitch?: number;
  knockdownRoll?: number;
  knockdownYaw?: number;
  lastInputSeq?: number;
}

export type ClientMessage =
  | {
      type: 'room:create';
      name: string;
      carId: BmwModelId;
      trackId?: TrackId;
      laps?: number;
      playMode?: PlayMode;
      dragDistance?: number;
      country?: CountryRoadId;
      trafficMode?: TrafficMode;
      role?: PlayerRole;
    }
  | { type: 'room:join'; code: string; name: string; carId: BmwModelId; role?: PlayerRole }
  | { type: 'room:leave' }
  | { type: 'room:update_profile'; name?: string; carId?: BmwModelId; role?: PlayerRole }
  | {
      type: 'room:update_settings';
      trackId?: TrackId;
      laps?: number;
      fillWithAi?: boolean;
      playMode?: PlayMode;
      dragDistance?: number;
      country?: CountryRoadId;
      trafficMode?: TrafficMode;
    }
  | { type: 'room:set_ready'; ready: boolean }
  | { type: 'room:start' }
  | { type: 'room:rematch' }
  | { type: 'input:send'; seq: number; input: ControlInput };

export type ServerMessage =
  | { type: 'welcome'; clientId: string }
  | { type: 'error'; message: string }
  | { type: 'room:joined'; room: RoomSnapshot; youId: string }
  | { type: 'room:updated'; room: RoomSnapshot }
  | {
      type: 'race:start';
      room: RoomSnapshot;
      racers: RacerSyncPayload[];
      coins: CoinItem[];
      traffic?: TrafficCarState[];
      serverTime: number;
    }
  | {
      type: 'state:sync';
      phase: RoomPhase;
      countdownSec: number;
      raceTimeMs: number;
      racers: RacerSyncPayload[];
      coins?: CoinItem[];
      traffic?: TrafficCarState[];
      serverTime: number;
    }
  | { type: 'race:finished'; room: RoomSnapshot; standings: StandingEntry[] }
  | { type: 'presence:update'; onlinePlayers: number; activeRooms: number }
  | { type: 'rooms:list'; rooms: PublicRoomInfo[] };
