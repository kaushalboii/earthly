// ============================================================================
// World Geometry: Terrain Grid, Woolgathering Grass Layers, Daisies & Birds
// ============================================================================
import {
  sin, cos, sqrt, abs, min, max, pow, exp, floor, PI, TAU, atan2, hypot,
  clamp, mkRng, rr, hash2, fbm2, smoothstep, terrainY, terrainN, grassClump, grassPatch,
} from './math.js';

const WIND_DIR = (() => {
  const x = -0.88, z = 0.47;
  const inv = 1 / hypot(x, z);
  return [x * inv, z * inv];
})();

const DYN_BOUNDS = [-48, -48, 96, 96];

function buildTerrainGeometry() {
  // Fine foreground + rolling logarithmic grid centered around Samurai/camera in shader
  const nx = 180, nz = 180;
  const size = 260;
  const verts = new Float32Array((nx + 1) * (nz + 1) * 3);
  let p = 0;
  for (let j = 0; j <= nz; j++) {
    const tz = (j / nz) * 2 - 1;
    const z = Math.sign(tz) * pow(abs(tz), 1.55) * size;
    for (let i = 0; i <= nx; i++) {
      const tx = (i / nx) * 2 - 1;
      const x = Math.sign(tx) * pow(abs(tx), 1.55) * size;
      verts[p++] = x; verts[p++] = 0; verts[p++] = z;
    }
  }
  const indices = new Uint32Array(nx * nz * 6);
  let k = 0;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      indices[k++] = a; indices[k++] = b; indices[k++] = c;
      indices[k++] = b; indices[k++] = d; indices[k++] = c;
    }
  }
  return { verts, indices };
}

