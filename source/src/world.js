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

// Sculpted human-proportioned Samurai / Ronin centered at (0, 0, 0), soles grounded at y = 0, facing +Z
function buildRonin() {
  const m = new MeshBuilder();

  // 1. Wide woven-bamboo Kasa conical hat (seated cleanly over brow/cranium, finial top knob, dark inner rim)
  m.lathe(0, 1.60, 0.015, [
    [0.001,  0.235, 0],
    [0.018,  0.228, 0],
    [0.025,  0.208, 0],
    [0.016,  0.194, 0],
    [0.115,  0.128, 0],
    [0.245,  0.040, 0],
    [0.375, -0.044, 0],
    [0.425, -0.078, 0],
    [0.430, -0.085, 0],
    [0.405, -0.088, 0],
    [0.335, -0.072, 0],
    [0.145, -0.010, 0],
    [0.001,  0.032, 0],
  ], 56, 1, 0.05, 0.0, 1.0, 1.02, 0.018, 30);

  // 2. Anatomical Head, Jaw/Chin, Hair Topknot & Neck (mat = 8) seamlessly entering kimono collar
  m.lathe(0, 0, 0.015, [
    [0.001, 1.68, 0],
    [0.068, 1.63, 0],
    [0.078, 1.56, 0],
    [0.074, 1.50, 0],
    [0.058, 1.44, 0],
    [0.052, 1.38, 0],
    [0.072, 1.34, 0],
    [0.001, 1.30, 0],
  ], 24, 8, 0.0, 0.0, 0.88, 1.04);

  // 3. Structured Samurai Torso (collar, tapered natural shoulders, athletic chest, cinched Obi waist & split mid-thigh haori coat)
  m.lathe(0, 0, 0, [
    [0.068, 1.43, 0.00], // layered neck lapel
    [0.148, 1.38, 0.00], // natural shoulder slope
    [0.180, 1.31, 0.01], // deltoids / chest
    [0.166, 1.18, 0.02], // ribcage taper
    [0.138, 1.04, 0.03], // narrow waist above belt
    [0.158, 1.01, 0.04], // broad Obi sash top
    [0.160, 0.93, 0.05], // Obi sash bottom
    [0.154, 0.89, 0.08], // hip belt line
    [0.184, 0.80, 0.22], // flared haori tails over hips
    [0.194, 0.72, 0.34], // crisp mid-thigh hem cleanly framing pleated hakama legs
    [0.155, 0.69, 0.30],
    [0.001, 0.70, 0.18],
  ], 40, 2, 0.0, 0.0, 1.08, 0.76, 0.014, 12);

  // 4. Articulated Left & Right Kimono Sleeves (mat = 6) + Hands (mat = 6, |mask| = 2.0) rooted inside shoulder sockets
  // Camera-facing hip arm (-X): smooth shoulder slope & relaxed elbow poised behind katana tsuba
  m.tube([
    [-0.140, 1.32,  0.00, 0.056],
    [-0.198, 1.22, -0.01, 0.070],
    [-0.212, 1.12,  0.01, 0.068],
    [-0.196, 1.04,  0.09, 0.046],
    [-0.178, 0.98,  0.17, 0.030],
  ], 14, 6, -1.0, -1.0);
  m.limb(-0.178, 0.98, 0.165, -0.176, 0.96, 0.225, 0.028, 0.022, 10, 6, -2.0);

  // Opposite arm (+X): hangs relaxed alongside right thigh, swinging opposite stride
  m.tube([
    [0.140, 1.32,  0.00, 0.056],
    [0.198, 1.22, -0.01, 0.068],
    [0.212, 1.10,  0.00, 0.064],
    [0.205, 0.97,  0.03, 0.042],
    [0.196, 0.88,  0.06, 0.028],
  ], 14, 6, 1.0, 1.0);
  m.limb(0.196, 0.88, 0.06, 0.192, 0.81, 0.075, 0.027, 0.021, 10, 6, 2.0);

  // 5. Two Articulated Pleated Hakama Trousers + Tied Kyahan Shin Wraps + Waraji Sandals (mat = 4)
  for (const side of [-1, 1]) {
    const sx = side * 0.096;
    const mask = side < 0 ? 1.0 : -1.0;
    m.tube([
      [sx, 0.94,  0.00, 0.112], // hip joint tucked cleanly inside haori skirt
      [sx, 0.72,  0.01, 0.122], // broad pleated hakama thigh
      [sx, 0.50,  0.02, 0.102], // knee drape
      [sx, 0.36,  0.00, 0.058], // gathered shin tie
      [sx, 0.18, -0.01, 0.046], // calf wrap (kyahan)
      [sx, 0.06,  0.00, 0.038], // ankle
      [sx, 0.026, 0.08, 0.038], // heel-arch
      [sx, 0.020, 0.16, 0.028], // waraji sandal planted cleanly on earth
    ], 14, 4, mask, mask);
  }

  // 6. Single Clean Curved Katana at Waist Obi (mat = 9, angled naturally through belt curving cleanly backward)
  const katana = [
    [-0.165, 1.01,  0.22, 0.014], // tsuka hilt pommel near left wrist
    [-0.170, 0.97,  0.10, 0.015], // tsuba handguard
    [-0.172, 0.94, -0.08, 0.016], // tucked cleanly through waist belt
    [-0.168, 0.91, -0.34, 0.015], // lacquered saya curve
    [-0.162, 0.88, -0.58, 0.012],
    [-0.155, 0.85, -0.74, 0.006], // tapered kojiri scabbard tip behind hip
  ];
  m.tube(katana, 10, 9, 0, 0);
  m.limb(-0.170, 0.975, 0.115, -0.170, 0.968, 0.088, 0.040, 0.040, 16, 9, 0);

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
    [tx + 0.18, ty,        tz,        0.36],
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
