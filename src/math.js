// ============================================================================
// math, noise, terrain heightfield, and procedural mesh builder
// ============================================================================
const { sin, cos, sqrt, min, max, abs, floor, ceil, PI, pow, atan2, hypot, exp, round } = Math;
const TAU = PI * 2;

let _seed = 20261204;
const rseed = (s) => { _seed = (20261204 + Math.imul(s, 7919)) | 0; };
const rnd = () => {
  _seed = (_seed + 0x6D2B79F5) | 0;
  let t = Math.imul(_seed ^ (_seed >>> 15), 1 | _seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const rr = (a, b) => a + (b - a) * rnd();
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const ihash2 = (x, z) => {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const vnoise2 = (x, z) => {
  const ix = floor(x), iz = floor(z);
  let fx = x - ix, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx);
  fz = fz * fz * (3 - 2 * fz);
  const a = mix(ihash2(ix, iz), ihash2(ix + 1, iz), fx);
  const b = mix(ihash2(ix, iz + 1), ihash2(ix + 1, iz + 1), fx);
  return mix(a, b, fz);
};

const fbm2 = (x, z, oct = 4) => {
  let a = 0.5, s = 0, norm = 0;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise2(x, z);
    norm += a;
    x = x * 2.03 + 17.1;
    z = z * 2.03 + 31.7;
    a *= 0.5;
  }
  return s / norm;
};

// Zone blend: 0 = golden prairie (south), 1 = violet flower meadow (north)
function meadowMask(x, z) {
  const w = (fbm2(x * 0.025 + 4.1, z * 0.025 - 2.3, 3) - 0.5) * 18;
  return sstep(10, -14, z + w);
}

// Continuous world terrain heightfield (meters)
function terrainY(x, z) {
  const roll = (fbm2(x * 0.011 + 3.2, z * 0.011 - 1.7, 4) - 0.5) * 3.8;
  const micro = (fbm2(x * 0.055 - 8.4, z * 0.055 + 5.1, 3) - 0.5) * 0.55;
  // Gentle horizon depression in the north meadow & slight ridge behind farmhouse
  const basin = -0.8 * sstep(15, -35, z) + 0.65 * sstep(25, 65, z);
  // Subtle dirt track flattening near farmhouse (-9, 42) and truck (5.5, 46)
  const houseFlat = sstep(14, 4, hypot(x + 9, z - 42));
  const truckFlat = sstep(9, 3, hypot(x - 5.5, z - 46));
  const flat = max(houseFlat, truckFlat);
  // Outer rim rises softly far away so the world never looks clipped
  const r = hypot(x, z);
  const rim = pow(sstep(135, 240, r), 1.6) * 14.0;
  const raw = roll + micro + basin;
  return mix(raw, 0.45, flat * 0.85) + rim;
}

function terrainN(x, z) {
  const e = 0.4;
  const hx = terrainY(x - e, z) - terrainY(x + e, z);
  const hz = terrainY(x, z - e) - terrainY(x, z + e);
  const l = hypot(hx, 2 * e, hz) || 1;
  return [hx / l, (2 * e) / l, hz / l];
}

// ---------------------------------------------------------------- procedural mesh builder
// Vertex layout (32 bytes / 8 floats): px, py, pz, nx, ny, nz, matId, extra (ao / emissive)
class MeshBuilder {
  constructor() {
    this.v = [];
    this.i = [];
  }
  get nv() { return this.v.length / 8; }
  addVert(x, y, z, nx, ny, nz, mat, extra = 1) {
    const idx = this.nv;
    this.v.push(x, y, z, nx, ny, nz, mat, extra);
    return idx;
  }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }

  // Axis-aligned or oriented box with crisp face normals
  box(cx, cy, cz, sx, sy, sz, mat, extra = 1, rx = 0, ry = 0, rz = 0) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const cX = cos(rx), sX = sin(rx), cY = cos(ry), sY = sin(ry), cZ = cos(rz), sZ = sin(rz);
    const xf = (x, y, z, isDir) => {
      // Z -> X -> Y Euler
      let x1 = x * cZ - y * sZ, y1 = x * sZ + y * cZ, z1 = z;
      let y2 = y1 * cX - z1 * sX, z2 = y1 * sX + z1 * cX, x2 = x1;
      let x3 = x2 * cY + z2 * sY, z3 = -x2 * sY + z2 * cY, y3 = y2;
      return isDir ? [x3, y3, z3] : [x3 + cx, y3 + cy, z3 + cz];
    };
    const faces = [
      [[0, 0, 1], [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]],
      [[0, 0, -1], [hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]],
      [[1, 0, 0], [hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]],
      [[-1, 0, 0], [-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]],
      [[0, 1, 0], [-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]],
      [[0, -1, 0], [-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]],
    ];
    for (const f of faces) {
      const n = xf(f[0][0], f[0][1], f[0][2], true);
      const base = this.nv;
      for (let k = 1; k <= 4; k++) {
        const p = xf(f[k][0], f[k][1], f[k][2], false);
        this.addVert(p[0], p[1], p[2], n[0], n[1], n[2], mat, extra);
      }
      this.quad(base, base + 1, base + 2, base + 3);
    }
  }

  // Smooth UV sphere or ellipsoid
  ellipsoid(cx, cy, cz, rx, ry, rz, segU, segV, mat, extra = 1, rotX = 0, rotY = 0) {
    const base = this.nv;
    const cX = cos(rotX), sX = sin(rotX), cY = cos(rotY), sY = sin(rotY);
    for (let iv = 0; iv <= segV; iv++) {
      const v = (iv / segV) * PI;
      const sv = sin(v), cv = cos(v);
      for (let iu = 0; iu <= segU; iu++) {
        const u = (iu / segU) * TAU;
        const cu = cos(u), su = sin(u);
        let px = sv * cu * rx, py = cv * ry, pz = sv * su * rz;
        let nx = sv * cu / rx, ny = cv / ry, nz = sv * su / rz;
        // rotate X then Y
        const py1 = py * cX - pz * sX, pz1 = py * sX + pz * cX;
        const px2 = px * cY + pz1 * sY, pz2 = -px * sY + pz1 * cY;
        const ny1 = ny * cX - nz * sX, nz1 = ny * sX + nz * cX;
        const nx2 = nx * cY + nz1 * sY, nz2 = -nx * sY + nz1 * cY;
        const nl = hypot(nx2, ny1, nz2) || 1;
        this.addVert(cx + px2, cy + py1, cz + pz2, nx2 / nl, ny1 / nl, nz2 / nl, mat, extra);
      }
    }
    const row = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = base + iv * row + iu;
        this.quad(a, a + row, a + row + 1, a + 1);
      }
    }
  }

  // Cylinder between two 3D endpoints
  limb(ax, ay, az, bx, by, bz, r0, r1, seg, mat, extra = 1) {
    let dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = hypot(dx, dy, dz) || 1;
    dx /= len; dy /= len; dz /= len;
    let ux = abs(dy) < 0.9 ? 0 : 1, uy = abs(dy) < 0.9 ? 1 : 0, uz = 0;
    let rx = uy * dz - uz * dy, ry = uz * dx - ux * dz, rz = ux * dy - uy * dx;
    const rl = hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
    ux = dy * rz - dz * ry; uy = dz * rx - dx * rz; uz = dx * ry - dy * rx;
    const base = this.nv;
    for (let s = 0; s <= 1; s++) {
      const r = s ? r1 : r0;
      const cx = s ? bx : ax, cy = s ? by : ay, cz = s ? bz : az;
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * TAU, ca = cos(a), sa = sin(a);
        const nx = rx * ca + ux * sa, ny = ry * ca + uy * sa, nz = rz * ca + uz * sa;
        this.addVert(cx + nx * r, cy + ny * r, cz + nz * r, nx, ny, nz, mat, extra);
      }
    }
    const row = seg + 1;
    for (let i = 0; i < seg; i++) this.quad(base + i, base + i + 1, base + row + i + 1, base + row + i);
  }

  // Triangular prism (gable roof)
  prism(cx, cy, cz, w, h, d, mat, extra = 1, yaw = 0) {
    const hw = w * 0.5, hd = d * 0.5;
    const cY = cos(yaw), sY = sin(yaw);
    const xf = (x, y, z, isDir) => {
      const rx = x * cY + z * sY, rz = -x * sY + z * cY;
      return isDir ? [rx, y, rz] : [cx + rx, cy + y, cz + rz];
    };
    const sl = hypot(hw, h) || 1;
    const addFace = (pts, n) => {
      const nn = xf(n[0], n[1], n[2], true);
      const base = this.nv;
      for (const pt of pts) {
        const p = xf(pt[0], pt[1], pt[2], false);
        this.addVert(p[0], p[1], p[2], nn[0], nn[1], nn[2], mat, extra);
      }
      if (pts.length === 3) this.tri(base, base + 1, base + 2);
      else this.quad(base, base + 1, base + 2, base + 3);
    };
    // Left slope, right slope, bottom, front gable, back gable
    addFace([[-hw, 0, hd], [0, h, hd], [0, h, -hd], [-hw, 0, -hd]], [-h / sl, hw / sl, 0]);
    addFace([[0, h, hd], [hw, 0, hd], [hw, 0, -hd], [0, h, -hd]], [h / sl, hw / sl, 0]);
    addFace([[-hw, 0, -hd], [hw, 0, -hd], [hw, 0, hd], [-hw, 0, hd]], [0, -1, 0]);
    addFace([[-hw, 0, hd], [hw, 0, hd], [0, h, hd]], [0, 0, 1]);
    addFace([[hw, 0, -hd], [-hw, 0, -hd], [0, h, -hd]], [0, 0, -1]);
  }

  build() {
    return {
      vb: new Float32Array(this.v),
      ib: new Uint32Array(this.i),
      ni: this.i.length,
    };
  }
}
