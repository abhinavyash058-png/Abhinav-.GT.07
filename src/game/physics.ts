import { AI_DRIVER_NAMES, ALL_CARS, getBmwCar } from './cars';
import { findSegmentAtZ } from './tracks';
import {
  BmwModelId,
  CoinItem,
  ControlInput,
  PlayerRole,
  PlayMode,
  RacerState,
  StandingEntry,
  TrackDefinition,
} from './types';

export const MAX_OFFROAD_X = 1.44; // barrier sits at ~1.47 so cars scrape the wall instead of clipping into spectators
export const AUDIENCE_TOUCH_X = 1.32; // touching the audience barrier starts the 2s Game Over countdown
export const CROWD_GAMEOVER_SECONDS = 2.0;
export const ROAD_EDGE_X = 1.0; // rumble curb warning zone
export const OFF_ROAD_OUT_X = 1.22; // grass slowdown zone
export const CAR_COLLISION_X = 0.28; // matches 2.3m BMW width cleanly on wide 18.8m track (~2.63m spacing)
export const CAR_COLLISION_Z = 4.9;  // matches 4.65m BMW length cleanly so bumpers never clip trunks
export const NITRO_DRAIN_PER_SEC = 34;
export const NITRO_MIN_TO_ACTIVATE = 14;
export const DRIFT_CHARGE_PER_SEC = 26;
export const PASSIVE_NITRO_PER_SEC = 2.5;

export function createEmptyInput(): ControlInput {
  return {
    throttle: false,
    brake: false,
    steer: 0,
    drift: false,
    nitro: false,
  };
}

export function sanitizeInput(raw: Partial<ControlInput> | undefined): ControlInput {
  const steer = Number(raw?.steer ?? 0);
  return {
    throttle: Boolean(raw?.throttle),
    brake: Boolean(raw?.brake),
    steer: Number.isFinite(steer) ? Math.max(-1, Math.min(1, steer)) : 0,
    drift: Boolean(raw?.drift),
    nitro: Boolean(raw?.nitro),
  };
}

