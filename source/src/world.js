// ============================================================================
// procedural world: infinite terrain grid, articulated Samurai, Moyogi bonsai, wrapping grass
// ============================================================================
const TERRAIN_STEP = 2.6;
const TILE_HI = 52;
const TILE_LO = 92;
const BONSAI_BASE = [-10.8, -15.4];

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

// First-website iconic Ronin Samurai aligned properly: wide Kasa hat, matte flowing Haori cloak (zero cap ring),
// articulated striding Hakama legs & arms, and crisp shoulder-to-hip diagonal Katana & Tsuba.
function buildRonin() {
  const m = new MeshBuilder();

  // 1. Classic wide woven-bamboo Kasa conical hat (r = 0.49m, centered & seated cleanly over brow)
  m.lathe(0, 1.60, 0.015, [
    [0.001,  0.245, 0],
    [0.022,  0.236, 0],
    [0.030,  0.215, 0],
    [0.020,  0.200, 0],
    [0.135,  0.132, 0],
    [0.285,  0.042, 0],
    [0.435, -0.044, 0],
    [0.490, -0.078, 0],
    [0.495, -0.086, 0],
    [0.465, -0.090, 0],
    [0.375, -0.070, 0],
    [0.160, -0.008, 0],
    [0.001,  0.036, 0],
  ], 56, 1, 0.055, 0.0, 1.0, 1.02, 0.018, 30);

  // 2. Sculpted Head & Neck tucked cleanly inside hat cavity & high kimono collar (mat = 8)
  m.lathe(0, 0, 0.015, [
    [0.001, 1.68, 0],
    [0.072, 1.62, 0],
    [0.080, 1.55, 0],
    [0.072, 1.49, 0],
    [0.056, 1.44, 0],
    [0.048, 1.39, 0],
    [0.001, 1.37, 0],
  ], 24, 8, 0.0, 0.0, 0.88, 1.04);

  // 3. Flowing Haori Cloak & Kimono Torso (mat = 2, clean tunic hem at y=0.72 with dark downward seam, zero grey bottom cap)
  m.lathe(0, 0, 0, [
    [0.068, 1.44, 0.00], // high kimono collar wrapping neck cleanly
    [0.178, 1.39, 0.02], // natural cloak shoulders
    [0.210, 1.28, 0.10], // chest drape
    [0.188, 1.05, 0.20], // cinched waist
    [0.205, 0.94, 0.25], // obi sash contour
    [0.215, 0.80, 0.36], // upper haori coat flare
    [0.220, 0.72, 0.44], // clean tunic hem
    [0.185, 0.71, 0.30], // downward-facing shadow seam (no bright inner disk)
    [0.001, 0.71, 0.15],
  ], 40, 2, 0.0, 0.0, 1.08, 0.78, 0.012, 12);

  // 4. Emerging Kimono Sleeves & Hands (mat = 6, rooted smoothly inside cloak shoulders)
  m.tube([
    [-0.165, 1.33,  0.02, 0.058],
    [-0.205, 1.18,  0.04, 0.065],
    [-0.210, 1.04,  0.11, 0.050],
    [-0.192, 0.96,  0.18, 0.030],
  ], 12, 6, -1.0, -1.0);
  m.limb(-0.192, 0.96, 0.175, -0.188, 0.94, 0.235, 0.027, 0.021, 10, 6, -2.0);

  m.tube([
    [0.165, 1.33,  0.02, 0.058],
    [0.205, 1.18,  0.02, 0.065],
    [0.208, 1.02,  0.05, 0.048],
    [0.198, 0.88,  0.09, 0.028],
  ], 12, 6, 1.0, 1.0);
  m.limb(0.198, 0.88, 0.09, 0.194, 0.81, 0.105, 0.026, 0.020, 10, 6, 2.0);

  // 5. Articulated Striding Hakama Legs, Tied Calf Wraps & Sandals visible below the flowing cloak (mat = 4)
  for (const side of [-1, 1]) {
    const sx = side * 0.098;
    const mask = side < 0 ? 1.0 : -1.0;
    const zOff = side < 0 ? 0.025 : -0.025;
    m.tube([
      [sx, 0.94,  0.00 + zOff * 0.2, 0.112],
      [sx, 0.72,  0.02 + zOff * 0.5, 0.122],
      [sx, 0.50,  0.035 + zOff * 0.8, 0.102],
      [sx, 0.36,  0.01 + zOff,       0.054],
      [sx, 0.18, -0.01 + zOff,       0.045],
      [sx, 0.06,  0.00 + zOff,       0.038],
      [sx, 0.026, 0.08 + zOff,       0.038],
      [sx, 0.020, 0.16 + zOff,       0.028],
    ], 14, 4, mask, mask);
  }

  // 6. Iconic Diagonal Katana along Left Shoulder-to-Hip Plane (mat = 9, concentric Tsuba, zero chest clipping)
  m.tube([
    [-0.175, 1.46, -0.28, 0.014], // hilt pommel rising behind left shoulder
    [-0.185, 1.37, -0.18, 0.015], // tsuba guard seat
    [-0.195, 1.13,  0.08, 0.016], // scabbard passing cleanly outside hip
    [-0.192, 0.87,  0.34, 0.012], // tapered scabbard tip
  ], 12, 9, 0, 0);
  m.limb(-0.184, 1.377, -0.188, -0.186, 1.363, -0.172, 0.048, 0.048, 16, 9, 0); // circular Tsuba perpendicular to blade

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

function makeWorld() {
  rseed(303);

  // 1. Dense High-Detail Grass Tile (8 rows, wraps infinitely around viewer within +/- TILE_HI/2)
  const nHi = round(76000 * GRASS_MUL);
  const grassHi = new Float32Array(nHi * 8);
  for (let i = 0; i < nHi; i++) {
    const x = rr(-TILE_HI * 0.5, TILE_HI * 0.5);
    const z = rr(-TILE_HI * 0.5, TILE_HI * 0.5);
    const isPlume = rnd() > 0.86;
    const h = isPlume ? rr(1.05, 1.50) : rr(0.50, 1.15);
    const w = rr(0.0085, 0.0155) * (1 + (1 - GRASS_MUL) * 0.35);
    const swirl = (fbm2(x * 0.16 - 1.2, z * 0.16 + 2.8, 2) - 0.5) * 0.65;
    const yaw = 1.18 + swirl + rr(-0.34, 0.34);
    const seed = isPlume ? rr(0.87, 0.995) : rr(0.01, 0.84);
    const o = i * 8;
    grassHi[o] = x; grassHi[o + 1] = TILE_HI; grassHi[o + 2] = z; grassHi[o + 3] = h;
    grassHi[o + 4] = yaw; grassHi[o + 5] = w; grassHi[o + 6] = rr(0.16, 0.42); grassHi[o + 7] = seed;
  }

  // 2. Broad Infinite Meadow Carpet Tile (4 rows, wraps infinitely out to +/- TILE_LO/2)
  const nLo = round(115000 * GRASS_MUL);
  const grassLo = new Float32Array(nLo * 8);
  for (let i = 0; i < nLo; i++) {
    const x = rr(-TILE_LO * 0.5, TILE_LO * 0.5);
    const z = rr(-TILE_LO * 0.5, TILE_LO * 0.5);
    const cl = fbm2(x * 0.18 + 3.1, z * 0.18 - 5.4, 2);
    const h = mix(0.45, 1.28, cl) * rr(0.75, 1.25);
    const w = rr(0.010, 0.0185) * (1 + (1 - GRASS_MUL) * 0.35);
    const swirl = (fbm2(x * 0.14 - 1.2, z * 0.14 + 2.8, 2) - 0.5) * 0.72;
    const yaw = 1.18 + swirl + rr(-0.38, 0.38);
    const o = i * 8;
    grassLo[o] = x; grassLo[o + 1] = TILE_LO; grassLo[o + 2] = z; grassLo[o + 3] = h;
    grassLo[o + 4] = yaw; grassLo[o + 5] = w; grassLo[o + 6] = rr(0.14, 0.38); grassLo[o + 7] = rnd();
  }

  // 3. Static Moyogi Bonsai Foliage Needles (anchored directly to tree world position)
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
        needleArr.push(px, py, pz, rr(0.24, 0.48), rr(0, TAU), rr(0.024, 0.048), -rr(0.28, 0.72), -rr(0.02, 0.98));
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

  // 5. Atmospheric motes/fireflies/embers wrapping seamlessly around the viewer
  const nEmbers = round(450 * GRASS_MUL);
  const embers = new Float32Array(nEmbers * 8);
  for (let i = 0; i < nEmbers; i++) {
    const x = rr(-45, 45), z = rr(-45, 45);
    const o = i * 8;
    embers[o] = x; embers[o + 1] = rr(0.3, 4.4); embers[o + 2] = z; embers[o + 3] = rr(0.008, 0.018);
    embers[o + 4] = rr(0, TAU); embers[o + 5] = rr(0.7, 1.5); embers[o + 6] = rr(0.4, 0.9); embers[o + 7] = 0;
  }

  return { grassHi, nHi, grassLo, nLo, needles, nNeedles: needles.length / 8, birds, nBirds, embers, nEmbers };
}
