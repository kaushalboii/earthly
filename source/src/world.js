// ============================================================================
// procedural world: infinite terrain, granite Toro sanctuary, Woolgathering meadow
// ============================================================================
const TERRAIN_STEP = 2.6;
const TILE_HI = 50;
const TILE_LO = 96;
const BONSAI_BASE = [-10.8, -15.4];
const SANCTUARY_BASE = [-3.6, -13.2];

function buildTerrainMesh() {
  // Grid snaps in TERRAIN_STEP increments around the camera/player so terrain extends infinitely with zero vertex swim
  const NX = 240, NZ = 240;
  const halfX = (NX * TERRAIN_STEP) * 0.5;
  const halfZ = (NZ * TERRAIN_STEP) * 0.5;
  const nv = (NX + 1) * (NZ + 1);
  const vb = new Float32Array(nv * 8);
  const ib = new Uint32Array(NX * NZ * 6);

  let vi = 0;
  for (let iz = 0; iz <= NZ; iz++) {
    const z = -halfZ + iz * TERRAIN_STEP;
    for (let ix = 0; ix <= NX; ix++) {
      const x = -halfX + ix * TERRAIN_STEP;
      vb[vi++] = x; vb[vi++] = 0; vb[vi++] = z;
      vb[vi++] = 0; vb[vi++] = 1; vb[vi++] = 0;
      vb[vi++] = 0; vb[vi++] = 0;
    }
  }
  let ii = 0, row = NX + 1;
  for (let iz = 0; iz < NZ; iz++) {
    for (let ix = 0; ix < NX; ix++) {
      const a = iz * row + ix;
      ib[ii++] = a; ib[ii++] = a + row; ib[ii++] = a + row + 1;
      ib[ii++] = a; ib[ii++] = a + row + 1; ib[ii++] = a + 1;
    }
  }
  return { vb, ib, ni: ib.length };
}

// Carved mossy granite Japanese Toro stone lantern + river boulders beside the Moyogi bonsai.
// Zero artificial humanoid figures — purely organic weathered stone & warm firelight at dusk/night.
function buildSanctuary() {
  const m = new MeshBuilder();
  const [sx, sz] = SANCTUARY_BASE;
  const sy = terrainY(sx, sz) - 0.10;

  // 1. Weathered Granite Pedestal, Post, Chudai Platform, Flared Roof & Hoju Finial (mat = 10)
  m.lathe(sx, sy, sz, [
    [0.001, 0.00, 0.0],
    [0.52,  0.00, 0.0],
    [0.50,  0.14, 0.0],
    [0.36,  0.22, 0.15], // kiso base step
    [0.24,  0.28, 0.25],
    [0.19,  0.34, 0.30], // sao post base
    [0.155, 0.72, 0.35],
    [0.165, 1.08, 0.40],
    [0.24,  1.15, 0.55], // chudai lotus middle platform
    [0.44,  1.25, 0.65],
    [0.46,  1.34, 0.75],
    [0.32,  1.37, 0.60],
    [0.24,  1.38, 0.50], // chamber floor
    [0.001, 1.38, 0.40],
  ], 12, 10, 0.0, 0.0, 1.0, 1.0, 0.02, 6);

  // 4 carved corner lattice posts around lantern firebox chamber
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + PI * 0.25;
    const px = sx + cos(a) * 0.24, pz = sz + sin(a) * 0.24;
    m.limb(px, sy + 1.36, pz, px, sy + 1.80, pz, 0.042, 0.038, 6, 10, 0.72);
  }

  // Sweeping overhanging Kasa stone roof eaves + lotus Hoju finial (mat = 10)
  m.lathe(sx, sy + 1.78, sz, [
    [0.001, 0.00, 0.5],
    [0.28,  0.00, 0.6],
    [0.64, -0.04, 0.90], // upturned stone eaves
    [0.68,  0.02, 0.95],
    [0.54,  0.14, 1.0],  // mossy top slope
    [0.28,  0.29, 1.0],
    [0.14,  0.38, 0.95],
    [0.16,  0.46, 0.88], // hoju neck
    [0.11,  0.54, 0.92],
    [0.03,  0.64, 0.95],
    [0.001, 0.68, 0.95],
  ], 12, 10, 0.0, 0.0, 1.0, 1.0, 0.025, 6);

  // 2. Warm glowing flame / paper lantern core inside hibukuro chamber (mat = 11)
  m.lathe(sx, sy + 1.42, sz, [
    [0.001, 0.00, 1.0],
    [0.115, 0.03, 1.0],
    [0.135, 0.17, 1.0],
    [0.105, 0.30, 1.0],
    [0.001, 0.35, 1.0],
  ], 14, 11, 0.0, 0.0, 1.0, 1.0);

  // 3. Moss-draped river boulders nestling into the grass beside the lantern & bonsai (mat = 10)
  const boulders = [
    [sx - 1.35, terrainY(sx - 1.35, sz + 0.55) - 0.18, sz + 0.55, 0.85, 0.48, 0.68],
    [sx + 1.15, terrainY(sx + 1.15, sz + 0.72) - 0.15, sz + 0.72, 0.62, 0.36, 0.54],
    [BONSAI_BASE[0] + 1.65, terrainY(BONSAI_BASE[0] + 1.65, BONSAI_BASE[1] + 0.85) - 0.20, BONSAI_BASE[1] + 0.85, 0.98, 0.52, 0.76],
    [sx - 0.45, terrainY(sx - 0.45, sz + 1.55) - 0.22, sz + 1.55, 0.52, 0.16, 0.44], // stepping stone
  ];
  for (const [bx, by, bz, rx, ry, rz] of boulders) {
    m.cloudPad(bx, by + ry * 0.45, bz, rx, ry, rz, 10, 0.9, 10, 16);
  }

  return m.build();
}