export function createGridRacers(
  humanPlayers: Array<{
    id: string;
    name: string;
    carId: BmwModelId;
    isHost?: boolean;
    role?: PlayerRole;
  }>,
  track: TrackDefinition,
  fillWithAi: boolean,
  totalGridSize = 6,
  playMode: PlayMode = 'race'
): RacerState[] {
  const racers: RacerState[] = [];
  const usedNames = new Set(humanPlayers.map((p) => p.name));

  // Place human players at the front rows staggered cleanly
  const combined: Array<{
    id: string;
    name: string;
    carId: BmwModelId;
    isAi: boolean;
    isHost?: boolean;
    isCop?: boolean;
    aiSkill?: number;
  }> = humanPlayers.map((p) => ({
    id: p.id,
    name: p.name,
    carId: p.carId,
    isAi: false,
    isHost: p.isHost,
    isCop: playMode === 'cops' && p.role === 'cop',
  }));

  const humanHasCop = combined.some((p) => p.isCop);

  if (fillWithAi) {
    let aiIdx = 0;
    let copsSpawned = humanHasCop ? 1 : 0;
    while (combined.length < totalGridSize) {
      const shouldBeCop = playMode === 'cops' && !humanHasCop && copsSpawned < 2;
      const candidateName = shouldBeCop
        ? `POLIZEI ${copsSpawned + 1}`
        : AI_DRIVER_NAMES[aiIdx % AI_DRIVER_NAMES.length];
      if (shouldBeCop) copsSpawned++;
      const name = usedNames.has(candidateName) ? `M-PILOT ${aiIdx + 1}` : candidateName;
      usedNames.add(name);
      const exoticPool = ALL_CARS.filter((c) => c.brand !== 'bmw');
      const car = shouldBeCop
        ? ALL_CARS[4] // E39 M5 Autobahn interceptor
        : aiIdx % 2 === 0
        ? exoticPool[aiIdx % exoticPool.length]
        : ALL_CARS[(aiIdx + 2) % ALL_CARS.length];
      // Distinct staggered AI pace so the pack creates thrilling overtakes
      const skill = shouldBeCop ? 0.98 : 0.85 + (aiIdx % 4) * 0.048;
      combined.push({
        id: `ai-${aiIdx + 1}`,
        name,
        carId: car.id,
        isAi: true,
        isCop: shouldBeCop,
        aiSkill: skill,
      });
      aiIdx++;
    }
  }

  // Assign starting positions: side-by-side line for Drag Race, staggered 2-lane pack otherwise
  const gridCount = combined.length;
  for (let i = 0; i < gridCount; i++) {
    const slot = combined[i];
    let col = i % 2 === 0 ? -0.46 : 0.46;
    const row = Math.floor(i / 2);
    let startZ = (gridCount - i) * 7.5 + 14;
    if (playMode === 'drag') {
      startZ = 14;
      if (gridCount === 1) {
        col = 0;
      } else if (gridCount === 2) {
        col = i === 0 ? -0.42 : 0.42;
      } else {
        const span = 1.48;
        col = -span * 0.5 + (span / (gridCount - 1)) * i;
      }
    } else if (gridCount > 1 && humanPlayers.length === 1 && !slot.isAi) {
      startZ = 14;
    } else {
      startZ = 14 + Math.max(0, 3 - row) * 10;
      if (i % 2 === 1) startZ -= 4;
    }

    racers.push({
      id: slot.id,
      name: slot.name,
      carId: slot.carId,
      isAi: slot.isAi,
      isHost: slot.isHost,
      isCop: Boolean(slot.isCop),
      score: 0,
      busts: 0,
      ready: true,
      x: col,
      z: startZ % track.totalLength,
      speed: 0,
      lap: 1,
      totalProgress: playMode === 'drag' ? 0 : startZ,
      steerVisual: 0,
      driftFactor: 0,
      isDrifting: false,
      driftChargeAccum: 0,
      nitro: playMode === 'drag' ? 100 : 55,
      isBoosting: false,
      isOffRoad: false,
      isBraking: false,
      bumpTimer: 0,
      hitCooldown: 0,
      lastLapStartMs: 0,
      bestLapMs: null,
      finished: false,
      finishTimeMs: null,
      crashed: false,
      crashReason: null,
      crowdContactTimer: 0,
      aiTargetLane: col,
      aiLaneTimer: 1.5 + i * 0.4,
      aiSkill: slot.aiSkill ?? 0.92,
      lastInputSeq: 0,
    });
  }

  return racers;
}

export function generateTrackCoins(track: TrackDefinition): CoinItem[] {
  const coins: CoinItem[] = [];
  const spacing = 48;
  let id = 1;
  for (let z = 65; z < track.totalLength - 40; z += spacing) {
    // Alternate neatly between left lane (-0.46) and right lane (+0.46) in short arcade ribbons
    const cluster = Math.floor(z / (spacing * 3)) % 2;
    const x = cluster === 0 ? -0.46 : 0.46;
    coins.push({
      id: id++,
      x,
      z,
      active: true,
      respawnTimer: 0,
    });
  }
  return coins;
}

export function checkCoinPickups(
  racers: RacerState[],
  coins: CoinItem[],
  track: TrackDefinition,
  dt: number
): Array<{ racerId: string; coinId: number }> {
  const pickups: Array<{ racerId: string; coinId: number }> = [];
  const halfLen = track.totalLength * 0.5;

  for (const coin of coins) {
    if (!coin.active) {
      coin.respawnTimer -= dt;
      if (coin.respawnTimer <= 0) {
        coin.active = true;
        coin.respawnTimer = 0;
      }
      continue;
    }
    for (const r of racers) {
      if (r.finished || r.crashed) continue;
      let dz = coin.z - r.z;
      if (dz > halfLen) dz -= track.totalLength;
      if (dz < -halfLen) dz += track.totalLength;
      if (Math.abs(dz) < 3.8 && Math.abs(coin.x - r.x) < 0.28) {
        coin.active = false;
        coin.respawnTimer = 8;
        r.score = (r.score ?? 0) + 100;
        r.nitro = Math.min(100, r.nitro + 8);
        pickups.push({ racerId: r.id, coinId: coin.id });
        break;
      }
    }
  }

  return pickups;
}

