// Coastal Courier — the world: seeded terrain, the mail plane's physics,
// the eight rings, the two runways, and what happens when the plane meets the ground.
import { COURSE, PLANE, RINGS, RING_RADIUS, SCORE, STEP } from './config.js';
import { createRandom } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_RING = 1;
export const EVENT_LANDED = 2;
export const EVENT_CRASHED = 4;
export const EVENT_FUEL_LOW = 8;
export const EVENT_WARNING = 16;

const KT_TO_FT_S = 1.68781;
const KT_TO_FPM = 101.27;
const DEG = Math.PI / 180;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** A rectangle of ground in world space: x0..x1, z0..z1, drawn in its colour. */
function field(random, palette) {
  const x = random.range(-700, 3800);
  const z = random.range(1600, 28400);
  return {
    x0: x,
    x1: x + random.range(200, 700),
    z0: z,
    z1: z + random.range(400, 1200),
    color: random.pick(palette),
  };
}

function buildTerrain(random) {
  const fields = [];
  const palette = ['#6da055', '#c2a95c', '#8a6b42', '#a8bf6a', '#5d8a46', '#7fae5e'];
  for (let i = 0; i < 46; i += 1) fields.push(field(random, palette));

  // The river winds down the valley east of the course.
  const river = [];
  for (let z = 2000; z <= 28000; z += 800) {
    river.push({ z, x: 900 + 420 * Math.sin(z / 2600) + 150 * Math.sin(z / 900) });
  }

  // The coast: the sea's edge wobbles west of the course.
  const coast = [];
  for (let z = 0; z <= 30000; z += 1500) {
    coast.push({ z, x: -800 + 180 * Math.sin(z / 3500) });
  }

  // Harrow Town, a cluster of roofs beside the river at the course's middle.
  const town = [];
  for (let i = 0; i < 14; i += 1) {
    const x = random.range(420, 1350);
    const z = random.range(11500, 12600);
    town.push({
      x0: x, x1: x + random.range(60, 140),
      z0: z, z1: z + random.range(60, 120),
      h: random.range(40, 130),
    });
  }

  // The far ridge that closes the horizon past South Field.
  const mountains = [];
  for (let i = 0; i < 9; i += 1) {
    mountains.push({
      x: -6000 + i * 1500 + random.range(-300, 300),
      z: 30600 + random.range(0, 900),
      h: random.range(1800, 3200),
      w: random.range(1800, 3200),
    });
  }

  const clouds = [];
  for (let i = 0; i < 16; i += 1) {
    clouds.push({
      x: random.range(-4000, 5000),
      y: random.range(2400, 4200),
      z: random.range(3000, 30000),
      s: random.range(150, 420),
    });
  }

  return { fields, river, coast, town, mountains, clouds };
}

export function createWorld(seed) {
  const random = createRandom(seed);
  const terrain = buildTerrain(random);
  const world = {
    seed,
    terrain,
    time: 0,
    score: 0,
    ringsPassed: RINGS.map(() => false),
    fuel: 100,
    damage: 0,
    best: 0,
    status: 'ground',
    crashReason: '',
    landedRunway: 0,
    landedScore: 0,
    warning: '',
    warningTime: 0,
    bounce: 0,
    fuelWarned: false,
    plane: freshPlane(),
  };
  return world;
}

function freshPlane() {
  return {
    x: 0, y: 0, z: 300,
    heading: 0, speed: 0,
    pitch: 0, roll: 0, throttle: 0,
    verticalSpeed: 0,
  };
}

export function resetWorld(world) {
  const fresh = createWorld(world.seed);
  fresh.best = world.best;
  Object.keys(fresh).forEach((key) => { world[key] = fresh[key]; });
}

/** The next ring not yet passed, or null once all eight are threaded. */
export function nextRing(world) {
  for (let i = 0; i < RINGS.length; i += 1) {
    if (!world.ringsPassed[i]) return { ...RINGS[i], index: i };
  }
  return null;
}

export function ringsDone(world) {
  return world.ringsPassed.filter(Boolean).length;
}

function onRunway(plane) {
  if (Math.abs(plane.x) > COURSE.runwayHalfWidth - 5) return 0;
  if (plane.z >= 0 && plane.z <= COURSE.runwayLength) return 1;
  if (plane.z >= COURSE.runway2Start && plane.z <= COURSE.length) return 2;
  return 0;
}

/**
 * Advance the world one fixed step. `control` is { pitch: -1..1 (up is +),
 * roll: -1..1 (right is +), throttleUp, throttleDown, brake }. Returns an event bitmask.
 */
