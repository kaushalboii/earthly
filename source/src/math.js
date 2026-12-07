// ============================================================================
// math, noise, terrain heightfield, and procedural mesh builders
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

const fract = (v) => v - floor(v);
const h12 = (x, z) => {
  let qx = fract(x * 123.34), qy = fract(z * 456.21);
  const d = qx * (qx + 45.32) + qy * (qy + 45.32);
  qx += d; qy += d;
  return fract(qx * qy);
};
const vnoise2 = (x, z) => {
  const ix = floor(x), iz = floor(z);
  let fx = x - ix, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  return mix(
    mix(h12(ix, iz), h12(ix + 1, iz), fx),
    mix(h12(ix, iz + 1), h12(ix + 1, iz + 1), fx),
    fz
  );
};
const fbm2 = (x, z, oct = 4) => {
  let a = 0.5, s = 0, norm = 0;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise2(x, z);
    norm += a;
    const nx = x * 1.6 + z * 1.2 + 13.7;
    const nz = -x * 1.2 + z * 1.6 + 29.3;
    x = nx; z = nz; a *= 0.5;
  }
  return s / norm;
};
const ridge2 = (x, z, oct = 4) => {
  let a = 0.5, s = 0, norm = 0;
  for (let i = 0; i < oct; i++) {
    const v = 1.0 - abs(vnoise2(x, z) * 2.0 - 1.0);
    s += a * v * v;
    norm += a;
    const nx = x * 1.65 + z * 1.15 + 11.7;
    const nz = -x * 1.15 + z * 1.65 + 23.3;
    x = nx; z = nz; a *= 0.5;
  }
  return s / norm;
};

// Infinite continuous terrain heightfield (mirrored identically on GPU in W_COMMON):
// - Undulating endless grassy hills & distant ranges everywhere you roam
// - Foreground meadow ridge, hollow mist valley, and signature massif at z ~ -245
function terrainY(x, z) {
  const worldRoll = (fbm2(x * 0.0085 + 7.1, z * 0.0085 + 3.4, 3) - 0.5) * 14.0;
  const fgRoll = (fbm2(x * 0.024 + 2.1, z * 0.024 - 1.4, 3) - 0.5) * 2.2;
  const micro = (vnoise2(x * 0.16, z * 0.16) - 0.5) * 0.22;
  const roninMound = exp(-pow(hypot(x + 2.4, z + 11.5) / 16.0, 2.0)) * 0.95;
  const valleyDip = -9.0 * sstep(-22, -65, z) * (1.0 - sstep(-145, -210, z));

  const mz = (z + 245.0) / 72.0;
  const zMask = exp(-mz * mz);
  const mx = (x + 115.0) / 195.0;
  const xShape = x < -115.0 ? exp(-pow(mx * 1.4, 2.0)) : exp(-pow(mx * 0.88, 2.0));
  const crag = ridge2(x * 0.011 + 4.3, z * 0.011 - 2.1, 6);
  const subCrag = ridge2(x * 0.032 - 1.7, z * 0.032 + 5.1, 4);
  const mtnDetail = 0.68 + 0.32 * crag + 0.12 * subCrag;
  const mountain = 96.0 * zMask * xShape * mtnDetail;

  const farHills = max(0, ridge2(x * 0.0045 - 9.2, z * 0.0045 + 6.3, 4) - 0.38) * 62.0 * sstep(220, 420, hypot(x, z));
  const startBlend = 1.0 - sstep(25, 110, hypot(x, z + 10));
  return worldRoll * (1.0 - startBlend * 0.85) + (fgRoll + micro) * (0.4 + 0.6 * startBlend) + roninMound + valleyDip + mountain + farHills;
}

function terrainN(x, z) {
  const e = 0.5;
  const hx = terrainY(x - e, z) - terrainY(x + e, z);
  const hz = terrainY(x, z - e) - terrainY(x, z + e);
  const l = hypot(hx, 2 * e, hz) || 1;
  return [hx / l, (2 * e) / l, hz / l];
}