export function stepRacerPhysics(
  racer: RacerState,
  input: ControlInput,
  track: TrackDefinition,
  dt: number,
  raceTimeMs: number,
  totalLaps: number,
  allowMovement: boolean,
  finishDistance?: number
): { crossedLap: boolean; justFinished: boolean; offRoadImpact: boolean; crashedOffRoad: boolean } {
  const safeDt = Math.max(0, Math.min(dt, 0.05));
  const car = getBmwCar(racer.carId);

  racer.bumpTimer = Math.max(0, racer.bumpTimer - safeDt * 3.5);
  racer.hitCooldown = Math.max(0, racer.hitCooldown - safeDt);

  if (!allowMovement) {
    // Allow subtle engine revving/wheel turn visual during countdown
    racer.steerVisual += (input.steer - racer.steerVisual) * Math.min(1, safeDt * 10);
    racer.isBraking = input.brake;
    racer.isBoosting = false;
    racer.isDrifting = false;
    return { crossedLap: false, justFinished: false, offRoadImpact: false, crashedOffRoad: false };
  }

  if (racer.crashed) {
    racer.speed = Math.max(0, racer.speed - 140 * safeDt);
    racer.isBraking = true;
    racer.isBoosting = false;
    racer.isDrifting = false;
    racer.isOffRoad = true;
    return { crossedLap: false, justFinished: false, offRoadImpact: false, crashedOffRoad: false };
  }

  // Dramatic Asphalt-style airborne barrel-roll knockdown state
  if ((racer.knockdownTimer ?? 0) > 0) {
    const dir = racer.knockdownDir || 1;
    racer.knockdownTimer = Math.max(0, (racer.knockdownTimer ?? 0) - safeDt);
    racer.isBoosting = false;
    racer.isDrifting = false;
    racer.isBraking = true;

    // Launch upward, fall under gravity, and bounce once off the tarmac
    const vy = (racer.knockdownVy ?? 0) - 29 * safeDt;
    let ny = (racer.knockdownY ?? 0) + vy * safeDt;
    let nextVy = vy;
    if (ny <= 0) {
      ny = 0;
      if (Math.abs(vy) > 4.2) {
        nextVy = Math.abs(vy) * 0.42;
      } else {
        nextVy = 0;
      }
    }
    racer.knockdownY = ny;
    racer.knockdownVy = nextVy;
    racer.knockdownRoll = (racer.knockdownRoll ?? 0) + dir * 10.2 * safeDt;
    racer.knockdownPitch = (racer.knockdownPitch ?? 0) + 5.6 * safeDt;
    racer.knockdownYaw = (racer.knockdownYaw ?? 0) + dir * 6.4 * safeDt;

    // Drift sideways dramatically off the impact line and decelerate
    racer.x = Math.max(
      -MAX_OFFROAD_X * 0.92,
      Math.min(MAX_OFFROAD_X * 0.92, racer.x + dir * 0.62 * safeDt)
    );
    racer.speed = Math.max(12, racer.speed - 42 * safeDt);
    const kdz = racer.speed * safeDt;
    racer.z = (racer.z + kdz) % track.totalLength;
    racer.totalProgress += kdz;

    // Respawn upright smoothly once knockdown finishes
    if (racer.knockdownTimer <= 0) {
      racer.knockdownY = 0;
      racer.knockdownVy = 0;
      racer.knockdownRoll = 0;
      racer.knockdownPitch = 0;
      racer.knockdownYaw = 0;
      racer.hitCooldown = 1.25;
      racer.x = Math.max(-0.82, Math.min(0.82, racer.x));
    }
    return { crossedLap: false, justFinished: false, offRoadImpact: false, crashedOffRoad: false };
  }

  const effectiveInput: ControlInput = racer.finished
    ? { throttle: false, brake: true, steer: 0, drift: false, nitro: false }
    : input;

  const prevZ = racer.z;
  const seg = findSegmentAtZ(track, racer.z);

  const wasOffRoad = racer.isOffRoad;
  racer.isOffRoad = Math.abs(racer.x) > ROAD_EDGE_X;

  // Nitro boost logic
  const wantsNitro = effectiveInput.nitro && effectiveInput.throttle && !racer.finished;
  const canContinueNitro = racer.isBoosting ? racer.nitro > 1 : racer.nitro >= NITRO_MIN_TO_ACTIVATE;
  racer.isBoosting = wantsNitro && canContinueNitro;

  if (racer.isBoosting) {
    racer.nitro = Math.max(0, racer.nitro - NITRO_DRAIN_PER_SEC * safeDt);
  } else if (!racer.finished) {
    racer.nitro = Math.min(100, racer.nitro + PASSIVE_NITRO_PER_SEC * safeDt);
  }

  // Max speed & acceleration
  const speedCap =
    car.maxSpeed *
    (racer.isBoosting ? car.nitroPower : 1.0) *
    (racer.isOffRoad ? 0.95 : 1.0);

  if (effectiveInput.throttle) {
    const accelFactor = racer.isBoosting ? 1.55 : 1.0;
    const hillEffect = -(seg.p2.y - seg.p1.y) * 18;
    const powerCurve = Math.max(0.28, 1 - (racer.speed / Math.max(1, speedCap)) * 0.62);
    racer.speed += (car.accel * accelFactor * powerCurve + hillEffect * 0.35) * safeDt;
  } else if (effectiveInput.brake) {
    racer.speed -= car.accel * 1.45 * safeDt;
  } else {
    // Natural coasting drag
    racer.speed -= (18 + racer.speed * 0.32) * safeDt;
  }

  if (racer.isOffRoad && racer.speed > speedCap) {
    racer.speed -= 28 * safeDt;
  }

  racer.speed = Math.max(0, Math.min(speedCap * 1.08, racer.speed));
  racer.isBraking = effectiveInput.brake && racer.speed > 4;

  // Drift mechanic: hold drift while steering at decent speed
  const speedRatio = racer.speed / Math.max(1, car.maxSpeed);
  const canDrift =
    effectiveInput.drift &&
    Math.abs(effectiveInput.steer) > 0.15 &&
    racer.speed > 34 &&
    !racer.isOffRoad &&
    !racer.finished;

  racer.isDrifting = canDrift;
  const targetDrift = canDrift ? effectiveInput.steer : 0;
  racer.driftFactor += (targetDrift - racer.driftFactor) * Math.min(1, safeDt * 7.5);

  if (canDrift) {
    racer.nitro = Math.min(100, racer.nitro + DRIFT_CHARGE_PER_SEC * safeDt);
    racer.driftChargeAccum += safeDt * 120 * speedRatio;
    // Slight drift corner scrub
    racer.speed = Math.max(24, racer.speed - 6.5 * safeDt);
  } else {
    racer.driftChargeAccum = 0;
  }

  // Lateral steering + centrifugal road curve drift force (scaled for wider 2-lane highway)
  const steerAgility =
    car.handling *
    0.84 *
    (canDrift ? 1.32 : 1.0) *
    (0.32 + Math.min(1, speedRatio) * 0.78);
  racer.x += effectiveInput.steer * steerAgility * safeDt;

  // Centrifugal force pushes cars outward in curves
  const curvePull = seg.curve * speedRatio * speedRatio * (0.48 / car.grip) * (canDrift ? 0.68 : 1.0);
  racer.x -= curvePull * safeDt;

  // Keep AI drivers safely within the asphalt curb; human drivers can recover from grass
  if (racer.isAi) {
    racer.x = Math.max(-0.92, Math.min(0.92, racer.x));
  } else {
    racer.x = Math.max(-MAX_OFFROAD_X, Math.min(MAX_OFFROAD_X, racer.x));
  }

  // Smooth steering visual for sprite animation
  racer.steerVisual += (effectiveInput.steer - racer.steerVisual) * Math.min(1, safeDt * 12);

  // Touching the audience safety barrier for 2 continuous seconds triggers Game Over
  let crashedOffRoad = false;
  if (!racer.isAi && !racer.finished && !racer.crashed) {
    if (Math.abs(racer.x) >= AUDIENCE_TOUCH_X) {
      const nextTimer = (racer.crowdContactTimer ?? 0) + safeDt;
      racer.crowdContactTimer = Math.min(CROWD_GAMEOVER_SECONDS, nextTimer);
      if (racer.crowdContactTimer >= CROWD_GAMEOVER_SECONDS) {
        racer.crashed = true;
        racer.crashReason = 'crowd';
        crashedOffRoad = true;
      }
    } else {
      racer.crowdContactTimer = 0;
    }
  } else {
    racer.crowdContactTimer = 0;
  }

  // Advance along track z
  const dz = racer.speed * safeDt;
  racer.z += dz;
  racer.totalProgress += dz;

  let crossedLap = false;
  let justFinished = false;

  if (finishDistance !== undefined && finishDistance > 0) {
    if (!racer.finished && !racer.crashed && racer.totalProgress >= finishDistance) {
      racer.finished = true;
      racer.finishTimeMs = Math.round(raceTimeMs);
      racer.bestLapMs = Math.round(raceTimeMs);
      crossedLap = true;
      justFinished = true;
    }
  } else if (racer.z >= track.totalLength) {
    racer.z -= track.totalLength;
    // Guard against bogus double-cross right after spawn
    if (prevZ > track.totalLength * 0.5 && !racer.finished && !racer.crashed) {
      const lapDuration = Math.max(0, raceTimeMs - racer.lastLapStartMs);
      if (lapDuration > 4000) {
        if (racer.bestLapMs === null || lapDuration < racer.bestLapMs) {
          racer.bestLapMs = Math.round(lapDuration);
        }
      }
      racer.lastLapStartMs = raceTimeMs;
      crossedLap = true;

      if (racer.lap >= totalLaps) {
        racer.finished = true;
        racer.finishTimeMs = Math.round(raceTimeMs);
        justFinished = true;
      } else {
        racer.lap += 1;
      }
    }
  }

  return {
    crossedLap,
    justFinished,
    offRoadImpact: !wasOffRoad && racer.isOffRoad && racer.speed > 35,
    crashedOffRoad,
  };
}