export function stepWorld(world, dt, control) {
  const p = world.plane;
  let events = EVENT_NONE;
  world.time += dt;

  // Throttle lever.
  if (control.throttleUp) p.throttle = clamp(p.throttle + 0.5 * dt, 0, 1);
  if (control.throttleDown) p.throttle = clamp(p.throttle - 0.5 * dt, 0, 1);
  if (world.fuel <= 0) p.throttle = 0;

  // Pitch and roll ease toward the stick's targets.
  const pitchTarget = clamp(control.pitch, -1, 1) * PLANE.maxPitch;
  const rollTarget = clamp(control.roll, -1, 1) * PLANE.maxRoll;
  p.pitch += clamp(pitchTarget - p.pitch, -PLANE.pitchRate * dt, PLANE.pitchRate * dt);
  p.roll += clamp(rollTarget - p.roll, -PLANE.rollRate * dt, PLANE.rollRate * dt);

  // Speed chases the throttle's target; brakes cut it hard.
  const speedTarget = p.throttle * PLANE.maxSpeed * (control.brake ? 0.55 : 1);
  p.speed += clamp(speedTarget - p.speed, -PLANE.accel * 1.6 * dt, PLANE.accel * dt);
  if (p.speed < 0) p.speed = 0;

  // A banked turn swings the heading.
  p.heading += Math.sin(p.roll * DEG) * PLANE.turnRate * 60 * dt * (p.speed / PLANE.maxSpeed + 0.2);
  if (p.heading > 180) p.heading -= 360;
  if (p.heading < -180) p.heading += 360;

  // Climb from pitch and speed; a slow plane sinks.
  let vs = Math.sin(p.pitch * DEG) * p.speed * KT_TO_FPM;
  if (p.speed < PLANE.stallSpeed) vs -= (PLANE.stallSpeed - p.speed) * 18;
  if (world.bounce > 0) {
    vs = 260;
    world.bounce -= dt;
  }
  p.verticalSpeed = vs;

  // Fuel burns with the throttle.
  world.fuel -= (PLANE.fuelDrainIdle + p.throttle * (PLANE.fuelDrain - PLANE.fuelDrainIdle)) * dt;
  if (world.fuel < 0) world.fuel = 0;
  if (world.fuel < 25 && !world.fuelWarned) {
    world.fuelWarned = true;
    events |= EVENT_FUEL_LOW;
  }

  const prevZ = p.z;
  const forward = p.speed * KT_TO_FT_S * dt;
  p.z += Math.cos(p.heading * DEG) * forward;
  p.x += Math.sin(p.heading * DEG) * forward;

  if (world.status === 'ground') {
    p.y = 0;
    if (p.speed >= PLANE.rotateSpeed && p.pitch > 2) {
      world.status = 'flying';
      p.y = 2;
    }
  } else if (world.status === 'flying') {
    p.y += (vs / 60) * dt;

    // Threading a ring: crossed its plane inside its circle.
    const ring = nextRing(world);
    if (ring && prevZ < ring.z && p.z >= ring.z) {
      const dx = p.x - ring.x;
      const dy = p.y - ring.y;
      if (Math.hypot(dx, dy) < RING_RADIUS) {
        world.ringsPassed[ring.index] = true;
        world.score += SCORE.ring;
        events |= EVENT_RING;
      }
    }

    // Off the corridor: a warning first, then the flight is lost.
    if (Math.abs(p.x) > COURSE.width + 500) {
      world.status = 'crashed';
      world.crashReason = 'You flew out of the corridor and were lost over the hills.';
      return events | EVENT_CRASHED;
    }
    if (Math.abs(p.x) > COURSE.width - 1000) {
      world.warning = 'OFF COURSE — turn back toward the centreline';
      world.warningTime = 2;
      events |= EVENT_WARNING;
    }

    if (p.z > COURSE.length + 1500) {
      world.status = 'crashed';
      world.crashReason = 'You flew straight past South Field and out of the valley.';
      return events | EVENT_CRASHED;
    }
    if (p.z < -500) {
      world.status = 'crashed';
      world.crashReason = 'You turned back past North Field and into the hills.';
      return events | EVENT_CRASHED;
    }

    // Meeting the ground. Two feet is contact: a glidepath that eases toward
    // the runway would otherwise float just above it forever, never touching.
    if (p.y <= 2) {
      p.y = 0;
      const runway = onRunway(p);
      if (runway > 0 && vs > -PLANE.hardLandingFpm && Math.abs(p.roll) < 25) {
        land(world, runway);
        return events | EVENT_LANDED;
      }
      if (runway > 0 && vs <= -PLANE.hardLandingFpm) {
        world.damage += 35;
        if (world.damage >= PLANE.maxDamage) {
          world.status = 'crashed';
          world.crashReason = 'A hard touchdown broke the undercarriage.';
          return events | EVENT_CRASHED;
        }
        world.bounce = 1.1;
        world.warning = 'HARD TOUCHDOWN — damage ' + Math.round(world.damage) + '%';
        world.warningTime = 2.5;
        p.y = 40;
        return events | EVENT_WARNING;
      }
      world.status = 'crashed';
      world.crashReason = runway > 0
        ? 'You touched down sideways and ground-looped off the runway.'
        : 'You flew into the ground short of the runway.';
      return events | EVENT_CRASHED;
    }
  }

  if (world.warningTime > 0) {
    world.warningTime -= dt;
    if (world.warningTime <= 0) world.warning = '';
  }
  return events;
}

function land(world, runway) {
  const p = world.plane;
  world.status = 'landed';
  world.landedRunway = runway;
  let bonus = SCORE.landing;
  if (runway === 2) {
    bonus += Math.round(world.fuel) * SCORE.fuelBonusPerPercent;
    bonus += Math.max(0, Math.round((SCORE.parTime - world.time) * SCORE.timeBonusPerSecond));
  } else {
    bonus = Math.round(bonus / 2);
  }
  world.landedScore = bonus;
  world.score += bonus;
  p.speed = 0;
  p.pitch = 0;
  p.roll = 0;
  p.throttle = 0;
}
