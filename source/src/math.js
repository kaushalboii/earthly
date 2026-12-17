// ============================================================================
// Math, Noise, Rolling Meadow + Mountains (bt), Cushion Clumps & SDF Mesher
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
function noise3(x, y, z) {
  const ix = floor(x), iy = floor(y), iz = floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);
  const h = (a, b, c) => {
    const n = sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453123;
    return n - floor(n);
  };
  const c000 = h(ix, iy, iz), c100 = h(ix + 1, iy, iz);
  const c010 = h(ix, iy + 1, iz), c110 = h(ix + 1, iy + 1, iz);
  const c001 = h(ix, iy, iz + 1), c101 = h(ix + 1, iy, iz + 1);
  const c011 = h(ix, iy + 1, iz + 1), c111 = h(ix + 1, iy + 1, iz + 1);
  const x00 = lerp(c000, c100, ux), x10 = lerp(c010, c110, ux);
  const x01 = lerp(c001, c101, ux), x11 = lerp(c011, c111, ux);
  return lerp(lerp(x00, x10, uy), lerp(x01, x11, uy), uz);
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

// Pastoral foreground meadow + rolling hill mounds + distant tall mountain horizon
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

// Grass cushion clump Voronoi lookup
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

// Smooth minimum & SDF helper for sculpted sheep body / head / legs
function smin(a, b, k) {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
}
function sdEllipsoid(x, y, z, rx, ry, rz) {
  const k0 = hypot(x / rx, y / ry, z / rz);
  const k1 = hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 > 0 ? (k0 * (k0 - 1)) / k1 : -min(rx, ry, rz);
}

// Marching Tetrahedra iso-surface extractor -> smooth welded triangle mesh
// Returns { pos: Float32Array, nor: Float32Array, idx: Uint16Array/Uint32Array }
const TET_CORNERS = [
  [0, 5, 1, 6], [0, 1, 2, 6], [0, 2, 3, 6],
  [0, 3, 7, 6], [0, 7, 4, 6], [0, 4, 5, 6],
];
const CUBE_OFF = [
  [0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0],
  [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1],
];
function extractSDF(res, center, halfExtent, sdfFn) {
  const n = res + 1;
  const step = (halfExtent * 2) / res;
  const ox = center[0] - halfExtent, oy = center[1] - halfExtent, oz = center[2] - halfExtent;
  const vals = new Float32Array(n * n * n);
  for (let k = 0; k < n; k++) {
    const z = oz + k * step;
    for (let j = 0; j < n; j++) {
      const y = oy + j * step;
      for (let i = 0; i < n; i++) {
        vals[(k * n + j) * n + i] = sdfFn(ox + i * step, y, z);
      }
    }
  }
  const edgeMap = new Map();
  const pos = [], nor = [], idx = [];
  const gp = (i, j, k) => [ox + i * step, oy + j * step, oz + k * step];
  const getV = (i, j, k) => vals[(k * n + j) * n + i];
  const edgeVert = (a, b, va, vb) => {
    const ia = (a[2] * n + a[1]) * n + a[0];
    const ib = (b[2] * n + b[1]) * n + b[0];
    const key = ia < ib ? `${ia}_${ib}` : `${ib}_${ia}`;
    let vi = edgeMap.get(key);
    if (vi !== undefined) return vi;
    const t = abs(vb - va) > 1e-6 ? clamp(-va / (vb - va), 0, 1) : 0.5;
    const pa = gp(a[0], a[1], a[2]), pb = gp(b[0], b[1], b[2]);
    const px = lerp(pa[0], pb[0], t), py = lerp(pa[1], pb[1], t), pz = lerp(pa[2], pb[2], t);
    const e = 0.008;
    const nx = sdfFn(px + e, py, pz) - sdfFn(px - e, py, pz);
    const ny = sdfFn(px, py + e, pz) - sdfFn(px, py - e, pz);
    const nz = sdfFn(px, py, pz + e) - sdfFn(px, py, pz - e);
    const nl = hypot(nx, ny, nz) || 1;
    vi = pos.length / 3;
    pos.push(px, py, pz);
    nor.push(nx / nl, ny / nl, nz / nl);
    edgeMap.set(key, vi);
    return vi;
  };
  const emitTri = (a, b, c) => {
    // Ensure triangle winding matches outward normal
    const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
    const bx = pos[b * 3] - ax, by = pos[b * 3 + 1] - ay, bz = pos[b * 3 + 2] - az;
    const cx = pos[c * 3] - ax, cy = pos[c * 3 + 1] - ay, cz = pos[c * 3 + 2] - az;
    const fnx = by * cz - bz * cy, fny = bz * cx - bx * cz, fnz = bx * cy - by * cx;
    const dot = fnx * nor[a * 3] + fny * nor[a * 3 + 1] + fnz * nor[a * 3 + 2];
    if (dot >= 0) idx.push(a, b, c);
    else idx.push(a, c, b);
  };

  for (let k = 0; k < res; k++) {
    for (let j = 0; j < res; j++) {
      for (let i = 0; i < res; i++) {
        const cPos = CUBE_OFF.map(([dx, dy, dz]) => [i + dx, j + dy, k + dz]);
        const cVal = cPos.map(([cx, cy, cz]) => getV(cx, cy, cz));
        for (const tet of TET_CORNERS) {
          const inside = [], outside = [];
          for (const ci of tet) (cVal[ci] < 0 ? inside : outside).push(ci);
          if (inside.length === 0 || inside.length === 4) continue;
          if (inside.length === 1) {
            const a = inside[0], [b, c, d] = outside;
            emitTri(edgeVert(cPos[a], cPos[b], cVal[a], cVal[b]), edgeVert(cPos[a], cPos[c], cVal[a], cVal[c]), edgeVert(cPos[a], cPos[d], cVal[a], cVal[d]));
          } else if (inside.length === 3) {
            const a = outside[0], [b, c, d] = inside;
            emitTri(edgeVert(cPos[a], cPos[b], cVal[a], cVal[b]), edgeVert(cPos[a], cPos[d], cVal[a], cVal[d]), edgeVert(cPos[a], cPos[c], cVal[a], cVal[c]));
          } else {
            const [a, b] = inside, [c, d] = outside;
            const p0 = edgeVert(cPos[a], cPos[c], cVal[a], cVal[c]);
            const p1 = edgeVert(cPos[a], cPos[d], cVal[a], cVal[d]);
            const p2 = edgeVert(cPos[b], cPos[c], cVal[b], cVal[c]);
            const p3 = edgeVert(cPos[b], cPos[d], cVal[b], cVal[d]);
            emitTri(p0, p1, p3);
            emitTri(p0, p3, p2);
          }
        }
      }
    }
  }
  return {
    pos: new Float32Array(pos),
    nor: new Float32Array(nor),
    idx: pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx),
  };
}