export function computeAiInput(
  racer: RacerState,
  allRacers: RacerState[],
  track: TrackDefinition,
  dt: number
): ControlInput {
  if (racer.finished) {
    return { throttle: false, brake: true, steer: 0, drift: false, nitro: false };
  }

  // Dedicated straight-line Drag Race AI: hold your lane, full throttle, fire nitro cleanly!
  if (track.difficulty === 'Drag') {
    const laneDiff = (racer.aiTargetLane ?? 0.42) - racer.x;
    return {
      throttle: true,
      brake: false,
      steer: Math.max(-0.5, Math.min(0.5, laneDiff * 2.2)),
      drift: false,
      nitro: racer.nitro > 18 && racer.speed > 18,
    };
  }

  const seg = findSegmentAtZ(track, racer.z);
  const aheadSeg = findSegmentAtZ(track, racer.z + 40);

  racer.aiLaneTimer = (racer.aiLaneTimer ?? 1) - dt;
  if (racer.aiLaneTimer <= 0) {
    racer.aiLaneTimer = 1.6 + Math.abs(Math.sin(racer.z * 0.03 + racer.x * 5)) * 2.4;
    // Pick left or right lane of the 2-lane road cleanly
    if (Math.abs(aheadSeg.curve) > 1.8) {
      racer.aiTargetLane = aheadSeg.curve > 0 ? 0.46 : -0.46;
    } else {
      racer.aiTargetLane =
        Math.sin(racer.totalProgress * 0.015 + (racer.aiSkill ?? 0.9) * 12) >= 0 ? 0.46 : -0.46;
    }
  }

  let targetX = racer.aiTargetLane ?? 0.46;

  // AI Polisi interceptors actively chase the closest non-cop racer
  if (racer.isCop) {
    let bestTarget: RacerState | null = null;
    let bestDist = Infinity;
    for (const other of allRacers) {
      if (other.id === racer.id || other.isCop || other.finished) continue;
      const dist = Math.abs(other.z - racer.z);
      if (dist < 110 && dist < bestDist) {
        bestDist = dist;
        bestTarget = other;
      }
    }
    if (bestTarget) {
      targetX = bestTarget.x;
    }
  } else {
    // Overtake cleanly into the opposite lane when approaching a car ahead
    for (const other of allRacers) {
      if (other.id === racer.id) continue;
      let dz = other.z - racer.z;
      if (dz < -track.totalLength * 0.5) dz += track.totalLength;
      if (dz > 0 && dz < 26 && Math.abs(other.x - racer.x) < 0.45) {
        targetX = other.x > 0 ? -0.46 : 0.46;
        break;
      }
    }
  }

  targetX = Math.max(-0.68, Math.min(0.68, targetX));
  const diff = targetX - racer.x;
  const curveComp = seg.curve * 0.085;
  const steer = Math.max(-1, Math.min(1, diff * 2.6 + curveComp));

  const skill = racer.aiSkill ?? 0.9;
  const car = getBmwCar(racer.carId);
  const targetSpeed = car.maxSpeed * skill * (Math.abs(aheadSeg.curve) > 3.6 ? 0.88 : 1.0);
  const throttle = racer.speed < targetSpeed;
  const shouldNitro =
    Math.abs(seg.curve) < 1.2 &&
    Math.abs(aheadSeg.curve) < 1.2 &&
    racer.nitro > 68 &&
    racer.speed > car.maxSpeed * 0.65;

  return {
    throttle,
    brake: false,
    steer,
    drift: Math.abs(aheadSeg.curve) > 3.5 && Math.abs(steer) > 0.55,
    nitro: shouldNitro,
  };
}

