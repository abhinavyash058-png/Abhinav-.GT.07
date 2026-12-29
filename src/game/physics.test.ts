import test from 'node:test';
import assert from 'node:assert/strict';
import { BMW_CARS, getBmwCar } from './cars';
import {
  checkCoinPickups,
  computeGearAndRpm,
  computeStandings,
  createEmptyInput,
  createGridRacers,
  generateTrackCoins,
  resolveCarCollisions,
  stepRacerPhysics,
} from './physics';
import { getTrack, TRACKS } from './tracks';

test('all tracks generate valid closed loops with finite elevation and minimap points', () => {
  for (const track of TRACKS) {
    assert.ok(track.segments.length >= 100, `${track.id} has enough segments`);
    assert.ok(track.totalLength > 500, `${track.id} totalLength is positive`);
    assert.ok(track.minimapPoints.length >= 20, `${track.id} minimap points generated`);
    for (const seg of track.segments) {
      assert.ok(Number.isFinite(seg.p1.y) && Number.isFinite(seg.p2.y));
      assert.ok(Number.isFinite(seg.curve));
    }
    assert.equal(track.segments[track.segments.length - 1].p2.y, 0);
  }
});

test('BMW catalog contains only BMW models with distinct stats', () => {
  assert.equal(BMW_CARS.length, 9);
  for (const car of BMW_CARS) {
    assert.match(car.name, /^BMW /);
    assert.ok(car.maxSpeed > 100);
    assert.ok(car.accel > 50);
  }
  const e30 = getBmwCar('e30-m3');
  const gtr = getBmwCar('e46-gtr');
  const csl = getBmwCar('g82-csl');
  assert.ok(gtr.maxSpeed > e30.maxSpeed, 'E46 M3 GTR top speed should exceed E30 M3');
  assert.ok(csl.maxSpeed > gtr.maxSpeed, 'M4 CSL top speed should exceed E46 M3 GTR');
});

test('acceleration and nitro boost exceed standard top speed', () => {
  const track = getTrack('autobahn');
  const [racer] = createGridRacers([{ id: 'p1', name: 'P1', carId: 'e46-gtr' }], track, false, 1);
  const car = getBmwCar('e46-gtr');

  for (let i = 0; i < 420; i++) {
    // Keep car centered on asphalt while accelerating through gentle bends
    const steer = Math.max(-1, Math.min(1, -racer.x * 2.5));
    stepRacerPhysics(
      racer,
      { ...createEmptyInput(), throttle: true, steer },
      track,
      1 / 60,
      i * 16.6,
      2,
      true
    );
  }
  const normalSpeed = racer.speed;
  assert.ok(normalSpeed > car.maxSpeed * 0.9, `expected near top speed, got ${normalSpeed}`);

  racer.nitro = 100;
  for (let i = 0; i < 90; i++) {
    const steer = Math.max(-1, Math.min(1, -racer.x * 2.5));
    stepRacerPhysics(
      racer,
      { ...createEmptyInput(), throttle: true, nitro: true, steer },
      track,
      1 / 60,
      7000 + i * 16.6,
      2,
      true
    );
  }
  assert.ok(racer.speed > normalSpeed, 'nitro boost should raise speed above cruise speed');
  assert.ok(racer.nitro < 100, 'nitro should drain while active');
});

test('driving off-road reduces top speed by 5% without triggering game over', () => {
  const track = getTrack('autobahn');
  const [racer] = createGridRacers([{ id: 'p1', name: 'P1', carId: 'e39-m5' }], track, false, 1);
  const car = getBmwCar('e39-m5');
  racer.x = 1.6;
  racer.speed = car.maxSpeed;

  let crashed = false;
  for (let i = 0; i < 180; i++) {
    const res = stepRacerPhysics(
      racer,
      { throttle: true, brake: false, steer: 1, drift: false, nitro: false },
      track,
      1 / 60,
      i * 16.6,
      2,
      true
    );
    if (res.crashedOffRoad) {
      crashed = true;
    }
  }
  assert.equal(crashed, false, 'driving off-road must not end the game');
  assert.equal(racer.crashed, false);
  assert.equal(racer.isOffRoad, true);
  assert.ok(
    racer.speed <= car.maxSpeed * 0.96 && racer.speed >= car.maxSpeed * 0.9,
    `expected ~95% max speed (${(car.maxSpeed * 0.95).toFixed(1)}), got ${racer.speed.toFixed(1)}`
  );
});