function getBonsaiPads() {
  const [tx, tz] = BONSAI_BASE;
  const ty = terrainY(tx, tz) - 0.32;
  return {
    tx, ty, tz,
    pads: [
      [tx + 2.55, ty + 2.18, tz + 0.16, 1.55, 0.32, 1.08, 0.48],
      [tx - 2.65, ty + 2.68, tz + 0.12, 1.75, 0.35, 1.18, 0.62],
      [tx + 1.85, ty + 3.26, tz - 0.18, 1.38, 0.30, 0.98, 0.74],
      [tx - 1.55, ty + 3.74, tz - 0.10, 1.20, 0.27, 0.92, 0.84],
      [tx - 0.15, ty + 4.26, tz + 0.04, 1.68, 0.34, 1.14, 0.96],
    ],
  };
}

function buildProps() {
  const m = new MeshBuilder();
  const { tx, ty, tz, pads } = getBonsaiPads();

  const drawBranch = (pts, seg, mask0, mask1) => {
    const dense = [];
    const n = pts.length - 1;
    const sub = 5;
    for (let i = 0; i < n; i++) {
      const p0 = pts[max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[min(n, i + 2)];
      for (let s = 0; s < sub; s++) {
        const t = s / sub, t2 = t * t, t3 = t2 * t;
        const c = [0, 1, 2, 3].map((k) =>
          0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)
        );
        c[3] = max(0.004, c[3]);
        dense.push(c);
      }
    }
    dense.push(pts[n]);
    m.tube(dense, seg, 3, mask0, mask1);
  };

  for (let i = 0; i < 4; i++) {
    const a = i * (TAU / 4) + 0.45;
    drawBranch([
      [tx + 0.15, ty + 0.45, tz, 0.24],
      [tx + cos(a) * 0.65, ty + 0.12, tz + sin(a) * 0.55, 0.11],
      [tx + cos(a) * 1.25, ty - 0.18, tz + sin(a) * 0.95, 0.02],
    ], 8, 0.0, 0.02);
  }

  drawBranch([
    [tx + 0.18, ty, tz, 0.36],
    [tx - 0.65, ty + 0.72, tz - 0.08, 0.25],
    [tx - 0.25, ty + 1.52, tz + 0.08, 0.19],
    [tx + 0.78, ty + 2.32, tz - 0.04, 0.145],
    [tx + 0.16, ty + 3.12, tz - 0.12, 0.105],
    [tx - 0.52, ty + 3.74, tz - 0.04, 0.072],
    [tx - 0.18, ty + 4.18, tz + 0.04, 0.032],
    [tx + 0.10, ty + 4.28, tz + 0.05, 0.008],
  ], 14, 0.0, 0.96);

  const boughs = [
    [[tx - 0.18, ty + 1.65, tz + 0.06, 0.11], [tx + 0.85, ty + 1.98, tz + 0.12, 0.078], [tx + 1.95, ty + 2.08, tz + 0.16, 0.044], [tx + 2.85, ty + 2.16, tz + 0.15, 0.008]],
    [[tx - 0.24, ty + 1.56, tz + 0.08, 0.12], [tx - 1.25, ty + 2.18, tz + 0.14, 0.082], [tx - 2.25, ty + 2.52, tz + 0.12, 0.045], [tx - 3.05, ty + 2.66, tz + 0.10, 0.008]],
    [[tx + 0.68, ty + 2.46, tz - 0.06, 0.085], [tx + 1.38, ty + 2.95, tz - 0.14, 0.050], [tx + 2.05, ty + 3.22, tz - 0.18, 0.008]],
    [[tx - 0.15, ty + 3.25, tz - 0.10, 0.072], [tx - 0.92, ty + 3.55, tz - 0.12, 0.042], [tx - 1.72, ty + 3.72, tz - 0.10, 0.008]],
  ];
  for (let bi = 0; bi < boughs.length; bi++) drawBranch(boughs[bi], 10, 0.28, pads[bi][6]);

  for (const [cx, cy, cz, rx, ry, rz, swayMask] of pads) {
    m.cloudPad(cx, cy - ry * 0.06, cz, rx * 0.20, ry * 0.26, rz * 0.20, 5, swayMask, 6, 8);
  }

  return m.build();
}