export interface CollisionEvent {
  a: string;
  b: string;
  intensity: number;
  bustById?: string;
  takedownById?: string;
  victimId?: string;
  impactDir?: number;
}

export function resolveCarCollisions(
  racers: RacerState[],
  track: TrackDefinition
): CollisionEvent[] {
  const hits: CollisionEvent[] = [];
  const halfLen = track.totalLength * 0.5;

  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i];
      const b = racers[j];

      // Skip cars currently tumbling through the air so they fly cleanly past
      if ((a.knockdownTimer ?? 0) > 0 || (b.knockdownTimer ?? 0) > 0) continue;

      let dz = b.z - a.z;
      if (dz > halfLen) dz -= track.totalLength;
      if (dz < -halfLen) dz += track.totalLength;

      const dx = b.x - a.x;
      if (Math.abs(dz) < CAR_COLLISION_Z && Math.abs(dx) < CAR_COLLISION_X) {
        const xPenFrac = (CAR_COLLISION_X - Math.abs(dx)) / CAR_COLLISION_X;
        const zPenFrac = (CAR_COLLISION_Z - Math.abs(dz)) / CAR_COLLISION_Z;

        const speedDiff = Math.abs(a.speed - b.speed);
        const intensity = Math.min(1, Math.max(0.25, speedDiff / 40));

        // Resolve along the shallowest penetration axis so rear-end bumps don't snap cars sideways
        if (zPenFrac < xPenFrac && Math.abs(dz) > 0.2) {
          const zDir = Math.sign(dz);
          const pushZ = (CAR_COLLISION_Z - Math.abs(dz)) * 0.52;
          const wrapLen = track.totalLength;
          a.z = ((a.z - zDir * pushZ) % wrapLen + wrapLen) % wrapLen;
          b.z = ((b.z + zDir * pushZ) % wrapLen + wrapLen) % wrapLen;

          const leader = zDir > 0 ? b : a;
          const trailer = zDir > 0 ? a : b;
          if (trailer.speed > leader.speed) {
            const swap = (trailer.speed - leader.speed) * 0.42;
            trailer.speed -= swap * 1.1;
            leader.speed += swap * 0.6;
          }
        } else {
          const pushDir = dx === 0 ? (i % 2 === 0 ? 1 : -1) : Math.sign(dx);
          const overlap = (CAR_COLLISION_X - Math.abs(dx)) * 0.52;
          a.x = Math.max(-MAX_OFFROAD_X, Math.min(MAX_OFFROAD_X, a.x - pushDir * overlap));
          b.x = Math.max(-MAX_OFFROAD_X, Math.min(MAX_OFFROAD_X, b.x + pushDir * overlap));
        }

        if (a.hitCooldown <= 0 || b.hitCooldown <= 0) {
          let bustById: string | undefined;
          let takedownById: string | undefined;
          let victimId: string | undefined;
          let impactDir = dx === 0 ? (i % 2 === 0 ? 1 : -1) : Math.sign(dx);

          if (a.isCop && !b.isCop) {
            a.score = (a.score ?? 0) + 500;
            a.busts = (a.busts ?? 0) + 1;
            bustById = a.id;
          } else if (b.isCop && !a.isCop) {
            b.score = (b.score ?? 0) + 500;
            b.busts = (b.busts ?? 0) + 1;
            bustById = b.id;
          }

          // Trigger Asphalt-style airborne knockdown crash on nitro ram, cop ram, or high-speed smash!
          const isHardImpact =
            a.isBoosting ||
            b.isBoosting ||
            (a.isCop !== b.isCop) ||
            speedDiff >= 16 ||
            (a.speed > 70 && b.speed > 70 && xPenFrac > 0.14);

          if (isHardImpact && !a.finished && !b.finished) {
            let attacker: RacerState;
            let victim: RacerState;
            if (a.isCop && !b.isCop) {
              attacker = a;
              victim = b;
            } else if (b.isCop && !a.isCop) {
              attacker = b;
              victim = a;
            } else if (a.isBoosting !== b.isBoosting) {
              attacker = a.isBoosting ? a : b;
              victim = a.isBoosting ? b : a;
            } else if (!a.isAi && b.isAi) {
              // Favor player with exhilarating takedowns on equal-speed clashes!
              attacker = a;
              victim = b;
            } else if (!b.isAi && a.isAi) {
              attacker = b;
              victim = a;
            } else if (a.speed >= b.speed) {
              attacker = a;
              victim = b;
            } else {
              attacker = b;
              victim = a;
            }

            if (victim.hitCooldown <= 0) {
              impactDir = victim.x >= attacker.x ? 1 : -1;
              if (victim.x === attacker.x) impactDir = i % 2 === 0 ? 1 : -1;

              victim.knockdownTimer = victim.isAi ? 1.85 : 1.15;
              victim.knockdownDir = impactDir;
              victim.knockdownY = 0.25;
              victim.knockdownVy = victim.isAi ? 14.8 : 11.2;
              victim.knockdownPitch = 0;
              victim.knockdownRoll = 0;
              victim.knockdownYaw = 0;
              victim.isBoosting = false;
              victim.isDrifting = false;

              attacker.nitro = Math.min(100, attacker.nitro + 25);
              if (!bustById) {
                attacker.score = (attacker.score ?? 0) + 500;
              }
              takedownById = attacker.id;
              victimId = victim.id;
            }
          }

          a.bumpTimer = Math.max(a.bumpTimer, takedownById ? 1.0 : intensity);
          b.bumpTimer = Math.max(b.bumpTimer, takedownById ? 1.0 : intensity);
          a.hitCooldown = takedownById ? 0.9 : 0.55;
          b.hitCooldown = takedownById ? 0.9 : 0.55;
          hits.push({ a: a.id, b: b.id, intensity, bustById, takedownById, victimId, impactDir });
        }
      }
    }
  }

  return hits;
}

