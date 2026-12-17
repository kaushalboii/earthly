// ============================================================================
// Math, Noise, Woolgathering Rolling Meadow + Mountain Horizon & Grass Clumps
// ============================================================================
const { sin, cos, sqrt, abs, min, max, pow, exp, floor, ceil, PI, atan2, tan, hypot, sign } = Math;
const TAU = PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

// Seeded PRNG (mulberry32)
function mkRng(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rr = (rng, lo, hi) => lo + rng() * (hi - lo);

function hash2(ix, iz) {
  const h = sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return h - floor(h);
}
function noise2(x, z) {
  const ix = floor(x), iz = floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
function fbm2(x, z, oct = 4) {
  let v = 0, amp = 0.5;
  for (let i = 0; i < oct; i++) {
    v += amp * noise2(x, z);
    x = x * 2.03 + 17.1;
    z = z * 2.03 + 9.3;
    amp *= 0.5;
  }
  return v;
}

function mound(x, z, cx, cz, rx, rz, ang, amp) {
  const c = cos(ang), s = sin(ang);
  const dx = x - cx, dz = z - cz;
  const u = (dx * c - dz * s) / rx;
  const v = (dx * s + dz * c) / rz;
  return amp * exp(-(u * u + v * v));
}

function ridgeLine(x) {
  return -5.8 - 0.1 * x + 0.55 * sin(x * 0.28 + 0.8);
}

// Exact Woolgathering pastoral foreground meadow + rolling hill mounds + alpine horizon
function terrainY(x, z) {
  let y = 0;
  const rl = ridgeLine(x);
  const fg = smoothstep(rl - 8, rl + 2, z);
  y += fg * (1.85 + 0.05 * x + 0.22 * sin(x * 0.35));

  const mid = smoothstep(-12, -56, z) * (1 - smoothstep(-58, -92, z));
  const bias = smoothstep(24, -34, x);
  y += mid * (1.1 + 3.0 * bias);

  y += mound(x, z, -30, -52, 22, 16, 0.3, 3.2);
  y += mound(x, z, -12, -46, 13, 11, -0.2, 1.35);
  y += mound(x, z, -19, -30, 11, 9, 0.4, 0.95);
  y += mound(x, z, -4, -31, 10, 8, 0.1, -0.85);
  y += mound(x, z, 6, -49, 14, 11, -0.3, 1.65);
  y += mound(x, z, 17, -36, 12, 9, 0.2, 0.85);
  y += mound(x, z, 25, -50, 15, 11, -0.15, -0.75);

  const tussock = smoothstep(-6, -15, z) * (1 - smoothstep(-56, -78, z));
  y += tussock * (fbm2(x * 0.075 + 4.2, z * 0.075 - 2.1, 3) - 0.48) * 2.1;
  y += tussock * (fbm2(x * 0.18 - 3.7, z * 0.18 + 6.4, 2) - 0.5) * 0.62;
  y -= 9.2 * smoothstep(-58, -96, z);

  // Mid-distant sweeping hills
  y += mound(x, z, -110, -148, 86, 44, 0.36, 28);
  y += mound(x, z, 112, -168, 98, 52, -0.4, 28);
  y += mound(x, z, -14, -238, 155, 58, 0.06, 29);
  y += mound(x, z, 200, -300, 128, 70, -0.2, 38);
  y += mound(x, z, -220, -290, 122, 64, 0.3, 36);

  // Far horizon alpine range
  const farRange = smoothstep(-330, -580, z);
  y += farRange * (68 + 20 * sin(x * 0.007 + 1.1) + 10 * sin(x * 0.019 + 0.3) + 5 * sin(x * 0.043 + 2));
  const crag = smoothstep(-75, -200, z);
  y += (fbm2(x * 0.045, z * 0.045, 3) - 0.5) * (0.55 + 3 * crag);
  const ridged = 1 - abs(fbm2(x * 0.018 + 5, z * 0.03 - 3, 4) * 2 - 1);
  y += crag * ridged * ridged * 4.5;
  return y;
}

function terrainN(x, z, out = [0, 1, 0]) {
  const e = 0.35;
  const dx = terrainY(x - e, z) - terrainY(x + e, z);
  const dz = terrainY(x, z - e) - terrainY(x, z + e);
  const dy = 2 * e;
  const inv = 1 / hypot(dx, dy, dz);
  out[0] = dx * inv; out[1] = dy * inv; out[2] = dz * inv;
  return out;
}

// Exact Woolgathering grass cushion clump Voronoi lookup
const CLUMP_CELL = 1.55;
function grassClump(x, z) {
  const ix = floor(x / CLUMP_CELL), iz = floor(z / CLUMP_CELL);
  let bestD2 = 1e9, sx = 0, sz = 0, o = 0, c = 0, l = 0;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx, cz = iz + dz;
      const T = hash2(cx * 17.13 + 0.5, cz * 31.7 + 0.5);
      const A = hash2(cx * 9.71 + 3.5, cz * 13.3 + 7.5);
      const C = hash2(cx * 23.4 + 11.1, cz * 5.9 + 2.3);
      const px = (cx + 0.14 + 0.72 * T) * CLUMP_CELL;
      const pz = (cz + 0.14 + 0.72 * A) * CLUMP_CELL;
      const ang = C * PI;
      const ca = cos(ang), sa = sin(ang);
      const u = (x - px) * ca - (z - pz) * sa;
      const v = ((x - px) * sa + (z - pz) * ca) * (0.74 + 0.48 * A);
      const d2 = u * u + v * v;
      if (d2 < bestD2) { bestD2 = d2; sx = px; sz = pz; o = T; c = A; l = C; }
    }
  }
  const dx = x - sx, dz = z - sz;
  const dist = sqrt(bestD2);
  const angle = atan2(dz, dx);
  const phase = o * TAU;
  const petal = 1 + sin(angle * 3 + phase) * 0.18 + sin(angle * 5 - phase * 0.63) * 0.11;
  const rad = (0.64 + 0.4 * c) * petal;
  return {
    dx, dz, angle, dist,
    rootRatio: min(1.2, dist / (CLUMP_CELL * 0.58 * rad)),
    phase, posture: l, tone: o * 0.6 + c * 0.4, flow: (c - 0.5) * 3.2,
  };
}

function grassPatch(x, z) {
  const ix = floor(x / 0.56), iz = floor(z / 0.56);
  let best = 1e9, id = 0;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx, cz = iz + dz;
      const a = hash2(cx * 13.7 + 1.1, cz * 29.3 + 2.7);
      const b = hash2(cx * 19.1 + 5.3, cz * 7.9 + 8.1);
      const px = (cx + 0.18 + 0.64 * a) * 0.56;
      const pz = (cz + 0.18 + 0.64 * b) * 0.56;
      const d = hypot(x - px, z - pz);
      if (d < best) { best = d; id = a * 0.5 + b * 0.5; }
    }
  }
  return { dist: best, id };
}

export {
  sin, cos, sqrt, abs, min, max, pow, exp, floor, ceil, PI, TAU, atan2, tan, hypot, sign,
  clamp, lerp, smoothstep, mkRng, rr, hash2, noise2, fbm2, terrainY, terrainN, grassClump, grassPatch,
};