// ---------------------------------------------------------------- Procedural Mesh Builder
// Vertex layout (36 bytes / 9 floats): px, py, pz, nx, ny, nz, matId, cloakMask, rgba
class MeshBuilder {
  constructor() {
    this.v = [];
    this.i = [];
  }
  get nv() { return this.v.length / 9; }
  addVert(x, y, z, nx, ny, nz, mat, mask = 0) {
    const idx = this.nv;
    this.v.push(x, y, z, nx, ny, nz, mat, mask, 0);
    return idx;
  }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }

  // Smooth lathe surface from profile points [radius, y, mask] around local +Y (with optional radial ribs)
  lathe(cx, cy, cz, pts, seg, mat, tiltX = 0, tiltZ = 0, scaleX = 1, scaleZ = 1, ribAmp = 0, ribCount = 24) {
    const cX = cos(tiltX), sX = sin(tiltX), cZ = cos(tiltZ), sZ = sin(tiltZ);
    const xf = (x, y, z, isDir) => {
      const y1 = y * cX - z * sX, z1 = y * sX + z * cX;
      const x2 = x * cZ - y1 * sZ, y2 = x * sZ + y1 * cZ;
      return isDir ? [x2, y2, z1] : [cx + x2, cy + y2, cz + z1];
    };
    const base = this.nv;
    for (let ip = 0; ip < pts.length; ip++) {
      const [r, y, mask = 0] = pts[ip];
      const pPrev = pts[max(0, ip - 1)];
      const pNext = pts[min(pts.length - 1, ip + 1)];
      const dr = pNext[0] - pPrev[0], dy = pNext[1] - pPrev[1];
      const nl = hypot(dy, -dr) || 1;
      const nr = dy / nl, ny = -dr / nl;
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * TAU;
        const ca = cos(a), sa = sin(a);
        const rib = ribAmp > 0 ? 1.0 + ribAmp * cos(a * ribCount) * min(r * 3.0, 1.0) : 1.0;
        const px = r * rib * ca * scaleX, pz = r * rib * sa * scaleZ;
        const p = xf(px, y, pz, false);
        const n = xf(nr * ca, ny, nr * sa, true);
        const len = hypot(n[0], n[1], n[2]) || 1;
        this.addVert(p[0], p[1], p[2], n[0] / len, n[1] / len, n[2] / len, mat, mask);
      }
    }
    const row = seg + 1;
    for (let ip = 0; ip < pts.length - 1; ip++) {
      for (let s = 0; s < seg; s++) {
        const a = base + ip * row + s;
        this.quad(a, a + row, a + row + 1, a + 1);
      }
    }
  }

  // Organic flattened lumpy pine foliage cloud cushion for Japanese Niwaki bonsai tiers
  cloudPad(cx, cy, cz, rx, ry, rz, mat, mask, latSeg = 10, lonSeg = 18) {
    const base = this.nv;
    for (let j = 0; j <= latSeg; j++) {
      const v = j / latSeg;
      const phi = (v - 0.5) * PI;
      const cp = cos(phi), sp = sin(phi);
      const flatY = sp < 0 ? sp * 0.42 : sp * 1.08;
      for (let i = 0; i <= lonSeg; i++) {
        const u = i / lonSeg;
        const th = u * TAU;
        const ct = cos(th), st = sin(th);
        const bx = cp * ct, bz = cp * st;
        const lump = 0.82 + 0.32 * fbm2(cx * 0.7 + bx * 2.2, cz * 0.7 + bz * 2.2, 3);
        const px = cx + bx * rx * lump;
        const py = cy + flatY * ry * (0.86 + 0.28 * lump);
        const pz = cz + bz * rz * lump;
        const nl = hypot(bx / rx, flatY / ry, bz / rz) || 1;
        this.addVert(px, py, pz, (bx / rx) / nl, (flatY / ry) / nl, (bz / rz) / nl, mat, mask);
      }
    }
    const row = lonSeg + 1;
    for (let j = 0; j < latSeg; j++) {
      for (let i = 0; i < lonSeg; i++) {
        const a = base + j * row + i;
        this.quad(a, a + row, a + row + 1, a + 1);
      }
    }
  }

  // Tapered cylinder / branch segment between two 3D points
  limb(ax, ay, az, bx, by, bz, r0, r1, seg, mat, mask = 0) {
    let dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = hypot(dx, dy, dz) || 1;
    dx /= len; dy /= len; dz /= len;
    const ax0 = abs(dy) < 0.9 ? 0 : 1, ay0 = abs(dy) < 0.9 ? 1 : 0, az0 = 0;
    let rx = ay0 * dz - az0 * dy, ry = az0 * dx - ax0 * dz, rz = ax0 * dy - ay0 * dx;
    const rl = hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
    const ux = dy * rz - dz * ry, uy = dz * rx - dx * rz, uz = dx * ry - dy * rx;
    const base = this.nv;
    for (let s = 0; s <= 1; s++) {
      const r = s ? r1 : r0;
      const px = s ? bx : ax, py = s ? by : ay, pz = s ? bz : az;
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * TAU, ca = cos(a), sa = sin(a);
        const nx = rx * ca + ux * sa, ny = ry * ca + uy * sa, nz = rz * ca + uz * sa;
        this.addVert(px + nx * r, py + ny * r, pz + nz * r, nx, ny, nz, mat, mask);
      }
    }
    const row = seg + 1;
    for (let i = 0; i < seg; i++) this.quad(base + i, base + i + 1, base + row + i + 1, base + row + i);
  }

  // Seamless continuous parallel-transport spline tube (zero creases along curved bonsai trunks)
  tube(pts, seg, mat, mask0 = 0, mask1 = 1) {
    const n = pts.length;
    if (n < 2) return;
    const base = this.nv;
    let rx = 1, ry = 0, rz = 0;
    for (let i = 0; i < n; i++) {
      const pPrev = pts[max(0, i - 1)], pNext = pts[min(n - 1, i + 1)];
      let tx = pNext[0] - pPrev[0], ty = pNext[1] - pPrev[1], tz = pNext[2] - pPrev[2];
      const tl = hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      if (i === 0) {
        const ax0 = abs(ty) < 0.9 ? 0 : 1, ay0 = abs(ty) < 0.9 ? 1 : 0;
        rx = ay0 * tz; ry = -ax0 * tz; rz = ax0 * ty - ay0 * tx;
      } else {
        const d = rx * tx + ry * ty + rz * tz;
        rx -= d * tx; ry -= d * ty; rz -= d * tz;
      }
      const rl = hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
      const ux = ty * rz - tz * ry, uy = tz * rx - tx * rz, uz = tx * ry - ty * rx;
      const r = pts[i][3], msk = mix(mask0, mask1, i / (n - 1));
      const [px, py, pz] = pts[i];
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * TAU, ca = cos(a), sa = sin(a);
        const nx = rx * ca + ux * sa, ny = ry * ca + uy * sa, nz = rz * ca + uz * sa;
        this.addVert(px + nx * r, py + ny * r, pz + nz * r, nx, ny, nz, mat, msk);
      }
    }
    const row = seg + 1;
    for (let i = 0; i < n - 1; i++) {
      for (let s = 0; s < seg; s++) {
        const a = base + i * row + s;
        this.quad(a, a + 1, a + row + 1, a + row);
      }
    }
  }

  build() {
    return {
      vb: new Float32Array(this.v),
      ib: new Uint32Array(this.i),
      ni: this.i.length,
    };
  }
}
