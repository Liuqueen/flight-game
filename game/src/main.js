// Coastal Courier — boot and the one loop. Input is read every frame, the
// world advances in fixed 1/60 s steps (several in a slow frame, none in a
// fast one), and the renderer paints what is there. The game moves between
// four screens: title, play, paused, and the landed / crashed end screens.
//
// ?seed=N fixes the terrain. ?shot=start|play|approach|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, resetWorld, stepWorld, EVENT_CRASHED, EVENT_LANDED, EVENT_RING } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_CRASHED, SCREEN_LANDED, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();

// A handle for automated play-tests (and curious players): the live world,
// the current screen, and the input object, whose control() a test may
// replace with its own stick. It changes nothing about how the game plays.
window.__coastal = { world, input, get screen() { return screen; } };
let screen = SCREEN_TITLE;
let last = performance.now();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function writeBest(score) {
  try {
    window.localStorage.setItem(BEST_KEY, String(score));
  } catch { /* the score just does not persist */ }
}

world.best = readBest();

function describeState() {
  const p = world.plane;
  if (world.status === 'crashed') return `Crashed. ${world.crashReason} Score ${world.score}.`;
  if (world.status === 'landed') return `Landed on ${world.landedRunway === 2 ? 'South' : 'North'} Field. Score ${world.score}.`;
  return `Flying at ${Math.round(p.y)} feet, ${Math.round(p.speed)} knots, heading ${Math.round(p.heading)} degrees. Score ${world.score}.`;
}

function restart() {
  resetWorld(world);
  world.best = readBest();
  screen = SCREEN_TITLE;
  status.textContent = 'Coastal Courier: North Field to South Field. Press Enter to fly.';
}

function frame(now) {
  const dt = Math.min(MAX_FRAME, (now - last) / 1000);
  last = now;

  let action = input.nextAction();
  while (action) {
    if (action === ACTION_MUTE) {
      const muted = audio.toggleMute();
      status.textContent = muted ? 'Sound muted.' : 'Sound on.';
    } else if (action === ACTION_RESTART) {
      audio.click();
      restart();
    } else if (action === ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    } else if (action === ACTION_CONFIRM) {
      audio.unlock();
      audio.click();
      if (screen === SCREEN_TITLE) {
        screen = SCREEN_PLAY;
        world.plane.throttle = 0.25;
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
      } else if (screen === SCREEN_LANDED || screen === SCREEN_CRASHED) {
        restart();
      }
    }
    action = input.nextAction();
  }

  if (screen === SCREEN_PLAY) {
    let remaining = dt;
    while (remaining > 0) {
      const step = Math.min(STEP, remaining);
      const events = stepWorld(world, step, input.control());
      remaining -= step;
      if (events & EVENT_RING) audio.ring();
      if (events & EVENT_LANDED) {
        audio.touchdown();
        if (world.score > world.best) {
          world.best = world.score;
          writeBest(world.best);
        }
        screen = SCREEN_LANDED;
        break;
      }
      if (events & EVENT_CRASHED) {
        audio.crash();
        screen = SCREEN_CRASHED;
        break;
      }
    }
    audio.engine(world.plane.throttle, world.plane.speed);
    status.textContent = describeState();
  }

  renderer.render(world, screen);
  requestAnimationFrame(frame);
}

if (shot) {
  // A staged scene for screenshots: paint it twice, then say it is ready.
  const staged = stageShot(shot, world);
  screen = staged.screen;
  if (world.score > world.best) world.best = world.score;
  renderer.render(world, screen);
  renderer.render(world, screen);
  window.__shotReady = true;
} else {
  status.textContent = 'Coastal Courier: North Field to South Field. Press Enter to fly.';
  requestAnimationFrame(frame);
}
