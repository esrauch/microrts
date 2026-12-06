/**
 * Small deterministic PRNG (xorshift32) for headless run, arena, and offer generation.
 */
export interface Rng {
  /** Uniform float in `[0, 1)`. */
  next(): number;
  /** Uniform integer in `[0, max - 1]`. */
  int(max: number): number;
  /** Pick one item from a non-empty array. */
  pick<T>(items: readonly T[]): T;
  /** Current internal 32-bit state (serializable). */
  state(): number;
}

export function createRng(seed: number): Rng {
  let s = seed >>> 0 || 0x9e3779b9;
  const next = (): number => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
  return {
    next,
    int(max: number): number {
      if (max <= 0) return 0;
      return Math.floor(next() * max);
    },
    pick<T>(items: readonly T[]): T {
      const item = items[Math.floor(next() * items.length)];
      if (item === undefined) {
        throw new Error('Rng.pick called on empty array');
      }
      return item;
    },
    state: () => s >>> 0,
  };
}
