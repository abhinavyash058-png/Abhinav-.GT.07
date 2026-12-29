import {
  CountryRoadId,
  RacerState,
  TrackDefinition,
  TrafficCarState,
  TrafficVehicleKind,
} from './types';

export const TRAFFIC_LANES = [-0.64, -0.22, 0.22, 0.64] as const;
const TRAFFIC_COLLISION_X = 0.27;
const TRAFFIC_COLLISION_Z = 4.7;
const MAX_OFFROAD_X = 2.15;

interface CountryTrafficStyle {
  kind: TrafficVehicleKind;
  color: string;
  accentColor: string;
  speedMin: number;
  speedMax: number;
}

const COUNTRY_TRAFFIC_PALETTES: Record<CountryRoadId, CountryTrafficStyle[]> = {
  india: [
    { kind: 'taxi', color: '#facc15', accentColor: '#171717', speedMin: 34, speedMax: 46 },
    { kind: 'van', color: '#15803d', accentColor: '#facc15', speedMin: 28, speedMax: 38 },
    { kind: 'sedan', color: '#f8fafc', accentColor: '#ff9933', speedMin: 38, speedMax: 52 },
    { kind: 'truck', color: '#0284c7', accentColor: '#f59e0b', speedMin: 26, speedMax: 34 },
  ],
  japan: [
    { kind: 'kei', color: '#f8fafc', accentColor: '#cbd5e1', speedMin: 38, speedMax: 50 },
    { kind: 'taxi', color: '#22c55e', accentColor: '#fde047', speedMin: 40, speedMax: 54 },
    { kind: 'sedan', color: '#94a3b8', accentColor: '#38bdf8', speedMin: 46, speedMax: 60 },
    { kind: 'van', color: '#1e293b', accentColor: '#fb7185', speedMin: 36, speedMax: 48 },
  ],
  usa: [
    { kind: 'taxi', color: '#facc15', accentColor: '#111827', speedMin: 42, speedMax: 56 },
    { kind: 'truck', color: '#b91c1c', accentColor: '#e2e8f0', speedMin: 32, speedMax: 42 },
    { kind: 'sedan', color: '#2563eb', accentColor: '#f8fafc', speedMin: 46, speedMax: 62 },
    { kind: 'van', color: '#cbd5e1', accentColor: '#dc2626', speedMin: 38, speedMax: 50 },
  ],
  china: [
    { kind: 'taxi', color: '#0ea5e9', accentColor: '#facc15', speedMin: 38, speedMax: 52 },
    { kind: 'van', color: '#e2e8f0', accentColor: '#dc2626', speedMin: 34, speedMax: 46 },
    { kind: 'sedan', color: '#1f2937', accentColor: '#f59e0b', speedMin: 42, speedMax: 58 },
    { kind: 'truck', color: '#dc2626', accentColor: '#facc15', speedMin: 28, speedMax: 38 },
  ],
};

export function generateTrafficCars(
  track: TrackDefinition,
  country: CountryRoadId = 'india',
  count?: number
): TrafficCarState[] {
  const isDrag = track.difficulty === 'Drag';
  const targetCount = count ?? (isDrag ? Math.max(8, Math.round((track.dragDistanceM ?? 400) / 85)) : 14);
  const styles = COUNTRY_TRAFFIC_PALETTES[country] ?? COUNTRY_TRAFFIC_PALETTES.india;
  const cars: TrafficCarState[] = [];

  const startOffset = isDrag ? 88 : 74;
  const usableLen = Math.max(240, track.totalLength - startOffset - 50);
  const spacing = usableLen / Math.max(1, targetCount);

  for (let i = 0; i < targetCount; i++) {
    const laneIdx = (i * 3 + (i % 2)) % TRAFFIC_LANES.length;
    const laneX = TRAFFIC_LANES[laneIdx];
    const style = styles[i % styles.length];
    const jitter = ((i * 29) % 17) - 8;
    const z = Math.min(track.totalLength - 35, startOffset + i * spacing + jitter);
    const speedFrac = ((i * 19) % 10) / 9;
    const speed = Number(
      (style.speedMin + (style.speedMax - style.speedMin) * speedFrac).toFixed(1)
    );

    cars.push({
      id: `traffic-${i + 1}`,
      kind: style.kind,
      lane: laneIdx,
      x: laneX,
      z: Math.max(startOffset, z),
      speed,
      color: style.color,
      accentColor: style.accentColor,
      knockdownTimer: 0,
      knockdownDir: 1,
      knockdownY: 0,
      knockdownVy: 0,
      knockdownPitch: 0,
      knockdownRoll: 0,
      knockdownYaw: 0,
      hitCooldown: 0,
    });
  }

  return cars;
}