export function computeStandings(racers: RacerState[]): StandingEntry[] {
  const sorted = [...racers].sort((a, b) => {
    if (Boolean(a.crashed) !== Boolean(b.crashed)) {
      return a.crashed ? 1 : -1;
    }
    if (a.finished && b.finished) {
      return (a.finishTimeMs ?? 0) - (b.finishTimeMs ?? 0);
    }
    if (a.finished !== b.finished) {
      return a.finished ? -1 : 1;
    }
    return b.totalProgress - a.totalProgress;
  });

  const leader = sorted[0];
  return sorted.map((r, idx) => {
    let gapMs = 0;
    if (idx > 0 && leader) {
      if (r.finished && leader.finished) {
        gapMs = Math.max(0, (r.finishTimeMs ?? 0) - (leader.finishTimeMs ?? 0));
      } else {
        const distGap = Math.max(0, leader.totalProgress - r.totalProgress);
        gapMs = Math.round((distGap / Math.max(60, leader.speed || 90)) * 1000);
      }
    }
    return {
      id: r.id,
      name: r.name,
      carId: r.carId,
      isAi: r.isAi,
      position: idx + 1,
      lap: r.lap,
      totalProgress: Math.round(r.totalProgress * 10) / 10,
      finished: r.finished,
      finishTimeMs: r.finishTimeMs,
      bestLapMs: r.bestLapMs,
      gapMs,
      crashed: r.crashed,
      crashReason: r.crashReason ?? null,
      isCop: Boolean(r.isCop),
      score: r.score ?? 0,
      busts: r.busts ?? 0,
    };
  });
}

