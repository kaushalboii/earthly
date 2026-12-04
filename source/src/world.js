// ============================================================================
// procedural world: terrain & mountain, Ronin, pine tree, grass, birds, embers
// ============================================================================
const CELLS = 16;
const GX0 = -72, GX1 = 72, GZ0 = -48, GZ1 = 38;
const CWX = (GX1 - GX0) / CELLS, CWZ = (GZ1 - GZ0) / CELLS;
const RONIN_POS = [-2.4, -11.5];

function buildTerrainMesh() {
  const NX = 220, NZ = 220;
  const x0 = -340, x1 = 340, z0 = -360, z1 = 95;
  const dx = (x1 - x0) / NX, dz = (z1 - z0) / NZ;
  const nv = (NX + 1) * (NZ + 1);
  const vb = new Float32Array(nv * 8);
  const ib = new Uint32Array(NX * NZ * 6);

  let vi = 0;
  for (let iz = 0; iz <= NZ; iz++) {
    const z = z0 + iz * dz;
    for (let ix = 0; ix <= NX; ix++) {
      const x = x0 + ix * dx;
      const y = terrainY(x, z);
      const n = terrainN(x, z);
      vb[vi++] = x; vb[vi++] = y; vb[vi++] = z;
      vb[vi++] = n[0]; vb[vi++] = n[1]; vb[vi++] = n[2];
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

const BONSAI_BASE = [-10.8, -15.4];

// Builds the Ronin cleanly centered around local (0, 0, 0) with +Z forward walking direction
function buildRonin() {
  const m = new MeshBuilder();

  // Centered fluted woven-bamboo Kasa hat (symmetric, zero sideways roll tilt, apex finial knob)
  m.lathe(0, 1.65, 0.0, [
    [0.001,  0.265, 0],
    [0.022,  0.255, 0],
    [0.032,  0.232, 0],
    [0.022,  0.218, 0],
    [0.120,  0.148, 0],
    [0.275,  0.045, 0],
    [0.425, -0.052, 0],
    [0.495, -0.095, 0],
    [0.505, -0.102, 0],
    [0.482, -0.106, 0],
    [0.415, -0.088, 0],
    [0.180, -0.012, 0],
    [0.001,  0.036, 0],
  ], 56, 1, 0.13, 0.0, 1.0, 1.04, 0.022, 28);

  // Head & wrapped neck collar tucked directly beneath the inner hat cavity
  m.lathe(0, 0, 0.0, [
    [0.001, 1.67, 0],
    [0.078, 1.60, 0],
    [0.082, 1.54, 0],
    [0.068, 1.47, 0],
    [0.115, 1.41, 0],
    [0.155, 1.34, 0],
    [0.001, 1.30, 0],
  ], 28, 1);

  // Striding hakama trousers (mat = 4, mask = -1 left (+X) / +1 right (-X))
  m.limb( 0.095, 0.90, 0.0,  0.105, 0.02, 0.02, 0.125, 0.058, 14, 4, -1.0);
  m.limb(-0.095, 0.90, 0.0, -0.105, 0.02, 0.02, 0.125, 0.058, 14, 4,  1.0);

  // Balanced Kimono torso (wider X shoulders, tailored Z depth), cinched obi & pleated hakama skirt
  m.lathe(0, 0, 0, [
    [0.095, 1.47, 0.00],
    [0.175, 1.42, 0.02],
    [0.215, 1.32, 0.06],
    [0.205, 1.18, 0.12],
    [0.155, 1.00, 0.20],
    [0.205, 0.84, 0.38],
    [0.260, 0.64, 0.60],
    [0.305, 0.44, 0.82],
    [0.335, 0.26, 1.00],
    [0.001, 0.23, 0.60],
  ], 40, 2, 0.04, 0.0, 1.12, 0.76);

  // Flowing left & right Kimono sleeves (mat = 6, mask = -1 left / +1 right for subtle walk swing)
  m.limb( 0.205, 1.34, 0.01,  0.265, 0.92, -0.05, 0.072, 0.110, 12, 6, -1.0);
  m.limb(-0.205, 1.34, 0.01, -0.265, 0.92, -0.05, 0.072, 0.110, 12, 6,  1.0);

  // Long curved Katana + shorter Wakizashi (balanced authentic Daisho proportions)
  const katana = [
    [-0.155, 1.48, -0.64, 0.004],
    [-0.168, 1.35, -0.44, 0.011],
    [-0.180, 1.21, -0.22, 0.014],
    [-0.192, 1.07,  0.00, 0.015],
    [-0.200, 0.94,  0.20, 0.016],
    [-0.206, 0.83,  0.36, 0.017],
    [-0.212, 0.74,  0.48, 0.016],
    [-0.216, 0.67,  0.57, 0.010],
  ];
  for (let i = 0; i < katana.length - 1; i++) {
    const a = katana[i], b = katana[i + 1];
    m.limb(a[0], a[1], a[2], b[0], b[1], b[2], a[3], b[3], 10, 1, 0);
  }
  m.limb(-0.204, 0.855, 0.33, -0.208, 0.818, 0.39, 0.048, 0.048, 16, 1, 0);

  const waki = [
    [ 0.172, 1.04,  0.28, 0.012],
    [ 0.190, 0.97,  0.10, 0.013],
    [ 0.198, 0.89, -0.14, 0.013],
    [ 0.192, 0.81, -0.38, 0.010],
    [ 0.184, 0.76, -0.54, 0.004],
  ];
  for (let i = 0; i < waki.length - 1; i++) {
    const a = waki[i], b = waki[i + 1];
    m.limb(a[0], a[1], a[2], b[0], b[1], b[2], a[3], b[3], 8, 1, 0);
  }
  m.limb(0.180, 1.01, 0.20, 0.184, 0.99, 0.23, 0.036, 0.036, 12, 1, 0);

  return m.build();
}

function getBonsaiPads() {
  const [tx, tz] = BONSAI_BASE;
  const ty = terrainY(tx, tz) - 0.32;
  return {
    tx, ty, tz,
    // Stratified asymmetric Japanese Moyogi / Niwaki horizontal cloud tiers [cx, cy, cz, rx, ry, rz, swayMask]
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

  // Catmull-Rom smoothed continuous bark spline tubes (zero segment seams)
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

  // Flared Nebari roots anchoring trunk to terrain
  for (let i = 0; i < 4; i++) {
    const a = i * (TAU / 4) + 0.45;
    drawBranch([
      [tx + 0.15, ty + 0.45, tz, 0.24],
      [tx + cos(a) * 0.65, ty + 0.12, tz + sin(a) * 0.55, 0.11],
      [tx + cos(a) * 1.25, ty - 0.18, tz + sin(a) * 0.95, 0.02],
    ], 8, 0.0, 0.02);
  }

  // Serpentine Moyogi S-curved main trunk rising cleanly through apex tier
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

  // Horizontal sinuous boughs + fine sub-twigs supporting each staggered Niwaki cloud pad
  const boughs = [
    [[tx - 0.18, ty + 1.65, tz + 0.06, 0.11], [tx + 0.85, ty + 1.98, tz + 0.12, 0.078], [tx + 1.95, ty + 2.08, tz + 0.16, 0.044], [tx + 2.85, ty + 2.16, tz + 0.15, 0.008]],
    [[tx - 0.24, ty + 1.56, tz + 0.08, 0.12], [tx - 1.25, ty + 2.18, tz + 0.14, 0.082], [tx - 2.25, ty + 2.52, tz + 0.12, 0.045], [tx - 3.05, ty + 2.66, tz + 0.10, 0.008]],
    [[tx + 0.68, ty + 2.46, tz - 0.06, 0.085], [tx + 1.38, ty + 2.95, tz - 0.14, 0.050], [tx + 2.05, ty + 3.22, tz - 0.18, 0.008]],
    [[tx - 0.15, ty + 3.25, tz - 0.10, 0.072], [tx - 0.92, ty + 3.55, tz - 0.12, 0.042], [tx - 1.72, ty + 3.72, tz - 0.10, 0.008]],
  ];
  for (let bi = 0; bi < boughs.length; bi++) drawBranch(boughs[bi], 10, 0.28, pads[bi][6]);

  // Tiny twig core buds tucked invisibly inside dense sculpted pine needle clusters
  for (const [cx, cy, cz, rx, ry, rz, swayMask] of pads) {
    m.cloudPad(cx, cy - ry * 0.06, cz, rx * 0.20, ry * 0.26, rz * 0.20, 5, swayMask, 6, 8);
  }

  return m.build();
}

function makeWorld() {
  rseed(303);
  const nCells = CELLS * CELLS;
  const cells = Array.from({ length: nCells }, () => []);
  const cellOf = (x, z) =>
    clamp(floor((x - GX0) / CWX), 0, CELLS - 1) +
    CELLS * clamp(floor((z - GZ0) / CWZ), 0, CELLS - 1);

  const pushBlade = (x, z, h, w, yaw, curve, seed) => {
    const y = terrainY(x, z) - 0.05;
    cells[cellOf(x, z)].push(x, y, z, h, yaw, w, curve, seed);
  };

  // 1. Broad meadow grass carpet (~110k blades on High) with organic tuft clumping & cohesive wind sweep
  const nBroad = round(110000 * GRASS_MUL);
  for (let i = 0; i < nBroad; i++) {
    const x = rr(GX0 + 0.5, GX1 - 0.5);
    const z = rr(GZ0 + 0.5, GZ1 - 0.5);
    const cl = fbm2(x * 0.20 + 3.1, z * 0.20 - 5.4, 2);
    const h = mix(0.45, 1.32, cl) * rr(0.75, 1.25);
    const w = rr(0.0095, 0.0175) * (1 + (1 - GRASS_MUL) * 0.35);
    const swirl = (fbm2(x * 0.14 - 1.2, z * 0.14 + 2.8, 2) - 0.5) * 0.72;
    const yaw = 1.18 + swirl + rr(-0.38, 0.38);
    pushBlade(x, z, h, w, yaw, rr(0.14, 0.38), rnd());
  }

  // 2. Dense foreground & Ronin-surround blades (~95k on High, including tall Susuki plumes)
  const nHero = round(95000 * GRASS_MUL);
  for (let i = 0; i < nHero; i++) {
    const r = pow(rnd(), 1.35) * 26.0;
    const a = rnd() * TAU;
    const x = RONIN_POS[0] + cos(a) * r;
    const z = RONIN_POS[1] + 5.5 + sin(a) * r * 0.85;
    if (x < GX0 || x > GX1 || z < GZ0 || z > GZ1) continue;
    const cl = fbm2(x * 0.26 + 1.4, z * 0.26 - 3.2, 2);
    const isPlume = rnd() > 0.86;
    const h = isPlume ? rr(1.10, 1.55) * mix(0.85, 1.15, cl) : rr(0.54, 1.18) * mix(0.8, 1.15, cl);
    const w = rr(0.008, 0.015) * (1 + (1 - GRASS_MUL) * 0.35);
    const swirl = (fbm2(x * 0.16 - 1.2, z * 0.16 + 2.8, 2) - 0.5) * 0.65;
    const yaw = 1.18 + swirl + rr(-0.34, 0.34);
    const seed = isPlume ? rr(0.87, 0.995) : rr(0.01, 0.84);
    pushBlade(x, z, h, w, yaw, rr(0.16, 0.42), seed);
  }

  // 3. Rich Dense Layered Pine Foliage Clusters forming organic sculptural Moyogi bonsai pads
  rseed(77);
  {
    const { pads } = getBonsaiPads();
    for (const [cx, cy, cz, radX, radY, radZ] of pads) {
      const n = round(3100 * GRASS_MUL);
      for (let i = 0; i < n; i++) {
        // Fill full flattened domed tier volume with overlapping clustered evergreen needle rosettes
        const r = pow(rnd(), 0.56), a = rnd() * TAU;
        const px = cx + cos(a) * radX * r;
        const pz = cz + sin(a) * radZ * r;
        const dome = sqrt(max(0, 1 - r * r));
        const py = cy + (rnd() - 0.35) * 1.95 * radY * (0.35 + 0.65 * dome);
        if (px >= GX0 && px <= GX1 && pz >= GZ0 && pz <= GZ1) {
          cells[cellOf(px, pz)].push(px, py, pz, rr(0.24, 0.48), rr(0, TAU), rr(0.024, 0.048), -rr(0.28, 0.72), -rr(0.02, 0.98));
        }
      }
    }
  }

  let totalFloats = 0;
  for (const c of cells) totalFloats += c.length;
  const grass = new Float32Array(totalFloats);
  const start = new Uint32Array(nCells);
  const count = new Uint32Array(nCells);
  const lo = new Float32Array(nCells).fill(1e9);
  const hi = new Float32Array(nCells).fill(-1e9);

  let off = 0;
  for (let c = 0; c < nCells; c++) {
    const arr = cells[c];
    start[c] = off / 8;
    count[c] = arr.length / 8;
    for (let k = 0; k < arr.length; k += 8) {
      const y = arr[k + 1], h = arr[k + 3];
      if (y < lo[c]) lo[c] = y;
      if (y + h + 0.4 > hi[c]) hi[c] = y + h + 0.4;
    }
    grass.set(arr, off);
    off += arr.length;
  }

  // 4. Flock of 44 silhouette birds circling across the giant crimson sun
  const nBirds = 44;
  const birds = new Float32Array(nBirds * 8);
  for (let i = 0; i < nBirds; i++) {
    const o = i * 8;
    birds[o] = rr(-14, 18);       // orbit center x
    birds[o + 1] = rr(14, 38);    // orbit center y
    birds[o + 2] = rr(-165, -95); // orbit center z
    birds[o + 3] = rr(8, 28);     // orbit radius
    birds[o + 4] = rr(0, TAU);    // phase
    birds[o + 5] = rr(0.08, 0.24) * (rnd() < 0.5 ? 1 : -1); // angular speed
    birds[o + 6] = rr(0.32, 0.72);// wingspan scale
    birds[o + 7] = rr(5.5, 9.5);  // wing flap freq
  }

  // 5. Sparse tiny drifting crimson embers (no big yellow blobs)
  const nEmbers = round(450 * GRASS_MUL);
  const embers = new Float32Array(nEmbers * 8);
  for (let i = 0; i < nEmbers; i++) {
    const x = rr(-45, 45), z = rr(-35, 16);
    const y = terrainY(x, z) + rr(0.25, 4.2);
    const o = i * 8;
    embers[o] = x; embers[o + 1] = y; embers[o + 2] = z; embers[o + 3] = rr(0.008, 0.018);
    embers[o + 4] = rr(0, TAU); embers[o + 5] = rr(0.7, 1.5); embers[o + 6] = rr(0.4, 0.9); embers[o + 7] = 0;
  }

  return { grass, start, count, lo, hi, birds, nBirds, embers, nEmbers };
}