export function stepTrafficCars(
  traffic: TrafficCarState[],
  track: TrackDefinition,
  dt: number
): void {
  const safeDt = Math.max(0, Math.min(dt, 0.05));
  const wrapLen = track.totalLength;
  const isDrag = track.difficulty === 'Drag';

  for (const car of traffic) {
    car.hitCooldown = Math.max(0, (car.hitCooldown ?? 0) - safeDt);

    if ((car.knockdownTimer ?? 0) > 0) {
      const dir = car.knockdownDir || 1;
      car.knockdownTimer = Math.max(0, (car.knockdownTimer ?? 0) - safeDt);

      const vy = (car.knockdownVy ?? 0) - 29 * safeDt;
      let ny = (car.knockdownY ?? 0) + vy * safeDt;
      let nextVy = vy;
      if (ny <= 0) {
        ny = 0;
        nextVy = Math.abs(vy) > 4.0 ? Math.abs(vy) * 0.42 : 0;
      }
      car.knockdownY = ny;
      car.knockdownVy = nextVy;
      car.knockdownRoll = (car.knockdownRoll ?? 0) + dir * 10.5 * safeDt;
      car.knockdownPitch = (car.knockdownPitch ?? 0) + 5.8 * safeDt;
      car.knockdownYaw = (car.knockdownYaw ?? 0) + dir * 6.2 * safeDt;
      car.x = Math.max(-MAX_OFFROAD_X, Math.min(MAX_OFFROAD_X, car.x + dir * 0.72 * safeDt));
      car.z = (car.z + Math.max(10, car.speed * 0.4) * safeDt) % wrapLen;

      if (car.knockdownTimer <= 0) {
        // Respawn smoothly back inside original lane ahead of the pack
        car.knockdownY = 0;
        car.knockdownVy = 0;
        car.knockdownPitch = 0;
        car.knockdownRoll = 0;
        car.knockdownYaw = 0;
        car.x = TRAFFIC_LANES[car.lane % TRAFFIC_LANES.length];
        car.hitCooldown = 1.0;
      }
      continue;
    }

    car.z += car.speed * safeDt;
    if (car.z >= wrapLen) {
      car.z = isDrag ? wrapLen - 12 : car.z - wrapLen;
    }
  }
}

export interface TrafficCollisionEvent {
  racerId: string;
  trafficId: string;
  intensity: number;
  knockdown: boolean;
  impactDir: number;
}

export function resolveTrafficCollisions(
  racers: RacerState[],
  traffic: TrafficCarState[],
  track: TrackDefinition
): TrafficCollisionEvent[] {
  const events: TrafficCollisionEvent[] = [];
  const halfLen = track.totalLength * 0.5;

  for (const r of racers) {
    if (r.finished || r.crashed || (r.knockdownTimer ?? 0) > 0) continue;

    for (const tc of traffic) {
      if ((tc.knockdownTimer ?? 0) > 0 || (tc.hitCooldown ?? 0) > 0) continue;

      let dz = tc.z - r.z;
      if (dz > halfLen) dz -= track.totalLength;
      if (dz < -halfLen) dz += track.totalLength;
      const dx = tc.x - r.x;

      if (Math.abs(dz) < TRAFFIC_COLLISION_Z && Math.abs(dx) < TRAFFIC_COLLISION_X) {
        const speedDiff = Math.abs(r.speed - tc.speed);
        const intensity = Math.min(1, Math.max(0.35, speedDiff / 45));
        const impactDir = tc.x >= r.x ? 1 : -1;

        // Launch civilian traffic car into a dramatic barrel roll when hit hard or with nitro
        const launchTraffic = r.isBoosting || speedDiff >= 18 || r.speed > 62;
        if (launchTraffic) {
          tc.knockdownTimer = 1.7;
          tc.knockdownDir = impactDir;
          tc.knockdownY = 0.28;
          tc.knockdownVy = 13.8;
          tc.knockdownPitch = 0;
          tc.knockdownRoll = 0;
          tc.knockdownYaw = 0;
          tc.hitCooldown = 1.2;

          // Gentle recoil without frustratingly stopping the player dead
          r.speed = Math.max(24, r.speed * (r.isBoosting ? 0.94 : 0.84));
          r.bumpTimer = Math.max(r.bumpTimer, 0.85);
          r.score = (r.score ?? 0) + 250;
          if (!r.isAi) {
            r.nitro = Math.min(100, r.nitro + 12);
          }
        } else {
          // Light scrape separation
          const pushDir = dx === 0 ? 1 : Math.sign(dx);
          const overlap = (TRAFFIC_COLLISION_X - Math.abs(dx)) * 0.55;
          r.x = Math.max(-MAX_OFFROAD_X, Math.min(MAX_OFFROAD_X, r.x - pushDir * overlap));
          r.speed = Math.max(18, r.speed * 0.9);
          r.bumpTimer = Math.max(r.bumpTimer, 0.45);
          tc.hitCooldown = 0.5;
        }

        events.push({
          racerId: r.id,
          trafficId: tc.id,
          intensity,
          knockdown: launchTraffic,
          impactDir,
        });
      }
    }
  }

  return events;
}
