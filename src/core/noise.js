// Deterministic gradient noise shared by gameplay (this file) and the terrain shader
// (render/terrainGL.js holds a bit-identical GLSL port). Both sides must agree so that the
// shorelines you see are exactly where you get blocked. Keep the two in sync when editing.

/** 32-bit integer hash of a lattice point (uint result). */
export function hashU(ix, iy, seed) {
  let h = Math.imul(ix | 0, 0x8da6b343) ^ Math.imul(iy | 0, 0xd8163841) ^ Math.imul(seed | 0, 0xcb1ab31f);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  h ^= h >>> 15;
  return h >>> 0;
}

const R2 = Math.SQRT1_2;
const GX = [1, -1, 0, 0, R2, -R2, R2, -R2];
const GY = [0, 0, 1, -1, R2, R2, -R2, -R2];

/** Perlin-style gradient noise, roughly in [0, 1] (centred on 0.5). */
export function pnoise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  let h = hashU(xi, yi, seed) & 7;
  const a = GX[h] * fx + GY[h] * fy;
  h = hashU(xi + 1, yi, seed) & 7;
  const b = GX[h] * (fx - 1) + GY[h] * fy;
  h = hashU(xi, yi + 1, seed) & 7;
  const c = GX[h] * fx + GY[h] * (fy - 1);
  h = hashU(xi + 1, yi + 1, seed) & 7;
  const d = GX[h] * (fx - 1) + GY[h] * (fy - 1);
  return 0.5 + 0.75 * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v);
}

/** Fractal sum of pnoise, normalised to roughly [0, 1]. */
export function fbm2(x, y, seed, octaves) {
  let sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += pnoise(x, y, seed + i * 1013) * amp;
    norm += amp; amp *= 0.5;
    x = x * 2.03 + 17.17; y = y * 2.03 - 7.31;
  }
  return sum / norm;
}

/** Domain-warped fbm: organic coastlines and rivers instead of round blobs. */
export function warped(x, y, seed, scale, warp, octaves) {
  const px = x / scale, py = y / scale;
  const wx = fbm2(px * 1.3 + 5.2, py * 1.3 + 1.3, seed + 101, 3) - 0.5;
  const wy = fbm2(px * 1.3 + 1.7, py * 1.3 + 9.2, seed + 202, 3) - 0.5;
  return fbm2(px + wx * warp, py + wy * warp, seed, octaves);
}