function buildBladeGeometry(segs) {
  const verts = [];
  const indices = [];
  for (let i = 0; i <= segs; i++) {
    const y = i / segs;
    verts.push(-1, y, 1, y);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  return { verts: new Float32Array(verts), indices: new Uint16Array(indices) };
}

// Exact Woolgathering clump + patch botanical blade attributes inside wrapping tile
function buildGrassLayers(grassMul = 1.0) {
  const rng = mkRng(7717);

  const packTile = (count, span, dense) => {
    const pos = new Float32Array(count * 3);   // x, span, z
    const shape = new Float32Array(count * 4); // H, W, yaw, lean
    const motion = new Float32Array(count * 4); // outAng, seed, shadePacked, clumpPhase

    for (let i = 0; i < count; i++) {
      const x = rr(rng, -span * 0.5, span * 0.5);
      const z = rr(rng, -span * 0.5, span * 0.5);
      const cl = grassClump(x, z);
      const pt = grassPatch(x, z);
      const isOuter = cl.rootRatio > 0.9;
      const isLush = !isOuter && cl.posture < 0.32 ? 1 : 0;
      const isFlat = !dense && (isOuter || cl.posture > 0.76) ? 1 : 0;

      const sec = floor(((cl.angle + PI) / TAU) * 6);
      const u = hash2(cl.phase * 7.1 + sec * 3.7, cl.tone * 19.3 + sec * 1.9);
      const f = (u - 0.5) * 1.3;
      const pScale = 0.86 + hash2(u * 11.3, sec * 5.1) * 0.34;
      const g = isFlat ? 0.44 : 0.9, m = isFlat ? 0.2 : 0.36;
      const ang = cl.flow + sin(cl.angle * 2 + cl.phase) * g + sin(cl.angle * 5 - cl.phase * 0.72) * m + f;
      const radX = cl.dist > 0.01 ? cl.dx / cl.dist : cos(ang);
      const radZ = cl.dist > 0.01 ? cl.dz / cl.dist : sin(ang);
      const bx = cos(ang) * 0.76 + radX * 0.24, bz = sin(ang) * 0.76 + radZ * 0.24;
      const wild = rng() < 0.3 + isFlat * 0.1 ? 1 : 0;
      const outAng = atan2(bz, bx) + (rng() - 0.5) * (isFlat ? 0.55 : 0.78) + wild * (rng() - 0.5) * 2;
      const macro = fbm2(x * 0.055 + 3, z * 0.055 - 7, 3);
      const roll = rng();
      const isStray = !dense && roll > 0.89;
      const isShort = roll < 0.18;

      const B = isLush ? 1.22 : isFlat ? 0.82 : 0.98;
      const V = pow(max(0, 1 - min(1, cl.rootRatio)), 1.15);
      const X = 0.9 + sin(cl.angle * 2 + cl.phase) * 0.12 + sin(cl.angle * 5 - cl.phase * 0.7) * 0.07;

      let H = rr(rng, 0.32, 0.58) * B * pScale * X * (0.78 + 0.52 * macro);
      if (isStray) H *= rr(rng, 1.42, 1.95);
      else if (isShort) H *= rr(rng, 0.66, 0.84);

      const width = rr(rng, 0.013, 0.022) * (isLush ? 1.08 : 0.96) * (dense ? 1.25 : 1.0) * (1 + (1 - grassMul) * 0.3);
      const lean = clamp(0.18 + 0.38 * (1 - V) + (isFlat ? 0.35 : 0) + (rng() - 0.5) * 0.18, 0.12, 1.02);
      const yaw = outAng + PI * 0.5 + (rng() - 0.5) * 0.85;
      const roll2 = rng();
      const shadeBase = clamp(cl.tone * 0.5 + pt.id * 0.18 + rng() * 0.28 + (roll2 > 0.72 ? 0.22 : 0) - (roll2 < 0.14 ? 0.14 : 0), 0.03, 0.97);
      const shadePacked = isStray ? 2 + shadeBase : isFlat ? 1 + shadeBase : shadeBase;

      pos[i * 3] = x; pos[i * 3 + 1] = span; pos[i * 3 + 2] = z;
      shape[i * 4] = H; shape[i * 4 + 1] = width; shape[i * 4 + 2] = yaw; shape[i * 4 + 3] = lean;
      motion[i * 4] = outAng; motion[i * 4 + 1] = rng(); motion[i * 4 + 2] = shadePacked; motion[i * 4 + 3] = cl.phase;
    }
    return { pos, shape, motion, count };
  };

  return {
    near: packTile(Math.round(58000 * grassMul), 36.0, false),
    far: packTile(Math.round(92000 * grassMul), 92.0, true),
  };
}

function buildDaisyGeometry() {
  const pos = [], part = [], idx = [];
  for (let i = 0; i <= 4; i++) {
    pos.push(-1, i / 4, 1, i / 4);
    part.push(0, 0);
  }
  for (let i = 0; i < 4; i++) {
    const o = i * 2;
    idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
  }
  const base = pos.length / 2;
  pos.push(-1, -1, 1, -1, 1, 1, -1, 1);
  part.push(1, 1, 1, 1);
  idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  return { pos: new Float32Array(pos), part: new Float32Array(part), idx: new Uint16Array(idx) };
}

function buildDaisyInstances(grassMul = 1.0) {
  const rng = mkRng(3301);
  const count = Math.round(3200 * grassMul);
  const span = 54.0;
  const root = new Float32Array(count * 3);
  const params = new Float32Array(count * 4);
  let i = 0, tries = 0;
  while (i < count && tries++ < count * 12) {
    const x = rr(rng, -span * 0.5, span * 0.5);
    const z = rr(rng, -span * 0.5, span * 0.5);
    const cluster = fbm2(x * 0.14 + 9, z * 0.14 + 4, 2);
    if (cluster < 0.44 && rng() > 0.22) continue;
    root[i * 3] = x; root[i * 3 + 1] = span; root[i * 3 + 2] = z;
    params[i * 4] = rr(rng, 0.34, 0.62);
    params[i * 4 + 1] = rr(rng, 0.022, 0.038);
    params[i * 4 + 2] = rng();
    params[i * 4 + 3] = rng() < 0.22 ? 1 : 0;
    i++;
  }
  return {
    root: root.subarray(0, i * 3),
    params: params.subarray(0, i * 4),
    count: i,
  };
}

function buildBirdInstances() {
  const rng = mkRng(912);
  const count = 36;
  const centerR = new Float32Array(count * 4);
  const info = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    centerR[i * 4] = rr(rng, -35, 25);
    centerR[i * 4 + 1] = rr(rng, 16, 38);
    centerR[i * 4 + 2] = rr(rng, -135, -55);
    centerR[i * 4 + 3] = rr(rng, 10, 30);
    info[i * 4] = rr(rng, 0, TAU);
    info[i * 4 + 1] = rr(rng, 0.09, 0.22) * (rng() < 0.5 ? 1 : -1);
    info[i * 4 + 2] = rr(rng, 0.32, 0.68);
    info[i * 4 + 3] = rr(rng, 5.5, 9.2);
  }
  return { centerR, info, count };
}

export {
  WIND_DIR, DYN_BOUNDS,
  buildTerrainGeometry, buildBladeGeometry, buildGrassLayers,
  buildDaisyGeometry, buildDaisyInstances, buildBirdInstances,
};
