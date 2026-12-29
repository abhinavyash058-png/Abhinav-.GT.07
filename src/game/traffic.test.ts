import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyCountryTheme,
  getTrack,
  getTrackForMode,
  sanitizeCountryRoad,
  sanitizeTrafficMode,
} from './tracks';
import {
  generateTrafficCars,
  resolveTrafficCollisions,
  stepTrafficCars,
  TRAFFIC_LANES,
} from './traffic';
import { CountryRoadId, RacerState } from './types';

function makeRacer(overrides: Partial<RacerState> = {}): RacerState {
  return {
    id: 'p1',
    name: 'Tester',
    carId: 'e30-m3',
    isAi: false,
    x: 0,
    z: 100,
    speed: 90,
    lap: 1,
    totalProgress: 100,
    steerVisual: 0,
    driftFactor: 0,
    isDrifting: false,
    driftChargeAccum: 0,
    nitro: 50,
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
    score: 0,
    knockdownTimer: 0,
    ...overrides,
  };
}

test('sanitizeCountryRoad and sanitizeTrafficMode normalize inputs safely', () => {
  assert.equal(sanitizeCountryRoad('india'), 'india');
  assert.equal(sanitizeCountryRoad('japan'), 'japan');
  assert.equal(sanitizeCountryRoad('usa'), 'usa');
  assert.equal(sanitizeCountryRoad('china'), 'china');
  assert.equal(sanitizeCountryRoad('mars'), 'india');
  assert.equal(sanitizeCountryRoad(undefined), 'india');

  assert.equal(sanitizeTrafficMode('traffic'), 'traffic');
  assert.equal(sanitizeTrafficMode('race'), 'race');
  assert.equal(sanitizeTrafficMode('anything'), 'race');
  assert.equal(sanitizeTrafficMode(null), 'race');
});

test('applyCountryTheme produces distinct palettes and country landmarks', () => {
  const base = getTrack('black-forest');
  const expectedProps: Record<CountryRoadId, string> = {
    india: 'palm',
    japan: 'tree-sakura',
    usa: 'cactus',
    china: 'lantern-arch',
  };

  const skyMids = new Set<string>();
  for (const country of ['india', 'japan', 'usa', 'china'] as CountryRoadId[]) {
    const themed = applyCountryTheme(base, country);
    assert.equal(themed.country, country);
    skyMids.add(themed.palette.skyMid);
    const hasLandmark = themed.segments.some((seg) =>
      seg.props.some((p) => p.type === expectedProps[country])
    );
    assert.equal(hasLandmark, true, `Expected ${expectedProps[country]} on ${country} track`);
  }
  assert.equal(skyMids.size, 4, 'All four country roads should have distinct sky palettes');

  // Verify caching returns the same reference for repeated calls
  assert.equal(
    getTrackForMode('black-forest', 'race', 400, 'japan'),
    applyCountryTheme(base, 'japan')
  );
  // Verify drag mode + country theme works
  const chinaDrag = getTrackForMode('autobahn', 'drag', 1000, 'china');
  assert.equal(chinaDrag.difficulty, 'Drag');
  assert.equal(chinaDrag.country, 'china');
  assert.equal(chinaDrag.dragDistanceM, 1000);
});

test('generateTrafficCars spawns valid vehicles ahead of the starting grid', () => {
  const circuit = getTrackForMode('black-forest', 'race', 400, 'japan');
  const cars = generateTrafficCars(circuit, 'japan');
  assert.equal(cars.length, 14);
  for (const car of cars) {
    assert.ok(car.z >= 74 && car.z < circuit.totalLength);
    assert.ok((TRAFFIC_LANES as readonly number[]).includes(car.x));
    assert.ok(car.speed > 0 && Number.isFinite(car.speed));
  }
  assert.ok(cars.some((c) => c.kind === 'kei'), 'Japan traffic should include kei vans');

  const drag = getTrackForMode('autobahn', 'drag', 1200, 'usa');
  const dragCars = generateTrafficCars(drag, 'usa');
  assert.ok(dragCars.length >= 8);
  assert.ok(dragCars.every((c) => c.z >= 88));
});

test('stepTrafficCars moves, wraps, tumbles, and respawns cleanly', () => {
  const track = getTrackForMode('black-forest', 'race', 400, 'india');
  const cars = generateTrafficCars(track, 'india', 2);
  const c0 = cars[0];
  const initialZ = c0.z;

  stepTrafficCars(cars, track, 0.05);
  assert.ok(c0.z > initialZ);

  // Wrap around end of circuit
  c0.z = track.totalLength - 0.5;
  stepTrafficCars(cars, track, 0.05);
  assert.ok(c0.z >= 0 && c0.z < 5);

  // Tumble and respawn after knockdown
  c0.knockdownTimer = 0.04;
  c0.knockdownDir = 1;
  c0.knockdownY = 1.2;
  c0.knockdownVy = 5;
  c0.x = 1.1;
  stepTrafficCars(cars, track, 0.05);
  assert.equal(c0.knockdownTimer, 0);
  assert.equal(c0.knockdownY, 0);
  assert.equal(c0.knockdownRoll, 0);
  assert.equal(c0.x, TRAFFIC_LANES[c0.lane]);
  assert.ok(Number.isFinite(c0.z));
});

test('resolveTrafficCollisions triggers airborne knockdown and awards score and nitro', () => {
  const track = getTrackForMode('black-forest', 'race', 400, 'china');
  const cars = generateTrafficCars(track, 'china', 1);
  const target = cars[0];
  target.x = 0.22;
  target.z = 120;
  target.speed = 40;
  target.hitCooldown = 0;

  const racer = makeRacer({ x: 0.2, z: 118, speed: 95, nitro: 40, score: 100 });
  const events = resolveTrafficCollisions([racer], cars, track);

  assert.equal(events.length, 1);
  assert.equal(events[0].knockdown, true);
  assert.equal(racer.score, 350);
  assert.equal(racer.nitro, 52);
  assert.ok((target.knockdownTimer ?? 0) > 1.0);
  assert.ok((target.knockdownVy ?? 0) > 10);
  assert.ok(Number.isFinite(racer.speed) && racer.speed >= 24);
});
