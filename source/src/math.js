// ============================================================================
// Orbital Math, Noise, Matrix Helpers & Procedural Spacecraft Mesh Builders
// ============================================================================
const { sin, cos, sqrt, abs, min, max, pow, exp, floor, ceil, PI, atan2, tan, hypot, sign } = Math;
const TAU = PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

function mkRng(seed = 4096) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rr = (rng, lo, hi) => lo + rng() * (hi - lo);

// Earth geometry in camera-local orbital frame
const EARTH_CENTER = [0, -254, -85];
const EARTH_RADIUS = 240;

function earthAltitude(x, y, z) {
  return hypot(x - EARTH_CENTER[0], y - EARTH_CENTER[1], z - EARTH_CENTER[2]) - EARTH_RADIUS;
}

// 4x4 Column-major matrices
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
function mat4FromEulerPos(px, py, pz, rx, ry, rz, sx, sy, sz, out = new Float32Array(16)) {
  const cy = cos(ry), syw = sin(ry);
  const cp = cos(rx), sp = sin(rx);
  const cr = cos(rz), sr = sin(rz);
  const r00 = cy * cr + syw * sp * sr, r10 = cp * sr, r20 = -syw * cr + cy * sp * sr;
  const r01 = -cy * sr + syw * sp * cr, r11 = cp * cr, r21 = syw * sr + cy * sp * cr;
  const r02 = syw * cp, r12 = -sp, r22 = cy * cp;
  out[0] = r00 * sx; out[1] = r10 * sx; out[2] = r20 * sx; out[3] = 0;
  out[4] = r01 * sy; out[5] = r11 * sy; out[6] = r21 * sy; out[7] = 0;
  out[8] = r02 * sz; out[9] = r12 * sz; out[10] = r22 * sz; out[11] = 0;
  out[12] = px; out[13] = py; out[14] = pz; out[15] = 1;
  return out;
}

// ---- Procedural Mesh Builder (pos + normal + color + matId) ----------------
// matId: 0=brushed aluminum/titanium, 1=gold Kapton foil, 2=solar panel, 3=charred nozzle/dark
class MeshPack {
  constructor() {
    this.pos = []; this.nor = []; this.col = []; this.mat = []; this.idx = [];
  }
  addBox(cx, cy, cz, hx, hy, hz, r, g, b, matId = 0, rx = 0, ry = 0, rz = 0) {
    const m = mat4FromEulerPos(cx, cy, cz, rx, ry, rz, 1, 1, 1);
    const faces = [
      [[0, 0, 1], [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]],
      [[0, 0, -1], [hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]],
      [[1, 0, 0], [hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]],
      [[-1, 0, 0], [-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]],
      [[0, 1, 0], [-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]],
      [[0, -1, 0], [-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]],
    ];
    for (const [n, ...pts] of faces) {
      const base = this.pos.length / 3;
      const nx = m[0] * n[0] + m[4] * n[1] + m[8] * n[2];
      const ny = m[1] * n[0] + m[5] * n[1] + m[9] * n[2];
      const nz = m[2] * n[0] + m[6] * n[1] + m[10] * n[2];
      for (const [x, y, z] of pts) {
        this.pos.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
        this.nor.push(nx, ny, nz);
        this.col.push(r, g, b);
        this.mat.push(matId);
      }
      this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  addLathe(rings, segs, r, g, b, matId = 0, rx = 0, ry = 0, rz = 0, tx = 0, ty = 0, tz = 0) {
    const m = mat4FromEulerPos(tx, ty, tz, rx, ry, rz, 1, 1, 1);
    const base = this.pos.length / 3;
    const localP = [], localI = [];
    for (const [y, rad] of rings) {
      for (let u = 0; u < segs; u++) {
        const a = (u / segs) * TAU;
        localP.push(cos(a) * rad, y, sin(a) * rad);
      }
    }
    for (let a = 0; a < rings.length - 1; a++) {
      for (let u = 0; u < segs; u++) {
        const u2 = (u + 1) % segs;
        const i0 = a * segs + u, i1 = a * segs + u2, i2 = (a + 1) * segs + u, i3 = (a + 1) * segs + u2;
        localI.push(i0, i2, i1, i1, i2, i3);
      }
    }
    const localN = new Float32Array(localP.length);
    for (let i = 0; i < localI.length; i += 3) {
      const a = localI[i] * 3, b0 = localI[i + 1] * 3, c = localI[i + 2] * 3;
      const ux = localP[b0] - localP[a], uy = localP[b0 + 1] - localP[a + 1], uz = localP[b0 + 2] - localP[a + 2];
      const vx = localP[c] - localP[a], vy = localP[c + 1] - localP[a + 1], vz = localP[c + 2] - localP[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      localN[a] += nx; localN[a + 1] += ny; localN[a + 2] += nz;
      localN[b0] += nx; localN[b0 + 1] += ny; localN[b0 + 2] += nz;
      localN[c] += nx; localN[c + 1] += ny; localN[c + 2] += nz;
    }
    for (let i = 0; i < localP.length; i += 3) {
      const x = localP[i], y = localP[i + 1], z = localP[i + 2];
      const nl = hypot(localN[i], localN[i + 1], localN[i + 2]) || 1;
      const nx = localN[i] / nl, ny = localN[i + 1] / nl, nz = localN[i + 2] / nl;
      this.pos.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
      this.nor.push(m[0] * nx + m[4] * ny + m[8] * nz, m[1] * nx + m[5] * ny + m[9] * nz, m[2] * nx + m[6] * ny + m[10] * nz);
      this.col.push(r, g, b);
      this.mat.push(matId);
    }
    for (const id of localI) this.idx.push(base + id);
  }
  finish() {
    return {
      pos: new Float32Array(this.pos),
      nor: new Float32Array(this.nor),
      col: new Float32Array(this.col),
      mat: new Float32Array(this.mat),
      idx: new Uint16Array(this.idx),
    };
  }
}