export function formatRaceTime(ms: number): string {
  const safe = Math.max(0, Math.floor(ms));
  const minutes = Math.floor(safe / 60000);
  const seconds = Math.floor((safe % 60000) / 1000);
  const tenths = Math.floor((safe % 1000) / 100);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenths}`;
}

export function formatOrdinal(n: number): string {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

export function speedToKmh(speed: number): number {
  return Math.max(0, Math.round(speed * 2.15));
}

export function computeGearAndRpm(speed: number, maxSpeed: number): { gear: number; rpm: number } {
  const ratio = Math.max(0, Math.min(1.25, speed / Math.max(1, maxSpeed)));
  const gearThresholds = [0, 0.19, 0.37, 0.55, 0.73, 0.89, 1.35];
  let gear = 1;
  for (let g = 1; g <= 6; g++) {
    if (ratio >= gearThresholds[g - 1] && ratio < gearThresholds[g]) {
      gear = g;
      break;
    }
    if (ratio >= gearThresholds[6]) gear = 6;
  }
  const low = gearThresholds[gear - 1];
  const high = gearThresholds[gear];
  const gearFrac = (ratio - low) / Math.max(0.05, high - low);
  const rpm = speed < 1 ? 0.12 : Math.max(0.28, Math.min(1.0, 0.28 + gearFrac * 0.72));
  return { gear, rpm };
}
