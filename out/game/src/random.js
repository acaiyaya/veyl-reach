export function mulberry32(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(value ^ (value >>> 15), value | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export const between = (rng, min, max) => min + rng() * (max - min);
export const integer = (rng, min, max) => Math.floor(between(rng, min, max + 1));
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const lerp = (a, b, amount) => a + (b - a) * amount;
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
