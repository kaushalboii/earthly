// ============================================================================
// World Geometry, Clouds, Pulling Mechanics, Fluffy Sheep Flock & Particles
// ============================================================================
const SUN_DIR = (() => {
  const x = -0.50, y = 0.20, z = -0.84;
  const inv = 1 / hypot(x, y, z);
  return [x * inv, y * inv, z * inv];
})();
const SUN_COLOR = [3.35, 2.42, 1.54];
const SKY_AMBIENT = [0.24, 0.30, 0.50];
const GROUND_BOUNCE = [0.13, 0.16, 0.06];
const WIND_DIR = (() => {
  const x = -0.88, z = 0.47;
  const inv = 1 / hypot(x, z);
  return [x * inv, z * inv];
})();

const FIELD_BOUNDS = [-44, -56, 1 / 88, 1 / 62]; // minX, minZ, invSizeX, invSizeZ (covers x:-44..44, z:-56..6)

// ---- Static Mesh Builders --------------------------------------------------
function buildTerrainGeometry() {
  // Non-uniform grid: dense in visible meadow, wider toward distant hills
  const xs = [], zs = [];
  for (let i = -52; i <= 52; i++) {
    const t = i / 52;
    xs.push(Math.sign(t) * pow(abs(t), 1.35) * 145);
  }
  for (let j = 0; j <= 76; j++) {
    const t = j / 76;
    zs.push(14 - pow(t, 1.55) * 224);
  }
  const nx = xs.length, nz = zs.length;
  const verts = new Float32Array(nx * nz * 6);
  const nBuf = [0, 1, 0];
  let p = 0;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = xs[i], z = zs[j];
      const y = terrainY(x, z);
      terrainN(x, z, nBuf);
      verts[p++] = x; verts[p++] = y; verts[p++] = z;
      verts[p++] = nBuf[0]; verts[p++] = nBuf[1]; verts[p++] = nBuf[2];
    }
  }
  const indices = new Uint32Array((nx - 1) * (nz - 1) * 6);
  let k = 0;
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      indices[k++] = a; indices[k++] = b; indices[k++] = c;
      indices[k++] = b; indices[k++] = d; indices[k++] = c;
    }
  }
  return { verts, indices };
}

function buildSphereGeometry(lat = 12, lon = 18) {
  const verts = [];
  const indices = [];
  for (let y = 0; y <= lat; y++) {
    const v = y / lat;
    const phi = v * PI;
    const sp = sin(phi), cp = cos(phi);
    for (let x = 0; x <= lon; x++) {
      const u = x / lon;
      const th = u * TAU;
      const px = sp * cos(th), py = cp, pz = sp * sin(th);
      verts.push(px, py, pz, px, py, pz);
    }
  }
  const stride = lon + 1;
  for (let y = 0; y < lat; y++) {
    for (let x = 0; x < lon; x++) {
      const a = y * stride + x, b = a + stride;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  return { verts: new Float32Array(verts), indices: new Uint16Array(indices) };
}

function buildHeartGeometry() {
  // Parametric smooth 3D puffy heart
  const segs = 22;
  const verts = [];
  const indices = [];
  const pushV = (x, y, z, nx, ny, nz) => {
    const l = hypot(nx, ny, nz) || 1;
    verts.push(x, y, z, nx / l, ny / l, nz / l);
  };
  pushV(0, 0.08, 0.24, 0, 0, 1);  // front center (0)
  pushV(0, 0.08, -0.24, 0, 0, -1); // back center (1)
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * TAU;
    const sx = 16 * pow(sin(t), 3);
    const sy = 13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t);
    const x = sx / 18;
    const y = (sy + 2.5) / 18;
    const len = hypot(x, y) || 1;
    pushV(x, y, 0, x / len, y / len, 0);
  }
  for (let i = 0; i < segs; i++) {
    const a = 2 + i, b = 2 + i + 1;
    indices.push(0, a, b);
    indices.push(1, b, a);
  }
  return { verts: new Float32Array(verts), indices: new Uint16Array(indices) };
}