function grassClump(x, z) {
  const S = 0.78, j = 0.28;
  const gx = x * S, gz = z * S;
  const ix0 = floor(gx), iz0 = floor(gz);
  let minD2 = 1e9, cX = x, cZ = z, tone = 0.5, phase = 0, idHash = 0;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix0 + dx, cz = iz0 + dz;
      const hx = h12(cx * 1.13 + 3.1, cz * 1.71 + 7.4);
      const hz = h12(cx * 2.31 + 9.2, cz * 0.87 + 1.9);
      const px = (cx + 0.5 + (hx - 0.5) * 2 * j) / S;
      const pz = (cz + 0.5 + (hz - 0.5) * 2 * j) / S;
      const dxw = x - px, dzw = z - pz;
      const d2 = dxw * dxw + dzw * dzw;
      if (d2 < minD2) {
        minD2 = d2; cX = px; cZ = pz;
        tone = h12(cx * 3.7 + 5.1, cz * 4.3 + 2.7);
        phase = tone * TAU;
        idHash = hx;
      }
    }
  }
  const dx = x - cX, dz = z - cZ;
  const dist = hypot(dx, dz);
  const rad = 0.42 + 0.34 * idHash;
  const flow = atan2(0.36 + (fbm2(cX * 0.08 + 2.1, cZ * 0.08 - 4.3, 2) - 0.5) * 0.9, 0.92);
  return { dx, dz, dist, rootRatio: dist / rad, angle: atan2(dz, dx), phase, flow, tone, posture: h12(cX * 2.7, cZ * 3.1) };
}

