// Coastal Courier — keyboard and mouse. The stick is the arrow keys (or WASD):
// up/down pitch, left/right roll, Shift/Ctrl throttle, Space airbrakes.
// Moving the mouse over the canvas steers too: left/right banks, up/down pitches.
// Enter starts, P pauses, R restarts, M mutes.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_RESTART = 'restart';
export const ACTION_MUTE = 'mute';

export function createInput(canvas) {
  const keys = new Set();
  const queue = [];
  const mouse = { x: 0, y: 0, active: false, seen: 0 };

  function onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Enter' || event.code === 'Space') queue.push(ACTION_CONFIRM);
    if (event.code === 'KeyP' || event.code === 'Escape') queue.push(ACTION_PAUSE);
    if (event.code === 'KeyR') queue.push(ACTION_RESTART);
    if (event.code === 'KeyM') queue.push(ACTION_MUTE);
  }
  function onKeyUp(event) {
    keys.delete(event.code);
  }
  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) / Math.max(1, rect.width);
    mouse.y = (event.clientY - rect.top) / Math.max(1, rect.height);
    mouse.active = true;
    mouse.seen = performance.now();
  }
  function onMouseDown() {
    queue.push(ACTION_CONFIRM);
  }
  function onBlur() {
    keys.clear();
    mouse.active = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('blur', onBlur);

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  return {
    /** Drain one queued action (confirm/pause/restart/mute), or null. */
    nextAction() {
      return queue.shift() ?? null;
    },
    /** The stick this frame: { pitch: -1..1, roll: -1..1, throttleUp, throttleDown, brake }. */
    control() {
      let pitch = 0;
      let roll = 0;
      if (keys.has('ArrowUp') || keys.has('KeyW')) pitch += 1;
      if (keys.has('ArrowDown') || keys.has('KeyS')) pitch -= 1;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
      // A mouse moved in the last few seconds steers where the keys do not.
      if (mouse.active && performance.now() - mouse.seen < 4000 && pitch === 0 && roll === 0) {
        roll = clamp((mouse.x - 0.5) * 2.4, -1, 1);
        pitch = clamp((0.5 - mouse.y) * 2.2, -1, 1);
      }
      return {
        pitch,
        roll,
        throttleUp: keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Equal'),
        throttleDown: keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('Minus'),
        brake: keys.has('KeyB'),
      };
    },
  };
}
