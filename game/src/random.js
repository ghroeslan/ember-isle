// A tiny seeded generator (mulberry32). The same seed always deals the same island,
// so a screenshot staged from a seed is the same frame on every run. The seed is kept
// on the returned object so the world can rebuild from it after a reset.

export function createRandom(seed) {
  let a = seed >>> 0;
  const seedValue = a;

  function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  return {
    seed: seedValue,
    next,
    /** A float in [min, max). */
    range(min, max) {
      return min + next() * (max - min);
    },
    /** An integer in [min, max], both ends included. */
    int(min, max) {
      return Math.floor(min + next() * (max - min + 1));
    },
    /** One value out of the given list. */
    pick(values) {
      return values[Math.floor(next() * values.length)];
    },
  };
}