function makeWorld() {
  rseed(303);

  const packGrass = (count, span, dense) => {
    const arr = new Float32Array(count * 12);
    for (let i = 0; i < count; i++) {
      const x = rr(-span * 0.5, span * 0.5);
      const z = rr(-span * 0.5, span * 0.5);
      const cl = grassClump(x, z);
      const isOuter = cl.rootRatio > 0.9;
      const isLush = !isOuter && cl.posture < 0.34;
      const isFlat = !dense && (isOuter || cl.posture > 0.76);
      const sec = floor(((cl.angle + PI) / TAU) * 6);
      const u = h12(cl.phase * 7.1 + sec * 3.7, cl.tone * 19.3 + sec * 1.9);
      const f = (u - 0.5) * 1.25;
      const g = isFlat ? 0.44 : 0.9, m = isFlat ? 0.2 : 0.36;
      const ang = cl.flow + sin(cl.angle * 2 + cl.phase) * g + sin(cl.angle * 5 - cl.phase * 0.72) * m + f;
      const radX = cl.dist > 0.01 ? cl.dx / cl.dist : cos(ang);
      const radZ = cl.dist > 0.01 ? cl.dz / cl.dist : sin(ang);
      const bx = cos(ang) * 0.76 + radX * 0.24, bz = sin(ang) * 0.76 + radZ * 0.24;
      const wild = rnd() < 0.3 + (isFlat ? 0.1 : 0) ? 1 : 0;
      const outAng = atan2(bz, bx) + (rnd() - 0.5) * (isFlat ? 0.55 : 0.78) + wild * (rnd() - 0.5) * 2;

      const roll = rnd();
      const isStray = !dense && roll > 0.88;
      const isShort = roll < 0.18;
      const macro = fbm2(x * 0.055 + 3, z * 0.055 - 7, 3);
      const B = isLush ? 1.22 : isFlat ? 0.82 : 0.98;
      const V = pow(max(0, 1 - min(1, cl.rootRatio)), 1.15);
      const X = 0.9 + sin(cl.angle * 2 + cl.phase) * 0.12 + sin(cl.angle * 5 - cl.phase * 0.7) * 0.07;

      let H = rr(0.46, 0.82) * B * X * (0.78 + 0.52 * macro);
      if (isStray) H *= rr(1.38, 1.85);
      else if (isShort) H *= rr(0.66, 0.84);

      const W = rr(0.011, 0.019) * (isLush ? 1.08 : 0.95) * (1 + (1 - GRASS_MUL) * 0.32);
      const bladeYaw = outAng + PI * 0.5 + (rnd() - 0.5) * 0.5;
      const lean = clamp((0.28 + 0.34 * (1 - V) + (isFlat ? 0.34 : 0) + (rnd() - 0.5) * 0.18), 0.12, 1.02);
      const dry = sstep(0.48, 0.82, fbm2(x * 0.018 + 20, z * 0.018 - 14, 2));
      const shadeBase = clamp(0.18 + 0.58 * cl.tone + dry * 0.28 + (rnd() - 0.5) * 0.12, 0.02, 0.98);
      const shadeFlag = (isStray ? 2 : isFlat ? 1 : 0) + shadeBase;

      const o = i * 12;
      arr[o] = x; arr[o + 1] = span; arr[o + 2] = z; arr[o + 3] = H;
      arr[o + 4] = W; arr[o + 5] = bladeYaw; arr[o + 6] = lean; arr[o + 7] = outAng;
      arr[o + 8] = shadeFlag; arr[o + 9] = cl.phase; arr[o + 10] = rr(0.02, 0.99); arr[o + 11] = 0;
    }
    return arr;
  };

  // 1. Dense Botanical Near Meadow (8 rows, clumps, curled taper, coherent rolling waves)
  const nHi = round(84000 * GRASS_MUL);
  const grassHi = packGrass(nHi, TILE_HI, true);

  // 2. Broad Rolling Horizon Meadow Carpet (4 rows, lush + stray plume silhouettes)
  const nLo = round(112000 * GRASS_MUL);
  const grassLo = packGrass(nLo, TILE_LO, false);

  // 3. Static Moyogi Bonsai Foliage Needles (packed in same 48-byte layout with negative seed marker)
  rseed(77);
  const needleArr = [];
  {
    const { pads } = getBonsaiPads();
    for (const [cx, cy, cz, radX, radY, radZ] of pads) {
      const n = round(3100 * GRASS_MUL);
      for (let i = 0; i < n; i++) {
        const r = pow(rnd(), 0.56), a = rnd() * TAU;
        const px = cx + cos(a) * radX * r;
        const pz = cz + sin(a) * radZ * r;
        const dome = sqrt(max(0, 1 - r * r));
        const py = cy + (rnd() - 0.35) * 1.95 * radY * (0.35 + 0.65 * dome);
        needleArr.push(
          px, py, pz, rr(0.24, 0.48),
          rr(0.024, 0.048), rr(0, TAU), rr(0.28, 0.72), rr(0, TAU),
          rnd(), rr(0, TAU), -rr(0.02, 0.98), 0
        );
      }
    }
  }
  const needles = new Float32Array(needleArr);

  // 4. Flock of 44 silhouette birds circling across the horizon
  const nBirds = 44;
  const birds = new Float32Array(nBirds * 8);
  for (let i = 0; i < nBirds; i++) {
    const o = i * 8;
    birds[o] = rr(-14, 18);
    birds[o + 1] = rr(14, 38);
    birds[o + 2] = rr(-165, -95);
    birds[o + 3] = rr(8, 28);
    birds[o + 4] = rr(0, TAU);
    birds[o + 5] = rr(0.08, 0.24) * (rnd() < 0.5 ? 1 : -1);
    birds[o + 6] = rr(0.32, 0.72);
    birds[o + 7] = rr(5.5, 9.5);
  }

  // 5. Wild meadow daisies (white & pink-blush petals) wrapping seamlessly in lush flower patches
  const nDaisies = round(3200 * GRASS_MUL);
  const daisies = new Float32Array(nDaisies * 8);
  for (let i = 0; i < nDaisies; i++) {
    const x = rr(-TILE_HI * 0.5, TILE_HI * 0.5);
    const z = rr(-TILE_HI * 0.5, TILE_HI * 0.5);
    const o = i * 8;
    daisies[o] = x; daisies[o + 1] = TILE_HI; daisies[o + 2] = z; daisies[o + 3] = rr(0.22, 0.48);
    daisies[o + 4] = rr(0.052, 0.092); daisies[o + 5] = rnd(); daisies[o + 6] = rnd() < 0.28 ? rr(0.35, 0.95) : 0.0; daisies[o + 7] = rnd();
  }

  // 6. Atmospheric motes/fireflies/embers wrapping seamlessly around the viewer
  const nEmbers = round(480 * GRASS_MUL);
  const embers = new Float32Array(nEmbers * 8);
  for (let i = 0; i < nEmbers; i++) {
    const x = rr(-45, 45), z = rr(-45, 45);
    const o = i * 8;
    embers[o] = x; embers[o + 1] = rr(0.3, 4.4); embers[o + 2] = z; embers[o + 3] = rr(0.008, 0.018);
    embers[o + 4] = rr(0, TAU); embers[o + 5] = rr(0.7, 1.5); embers[o + 6] = rr(0.4, 0.9); embers[o + 7] = 0;
  }

  return { grassHi, nHi, grassLo, nLo, needles, nNeedles: needles.length / 12, birds, nBirds, daisies, nDaisies, embers, nEmbers };
}