test('drifting while steering charges nitro and stays within bounds', () => {
  const track = getTrack('black-forest');
  const [racer] = createGridRacers([{ id: 'p1', name: 'P1', carId: 'e30-m3' }], track, false, 1);
  racer.speed = 90;
  racer.nitro = 20;
  racer.x = -0.3;

  for (let i = 0; i < 16; i++) {
    stepRacerPhysics(
      racer,
      { throttle: true, brake: false, steer: 1, drift: true, nitro: false },
      track,
      1 / 60,
      i * 16.6,
      2,
      true
    );
  }
  assert.ok(racer.x > -0.3, 'right steer should move car toward +x');
  assert.ok(racer.nitro > 20, 'drifting should charge nitro meter');

  for (let i = 0; i < 120; i++) {
    stepRacerPhysics(
      racer,
      { throttle: true, brake: false, steer: 1, drift: false, nitro: false },
      track,
      1 / 60,
      1000 + i * 16.6,
      2,
      true
    );
  }
  assert.ok(racer.x <= 2.15, 'lateral offset must remain clamped to off-road boundary');
});

test('lap wrapping increments lap and triggers finish on final lap', () => {
  const track = getTrack('nurburg');
  const [racer] = createGridRacers([{ id: 'p1', name: 'P1', carId: 'm1-e26' }], track, false, 1);
  racer.lap = 1;
  racer.z = track.totalLength - 2;
  racer.speed = 100;
  racer.lastLapStartMs = 0;

  const first = stepRacerPhysics(
    racer,
    { throttle: true, brake: false, steer: 0, drift: false, nitro: false },
    track,
    0.05,
    35000,
    2,
    true
  );
  assert.equal(first.crossedLap, true);
  assert.equal(first.justFinished, false);
  assert.equal(racer.lap, 2);
  assert.equal(racer.bestLapMs, 35000);

  racer.z = track.totalLength - 1;
  const second = stepRacerPhysics(
    racer,
    { throttle: true, brake: false, steer: 0, drift: false, nitro: false },
    track,
    0.05,
    68000,
    2,
    true
  );
  assert.equal(second.crossedLap, true);
  assert.equal(second.justFinished, true);
  assert.equal(racer.finished, true);
  assert.equal(racer.finishTimeMs, 68000);
});

test('collision resolution separates overlapping cars without NaN', () => {
  const track = getTrack('black-forest');
  const racers = createGridRacers(
    [
      { id: 'a', name: 'A', carId: 'e30-m3' },
      { id: 'b', name: 'B', carId: 'e39-m5' },
    ],
    track,
    false,
    2
  );
  racers[0].x = 0.0;
  racers[0].z = 100;
  racers[0].speed = 90;
  racers[1].x = 0.05;
  racers[1].z = 100.5;
  racers[1].speed = 65;

  const hits = resolveCarCollisions(racers, track);
  assert.equal(hits.length, 1);
  assert.ok(Math.abs(racers[1].x - racers[0].x) > 0.05, 'cars should be separated laterally');
  assert.ok(Number.isFinite(racers[0].speed) && Number.isFinite(racers[1].speed));
});

test('rear-end collision separates cars longitudinally without sideways teleport glitch', () => {
  const track = getTrack('autobahn');
  const racers = createGridRacers(
    [
      { id: 'trailer', name: 'T', carId: 'e30-m3' },
      { id: 'leader', name: 'L', carId: 'e39-m5' },
    ],
    track,
    false,
    2
  );
  racers[0].x = 0.44;
  racers[0].z = 100;
  racers[0].speed = 115;
  racers[1].x = 0.44;
  racers[1].z = 104.2; // touching rear bumper (CAR_COLLISION_Z = 4.9)
  racers[1].speed = 80;

  const hits = resolveCarCollisions(racers, track);
  assert.equal(hits.length, 1);
  assert.equal(racers[0].x, 0.44, 'rear-end bump must not snap trailing car sideways');
  assert.equal(racers[1].x, 0.44, 'rear-end bump must not snap leading car sideways');
  assert.ok(racers[1].z - racers[0].z > 4.2, 'cars should separate cleanly along z');
  assert.ok(racers[0].speed < 115 && racers[1].speed > 80, 'momentum should transfer smoothly');
});

