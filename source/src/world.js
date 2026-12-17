// ============================================================================
// World Geometry, Volumetric Clouds, Tearing, Articulated Shell-Fur Sheep & AI
// ============================================================================
const SUN_DIR = (() => {
  const x = -0.50, y = 0.19, z = -0.845;
  const inv = 1 / hypot(x, y, z);
  return [x * inv, y * inv, z * inv];
})();
const SUN_COLOR = [3.4, 2.448, 1.564];
const SKY_AMBIENT = [0.223, 0.273, 0.446];
const GROUND_BOUNCE = [0.126, 0.147, 0.056];
const WIND_DIR = (() => {
  const x = -0.88, z = 0.47;
  const inv = 1 / hypot(x, z);
  return [x * inv, z * inv];
})();

const TERRAIN_BOUNDS = [-650, -1100, 1300, 1160];
const DYN_BOUNDS = [-60, -72, 120, 67];

// Sheep body metaball template (center offset, radius)
const SHEEP_BLOBS = [
  [0, 0.50, -0.28, 0.235],
  [0, 0.50, 0.00, 0.265],
  [0, 0.51, 0.26, 0.235],
  [0, 0.60, -0.10, 0.200],
  [0, 0.58, 0.18, 0.200],
];
const SHEEP_BODY_CENTER = [0, 0.51, 0];
const SHEEP_SCALE = 1.25;
const SHEEP_HEAD_ROOT = [0, 0.60, 0.39];
const SHEEP_LEG_ROOTS = [
  [0.12, 0.28, 0.25], [-0.12, 0.28, 0.25],
  [0.12, 0.28, -0.24], [-0.12, 0.28, -0.24],
];

