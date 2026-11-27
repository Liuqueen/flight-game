// Coastal Courier — small procedural sounds through WebAudio: an engine hum
// that follows the throttle, a chime for a ring, a thud for a touchdown,
// a crunch for a crash. No audio files, no network. Everything is guarded:
// a browser with no audio just plays silent.
export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return false;
      context = new Ctor();
      engineOsc = context.createOscillator();
      engineOsc2 = context.createOscillator();
      engineGain = context.createGain();
      engineOsc.type = 'sawtooth';
      engineOsc2.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineOsc2.frequency.value = 82;
      engineGain.gain.value = 0;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineOsc.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();
      engineOsc2.start();
    } catch {
      context = null;
      return false;
    }
    return true;
  }

  function tone(freq, at, dur, type, vol) {
    if (!context || muted) return;
    try {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, context.currentTime + at);
      gain.gain.linearRampToValueAtTime(vol, context.currentTime + at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + at + dur);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start(context.currentTime + at);
      osc.stop(context.currentTime + at + dur + 0.05);
    } catch { /* silent */ }
  }

  return {
    /** Call from a user gesture; starts the engine hum. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    /** The hum follows throttle (0..1) and speed (knots). */
    engine(throttle, speed) {
      if (!context || muted || !engineGain) return;
      try {
        const target = 0.02 + throttle * 0.05 + Math.min(0.02, speed / 9000);
        engineGain.gain.setTargetAtTime(target, context.currentTime, 0.1);
        engineOsc.frequency.setTargetAtTime(50 + throttle * 55 + speed * 0.15, context.currentTime, 0.1);
        engineOsc2.frequency.setTargetAtTime(75 + throttle * 80 + speed * 0.2, context.currentTime, 0.1);
      } catch { /* silent */ }
    },
    ring() {
      tone(880, 0, 0.35, 'sine', 0.16);
      tone(1318, 0.09, 0.45, 'sine', 0.14);
    },
    touchdown() {
      tone(120, 0, 0.25, 'sine', 0.22);
      tone(90, 0.05, 0.3, 'triangle', 0.18);
    },
    crash() {
      tone(70, 0, 0.6, 'sawtooth', 0.2);
      tone(45, 0.1, 0.8, 'sawtooth', 0.18);
    },
    click() {
      tone(660, 0, 0.08, 'sine', 0.1);
    },
    toggleMute() {
      muted = !muted;
      if (engineGain && context) engineGain.gain.value = 0;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