function buildGrassBladeGeometry() {
  // 5 vertical levels = 10 vertices, 8 triangles
  const segs = 4;
  const verts = [];
  const indices = [];
  for (let i = 0; i <= segs; i++) {
    const h = i / segs;
    verts.push(-1, h, 1, h);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  return { verts: new Float32Array(verts), indices: new Uint16Array(indices) };
}

function buildGrassInstances(count) {
  const rng = mkRng(4207);
  const posArr = new Float32Array(count * 4);
  const miscArr = new Float32Array(count * 4);
  let idx = 0;
  for (let i = 0; i < count; i++) {
    // Concentrate density in foreground/midground frustum
    const u = rng();
    const z = 3.2 - pow(u, 1.35) * 53.0;
    const halfW = 7.5 + abs(z - 4.5) * 0.62;
    const x = (rng() * 2 - 1) * halfW;
    const y = terrainY(x, z);
    const seed = rng();

    const distNorm = clamp((-z + 2) / 50, 0, 1);
    const h = rr(rng, 0.24, 0.56) * (0.92 + distNorm * 0.45);
    const yaw = rng() * TAU;
    const stiff = rr(rng, 0.65, 1.28);
    const flowerRoll = rng();
    const flower = flowerRoll < 0.022 ? (flowerRoll < 0.009 ? 1 : flowerRoll < 0.016 ? 2 : 3) : 0;

    posArr[idx] = x; posArr[idx + 1] = y - 0.02; posArr[idx + 2] = z; posArr[idx + 3] = seed;
    miscArr[idx] = h; miscArr[idx + 1] = yaw; miscArr[idx + 2] = stiff; miscArr[idx + 3] = flower;
    idx += 4;
  }
  return { posArr, miscArr, count };
}

function buildDistantTrees() {
  const rng = mkRng(9103);
  const puffs = []; // { x, y, z, r, seed }
  const trunks = []; // { x, y, z, sx, sy, sz, yaw }
  for (let i = 0; i < 24; i++) {
    // Frame left and right distant ridges while keeping golden sun valley clear
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * rr(rng, 14, 58) + rr(rng, -5, 5);
    const z = rr(rng, -42, -92);
    const groundY = terrainY(x, z);
    const sc = rr(rng, 0.85, 1.65);
    const trunkH = 2.6 * sc;
    trunks.push({ x, y: groundY + trunkH * 0.45, z, sx: 0.22 * sc, sy: trunkH * 0.55, sz: 0.22 * sc, yaw: rng() * TAU });

    const crownY = groundY + trunkH * 0.92;
    const lobes = 4 + ((rng() * 3) | 0);
    for (let j = 0; j < lobes; j++) {
      const a = (j / lobes) * TAU + rng() * 0.6;
      const rad = j === 0 ? 1.55 * sc : rr(rng, 0.95, 1.35) * sc;
      puffs.push({
        x: x + (j === 0 ? 0 : cos(a) * 0.95 * sc),
        y: crownY + (j === 0 ? 0.55 * sc : rr(rng, -0.1, 0.7) * sc),
        z: z + (j === 0 ? 0 : sin(a) * 0.85 * sc),
        r: rad,
        seed: rng() * 10,
      });
    }
  }
  return { puffs, trunks };
}

// ---- Wool & Sheep Blueprint ------------------------------------------------
// Shared wool puff layout on a unit sheep (multi-lobed plump fleece)
const WOOL_TEMPLATE = [
  [0.0, 0.34, 0.0, 0.36],
  [0.0, 0.36, 0.22, 0.32],
  [0.0, 0.33, -0.22, 0.33],
  [0.18, 0.34, 0.06, 0.28],
  [-0.18, 0.34, 0.06, 0.28],
  [0.16, 0.32, -0.16, 0.27],
  [-0.16, 0.32, -0.16, 0.27],
  [0.0, 0.48, 0.04, 0.29],
  [0.0, 0.45, -0.16, 0.26],
  [0.13, 0.23, 0.14, 0.22],
  [-0.13, 0.23, 0.14, 0.22],
  [0.13, 0.23, -0.14, 0.22],
  [-0.13, 0.23, -0.14, 0.22],
  [0.0, 0.42, 0.31, 0.22],  // chest ruff
  [0.0, 0.44, -0.37, 0.13], // fluffy tail
];

class WoolWorld {
  constructor() {
    this.rng = mkRng(2026);
    this.clouds = [];
    this.pieces = [];   // detached falling/condensing cloud pieces
    this.sheep = [];
    this.particles = []; // hearts & cloud pops
    this.drag = null;    // active cloud-pull drag
    this.pressedSheep = null;
    this.hoverCloud = null;
    this.hoverSheep = null;
    this.hasPulledOnce = false;

    this.initClouds();
    this.initInitialFlock();
  }

  initClouds() {
    const spots = [
      { x: -16, y: 11.2, z: -34, s: 1.15 },
      { x: -4.5, y: 12.6, z: -38, s: 1.32 },
      { x: 9.5, y: 10.6, z: -32, s: 1.08 },
      { x: 21, y: 12.8, z: -42, s: 1.24 },
      { x: -27, y: 13.4, z: -46, s: 1.35 },
      { x: 2.0, y: 14.8, z: -50, s: 1.45 },
      { x: -13, y: 9.6, z: -27, s: 0.92 },
      { x: 16, y: 9.8, z: -28, s: 0.96 },
    ];
    for (const sp of spots) {
      const puffs = [];
      const count = 9 + ((this.rng() * 4) | 0);
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * TAU + this.rng() * 0.5;
        const spread = i < 2 ? 0.45 : rr(this.rng, 0.85, 2.25);
        puffs.push({
          ox: cos(ang) * spread * sp.s * 1.35,
          oy: (i < 2 ? rr(this.rng, 0.25, 0.75) : rr(this.rng, -0.35, 0.55)) * sp.s,
          oz: sin(ang) * spread * sp.s * 0.55,
          r: (i < 2 ? rr(this.rng, 1.35, 1.75) : rr(this.rng, 0.85, 1.4)) * sp.s,
          seed: this.rng() * 20,
          pullX: 0, pullY: 0, pullZ: 0,
        });
      }
      this.clouds.push({
        x: sp.x, y: sp.y, z: sp.z,
        scale: sp.s,
        drift: rr(this.rng, 0.14, 0.28),
        bobPhase: this.rng() * TAU,
        puffs,
        highlight: 0,
      });
    }
  }

  initInitialFlock() {
    const initial = [
      [-6.5, -11.5], [-3.2, -14.8], [1.8, -10.6], [5.8, -13.2],
      [-9.5, -18.5], [-1.0, -19.2], [4.2, -18.0], [9.4, -16.8],
      [-5.2, -23.5], [2.4, -24.2],
    ];
    for (const [x, z] of initial) {
      this.spawnSheep(x, z, rr(this.rng, 0.88, 1.12), false);
    }
  }

  spawnSheep(x, z, scale = 1, justLanded = false) {
    const y = terrainY(x, z);
    const s = {
      x, y, z,
      vy: 0,
      scale,
      yaw: this.rng() * TAU,
      targetYaw: this.rng() * TAU,
      speed: 0,
      state: justLanded ? 'idle' : (this.rng() < 0.55 ? 'graze' : 'idle'),
      timer: justLanded ? 0.9 : rr(this.rng, 1.0, 5.5),
      walkPhase: this.rng() * TAU,
      grazeDip: justLanded ? 0 : (this.rng() < 0.5 ? 0.8 : 0),
      lookYaw: 0,
      squashY: justLanded ? 0.76 : 1.0,
      squashV: 0,
      inflate: 0,
      inflateTarget: 0,
      petGlow: 0,
      petScore: 0,
      petHeartCd: 0,
      petBleatCd: 0,
      petRubCd: 0,
      leaving: false,
      seed: this.rng() * 50,
    };
    this.sheep.push(s);

    // Keep total flock cozy (~52 max) by having oldest distant sheep wander off
    if (this.sheep.length > 52) {
      const oldest = this.sheep.find((sh) => !sh.leaving && sh !== this.pressedSheep);
      if (oldest) oldest.leaving = true;
    }
    return s;
  }

  // ---- Picking / Raycasting ------------------------------------------------
  hitTestSheep(rayO, rayD) {
    let best = null, bestDist = 1e9;
    for (const s of this.sheep) {
      if (s.leaving) continue;
      const r = (0.58 + s.inflate * 0.42) * s.scale;
      const cx = s.x, cy = s.y + (0.36 + s.inflate * 1.15) * s.scale, cz = s.z;
      const ox = rayO[0] - cx, oy = rayO[1] - cy, oz = rayO[2] - cz;
      const b = ox * rayD[0] + oy * rayD[1] + oz * rayD[2];
      const c = ox * ox + oy * oy + oz * oz - r * r;
      const disc = b * b - c;
      if (disc >= 0) {
        const t = -b - sqrt(disc);
        if (t > 0.3 && t < bestDist) {
          bestDist = t;
          best = s;
        }
      }
    }
    return best;
  }

  hitTestCloud(rayO, rayD) {
    let bestCloud = null, bestPuffIdx = 0, bestT = 1e9;
    const hitPoint = [0, 0, 0];
    for (const cl of this.clouds) {
      for (let i = 0; i < cl.puffs.length; i++) {
        const pf = cl.puffs[i];
        const cx = cl.x + pf.ox, cy = cl.y + pf.oy, cz = cl.z + pf.oz;
        const r = pf.r * 1.08;
        const ox = rayO[0] - cx, oy = rayO[1] - cy, oz = rayO[2] - cz;
        const b = ox * rayD[0] + oy * rayD[1] + oz * rayD[2];
        const c = ox * ox + oy * oy + oz * oz - r * r;
        const disc = b * b - c;
        if (disc >= 0) {
          const t = -b - sqrt(disc);
          if (t > 1.0 && t < bestT) {
            bestT = t;
            bestCloud = cl;
            bestPuffIdx = i;
            hitPoint[0] = rayO[0] + rayD[0] * t;
            hitPoint[1] = rayO[1] + rayD[1] * t;
            hitPoint[2] = rayO[2] + rayD[2] * t;
          }
        }
      }
    }
    return bestCloud ? { cloud: bestCloud, puffIdx: bestPuffIdx, t: bestT, point: hitPoint } : null;
  }

  startCloudDrag(hit, rayO, rayD) {
    const cl = hit.cloud;
    const pf = cl.puffs[hit.puffIdx];
    const anchorX = cl.x + pf.ox, anchorY = cl.y + pf.oy, anchorZ = cl.z + pf.oz;
    const blobs = [];
    for (let i = 0; i < 8; i++) {
      const th = this.rng() * TAU, ph = rr(this.rng, -0.7, 0.7);
      const rad = rr(this.rng, 0.35, 0.65);
      blobs.push({
        ox: cos(th) * cos(ph) * rad * 0.7,
        oy: sin(ph) * rad * 0.65,
        oz: sin(th) * cos(ph) * rad * 0.7,
        r: rr(this.rng, 0.42, 0.75),
        seed: this.rng() * 20,
      });
    }
    this.drag = {
      cloud: cl,
      puffIdx: hit.puffIdx,
      anchorOffX: pf.ox, anchorOffY: pf.oy, anchorOffZ: pf.oz,
      x: hit.point[0], y: hit.point[1], z: hit.point[2],
      vx: 0, vy: 0, vz: 0,
      targetX: hit.point[0], targetY: hit.point[1], targetZ: hit.point[2],
      planeZ: hit.point[2],
      pullNorm: 0,
      blobs,
    };
    this.hasPulledOnce = true;
    AudioEngine.playCloudGrab();
  }

  updateCloudDrag(rayO, rayD) {
    if (!this.drag) return;
    const d = this.drag;
    // Intersect ray with vertical-ish plane at cloud depth, pulling closer as you drag down
    const t = abs(rayD[2]) > 0.05 ? (d.planeZ - rayO[2]) / rayD[2] : 30;
    const ct = clamp(t, 4, 65);
    const wx = rayO[0] + rayD[0] * ct;
    const wy = rayO[1] + rayD[1] * ct;
    const ax = d.cloud.x + d.anchorOffX;
    const ay = d.cloud.y + d.anchorOffY;
    const az = d.cloud.z + d.anchorOffZ;

    // Gently pull piece toward foreground meadow as user pulls down
    const drop = clamp((ay - wy) / 7.5, 0, 1);
    d.targetX = wx;
    d.targetY = wy;
    d.targetZ = lerp(az, -16.5, drop * 0.65);

    const dist = hypot(d.targetX - ax, d.targetY - ay, d.targetZ - az);
    d.pullNorm = clamp(dist / 5.5, 0, 1);
    AudioEngine.setStretch(d.pullNorm);
  }

  endCloudDrag() {
    if (!this.drag) return;
    const d = this.drag;
    this.drag = null;
    AudioEngine.setStretch(0);

    const ax = d.cloud.x + d.anchorOffX;
    const ay = d.cloud.y + d.anchorOffY;
    const az = d.cloud.z + d.anchorOffZ;
    const pullDist = hypot(d.x - ax, d.y - ay, d.z - az);

    if (pullDist > 2.2) {
      // Detach! Condense into a sheep falling softly to the meadow below
      const landX = clamp(d.x * 0.72 + rr(this.rng, -1.6, 1.6), -16.5, 16.5);
      const landZ = clamp(lerp(-18, -9, clamp((11 - d.y) / 9, 0, 1)) + rr(this.rng, -3.5, 3.5), -27, -6.5);
      const landY = terrainY(landX, landZ);
      const sc = rr(this.rng, 0.90, 1.12);
      const pieceBlobs = WOOL_TEMPLATE.map((t, idx) => ({
        // Start scattered like loose cloud puffs, condense onto wool template
        cloudOx: (d.blobs[idx % d.blobs.length].ox) * 1.45,
        cloudOy: (d.blobs[idx % d.blobs.length].oy) * 1.35,
        cloudOz: (d.blobs[idx % d.blobs.length].oz) * 1.45,
        cloudR: d.blobs[idx % d.blobs.length].r * 0.9,
        woolOx: t[0] * sc, woolOy: t[1] * sc, woolOz: t[2] * sc, woolR: t[3] * sc,
        seed: this.rng() * 30,
      }));
      this.pieces.push({
        startX: d.x, startY: d.y, startZ: d.z,
        x: d.x, y: d.y, z: d.z,
        landX, landY, landZ,
        scale: sc,
        yaw: rr(this.rng, -1.1, 1.1),
        t: 0,
        dur: rr(this.rng, 1.35, 1.75),
        blobs: pieceBlobs,
        snapBack: false,
      });
      AudioEngine.playCondenseDrop();
    } else {
      // Snap gently back into parent cloud
      this.pieces.push({
        startX: d.x, startY: d.y, startZ: d.z,
        x: d.x, y: d.y, z: d.z,
        landX: ax, landY: ay, landZ: az,
        scale: 0.9,
        yaw: 0,
        t: 0,
        dur: 0.32,
        blobs: d.blobs.map((b) => ({
          cloudOx: b.ox, cloudOy: b.oy, cloudOz: b.oz, cloudR: b.r,
          woolOx: 0, woolOy: 0, woolOz: 0, woolR: 0.05,
          seed: b.seed,
        })),
        snapBack: true,
        cloud: d.cloud,
      });
    }
  }

  petSheep(s, strokeSpeed) {
    if (!s || s.leaving) return;
    s.petGlow = 1.0;
    s.petScore += strokeSpeed * 1.15;
    s.squashY = min(s.squashY, 0.90);
    if (s.petRubCd <= 0) {
      AudioEngine.playPetRub();
      s.petRubCd = 0.16;
    }
    if (s.petScore > 0.35 && s.petHeartCd <= 0) {
      s.petScore = 0;
      s.petHeartCd = 0.42;
      this.particles.push({
        kind: 'heart',
        x: s.x + rr(this.rng, -0.18, 0.18),
        y: s.y + 0.88 * s.scale,
        z: s.z + rr(this.rng, -0.12, 0.12),
        vx: rr(this.rng, -0.25, 0.25),
        vy: rr(this.rng, 0.85, 1.25),
        vz: rr(this.rng, -0.15, 0.15),
        age: 0,
        life: 1.35,
        scale: rr(this.rng, 0.16, 0.22),
      });
      AudioEngine.playPetHeart();
      if (s.petBleatCd <= 0) {
        s.petBleatCd = 2.8;
        AudioEngine.playBleat(1.08, 0.09);
      }
    }
  }

  popSheep(s) {
    const cy = s.y + (0.4 + s.inflate * 1.15) * s.scale;
    for (let i = 0; i < 14; i++) {
      const a = this.rng() * TAU, el = rr(this.rng, -0.4, 0.9);
      const sp = rr(this.rng, 1.4, 3.4);
      this.particles.push({
        kind: 'puff',
        x: s.x + cos(a) * 0.25,
        y: cy + sin(el) * 0.25,
        z: s.z + sin(a) * 0.25,
        vx: cos(a) * cos(el) * sp,
        vy: abs(sin(el)) * sp + 1.2,
        vz: sin(a) * cos(el) * sp,
        age: 0,
        life: rr(this.rng, 1.1, 1.8),
        scale: rr(this.rng, 0.22, 0.42),
      });
    }
    AudioEngine.playPop();
    AudioEngine.setInflate(0);
    const idx = this.sheep.indexOf(s);
    if (idx !== -1) this.sheep.splice(idx, 1);
    if (this.pressedSheep === s) this.pressedSheep = null;
  }

  // ---- Per-frame Simulation ------------------------------------------------
  update(dt, time) {
    // Drift clouds gently across sky
    for (const cl of this.clouds) {
      cl.x += WIND_DIR[0] * cl.drift * dt;
      if (cl.x < -42) cl.x += 84;
      if (cl.x > 42) cl.x -= 84;
      cl.y += sin(time * 0.38 + cl.bobPhase) * 0.0025;
      const targetHL = (this.hoverCloud === cl || (this.drag && this.drag.cloud === cl)) ? 1 : 0;
      cl.highlight = lerp(cl.highlight, targetHL, clamp(dt * 8, 0, 1));

      // Relax cloud puff elastic pull back to 0
      for (let i = 0; i < cl.puffs.length; i++) {
        const pf = cl.puffs[i];
        let tx = 0, ty = 0, tz = 0;
        if (this.drag && this.drag.cloud === cl && i === this.drag.puffIdx) {
          tx = clamp((this.drag.x - (cl.x + pf.ox)) * 0.22, -1.2, 1.2);
          ty = clamp((this.drag.y - (cl.y + pf.oy)) * 0.22, -1.2, 1.2);
          tz = clamp((this.drag.z - (cl.z + pf.oz)) * 0.22, -1.2, 1.2);
        }
        pf.pullX = lerp(pf.pullX, tx, clamp(dt * 10, 0, 1));
        pf.pullY = lerp(pf.pullY, ty, clamp(dt * 10, 0, 1));
        pf.pullZ = lerp(pf.pullZ, tz, clamp(dt * 10, 0, 1));
      }
    }

    // Active drag spring
    if (this.drag) {
      const d = this.drag;
      const k = 90, damp = 12;
      d.vx += ((d.targetX - d.x) * k - d.vx * damp) * dt;
      d.vy += ((d.targetY - d.y) * k - d.vy * damp) * dt;
      d.vz += ((d.targetZ - d.z) * k - d.vz * damp) * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
    }

    // Falling / condensing pieces
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i];
      p.t += dt;
      const u = clamp(p.t / p.dur, 0, 1);
      if (p.snapBack) {
        const ease = u * u * (3 - 2 * u);
        p.x = lerp(p.startX, p.cloud.x, ease);
        p.y = lerp(p.startY, p.cloud.y, ease);
        p.z = lerp(p.startZ, p.cloud.z, ease);
        if (u >= 1) this.pieces.splice(i, 1);
        continue;
      }
      // Graceful buoyant falling arc + flutter
      const easeXZ = 1 - pow(1 - u, 2.2);
      const easeY = u * u * (0.4 + 0.6 * u);
      const flutter = sin(u * PI * 3.0) * (1 - u) * 0.45;
      p.x = lerp(p.startX, p.landX, easeXZ) + flutter;
      p.z = lerp(p.startZ, p.landZ, easeXZ);
      p.y = lerp(p.startY, p.landY, easeY) + sin(u * PI) * 1.15;

      if (u >= 1) {
        const sh = this.spawnSheep(p.landX, p.landZ, p.scale, true);
        sh.yaw = p.yaw;
        sh.targetYaw = p.yaw;
        AudioEngine.playGrassLand();
        AudioEngine.playBleat(1.16, 0.10);
        // Tiny grass/wool landing puff particles
        for (let j = 0; j < 5; j++) {
          const a = (j / 5) * TAU + this.rng() * 0.5;
          this.particles.push({
            kind: 'puff',
            x: p.landX + cos(a) * 0.25,
            y: p.landY + 0.2,
            z: p.landZ + sin(a) * 0.25,
            vx: cos(a) * 0.9,
            vy: rr(this.rng, 0.5, 1.1),
            vz: sin(a) * 0.9,
            age: 0,
            life: 0.65,
            scale: 0.16,
          });
        }
        this.pieces.splice(i, 1);
      }
    }

    // Sheep flock AI + inflate + spring squash
    let maxInflate = 0;
    for (let i = 0; i < this.sheep.length; i++) {
      const s = this.sheep[i];
      s.petGlow = max(0, s.petGlow - dt * 2.2);
      s.petHeartCd = max(0, s.petHeartCd - dt);
      s.petBleatCd = max(0, s.petBleatCd - dt);
      s.petRubCd = max(0, s.petRubCd - dt);

      // Squash/stretch spring recovery
      const sqForce = (1.0 - s.squashY) * 95 - s.squashV * 11;
      s.squashV += sqForce * dt;
      s.squashY = clamp(s.squashY + s.squashV * dt, 0.65, 1.25);

      // Inflate handling
      if (this.pressedSheep === s) {
        s.inflate = clamp(s.inflate + dt * 0.78, 0, 1.05);
        maxInflate = max(maxInflate, s.inflate);
        if (s.inflate >= 1.0) {
          this.popSheep(s);
          i--;
          continue;
        }
      } else if (s.inflate > 0) {
        s.inflate = max(0, s.inflate - dt * 1.45);
        if (s.inflate === 0) s.squashY = 0.82;
      }

      // Leaving far over ridge when flock is full
      if (s.leaving) {
        s.state = 'walk';
        const tx = s.x < 0 ? -24 : 24, tz = -34;
        s.targetYaw = atan2(tx - s.x, tz - s.z);
        if (hypot(s.x - tx, s.z - tz) < 2 || abs(s.x) > 25) {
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
            s.timer = rr(this.rng, 2.2, 4.8);
            // Bias slightly toward cozy central meadow
            const toCenter = atan2(-s.x, -16 - s.z);
            const edge = clamp((hypot(s.x, s.z + 16) - 9) / 10, 0, 1);
            s.targetYaw = lerp(s.yaw + rr(this.rng, -1.7, 1.7), toCenter, edge * 0.72);
          } else if (r < 0.78) {
            s.state = 'graze';
            s.timer = rr(this.rng, 2.5, 5.5);
          } else {
            s.state = 'idle';
            s.timer = rr(this.rng, 1.6, 3.8);
            s.lookYaw = rr(this.rng, -0.55, 0.55);
          }
        }
      }

      // Turn smoothly toward targetYaw
      let dYaw = ((s.targetYaw - s.yaw + PI) % TAU + TAU) % TAU - PI;
      if (dYaw < -PI) dYaw += TAU;
      s.yaw += dYaw * clamp(dt * 2.8, 0, 1);

      // Move if walking & not inflated
      const wantSpeed = s.state === 'walk' && s.inflate < 0.05 ? 0.72 * s.scale : 0;
      s.speed = lerp(s.speed, wantSpeed, clamp(dt * 4.5, 0, 1));
      if (s.speed > 0.02) {
        s.x += sin(s.yaw) * s.speed * dt;
        s.z += cos(s.yaw) * s.speed * dt;
        s.walkPhase += dt * 7.8;
      }

      // Gentle sheep-to-sheep separation
      for (let j = i + 1; j < this.sheep.length; j++) {
        const o = this.sheep[j];
        const dx = s.x - o.x, dz = s.z - o.z;
        const minD = (s.scale + o.scale) * 0.65;
        const dist = hypot(dx, dz);
        if (dist > 0.001 && dist < minD) {
          const push = ((minD - dist) / minD) * 1.4 * dt;
          s.x += (dx / dist) * push;
          s.z += (dz / dist) * push;
          o.x -= (dx / dist) * push;
          o.z -= (dz / dist) * push;
        }
      }

      if (!s.leaving) {
        s.x = clamp(s.x, -18, 18);
        s.z = clamp(s.z, -29, -5.5);
      }

      const groundY = terrainY(s.x, s.z);
      s.y = lerp(s.y, groundY, clamp(dt * 12, 0, 1));
      const wantDip = s.state === 'graze' && s.inflate < 0.05 ? 1 : 0;
      s.grazeDip = lerp(s.grazeDip, wantDip, clamp(dt * 4.5, 0, 1));
    }
    AudioEngine.setInflate(this.pressedSheep ? maxInflate : 0);

    // Update particles (hearts & cloud puffs)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.age += dt;
      if (pt.age >= pt.life) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      pt.vx *= 0.96;
      pt.vz *= 0.96;
      if (pt.kind === 'puff') pt.vy += 0.35 * dt;
    }
  }
}
