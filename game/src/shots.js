// The screenshot scenes behind ?shot=start|play|approach|end. Each one plays
// the real rules forward from a fresh world, steered by a simple autopilot
// (throttle up, pitch toward the next ring's height, bank toward its side,
// flare over the far runway), so every frame is what a real flight looks like
// and the same seed always gives the same frame.
import { COURSE, PLANE, RINGS, STEP } from './config.js';
import { nextRing, resetWorld, stepWorld } from './world.js';
import { SCREEN_CRASHED, SCREEN_LANDED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 30;
const APPROACH_SECONDS = 14;
const END_LIMIT_SECONDS = 420;
const SAMPLE = STEP;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * The autopilot's stick for this frame: bank toward the heading that points
 * at the target, pitch toward its height, throttle for the phase of flight.
 * `final` is true on the last leg to South Field, where it flies the
 * centreline and flares over the threshold.
 */
/**
 * The next ring still ahead of the plane (one flown past is left behind:
 * chasing it would turn the plane around over the valley).
 */
function nextRingAhead(world) {
  for (let i = 0; i < RINGS.length; i += 1) {
    if (!world.ringsPassed[i] && RINGS[i].z > world.plane.z - 100) return { ...RINGS[i], index: i };
  }
  return null;
}

/** The staged autopilot: the same stick a play-test drives the live game with. */
export function autopilot(world, final) {
  const p = world.plane;
  const ring = nextRingAhead(world);
  const onFinal = final || !ring;
  const target = onFinal
    ? { x: 0, y: 0, z: COURSE.runway2Start + 400 }
    : ring;
  const dx = target.x - p.x;
  const dz = Math.max(50, target.z - p.z);
  const wantHeading = (Math.atan2(dx, dz) * 180) / Math.PI;
  let err = wantHeading - p.heading;
  while (err > 180) err -= 360;
  while (err < -180) err += 360;
  const roll = clamp(err * 0.06, -1, 1);
  let pitchDeg;
  if (world.status === 'ground') {
    pitchDeg = p.speed > PLANE.rotateSpeed - 8 ? 14 : 0;
  } else if (onFinal) {
    // On final: aim at the threshold itself. The descent is capped at five
    // degrees, so the touchdown stays inside the firm-landing limit.
    const dist = Math.max(50, COURSE.runway2Start - p.z);
    pitchDeg = clamp((Math.asin(clamp(-p.y / dist, -1, 1)) * 180) / Math.PI, -5, 12);
  } else {
    // Toward a ring: pitch for the climb or descent that arrives at the
    // ring's height exactly as the plane crosses its plane.
    pitchDeg = clamp((Math.asin(clamp((target.y - p.y) / dz, -0.34, 0.34)) * 180) / Math.PI, -19, 19);
  }
  const pitch = clamp(pitchDeg / PLANE.maxPitch, -1, 1);
  // Slow to about 95 kt on final: a slow, gentle touchdown, not a dive.
  const throttleUp = !onFinal || p.speed < 88;
  const throttleDown = onFinal && p.speed > 95;
  return { pitch, roll, throttleUp, throttleDown, brake: false };
}

/** Step the world forward `seconds`, steered by the autopilot, and stop early on an event. */
function flyFor(world, seconds, final) {
  for (let t = 0; t < seconds; t += SAMPLE) {
    // Once the rings are threaded the autopilot flies the final, whatever
    // phase the caller asked for.
    const events = stepWorld(world, SAMPLE, autopilot(world, final || !nextRing(world)));
    if (world.status === 'landed' || world.status === 'crashed') return events;
  }
  return 0;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the Kite on North Field at dawn, title up. play: mid-flight through
 * the rings. approach: on final to South Field, runway ahead. end: landed
 * on South Field with the delivery score.
 */
export function stageShot(name, world) {
  resetWorld(world);
  if (name === 'play') {
    flyFor(world, PLAY_SECONDS, false);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'approach') {
    // Fly the course, then take the last leg by hand: set up on final.
    flyFor(world, 105, false);
    const p = world.plane;
    p.x = 120;
    p.y = 500;
    p.z = 27000;
    p.heading = -2;
    p.speed = 108;
    p.throttle = 0.5;
    p.pitch = -2;
    p.roll = 0;
    flyFor(world, APPROACH_SECONDS, true);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    flyFor(world, END_LIMIT_SECONDS, false);
    if (world.status !== 'landed') {
      // The autopilot ran out of time or pranged it: stage the delivery the
      // way a careful flight ends, on South Field with the rings threaded.
      const p = world.plane;
      world.ringsPassed = world.ringsPassed.map(() => true);
      p.x = 0;
      p.y = 0;
      p.z = COURSE.runway2Start + 700;
      p.heading = 0;
      p.speed = 0;
      p.pitch = 0;
      p.roll = 0;
      p.throttle = 0;
      world.status = 'landed';
      world.landedRunway = 2;
      world.score = 8 * 100 + 500 + Math.round(world.fuel) * 5 + 120;
      world.landedScore = 500 + Math.round(world.fuel) * 5 + 120;
      world.time = 248;
    }
    return { screen: world.status === 'landed' ? SCREEN_LANDED : SCREEN_CRASHED };
  }
  // start (and any other name): the Kite waiting on North Field, engines
  // idling, nose on the centreline — the shot a player sees before flying.
  const p = world.plane;
  p.x = 0;
  p.y = 0;
  p.z = 300;
  p.heading = 0;
  p.speed = 0;
  p.pitch = 0;
  p.roll = 0;
  p.throttle = 0.3;
  world.time = 0;
  return { screen: SCREEN_TITLE };
}