test('standings sort finished cars ahead of active racers', () => {
  const track = getTrack('autobahn');
  const racers = createGridRacers(
    [
      { id: 'a', name: 'A', carId: 'e30-m3' },
      { id: 'b', name: 'B', carId: 'e36-m3' },
      { id: 'c', name: 'C', carId: 'e92-gts' },
    ],
    track,
    false,
    3
  );
  racers[0].totalProgress = 900;
  racers[1].totalProgress = 1200;
  racers[2].totalProgress = 1100;
  racers[2].finished = true;
  racers[2].finishTimeMs = 52000;

  const standings = computeStandings(racers);
  assert.equal(standings[0].id, 'c');
  assert.equal(standings[1].id, 'b');
  assert.equal(standings[2].id, 'a');
  assert.equal(standings[0].position, 1);
});

test('gear and rpm helper scales cleanly through 6 gears', () => {
  const low = computeGearAndRpm(0, 130);
  const mid = computeGearAndRpm(75, 130);
  const high = computeGearAndRpm(132, 130);
  assert.equal(low.gear, 1);
  assert.ok(mid.gear >= 3 && mid.gear <= 5);
  assert.equal(high.gear, 6);
  assert.ok(high.rpm >= 0.28 && high.rpm <= 1.0);
});

test('generateTrackCoins populates active coins across alternating highway lanes', () => {
  const track = getTrack('autobahn');
  const coins = generateTrackCoins(track);
  assert.ok(coins.length >= 10, 'should spawn coins along the highway');
  assert.ok(coins.every((c) => c.active && c.z > 0 && c.z < track.totalLength));
  const lanes = new Set(coins.map((c) => c.x));
  assert.equal(lanes.size, 2, 'coins should alternate between both lanes');
});

test('checkCoinPickups collects overlapping coin, awards score and nitro, and respawns', () => {
  const track = getTrack('autobahn');
  const [racer] = createGridRacers([{ id: 'p1', name: 'P1', carId: 'e30-m3' }], track, false, 1, 'cops');
  const coins = [{ id: 1, x: racer.x, z: racer.z, active: true, respawnTimer: 0 }];
  racer.nitro = 40;
  racer.score = 0;

  const pickups = checkCoinPickups([racer], coins, track, 0.016);
  assert.equal(pickups.length, 1);
  assert.equal(racer.score, 100);
  assert.equal(racer.nitro, 48);
  assert.equal(coins[0].active, false);

  checkCoinPickups([racer], coins, track, 8.5);
  assert.equal(coins[0].active, true, 'coin should respawn after 8s');
});

test('cops mode assigns AI interceptors or player cop role and awards bust points on collision', () => {
  const track = getTrack('black-forest');
  const racerModeGrid = createGridRacers(
    [{ id: 'p1', name: 'P1', carId: 'e30-m3', role: 'racer' }],
    track,
    true,
    6,
    'cops'
  );
  const aiCops = racerModeGrid.filter((r) => r.isAi && r.isCop);
  assert.equal(aiCops.length, 2, 'should spawn 2 AI Polizei interceptors when no human is cop');

  const copModeGrid = createGridRacers(
    [{ id: 'p1', name: 'OFFICER', carId: 'e39-m5', role: 'cop' }],
    track,
    true,
    6,
    'cops'
  );
  assert.equal(copModeGrid[0].isCop, true, 'player choosing cop should drive a Polizei BMW');

  const cop = copModeGrid[0];
  const target = copModeGrid[1];
  cop.x = 0;
  cop.z = 120;
  cop.speed = 110;
  target.x = 0.05;
  target.z = 120.5;
  target.speed = 90;
  target.isCop = false;

  const hits = resolveCarCollisions([cop, target], track);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].bustById, cop.id);
  assert.equal(cop.score, 500);
  assert.equal(cop.busts, 1);
});