// ---- Static Geometry Builders ----------------------------------------------
function buildTerrainGeometry() {
  const fovHalf = (62 * PI) / 180;
  const rMin = 0.25, rMax = 1500;
  const nx = 180, nz = 220;
  const verts = new Float32Array((nx + 1) * (nz + 1) * 6);
  const nBuf = [0, 1, 0];
  let p = 0;
  for (let j = 0; j <= nz; j++) {
    const r = rMin * pow(rMax / rMin, j / nz);
    for (let i = 0; i <= nx; i++) {
      const a = -fovHalf + (2 * fovHalf * i) / nx;
      const x = sin(a) * r;
      const z = -cos(a) * r + 1.5;
      const y = terrainY(x, z);
      terrainN(x, z, nBuf);
      verts[p++] = x; verts[p++] = y; verts[p++] = z;
      verts[p++] = nBuf[0]; verts[p++] = nBuf[1]; verts[p++] = nBuf[2];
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

function buildGrassLayers(totalCount) {
  const rng = mkRng(7717);
  const halfAng = (46 * PI) / 180;
  const near = { root: [], shape: [], motion: [] };
  const far = { root: [], shape: [], motion: [] };

  const addBlade = (bucket, x, z, dist, fade, dense) => {
    const cl = grassClump(x, z);
    const pt = grassPatch(x, z);
    const isOuter = cl.rootRatio > 0.9;
    const isLush = !isOuter && cl.posture < 0.32 ? 1 : 0;
    const isFlat = !dense && (isOuter || cl.posture > 0.76) ? 1 : 0;
    const sec = floor(((cl.angle + PI) / TAU) * 6);
    const u = hash2(cl.phase * 7.1 + sec * 3.7, cl.tone * 19.3 + sec * 1.9);
    const f = (u - 0.5) * 1.3;
    const pScale = 0.86 + hash2(u * 11.3, sec * 5.1) * 0.34;
    const leanJit = (hash2(sec * 8.3, cl.phase * 4.1) - 0.5) * 0.28;
    const g = isFlat ? 0.44 : 0.9, m = isFlat ? 0.2 : 0.36;
    const ang = cl.flow + sin(cl.angle * 2 + cl.phase) * g + sin(cl.angle * 5 - cl.phase * 0.72) * m + f;
    const radX = cl.dist > 0.01 ? cl.dx / cl.dist : cos(ang);
    const radZ = cl.dist > 0.01 ? cl.dz / cl.dist : sin(ang);
    const bx = cos(ang) * 0.76 + radX * 0.24, bz = sin(ang) * 0.76 + radZ * 0.24;
    const wild = rng() < 0.3 + isFlat * 0.1 ? 1 : 0;
    const outAng = atan2(bz, bx) + (rng() - 0.5) * (isFlat ? 0.55 : 0.78) + wild * (rng() - 0.5) * 2;
    const macro = fbm2(x * 0.055 + 3, z * 0.055 - 7, 3);
    const roll = rng();
    const isStray = !dense && roll > 0.89 && dist > 5.5;
    const isShort = roll < 0.18;
    const B = isLush ? 1.22 : isFlat ? 0.82 : 0.98;
    const V = pow(max(0, 1 - min(1, cl.rootRatio)), 1.15);
    const X = 0.9 + sin(cl.angle * 2 + cl.phase) * 0.12 + sin(cl.angle * 5 - cl.phase * 0.7) * 0.07;

    let H = rr(rng, 0.32, 0.58) * B * pScale * X * (0.78 + 0.52 * macro);
    if (isStray) H *= rr(rng, 1.42, 1.95);
    else if (isShort) H *= rr(rng, 0.66, 0.84);
    const meadowWave = 1 + 0.34 * exp(-(((z + 46) / 15) ** 2)) * (0.5 + 0.75 * pt.id);
    H *= fade * meadowWave * (1 + min(dist, 64) * 0.008);

    const W0 = isLush ? 1.18 : isFlat ? 0.5 : 0.88;
    const yOff = V * 0.16 * W0 * (1 - isFlat * 0.65) + (1 - min(1, pt.dist / 0.36)) * 0.035;
    let width = rr(rng, 0.0055, 0.0102) * (isStray ? 0.72 : dense ? 1.15 : 1);
    width *= pow(max(1, dist / 4.2), 0.9);
    const lean = clamp(0.22 + (isFlat ? 0.36 : isLush ? -0.08 : 0.14) + min(1, cl.rootRatio) * 0.2 + leanJit + (wild ? 0.1 : 0) + (isStray ? 0.12 : 0) + (rng() - 0.5) * 0.34, 0.14, 0.95);
    const yaw = outAng + PI * 0.5 + (rng() - 0.5) * 0.85;
    const roll2 = rng();
    const shadeBase = clamp(cl.tone * 0.5 + pt.id * 0.18 + rng() * 0.28 + (roll2 > 0.72 ? 0.22 : 0) - (roll2 < 0.14 ? 0.14 : 0), 0.03, 0.97);
    const shadePacked = isStray ? 2 + shadeBase : isFlat ? 1 + shadeBase : shadeBase;

    bucket.root.push(x, terrainY(x, z) - 0.02 + yOff, z);
    bucket.shape.push(H, width, yaw, lean);
    bucket.motion.push(outAng, rng(), shadePacked, cl.phase);
  };

  const scatter = (bucket, count, r0, r1, fadeStart, powExp, dense) => {
    const span = halfAng * 2, midR = (r0 + r1) * 0.5 * span / max(1, r1 - r0);
    const cols = max(16, Math.round(sqrt(count * midR)));
    const rows = max(8, Math.round(count / cols));
    for (let f = 0; f < rows; f++) {
      for (let c = 0; c < cols; c++) {
        const u = (f + 0.12 + rng() * 0.76) / rows;
        const v = (c + 0.12 + rng() * 0.76) / cols;
        const r = r0 + (r1 - r0) * pow(u, powExp);
        const a = (v * 2 - 1) * halfAng;
        const fade = fadeStart < r1 ? 1 - smoothstep(fadeStart, r1, r) : 1;
        if (fade < 0.04) continue;
        addBlade(bucket, sin(a) * r, -cos(a) * r, r, fade, dense);
      }
    }
  };

  scatter(near, Math.round(totalCount * 0.18), 0.7, 11.5, 1e9, 1.35, false);
  scatter(far, Math.round(totalCount * 0.34), 11.5, 42, 1e9, 1.05, true);
  scatter(far, Math.round(totalCount * 0.24), 11.5, 48, 1e9, 1.1, false);
  scatter(far, Math.round(totalCount * 0.24), 38, 86, 64, 1.0, true);

  return {
    near: { root: new Float32Array(near.root), shape: new Float32Array(near.shape), motion: new Float32Array(near.motion), count: near.root.length / 3 },
    far: { root: new Float32Array(far.root), shape: new Float32Array(far.shape), motion: new Float32Array(far.motion), count: far.root.length / 3 },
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

function buildDaisyInstances() {
  const rng = mkRng(3301);
  const root = [], params = [];
  const halfAng = (44 * PI) / 180;
  const pushD = (x, z, d, far) => {
    const H = d < 10 ? rr(rng, 0.32, 0.5) : far ? rr(rng, 0.62, 0.88) : rr(rng, 0.5, 0.74);
    const S = rr(rng, 0.015, 0.023) * pow(max(1, d / 5.6), 0.62) * (far ? 1.18 : 1);
    root.push(x, terrainY(x, z) - 0.01, z);
    params.push(H, S, rng(), rng() < 0.16 ? 1 : 0);
  };
  for (const [r0, r1, n] of [[1.2, 9.5, 480], [9.5, 32, 1850], [32, 64, 1250]]) {
    let made = 0, tries = 0;
    while (made < n && tries++ < n * 18) {
      const r = exp(Math.log(r0) + (Math.log(r1) - Math.log(r0)) * rng());
      const a = (rng() * 2 - 1) * halfAng;
      const x = sin(a) * r, z = -cos(a) * r;
      if (noise2(x * 0.12 + 9, z * 0.12 + 4) * 0.7 + noise2(x * 0.5, z * 0.5) * 0.3 < 0.5) continue;
      pushD(x, z, r, r > 22);
      made++;
    }
  }
  for (let i = 0; i < 42; i++) {
    const cz = rr(rng, -54, -18), maxW = abs(cz) * 0.58;
    const cx = rr(rng, -maxW, maxW * 0.45), cnt = floor(rr(rng, 4, 13)), rad = rr(rng, 0.9, 2.8);
    for (let j = 0; j < cnt; j++) {
      const a = rng() * TAU, rr2 = sqrt(rng()) * rad;
      const x = cx + cos(a) * rr2, z = cz + sin(a) * rr2;
      pushD(x, z, hypot(x, z), true);
    }
  }
  return { root: new Float32Array(root), params: new Float32Array(params), count: root.length / 3 };
}

// ---- Sculpted Articulated Shell-Fur Sheep Meshes ---------------------------
function packSheepPart(geo, colorFn, wool, shell) {
  const n = geo.pos.length / 3;
  const col = new Float32Array(n * 3);
  const wArr = new Float32Array(n);
  const sArr = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const c = colorFn(geo.pos[i * 3], geo.pos[i * 3 + 1], geo.pos[i * 3 + 2]);
    col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    wArr[i] = wool;
    sArr[i] = shell;
  }
  return { pos: geo.pos, nor: geo.nor, col, wool: wArr, shell: sArr, idx: geo.idx };
}

function mergeParts(parts) {
  let totV = 0, totI = 0;
  for (const p of parts) { totV += p.pos.length / 3; totI += p.idx.length; }
  const pos = new Float32Array(totV * 3);
  const nor = new Float32Array(totV * 3);
  const col = new Float32Array(totV * 3);
  const wool = new Float32Array(totV);
  const shell = new Float32Array(totV);
  const idx = totV > 65535 ? new Uint32Array(totI) : new Uint16Array(totI);
  let vo = 0, io = 0;
  for (const p of parts) {
    const vc = p.pos.length / 3;
    pos.set(p.pos, vo * 3); nor.set(p.nor, vo * 3); col.set(p.col, vo * 3);
    wool.set(p.wool, vo); shell.set(p.shell, vo);
    for (let i = 0; i < p.idx.length; i++) idx[io + i] = p.idx[i] + vo;
    vo += vc; io += p.idx.length;
  }
  return { pos, nor, col, wool, shell, idx };
}

function makeSphereMesh(rx, ry, rz, tx = 0, ty = 0, tz = 0, rotZ = 0, rotY = 0, lat = 10, lon = 14) {
  const pos = [], nor = [], idx = [];
  const cz = cos(rotZ), sz = sin(rotZ), cy = cos(rotY), sy = sin(rotY);
  for (let y = 0; y <= lat; y++) {
    const phi = (y / lat) * PI, sp = sin(phi), cp = cos(phi);
    for (let x = 0; x <= lon; x++) {
      const th = (x / lon) * TAU;
      let vx = sp * cos(th) * rx, vy = cp * ry, vz = sp * sin(th) * rz;
      const nx0 = (sp * cos(th)) / rx, ny0 = cp / ry, nz0 = (sp * sin(th)) / rz;
      // Rotate Z then Y
      const rx1 = vx * cz - vy * sz, ry1 = vx * sz + vy * cz, rz1 = vz;
      const fx = rx1 * cy + rz1 * sy, fy = ry1, fz = -rx1 * sy + rz1 * cy;
      const rnx1 = nx0 * cz - ny0 * sz, rny1 = nx0 * sz + ny0 * cz, rnz1 = nz0;
      const fnx = rnx1 * cy + rnz1 * sy, fny = rny1, fnz = -rnx1 * sy + rnz1 * cy;
      const nl = hypot(fnx, fny, fnz) || 1;
      pos.push(fx + tx, fy + ty, fz + tz);
      nor.push(fnx / nl, fny / nl, fnz / nl);
    }
  }
  const stride = lon + 1;
  for (let y = 0; y < lat; y++) {
    for (let x = 0; x < lon; x++) {
      const a = y * stride + x, b = a + stride;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint16Array(idx) };
}

function makeLatheSegment(rings, segs = 12) {
  const pos = [], idx = [];
  for (const [y, cz, rx, rz, flat = 0] of rings) {
    for (let u = 0; u < segs; u++) {
      const a = (u / segs) * TAU, c = cos(a), s = sin(a);
      const g = s < 0 ? 1 - flat * -s : 1;
      pos.push(c * rx * g, y, cz + s * rz * g);
    }
  }
  for (let a = 0; a < rings.length - 1; a++) {
    for (let u = 0; u < segs; u++) {
      const u2 = (u + 1) % segs;
      const i0 = a * segs + u, i1 = a * segs + u2, i2 = (a + 1) * segs + u, i3 = (a + 1) * segs + u2;
      idx.push(i0, i1, i2, i1, i3, i2);
    }
  }
  // Smooth vertex normals
  const nor = new Float32Array(pos.length);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    nor[a] += nx; nor[a + 1] += ny; nor[a + 2] += nz;
    nor[b] += nx; nor[b + 1] += ny; nor[b + 2] += nz;
    nor[c] += nx; nor[c + 1] += ny; nor[c + 2] += nz;
  }
  for (let i = 0; i < nor.length; i += 3) {
    const l = hypot(nor[i], nor[i + 1], nor[i + 2]) || 1;
    nor[i] /= l; nor[i + 1] /= l; nor[i + 2] /= l;
  }
  return { pos: new Float32Array(pos), nor, idx: new Uint16Array(idx) };
}

function buildSheepGeometries(shells = 5) {
  const woolColor = (x, y, z) => {
    const n = noise3(x * 4 + 11, y * 4, z * 4);
    const up = smoothstep(0.25, 0.55, y);
    const m = (0.88 + 0.16 * n) * (0.78 + 0.22 * up);
    return [0.80 * m, 0.74 * m * 0.985, 0.64 * m * (0.95 + 0.05 * up)];
  };

  // 1. Sculpted Wool Body + fur shells
  const bodySDF = (x, y, z) => {
    let d = 1e9;
    for (const [bx, by, bz, br] of SHEEP_BLOBS) d = smin(d, hypot(x - bx, y - by, z - bz) - br, 0.16);
    const curl = (noise3(x * 9.5 + 3, y * 9.5 + 7, z * 9.5 + 1) - 0.5) * 0.042;
    return d - curl;
  };
  const bodyBase = extractSDF(20, SHEEP_BODY_CENTER, 0.56, bodySDF);
  const bodyShellSrc = extractSDF(12, SHEEP_BODY_CENTER, 0.56, bodySDF);
  const bodyParts = [packSheepPart(bodyBase, woolColor, 1, 0)];
  for (let s = 1; s <= shells; s++) bodyParts.push(packSheepPart(bodyShellSrc, woolColor, 1, s / shells));
  const body = mergeParts(bodyParts);

  // 2. Head + Ears + Eyes + Crown Wool (dark-faced Suffolk style & cream-faced)
  const buildHead = (dark) => {
    const baseCol = dark ? [0.035, 0.028, 0.026] : [0.60, 0.52, 0.44];
    const noseCol = dark ? [0.06, 0.045, 0.045] : [0.55, 0.33, 0.30];
    const pitch = 0.42;
    const cp = cos(pitch), sp = sin(pitch);
    const rotHead = (x, y, z) => [x, y * cp - z * sp + 0.05, y * sp + z * cp + 0.17];
    const headSDF = (x, y, z) => {
      const lx = x, ly0 = y - 0.05, lz0 = z - 0.17;
      const ly = ly0 * cp + lz0 * sp, lz = -ly0 * sp + lz0 * cp;
      const cranium = sdEllipsoid(lx, ly, lz, 0.088, 0.10, 0.11);
      const muzzle = sdEllipsoid(lx, ly + 0.035, lz - 0.10, 0.058, 0.064, 0.082);
      return smin(cranium, muzzle, 0.05);
    };
    const snout = rotHead(0, -0.035, 0.17);
    const headMesh = extractSDF(14, rotHead(0, -0.01, 0.04), 0.24, headSDF);
    const parts = [
      packSheepPart(headMesh, (x, y, z) => {
        const t = 1 - smoothstep(0.03, 0.08, hypot(x - snout[0], y - snout[1], z - snout[2]));
        return [lerp(baseCol[0], noseCol[0], t), lerp(baseCol[1], noseCol[1], t), lerp(baseCol[2], noseCol[2], t)];
      }, 0, 0),
    ];
    // Ears & Eyes
    for (const side of [1, -1]) {
      const ep = rotHead(side * 0.10, 0.045, -0.03);
      const ear = makeSphereMesh(0.07, 0.016, 0.032, ep[0], ep[1], ep[2], -side * 0.35, side * 0.35, 8, 10);
      parts.push(packSheepPart(ear, () => baseCol.map((c) => c * (dark ? 1.3 : 0.95)), 0, 0));
      const eyp = rotHead(side * 0.066, 0.03, 0.055);
      const eye = makeSphereMesh(0.014, 0.014, 0.014, eyp[0], eyp[1], eyp[2], 0, 0, 8, 8);
      parts.push(packSheepPart(eye, () => [0.006, 0.005, 0.005], 0, 0));
    }
    // Crown wool cap + fur shells
    const crownPt = rotHead(0, 0.085, -0.05);
    const crownSDF = (x, y, z) => {
      const a = hypot(x - crownPt[0], y - crownPt[1], z - crownPt[2]) - 0.072;
      const b = hypot(x, y + 0.005, z - 0.02) - 0.138;
      return smin(a, b, 0.095) - (noise3(x * 8 + 2, y * 8, z * 8) - 0.5) * 0.035;
    };
    const capBase = extractSDF(10, [0, 0.04, 0.04], 0.22, crownSDF);
    parts.push(packSheepPart(capBase, woolColor, 1, 0));
    const capShell = extractSDF(7, [0, 0.04, 0.04], 0.22, crownSDF);
    for (let s = 1; s <= min(shells, 4); s++) parts.push(packSheepPart(capShell, woolColor, 1, s / min(shells, 4)));
    return mergeParts(parts);
  };

  // 3. Articulated 2-joint Legs + Cloven Hooves
  const buildLegs = (dark, front) => {
    const cTop = dark ? [0.055, 0.044, 0.04] : [0.42, 0.36, 0.30];
    const cBot = dark ? [0.075, 0.06, 0.055] : [0.36, 0.31, 0.26];
    const cHoof = dark ? [0.022, 0.018, 0.016] : [0.09, 0.075, 0.062];
    const jy = front ? -0.105 : -0.096, jz = front ? -0.012 : -0.044;
    const upRings = front
      ? [[0.042, 0.01, 0.001, 0.001, 0], [0.036, 0.01, 0.04, 0.048, 0.05], [0, 0.002, 0.035, 0.043, 0.08], [-0.044, -0.006, 0.028, 0.034, 0.12], [-0.082, -0.011, 0.023, 0.028, 0.14], [jy, jz + 0.003, 0.026, 0.031, 0.08], [jy - 0.016, jz, 0.001, 0.001, 0]]
      : [[0.05, 0.02, 0.001, 0.001, 0], [0.042, 0.018, 0.046, 0.064, 0.1], [0.004, 0.005, 0.04, 0.054, 0.14], [-0.038, -0.015, 0.03, 0.042, 0.22], [-0.072, -0.034, 0.024, 0.034, 0.24], [jy, jz - 0.005, 0.024, 0.038, 0.28], [jy - 0.016, jz + 0.003, 0.001, 0.001, 0]];
    const loRings = front
      ? [[0.016, 0.002, 0.001, 0.001, 0], [0.01, 0.002, 0.023, 0.027, 0.08], [-0.016, -0.002, 0.018, 0.024, 0.18], [-0.056, -0.004, 0.017, 0.023, 0.22], [-0.092, -0.005, 0.019, 0.025, 0.16], [-0.114, -0.01, 0.023, 0.029, 0.06], [-0.148, 0.015, 0.02, 0.024, 0.05], [-0.156, 0.018, 0.001, 0.001, 0]]
      : [[0.016, -0.002, 0.001, 0.001, 0], [0.01, -0.002, 0.022, 0.029, 0.16], [-0.02, 0.004, 0.017, 0.024, 0.22], [-0.066, 0.013, 0.016, 0.022, 0.24], [-0.104, 0.02, 0.018, 0.024, 0.18], [-0.124, 0.018, 0.022, 0.028, 0.06], [-0.157, 0.042, 0.019, 0.023, 0.05], [-0.165, 0.045, 0.001, 0.001, 0]];
    const upper = packSheepPart(makeLatheSegment(upRings, 12), (_, y) => {
      const t = smoothstep(-y, 0.05, -jy);
      return [lerp(cTop[0], cBot[0], t * 0.5), lerp(cTop[1], cBot[1], t * 0.5), lerp(cTop[2], cBot[2], t * 0.5)];
    }, 0, 0);
    const lowerParts = [
      packSheepPart(makeLatheSegment(loRings, 12), (_, y) => {
        const t = smoothstep(-y, 0.1, 0.15);
        return [lerp(cTop[0], cBot[0], t * 0.45), lerp(cTop[1], cBot[1], t * 0.45), lerp(cTop[2], cBot[2], t * 0.45)];
      }, 0, 0),
    ];
    for (const side of [-1, 1]) {
      const toe = makeSphereMesh(0.011, 0.014, 0.023, side * 0.011, -0.158, front ? 0.018 : 0.044, 0, 0, 6, 8);
      lowerParts.push(packSheepPart(toe, () => cHoof, 0, 0));
    }
    return { upper, lower: mergeParts(lowerParts), jy, jz };
  };

  return {
    body,
    headDark: buildHead(true),
    headLight: buildHead(false),
    frontDark: buildLegs(true, true),
    backDark: buildLegs(true, false),
    frontLight: buildLegs(false, true),
    backLight: buildLegs(false, false),
  };
}

function buildHeartMesh() {
  const segs = 22, verts = [], idx = [];
  const pushV = (x, y, z, nx, ny, nz) => {
    const l = hypot(nx, ny, nz) || 1;
    verts.push(x, y, z, nx / l, ny / l, nz / l);
  };
  pushV(0, 0.08, 0.24, 0, 0, 1);
  pushV(0, 0.08, -0.24, 0, 0, -1);
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * TAU;
    const sx = 16 * pow(sin(t), 3);
    const sy = 13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t);
    const x = sx / 18, y = (sy + 2.5) / 18;
    const l = hypot(x, y) || 1;
    pushV(x, y, 0, x / l, y / l, 0);
  }
  for (let i = 0; i < segs; i++) { idx.push(0, 2 + i, 3 + i); idx.push(1, 3 + i, 2 + i); }
  return { verts: new Float32Array(verts), idx: new Uint16Array(idx) };
}

function buildSphereMesh(lat = 10, lon = 14) {
  const m = makeSphereMesh(1, 1, 1, 0, 0, 0, 0, 0, lat, lon);
  const verts = new Float32Array((m.pos.length / 3) * 6);
  for (let i = 0; i < m.pos.length / 3; i++) {
    verts[i * 6] = m.pos[i * 3]; verts[i * 6 + 1] = m.pos[i * 3 + 1]; verts[i * 6 + 2] = m.pos[i * 3 + 2];
    verts[i * 6 + 3] = m.nor[i * 3]; verts[i * 6 + 4] = m.nor[i * 3 + 1]; verts[i * 6 + 5] = m.nor[i * 3 + 2];
  }
  return { verts, idx: m.idx };
}

// ---- Cloud, Tearing, Condensation, Sheep Flock & Particle World ------------
class WoolWorld {
  constructor() {
    this.rng = mkRng(2026);
    this.clouds = [];
    this.pieces = [];
    this.sheep = [];
    this.particles = [];
    this.grab = null;
    this.stub = null;
    this.pressed = null;
    this.hover = { sheep: null, x: 0, y: 0, hasPos: false, dirX: 0, dirY: 0, strokeLen: 0, turnAcc: 0, lastTime: 0 };
    this.hasPulledOnce = false;

    this.initClouds();
    this.initFlock();
  }

  makeCloud(cx, cy, cz, scale, opts = {}) {
    const pickable = opts.pickable !== false;
    const isFlat = opts.isFlat !== false ? 1 : 0;
    const loose = opts.looseness ?? 0.0;
    const density = opts.density ?? 1.0;
    const noiseFreq = opts.noiseFreq ?? 0.42;
    const drift = opts.drift ?? 1.0;
    const shape = opts.shape || 'billow';
    const wrapHalf = opts.wrapHalf ?? 115;

    const nodes = [];
    const addNode = (rx, ry, rz, r) => {
      nodes.push({
        rest: [rx * scale, ry * scale, rz * scale],
        p: [cx + rx * scale, cy + ry * scale, cz + rz * scale],
        tw: [cx + rx * scale, cy + ry * scale, cz + rz * scale],
        v: [0, 0, 0],
        r: r * scale,
        tear: 2.05 * r * scale,
        g: 1,
        alive: true,
        grabbed: false,
        ph: this.rng() * TAU,
        nb: [],
      });
    };

    if (shape === 'tower') {
      addNode(-2.4, 0.25, 0.2, 1.85); addNode(-0.9, 0.55, -0.2, 2.35);
      addNode(0.9, 0.75, 0.15, 2.55); addNode(2.6, 0.42, -0.1, 1.95);
      addNode(0.1, 2.15, 0.0, 2.05); addNode(-1.2, 1.75, 0.35, 1.65);
      addNode(1.3, 1.65, -0.25, 1.55);
    } else if (shape === 'veil') {
      addNode(-3.4, 0.0, 0.0, 2.6); addNode(-1.1, 0.3, 0.3, 3.0);
      addNode(1.4, 0.1, -0.2, 2.9); addNode(3.6, -0.1, 0.1, 2.4);
    } else {
      addNode(-2.1, 0.3, 0.1, 1.75); addNode(-0.5, 0.55, -0.15, 2.25);
      addNode(1.1, 0.5, 0.2, 2.15); addNode(2.4, 0.35, -0.1, 1.65);
      addNode(0.1, 1.45, 0.0, 1.75); addNode(-1.1, 1.15, 0.25, 1.45);
    }
    for (const a of nodes) {
      for (const b of nodes) {
        if (a !== b && hypot(a.rest[0] - b.rest[0], a.rest[1] - b.rest[1], a.rest[2] - b.rest[2]) < (a.r + b.r) * 0.95) {
          a.nb.push(b);
        }
      }
    }
    const cl = {
      c: [cx, cy, cz],
      off: [0, 0, 0],
      q: 0,
      scale,
      unit: scale * 2.2,
      pickable,
      isFlat,
      looseness: loose,
      density,
      noiseFreq,
      drift,
      wrapHalf,
      alpha: opts.alpha ?? 1,
      seed: this.rng() * 10,
      bobPhase: this.rng() * TAU,
      nodes,
    };
    this.clouds.push(cl);
    return cl;
  }

  initClouds() {
    // Rich foreground/midground pullable cumulus clouds + dreamy atmospheric veils
    this.makeCloud(-18, 12.8, -58, 1.65, { shape: 'tower', drift: 1.05, noiseFreq: 0.42 });
    this.makeCloud(4, 15.2, -74, 2.05, { shape: 'tower', drift: 0.9, noiseFreq: 0.4 });
    this.makeCloud(24, 11.8, -54, 1.55, { shape: 'billow', drift: 1.15, noiseFreq: 0.44 });
    this.makeCloud(-42, 16.5, -88, 2.2, { shape: 'billow', drift: 0.85, noiseFreq: 0.38 });
    this.makeCloud(48, 16.8, -92, 2.15, { shape: 'tower', drift: 0.95, noiseFreq: 0.4 });
    // Soft high misty veils behind cumulus
    this.makeCloud(-16, 22, -135, 4.2, { shape: 'veil', pickable: false, isFlat: 0, looseness: 0.78, density: 0.55, alpha: 0.65, drift: 0.55, wrapHalf: 150 });
    this.makeCloud(32, 24, -148, 4.6, { shape: 'veil', pickable: false, isFlat: 0, looseness: 0.82, density: 0.5, alpha: 0.6, drift: 0.45, wrapHalf: 160 });
  }

  initFlock() {
    const spots = [
      [-7.2, -12.5], [-3.8, -16.2], [1.4, -11.4], [5.8, -14.5],
      [-11.5, -21.0], [-1.8, -22.5], [4.5, -20.8], [10.4, -19.2],
      [-6.4, -27.5], [2.8, -28.0], [-15.0, -32.0], [12.5, -30.5],
    ];
    for (const [x, z] of spots) {
      this.spawnSheep(x, z, rr(this.rng, 0.86, 1.12), this.rng() < 0.72, false);
    }
  }

  spawnSheep(x, z, scale = 1, darkFace = true, hatched = false) {
    const y = terrainY(x, z);
    const s = {
      x, y, z,
      scale,
      darkFace,
      yaw: this.rng() * TAU,
      targetYaw: this.rng() * TAU,
      speed: 0,
      state: hatched ? 'idle' : (this.rng() < 0.56 ? 'graze' : 'idle'),
      timer: hatched ? 0.9 : rr(this.rng, 1.2, 5.2),
      walkPhase: this.rng() * TAU,
      grazeDip: hatched ? 0 : (this.rng() < 0.5 ? 0.85 : 0),
      lookYaw: 0,
      squashY: hatched ? 0.74 : 1.0,
      squashV: 0,
      inflate: 0,
      inflatePiece: null,
      fade: 1,
      pet: 0,
      petBleatCd: 0,
      petRubCd: 0,
      petBurstCd: 0,
      leaving: false,
      seed: this.rng() * 10,
      hatched,
    };
    this.sheep.push(s);
    if (this.sheep.length > 56) {
      const oldest = this.sheep.find((o) => !o.leaving && !o.hatched && o !== this.pressed);
      if (oldest) oldest.leaving = true;
    }
    return s;
  }

  // ---- Cloud Picking, Stretching & Tearing ---------------------------------
  pickCloud(rayO, rayD) {
    let best = null, bestScore = 1e9;
    for (const cl of this.clouds) {
      if (!cl.pickable || cl.alpha < 0.5) continue;
      for (const n of cl.nodes) {
        if (!n.alive || n.g < 0.75) continue;
        const ox = n.p[0] - rayO[0], oy = n.p[1] - rayO[1], oz = n.p[2] - rayO[2];
        const proj = ox * rayD[0] + oy * rayD[1] + oz * rayD[2];
        if (proj < 0) continue;
        const d2 = (ox * ox + oy * oy + oz * oz) - proj * proj;
        const r = n.r * 1.15;
        if (d2 > r * r) continue;
        const score = proj - sqrt(r * r - d2) + sqrt(max(0, d2)) * 1.2;
        if (score < bestScore) { bestScore = score; best = { cloud: cl, node: n, t: proj }; }
      }
    }
    return best;
  }

  beginGrab(rayO, rayD) {
    const hit = this.pickCloud(rayO, rayD);
    if (!hit) return false;
    this.grab = { cloud: hit.cloud, node: hit.node, t: hit.t, piece: null };
    hit.node.grabbed = true;
    this.hasPulledOnce = true;
    AudioEngine.playCloudGrab();
    return true;
  }

  makePiece(p, v, size, dist, opts = {}) {
    const heading = (this.rng() < 0.5 ? 1 : -1) * PI * 0.5 + rr(this.rng, -0.55, 0.55);
    const sc = SHEEP_SCALE * rr(this.rng, 0.9, 1.08);
    const ax = opts.tearAxis ? [...opts.tearAxis] : [0, -1, 0];
    const axL = hypot(ax[0], ax[1], ax[2]) || 1;
    ax[0] /= axL; ax[1] /= axL; ax[2] /= axL;
    const tl = [-ax[0], -ax[1], -ax[2]];

    const layouts = [
      [0, 0, 0, 0.78],
      [tl[0] * 0.38, tl[1] * 0.38, tl[2] * 0.38, 0.44],
      [ax[0] * 0.24 - 0.22, ax[1] * 0.24 + 0.1, ax[2] * 0.24 - 0.14, 0.48],
      [tl[0] * 0.2 + 0.24, tl[1] * 0.2 - 0.1, tl[2] * 0.2 + 0.16, 0.46],
      [0.08, 0.24, -0.26, 0.44],
    ];
    const ch = cos(heading), sh = sin(heading);
    const blobs = SHEEP_BLOBS.map(([bx, by, bz, br], idx) => {
      const [cx, cy, cz, cr] = layouts[idx];
      const wx = bx - SHEEP_BODY_CENTER[0], wy = by - SHEEP_BODY_CENTER[1], wz = bz - SHEEP_BODY_CENTER[2];
      return {
        cloud: [cx + rr(this.rng, -0.08, 0.08), cy + rr(this.rng, -0.08, 0.08), cz + rr(this.rng, -0.08, 0.08)],
        cr,
        wool: [(wx * ch + wz * sh) * sc, wy * sc, (-wx * sh + wz * ch) * sc],
        wr: br * sc,
        wob: [0, 0, 0],
        wobV: [rr(this.rng, -2.2, 2.2), rr(this.rng, -2.2, 2.2), rr(this.rng, -2.2, 2.2)],
        pos: [p[0], p[1], p[2]],
        r: size * cr,
      };
    });

    const piece = {
      p: [...p],
      v: [v[0] * 0.3, v[1] * 0.3, v[2] * 0.3],
      size, size0: size,
      heldSize: 1.55 * rr(this.rng, 0.92, 1.08),
      dist, dist0: dist,
      state: 'held',
      t: 0, fallT: 0,
      f: 0, shape: 0, alpha: 1, blendAlpha: 0,
      fAtRelease: 0, shapeAtRelease: 0, releaseSize: size,
      looseness: opts.looseness ?? 0.2,
      baseLooseness: opts.looseness ?? 0.2,
      noiseFreq: opts.noiseFreq ?? 0.35,
      density: opts.density ?? 1.0,
      noiseOffset: opts.noiseOffset ? [...opts.noiseOffset] : [0, 0, 0],
      noiseUnit0: opts.noiseUnit0 ?? size,
      tearAxis: ax, tailDir: tl,
      elast: opts.elast ?? 0, elastV: opts.elastV ?? 0,
      jig: 0, jigV: 1.4,
      squash: 0, squashV: 0,
      woolSwell: 1.0,
      heading, scale: sc,
      seed: opts.seed ?? this.rng() * 10,
      hatched: false,
      landTarget: null,
      blobs,
    };
    this.pieces.push(piece);
    return piece;
  }

  tearOff() {
    const { node, cloud } = this.grab;
    const dx = node.p[0] - node.tw[0], dy = node.p[1] - node.tw[1], dz = node.p[2] - node.tw[2];
    const len = hypot(dx, dy, dz) || 1;
    const ax = [dx / len, dy / len, dz / len];
    const sz = node.r * 0.82;
    const piece = this.makePiece(node.p, node.v, sz, this.grab.t, {
      seed: cloud.seed,
      looseness: cloud.looseness,
      noiseFreq: cloud.noiseFreq,
      density: cloud.density,
      noiseOffset: [node.p[0] - (cloud.c[0] + cloud.off[0]), node.p[1] - (cloud.c[1] + cloud.off[1]), node.p[2] - (cloud.c[2] + cloud.off[2])],
      noiseUnit0: cloud.unit,
      tearAxis: ax,
      elast: 0.92,
      elastV: -1.8,
    });
    this.stub = {
      cloud,
      rest: [...node.rest],
      a: [...node.tw],
      b: [lerp(node.tw[0], node.p[0], 0.48), lerp(node.tw[1], node.p[1], 0.48), lerp(node.tw[2], node.p[2], 0.48)],
      v: [-dx * 1.6, -dy * 1.6, -dz * 1.6],
      rA: node.r * 0.68,
      rB: node.r * 0.22,
      life: 0.42, max: 0.42,
    };
    node.alive = false;
    node.grabbed = false;
    node.g = 0;
    this.grab.piece = piece;
    AudioEngine.playCloudTear();
    AudioEngine.setStretch(0);
  }

  updateGrab(rayO, rayD) {
    if (!this.grab) return;
    const g = this.grab;
    const dist = g.piece ? g.piece.dist : g.t;
    const tx = rayO[0] + rayD[0] * dist;
    const ty = rayO[1] + rayD[1] * dist;
    const tz = rayO[2] + rayD[2] * dist;

    if (!g.piece) {
      const n = g.node;
      n.p[0] = lerp(n.p[0], tx, 0.35);
      n.p[1] = lerp(n.p[1], ty, 0.35);
      n.p[2] = lerp(n.p[2], tz, 0.35);
      const pull = hypot(n.p[0] - n.tw[0], n.p[1] - n.tw[1], n.p[2] - n.tw[2]);
      AudioEngine.setStretch(clamp(pull / n.tear, 0, 1));
      if (pull > n.tear) this.tearOff();
    } else {
      const p = g.piece;
      // Gently bring piece toward foreground depth as user pulls downward into meadow
      const downT = clamp((g.cloud.c[1] - ty) / 9.0, 0, 1);
      p.dist = lerp(p.dist0, 26, downT * 0.65);
      const nx = rayO[0] + rayD[0] * p.dist;
      const ny = rayO[1] + rayD[1] * p.dist;
      const nz = rayO[2] + rayD[2] * p.dist;
      p.v[0] = (nx - p.p[0]) * 14;
      p.v[1] = (ny - p.p[1]) * 14;
      p.v[2] = (nz - p.p[2]) * 14;
      p.p[0] = nx; p.p[1] = ny; p.p[2] = nz;
    }
  }

  endGrab() {
    const g = this.grab;
    if (!g) return;
    if (g.piece) {
      const p = g.piece;
      p.state = 'fall';
      p.fallT = 0;
      p.fAtRelease = p.f;
      p.shapeAtRelease = p.shape;
      p.releaseSize = p.size;
      const landZ = rr(this.rng, -36, -12);
      const landX = clamp(p.p[0] * (landZ / min(-5, p.p[2])) + rr(this.rng, -2.5, 2.5), -17, 17);
      p.landTarget = [landX, terrainY(landX, landZ), landZ];
      AudioEngine.playCondenseDrop();
    } else {
      g.node.grabbed = false;
      AudioEngine.setStretch(0);
    }
    this.grab = null;
  }

  layoutPiece(p) {
    const f = p.f, shape = p.shape;
    const swell = p.woolSwell || 1.0;
    const sqY = 1 - p.squash * 0.35;
    const sqXZ = 1 / sqrt(max(0.4, sqY));
    for (const b of p.blobs) {
      const cx = b.cloud[0] * p.size, cy = b.cloud[1] * p.size, cz = b.cloud[2] * p.size;
      const wx = b.wool[0] * swell, wy = b.wool[1] * swell, wz = b.wool[2] * swell;
      const wobScale = (1 - f * 0.85) * 0.35;
      b.pos[0] = p.p[0] + lerp(cx, wx, shape) * sqXZ + b.wob[0] * wobScale;
      b.pos[1] = p.p[1] + lerp(cy, wy, shape) * sqY + b.wob[1] * wobScale;
      b.pos[2] = p.p[2] + lerp(cz, wz, shape) * sqXZ + b.wob[2] * wobScale;
      b.r = lerp(b.cr * p.size, b.wr * swell, shape);
    }
  }

  // ---- Sheep Picking, Petting & Inflating ----------------------------------
  pickSheep(rayO, rayD, pad = 1.0) {
    let best = null, bestD = 1e9;
    for (const s of this.sheep) {
      if (s.leaving) continue;
      const sc = s.scale * (1 + s.inflate * 0.65);
      const cx = s.x, cy = s.y + 0.52 * s.scale + s.inflate * 1.15, cz = s.z;
      const ox = cx - rayO[0], oy = cy - rayO[1], oz = cz - rayO[2];
      const proj = ox * rayD[0] + oy * rayD[1] + oz * rayD[2];
      if (proj < 0) continue;
      const d2 = (ox * ox + oy * oy + oz * oz) - proj * proj;
      const r = 0.56 * sc * pad;
      if (d2 <= r * r && proj < bestD) { bestD = proj; best = s; }
    }
    return best;
  }

  beginSheepPress(rayO, rayD) {
    const s = this.pickSheep(rayO, rayD, 1.08);
    if (!s || s.inflate > 0.05) return false;
    this.pressed = s;
    const sc = s.scale;
    const pos = [s.x, s.y + SHEEP_BODY_CENTER[1] * sc, s.z];
    const p = this.makePiece(pos, [0, 0, 0], sc * 0.5, 24, {
      seed: s.seed, looseness: 0.2, noiseFreq: 0.36, density: 1,
      noiseUnit0: sc * 0.5, tearAxis: [0, 1, 0], elast: 0, elastV: 0,
    });
    p.heading = s.yaw; p.scale = sc;
    const ch = cos(s.yaw), sh = sin(s.yaw);
    SHEEP_BLOBS.forEach(([bx, by, bz, br], idx) => {
      const wx = bx - SHEEP_BODY_CENTER[0], wy = by - SHEEP_BODY_CENTER[1], wz = bz - SHEEP_BODY_CENTER[2];
      p.blobs[idx].wool = [(wx * ch + wz * sh) * sc, wy * sc, (-wx * sh + wz * ch) * sc];
      p.blobs[idx].wr = br * sc;
      p.blobs[idx].wob = [0, 0, 0];
    });
    p.state = 'inflate';
    p.shape = 1; p.f = 1; p.alpha = 1; p.blendAlpha = 0;
    p.looseness = 0; p.baseLooseness = 0.3;
    p.woolSwell = 1.08;
    p.heldSize = 1.16 * rr(this.rng, 0.96, 1.04);
    this.layoutPiece(p);
    s.inflatePiece = p;
    AudioEngine.playSheepPress();
    return true;
  }

  endSheepPress() {
    if (!this.pressed) return;
    if (this.pressed.inflate < 1.0) AudioEngine.playSheepCancel();
    this.pressed = null;
    AudioEngine.setInflate(0);
  }

  poofPiece(p) {
    const idx = this.pieces.indexOf(p);
    if (idx >= 0) this.pieces.splice(idx, 1);
    const nWisps = 4 + ((this.rng() * 3) | 0);
    for (let i = 0; i < nWisps; i++) {
      const a = (i / nWisps) * TAU + this.rng() * 0.7;
      const wp = this.makePiece(
        [p.p[0] + cos(a) * 0.35, p.p[1] + rr(this.rng, -0.1, 0.4), p.p[2] + sin(a) * 0.35],
        [cos(a) * 2.8, rr(this.rng, 1.8, 3.6), sin(a) * 2.8],
        p.size * rr(this.rng, 0.45, 0.75), 24,
        { seed: p.seed + i * 1.9, looseness: 0.65, density: 0.75, noiseFreq: 0.32 }
      );
      wp.state = 'dissolve';
      wp.alpha = 0.85;
      wp.dissolveRate = rr(this.rng, 0.7, 1.1);
    }
    AudioEngine.playPop();
    AudioEngine.setInflate(0);
  }

  hoverPet(rayO, rayD, px, py, now = performance.now()) {
    let s = this.pickSheep(rayO, rayD, 1.0);
    const prev = this.hover.sheep;
    if (!s && prev && !prev.leaving && prev.inflate < 0.05 && prev.pet > 0.3 && this.pickSheep(rayO, rayD, 1.25) === prev) {
      s = prev;
    }
    if (!s || s.inflate > 0.05) {
      this.hover.sheep = null; this.hover.hasPos = false;
      return null;
    }
    if (s !== prev || !this.hover.hasPos) {
      this.hover = { sheep: s, x: px, y: py, hasPos: true, dirX: 0, dirY: 0, strokeLen: 0, turnAcc: 0, lastTime: now };
      return s;
    }
    const dx = px - this.hover.x, dy = py - this.hover.y, d = hypot(dx, dy);
    const dtMs = max(4, now - this.hover.lastTime);
    this.hover.x = px; this.hover.y = py; this.hover.lastTime = now;
    if (d > 1.5 && d < 60 && d / dtMs < 1.8) {
      const nx = dx / d, ny = dy / d;
      const dot = this.hover.dirX * nx + this.hover.dirY * ny;
      this.hover.strokeLen += d;
      if (this.hover.dirX !== 0 && dot < 0.35) this.hover.turnAcc++;
      this.hover.dirX = nx; this.hover.dirY = ny;
      s.pet = min(1, s.pet + d * 0.008);
      s.squashY = min(s.squashY, 0.90);
      if (s.petRubCd <= 0) {
        AudioEngine.playPetRub();
        s.petRubCd = 0.16;
      }
      if ((this.hover.strokeLen > 28 || this.hover.turnAcc >= 1) && s.petBurstCd <= 0) {
        this.hover.strokeLen = 0; this.hover.turnAcc = 0;
        s.petBurstCd = 0.36;
        const nH = 1 + ((this.rng() * 2) | 0);
        for (let k = 0; k < nH; k++) {
          this.particles.push({
            kind: 'heart',
            x: s.x + rr(this.rng, -0.22, 0.22),
            y: s.y + 0.92 * s.scale,
            z: s.z + rr(this.rng, -0.15, 0.15),
            vx: rr(this.rng, -0.24, 0.24),
            vy: rr(this.rng, 0.85, 1.3),
            vz: rr(this.rng, -0.14, 0.14),
            age: 0, life: 1.35, scale: rr(this.rng, 0.16, 0.22),
          });
        }
        AudioEngine.playPetHeart();
        if (s.petBleatCd <= 0) {
          s.petBleatCd = rr(this.rng, 2.6, 4.2);
          AudioEngine.playBleat(1.08, 0.09, clamp(s.x / 18, -0.8, 0.8));
        }
      }
    }
    return s;
  }

  // ---- Per-Frame Update ----------------------------------------------------
  update(dt, time) {
    // 1. Drift & spring-relax clouds
    for (const cl of this.clouds) {
      cl.c[0] += WIND_DIR[0] * cl.drift * dt;
      if (cl.c[0] < -cl.wrapHalf) cl.c[0] += cl.wrapHalf * 2;
      if (cl.c[0] > cl.wrapHalf) cl.c[0] -= cl.wrapHalf * 2;
      cl.off[1] = sin(time * 0.42 + cl.bobPhase) * 0.28;
      cl.q = lerp(cl.q, 0, clamp(dt * 3, 0, 1));

      for (const n of cl.nodes) {
        if (!n.alive) {
          n.g = min(1, n.g + dt * 0.14);
          if (n.g >= 1) n.alive = true;
        }
        const s = 1 + 0.025 * sin(time * 0.6 + n.ph);
        n.tw[0] = cl.c[0] + cl.off[0] + n.rest[0] * s;
        n.tw[1] = cl.c[1] + cl.off[1] + n.rest[1] * s;
        n.tw[2] = cl.c[2] + cl.off[2] + n.rest[2] * s;
        if (!n.grabbed) {
          n.v[0] += ((n.tw[0] - n.p[0]) * 55 - n.v[0] * 9) * dt;
          n.v[1] += ((n.tw[1] - n.p[1]) * 55 - n.v[1] * 9) * dt;
          n.v[2] += ((n.tw[2] - n.p[2]) * 55 - n.v[2] * 9) * dt;
          n.p[0] += n.v[0] * dt; n.p[1] += n.v[1] * dt; n.p[2] += n.v[2] * dt;
        }
      }
    }

    if (this.stub) {
      this.stub.life -= dt;
      const cl = this.stub.cloud;
      this.stub.a = [cl.c[0] + cl.off[0] + this.stub.rest[0], cl.c[1] + cl.off[1] + this.stub.rest[1], cl.c[2] + cl.off[2] + this.stub.rest[2]];
      this.stub.b[0] = lerp(this.stub.b[0], this.stub.a[0], clamp(dt * 9, 0, 1));
      this.stub.b[1] = lerp(this.stub.b[1], this.stub.a[1], clamp(dt * 9, 0, 1));
      this.stub.b[2] = lerp(this.stub.b[2], this.stub.a[2], clamp(dt * 9, 0, 1));
      if (this.stub.life <= 0) this.stub = null;
    }

    // 2. Update cloud pieces (held, falling, inflating, dissolving)
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i];
      p.t += dt;
      for (const b of p.blobs) {
        b.wobV[0] += (-b.wob[0] * 38 - b.wobV[0] * 5.5) * dt;
        b.wobV[1] += (-b.wob[1] * 38 - b.wobV[1] * 5.5) * dt;
        b.wobV[2] += (-b.wob[2] * 38 - b.wobV[2] * 5.5) * dt;
        b.wob[0] += b.wobV[0] * dt; b.wob[1] += b.wobV[1] * dt; b.wob[2] += b.wobV[2] * dt;
      }

      if (p.state === 'held') {
        p.size = lerp(p.size, p.heldSize, clamp(dt * 5, 0, 1));
        p.f = lerp(p.f, 0.16, clamp(dt * 3, 0, 1));
        p.shape = lerp(p.shape, 0.22, clamp(dt * 3, 0, 1));
        this.layoutPiece(p);
      } else if (p.state === 'fall') {
        p.fallT += dt;
        const dur = 1.45;
        const u = clamp(p.fallT / dur, 0, 1);
        const ease = u < 0.5 ? 4 * u * u * u : 1 - pow(-2 * u + 2, 3) / 2;
        if (p.landTarget) {
          if (!p.startP) p.startP = [...p.p];
          const flutter = sin(u * PI * 3) * (1 - u) * 0.45;
          p.p[0] = lerp(p.startP[0], p.landTarget[0], 1 - pow(1 - u, 2)) + flutter;
          p.p[2] = lerp(p.startP[2], p.landTarget[2], 1 - pow(1 - u, 2));
          p.p[1] = lerp(p.startP[1], p.landTarget[1] + SHEEP_BODY_CENTER[1] * p.scale, u * u) + sin(u * PI) * 1.25;
        } else {
          p.v[1] -= 9.5 * dt;
          p.p[0] += p.v[0] * dt; p.p[1] += p.v[1] * dt; p.p[2] += p.v[2] * dt;
        }
        p.f = lerp(p.fAtRelease, 1.0, ease);
        p.shape = lerp(p.shapeAtRelease, 1.0, ease);
        p.size = lerp(p.releaseSize, p.scale * 0.5, ease);
        p.looseness = lerp(p.baseLooseness, 0, ease);
        this.layoutPiece(p);

        if (u >= 1 || p.p[1] <= terrainY(p.p[0], p.p[2]) + SHEEP_BODY_CENTER[1] * p.scale) {
          const sh = this.spawnSheep(p.p[0], p.p[2], p.scale / SHEEP_SCALE, this.rng() < 0.72, true);
          sh.yaw = p.heading; sh.targetYaw = p.heading;
          AudioEngine.playGrassLand();
          AudioEngine.playBleat(1.16, 0.11, clamp(sh.x / 18, -0.8, 0.8));
          this.pieces.splice(i, 1);
        }
      } else if (p.state === 'dissolve') {
        p.p[0] += p.v[0] * dt; p.p[1] += p.v[1] * dt; p.p[2] += p.v[2] * dt;
        p.v[0] *= 0.96; p.v[2] *= 0.96; p.v[1] = lerp(p.v[1], 0.55, clamp(dt * 2, 0, 1));
        p.size += dt * 0.35;
        p.alpha -= dt * (p.dissolveRate || 0.85);
        this.layoutPiece(p);
        if (p.alpha <= 0.01) this.pieces.splice(i, 1);
      } else if (p.state === 'inflate') {
        this.layoutPiece(p);
      }
    }

    // 3. Sheep Flock AI + Inflate cross-fade
    let maxInf = 0;
    for (let i = 0; i < this.sheep.length; i++) {
      const s = this.sheep[i];
      s.pet = max(0, s.pet - dt * 0.55);
      s.petBleatCd = max(0, s.petBleatCd - dt);
      s.petRubCd = max(0, s.petRubCd - dt);
      s.petBurstCd = max(0, s.petBurstCd - dt);

      s.squashV += ((1 - s.squashY) * 95 - s.squashV * 11) * dt;
      s.squashY = clamp(s.squashY + s.squashV * dt, 0.68, 1.24);

      if (this.pressed === s) {
        s.inflate = clamp(s.inflate + dt * 0.72, 0, 1.02);
        maxInf = max(maxInf, s.inflate);
        if (s.inflate >= 1.0) {
          this.poofPiece(s.inflatePiece);
          this.sheep.splice(i, 1);
          this.pressed = null;
          i--;
          continue;
        }
      } else if (s.inflate > 0) {
        s.inflate = max(0, s.inflate - dt * 1.45);
        if (s.inflate === 0 && s.inflatePiece) {
          const idx = this.pieces.indexOf(s.inflatePiece);
          if (idx >= 0) this.pieces.splice(idx, 1);
          s.inflatePiece = null;
          s.squashY = 0.82;
        }
      }

      if (s.inflatePiece) {
        const sc = s.scale * SHEEP_SCALE;
        const lift = s.inflate * 1.35;
        const p = s.inflatePiece;
        p.p = [s.x, s.y + SHEEP_BODY_CENTER[1] * sc + lift, s.z];
        p.blendAlpha = smoothstep(0.01, 0.28, s.inflate);
        p.woolSwell = 1.08 + 0.44 * pow(s.inflate, 0.95);
        const l = smoothstep(0.12, 1, s.inflate), h = smoothstep(0.1, 0.94, s.inflate), d = smoothstep(0.18, 1, s.inflate);
        p.shape = clamp(1 - pow(l, 1.15), 0, 1);
        p.f = clamp(1 - pow(h, 1.35), 0, 1);
        p.looseness = 0.3 * pow(d, 1.4);
        p.density = 1 - 0.38 * pow(d, 1.3);
        p.alpha = (1 - 0.16 * pow(smoothstep(0.25, 1, s.inflate), 1.4)) * p.blendAlpha;
        const u = p.size0 * 1.08, f = p.heldSize * 1.16;
        p.size = u + (f - u) * pow(s.inflate, 1.15);
        if (s.inflate > 0.75) {
          const jitter = smoothstep(0.75, 1, s.inflate) * 6.5 * dt;
          for (const b of p.blobs) {
            b.wobV[0] += rr(this.rng, -jitter, jitter);
            b.wobV[1] += rr(this.rng, -jitter, jitter);
            b.wobV[2] += rr(this.rng, -jitter, jitter);
          }
        }
        s.fade = 1 - smoothstep(0.16, 0.45, s.inflate);
        this.layoutPiece(p);
      } else {
        s.fade = 1;
      }

      if (s.leaving) {
        s.state = 'walk';
        const tx = s.x < 0 ? -28 : 28, tz = -42;
        s.targetYaw = atan2(tx - s.x, tz - s.z);
        if (hypot(s.x - tx, s.z - tz) < 2.2 || abs(s.x) > 29) {
          this.sheep.splice(i, 1);
          i--;
          continue;
        }
      } else {
        s.timer -= dt;
        if (s.timer <= 0) {
          const r = this.rng();
          if (r < 0.42) {
            s.state = 'walk';
            s.timer = rr(this.rng, 2.2, 4.6);
            const toCenter = atan2(-s.x, -19 - s.z);
            const edge = clamp((hypot(s.x, s.z + 19) - 10) / 11, 0, 1);
            s.targetYaw = lerp(s.yaw + rr(this.rng, -1.7, 1.7), toCenter, edge * 0.72);
          } else if (r < 0.78) {
            s.state = 'graze';
            s.timer = rr(this.rng, 2.5, 5.4);
          } else {
            s.state = 'idle';
            s.timer = rr(this.rng, 1.6, 3.6);
            s.lookYaw = rr(this.rng, -0.55, 0.55);
          }
        }
      }

      let dy = ((s.targetYaw - s.yaw + PI) % TAU + TAU) % TAU - PI;
      if (dy < -PI) dy += TAU;
      s.yaw += dy * clamp(dt * 2.8, 0, 1);

      const wantSpeed = s.state === 'walk' && s.inflate < 0.05 ? 0.75 * s.scale : 0;
      s.speed = lerp(s.speed, wantSpeed, clamp(dt * 4.5, 0, 1));
      if (s.speed > 0.02) {
        s.x += sin(s.yaw) * s.speed * dt;
        s.z += cos(s.yaw) * s.speed * dt;
        s.walkPhase += dt * 8.2;
      }

      for (let j = i + 1; j < this.sheep.length; j++) {
        const o = this.sheep[j];
        const dx = s.x - o.x, dz = s.z - o.z;
        const minD = (s.scale + o.scale) * 0.68;
        const dist = hypot(dx, dz);
        if (dist > 0.001 && dist < minD) {
          const push = ((minD - dist) / minD) * 1.4 * dt;
          s.x += (dx / dist) * push; s.z += (dz / dist) * push;
          o.x -= (dx / dist) * push; o.z -= (dz / dist) * push;
        }
      }

      if (!s.leaving) {
        s.x = clamp(s.x, -19, 19);
        s.z = clamp(s.z, -35, -7.0);
      }
      s.y = lerp(s.y, terrainY(s.x, s.z), clamp(dt * 12, 0, 1));
      s.grazeDip = lerp(s.grazeDip, s.state === 'graze' && s.inflate < 0.05 ? 1 : 0, clamp(dt * 4.5, 0, 1));
    }
    AudioEngine.setInflate(this.pressed ? maxInf : 0);

    // 4. Particles (hearts)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.age += dt;
      if (pt.age >= pt.life) { this.particles.splice(i, 1); continue; }
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
      pt.vx *= 0.96; pt.vz *= 0.96;
    }
  }
}
