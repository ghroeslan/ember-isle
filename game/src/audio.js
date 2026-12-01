// Tiny synthesised effects: a few oscillator blips, no audio files and no network.
// Sound is decoration — every call is guarded, so a browser without audio still plays.

export function createAudio() {
  let ctx = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      return null;
    }
    return ctx;
  }

  function blip(freq, dur, type, vol) {
    const ac = ensure();
    if (!ac) return;
    try {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + dur);
    } catch {
      // Sound never blocks the game.
    }
  }

  return {
    unlock() {
      ensure();
    },
    chop() {
      blip(180, 0.08, 'square', 0.04);
    },
    pickup() {
      blip(660, 0.09, 'sine', 0.05);
      blip(880, 0.12, 'sine', 0.04);
    },
    hurt() {
      blip(140, 0.18, 'sawtooth', 0.06);
    },
    build() {
      blip(330, 0.1, 'triangle', 0.05);
      blip(495, 0.14, 'triangle', 0.04);
    },
    wolf() {
      blip(90, 0.3, 'sawtooth', 0.04);
    },
  };
}