// 4x4 Column-major matrix math
function mat4Perspective(fovRad, aspect, near, far, out = new Float32Array(16)) {
  const f = 1 / tan(fovRad * 0.5), nf = 1 / (near - far);
  out.fill(0);
  out[0] = f / aspect; out[5] = f;
  out[10] = (far + near) * nf; out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}
function mat4LookAt(eye, target, up, out = new Float32Array(16)) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let len = hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  len = hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}
function mat4Mul(a, b, out = new Float32Array(16)) {
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    out[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}
function mat4Invert(m, out = new Float32Array(16)) {
  const m00 = m[0], m01 = m[1], m02 = m[2], m03 = m[3];
  const m10 = m[4], m11 = m[5], m12 = m[6], m13 = m[7];
  const m20 = m[8], m21 = m[9], m22 = m[10], m23 = m[11];
  const m30 = m[12], m31 = m[13], m32 = m[14], m33 = m[15];
  const b00 = m00 * m11 - m01 * m10, b01 = m00 * m12 - m02 * m10;
  const b02 = m00 * m13 - m03 * m10, b03 = m01 * m12 - m02 * m11;
  const b04 = m01 * m13 - m03 * m11, b05 = m02 * m13 - m03 * m12;
  const b06 = m20 * m31 - m21 * m30, b07 = m20 * m32 - m22 * m30;
  const b08 = m20 * m33 - m23 * m30, b09 = m21 * m32 - m22 * m31;
  const b10 = m21 * m33 - m23 * m31, b11 = m22 * m33 - m23 * m32;
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return null;
  det = 1 / det;
  out[0] = (m11 * b11 - m12 * b10 + m13 * b09) * det;
  out[1] = (m02 * b10 - m01 * b11 - m03 * b09) * det;
  out[2] = (m31 * b05 - m32 * b04 + m33 * b03) * det;
  out[3] = (m22 * b04 - m21 * b05 - m23 * b03) * det;
  out[4] = (m12 * b08 - m10 * b11 - m13 * b07) * det;
  out[5] = (m00 * b11 - m02 * b08 + m03 * b07) * det;
  out[6] = (m32 * b02 - m30 * b05 - m33 * b01) * det;
  out[7] = (m20 * b05 - m22 * b02 + m23 * b01) * det;
  out[8] = (m10 * b10 - m11 * b08 + m13 * b06) * det;
  out[9] = (m01 * b08 - m00 * b10 - m03 * b06) * det;
  out[10] = (m30 * b04 - m31 * b02 + m33 * b00) * det;
  out[11] = (m21 * b02 - m20 * b04 - m23 * b00) * det;
  out[12] = (m11 * b07 - m10 * b09 - m12 * b06) * det;
  out[13] = (m00 * b09 - m01 * b07 + m02 * b06) * det;
  out[14] = (m31 * b01 - m30 * b03 - m32 * b00) * det;
  out[15] = (m20 * b03 - m21 * b01 + m22 * b00) * det;
  return out;
}
function unprojectPoint(ndcX, ndcY, ndcZ, invVP, out = [0, 0, 0]) {
  const x = invVP[0] * ndcX + invVP[4] * ndcY + invVP[8] * ndcZ + invVP[12];
  const y = invVP[1] * ndcX + invVP[5] * ndcY + invVP[9] * ndcZ + invVP[13];
  const z = invVP[2] * ndcX + invVP[6] * ndcY + invVP[10] * ndcZ + invVP[14];
  const w = invVP[3] * ndcX + invVP[7] * ndcY + invVP[11] * ndcZ + invVP[15] || 1;
  out[0] = x / w; out[1] = y / w; out[2] = z / w;
  return out;
}