test('high-speed or nitro ram triggers airborne barrel-roll takedown, rewards attacker, and respawns upright', () => {
  const track = getTrack('autobahn');
  const racers = createGridRacers(
    [{ id: 'p1', name: 'PLAYER', carId: 'g82-csl' }],
    track,
    true,
    2,
    'race'
  );
  const attacker = racers[0];
  const victim = racers[1];
  attacker.x = 0.0;
  attacker.z = 200;
  attacker.speed = 132;
  attacker.isBoosting = true;
  attacker.nitro = 40;
  attacker.score = 0;

  victim.x = 0.08;
  victim.z = 200.4;
  victim.speed = 95;
  victim.isAi = true;

  const hits = resolveCarCollisions([attacker, victim], track);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].takedownById, attacker.id);
  assert.equal(hits[0].victimId, victim.id);
  assert.equal(attacker.score, 500, 'attacker should earn +500 takedown score');
  assert.equal(attacker.nitro, 65, 'attacker should earn +25 nitro refill');
  assert.ok((victim.knockdownTimer ?? 0) > 1.0, 'victim should enter knockdown state');

  let maxAirHeight = 0;
  let maxRoll = 0;
  for (let step = 0; step < 50; step++) {
    stepRacerPhysics(victim, { throttle: true, brake: false, steer: 0, drift: false, nitro: false }, track, 0.05, 1000, 3, true);
    maxAirHeight = Math.max(maxAirHeight, victim.knockdownY ?? 0);
    maxRoll = Math.max(maxRoll, Math.abs(victim.knockdownRoll ?? 0));
  }
  assert.ok(maxAirHeight > 2.5, 'victim should launch high into the air');
  assert.ok(maxRoll > 3.0, 'victim should barrel-roll aggressively while tumbling');
  assert.equal(victim.knockdownTimer, 0, 'victim should complete knockdown and respawn');
  assert.equal(victim.knockdownY, 0, 'victim should land back on asphalt');
  assert.equal(victim.knockdownRoll, 0, 'victim should respawn upright');
  assert.ok(victim.hitCooldown > 0, 'victim should have brief invulnerability after respawn');
});

test('drag race mode builds a flat straight strip, lines cars side-by-side with full nitro, and finishes at 400m', async () => {
  const { DRAG_FINISH_DISTANCE, getDragStripTrack } = await import('./tracks');
  const dragTrack = getDragStripTrack();
  assert.equal(dragTrack.difficulty, 'Drag');
  assert.ok(dragTrack.segments.every((s) => s.curve === 0 && s.p1.y === 0 && s.p2.y === 0), 'drag strip should be dead flat and straight');

  const racers = createGridRacers(
    [{ id: 'p1', name: 'PLAYER', carId: 'g82-csl' }],
    dragTrack,
    true,
    2,
    'drag'
  );
  assert.equal(racers.length, 2, 'solo drag should be a 1v1 head-to-head duel');
  assert.equal(racers[0].z, racers[1].z, 'drag cars must start side-by-side at the same Z');
  assert.ok(Math.abs(racers[0].x - racers[1].x) > 0.6, 'drag cars must occupy separate lanes');
  assert.equal(racers[0].nitro, 100, 'drag cars start with full nitro');
  assert.equal(racers[0].totalProgress, 0, 'drag progress starts at 0m');

  let finished = false;
  let elapsedMs = 0;
  for (let i = 0; i < 200 && !finished; i++) {
    elapsedMs += 50;
    const ev = stepRacerPhysics(
      racers[0],
      { throttle: true, brake: false, steer: 0, drift: false, nitro: true },
      dragTrack,
      0.05,
      elapsedMs,
      1,
      true,
      DRAG_FINISH_DISTANCE
    );
    if (ev.justFinished) finished = true;
  }
  assert.equal(finished, true, 'car should finish the 400m drag sprint');
  assert.ok(racers[0].totalProgress >= DRAG_FINISH_DISTANCE);
  assert.equal(racers[0].finishTimeMs, elapsedMs);
});

test('drag race supports selectable distances from 400m to 1500m with scaled strip length', async () => {
  const { getDragStripTrack, sanitizeDragDistance } = await import('./tracks');
  assert.equal(sanitizeDragDistance(200), 400, 'should clamp below 400m up to 400m');
  assert.equal(sanitizeDragDistance(1800), 1500, 'should clamp above 1500m down to 1500m');
  assert.equal(sanitizeDragDistance(1000), 1000);
  assert.equal(sanitizeDragDistance(770), 750);

  const track1500 = getDragStripTrack(1500);
  assert.equal(track1500.dragDistanceM, 1500);
  assert.ok(track1500.totalLength > 1900, '1500m drag strip must include ample run-out after finish');
  assert.ok(track1500.segments.every((s) => s.curve === 0 && s.p1.y === 0));

  const [car] = createGridRacers([{ id: 'p1', name: 'P1', carId: 'g82-csl' }], track1500, false, 1, 'drag');
  let finished = false;
  for (let i = 0; i < 400 && !finished; i++) {
    const ev = stepRacerPhysics(
      car,
      { throttle: true, brake: false, steer: 0, drift: false, nitro: true },
      track1500,
      0.05,
      (i + 1) * 50,
      1,
      true,
      1500
    );
    if (ev.justFinished) finished = true;
  }
  assert.equal(finished, true, 'car should finish a 1500m sprint cleanly');
  assert.ok(car.totalProgress >= 1500);
});



