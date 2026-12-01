// Ember Isle — tiny WebAudio sound effects, all synthesized, no assets.
// Safe to call anywhere: without a user gesture (or headless) it stays silent.
const PATTERNS = {
  gather: [[520, 0.07, 'square', 0]],
  pickup: [[660, 0.07, 'sine', 0], [880, 0.09, 'sine', 0.07]],
  eat: [[300, 0.1, 'triangle', 0], [380, 0.1, 'triangle', 0.09]],
  cook: [[440, 0.08, 'triangle', 0], [554, 0.08, 'triangle', 0.08], [659, 0.12, 'triangle', 0.16]],
  fuel: [[180, 0.12, 'sine', 0]],
  build: [[220, 0.1, 'square', 0], [160, 0.14, 'square', 0.1]],
  bite: [[140, 0.18, 'sawtooth', 0]],
  repel: [[392, 0.08, 'sine', 0], [523, 0.08, 'sine', 0.08], [659, 0.12, 'sine', 0.16]],
  dawn: [[523, 0.12, 'sine', 0], [659, 0.12, 'sine', 0.12], [784, 0.2, 'sine', 0.24]],
  night: [[196, 0.3, 'sine', 0], [147, 0.3, 'sine', 0.05]],
  fireOut: [[330, 0.15, 'triangle', 0], [220, 0.2, 'triangle', 0.12]],
  won: [[523, 0.12, 'sine', 0], [659, 0.12, 'sine', 0.12], [784, 0.12, 'sine', 0.24], [1047, 0.3, 'sine', 0.36]],
  lost: [[392, 0.2, 'sawtooth', 0], [311, 0.2, 'sawtooth', 0.18], [233, 0.35, 'sawtooth', 0.36]],
};

export function createAudio() {
  let ctx = null;
  let unlocked = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      return ctx;
    } catch {
      return null;
    }
  }

  return {
    unlock() {
      unlocked = true;
      const c = ensure();
      if (c && c.state === 'suspended') c.resume().catch(() => {});
    },
    sfx(name) {
      if (!unlocked) return;
      const pattern = PATTERNS[name];
      if (!pattern) return;
      const c = ensure();
      if (!c) return;
      try {
        const now = c.currentTime;
        for (const [freq, dur, type, delay] of pattern) {
          const osc = c.createOscillator();
          const gain = c.createGain();
          osc.type = type;
          osc.frequency.value = freq;
          const t0 = now + delay;
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.exponentialRampToValueAtTime(0.12, t0 + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
          osc.connect(gain);
          gain.connect(c.destination);
          osc.start(t0);
          osc.stop(t0 + dur + 0.02);
        }
      } catch {
        // Audio is decoration; never break the game.
      }
    },
  };
}
