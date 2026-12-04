// ============================================================================
// procedural world: terrain, farmhouse, pickup truck, astronaut, grass & sparks
// ============================================================================
const CELLS = 16;
const WORLD_R = 136;
const CELL_W = (WORLD_R * 2) / CELLS;

const HOUSE_POS = [-9, 42];
const TRUCK_POS = [5.5, 46];
const ASTRO_POS = [-1.6, -29];

function buildTerrainMesh() {
  const N = 136;
  const span = 220;
  const step = (span * 2) / N;
  const nv = (N + 1) * (N + 1);
  const vb = new Float32Array(nv * 8);
  const ib = new Uint32Array(N * N * 6);

  let vi = 0;
  for (let iz = 0; iz <= N; iz++) {
    const z = -span + iz * step;
    for (let ix = 0; ix <= N; ix++) {
      const x = -span + ix * step;
      const y = terrainY(x, z);
      const n = terrainN(x, z);
      vb[vi++] = x; vb[vi++] = y; vb[vi++] = z;
      vb[vi++] = n[0]; vb[vi++] = n[1]; vb[vi++] = n[2];
      vb[vi++] = 0; vb[vi++] = 1;
    }
  }
  let ii = 0;
  const row = N + 1;
  for (let iz = 0; iz < N; iz++) {
    for (let ix = 0; ix < N; ix++) {
      const a = iz * row + ix;
      ib[ii++] = a; ib[ii++] = a + row; ib[ii++] = a + row + 1;
      ib[ii++] = a; ib[ii++] = a + row + 1; ib[ii++] = a + 1;
    }
  }
  return { vb, ib, ni: ib.length };
}

// Builds farmhouse, pickup truck, and astronaut into one merged static solid mesh
function buildSetPieces() {
  const m = new MeshBuilder();

  // Helper to place parts in local space of an oriented anchor (ax, ay, az, yaw)
  const makeLocal = (ax, ay, az, yaw) => {
    const cY = cos(yaw), sY = sin(yaw);
    const pt = (lx, ly, lz) => [ax + lx * cY + lz * sY, ay + ly, az - lx * sY + lz * cY];
    return {
      box: (lx, ly, lz, sx, sy, sz, mat, extra = 1, rx = 0, ry = 0, rz = 0) => {
        const p = pt(lx, ly, lz);
        m.box(p[0], p[1], p[2], sx, sy, sz, mat, extra, rx, ry + yaw, rz);
      },
      prism: (lx, ly, lz, w, h, d, mat, extra = 1, ry = 0) => {
        const p = pt(lx, ly, lz);
        m.prism(p[0], p[1], p[2], w, h, d, mat, extra, ry + yaw);
      },
      ellipsoid: (lx, ly, lz, rx, ry, rz, su, sv, mat, extra = 1, rotX = 0, rotY = 0) => {
        const p = pt(lx, ly, lz);
        m.ellipsoid(p[0], p[1], p[2], rx, ry, rz, su, sv, mat, extra, rotX, rotY + yaw);
      },
      limb: (x0, y0, z0, x1, y1, z1, r0, r1, seg, mat, extra = 1) => {
        const a = pt(x0, y0, z0), b = pt(x1, y1, z1);
        m.limb(a[0], a[1], a[2], b[0], b[1], b[2], r0, r1, seg, mat, extra);
      },
    };
  };

  // ---- 1. Farmhouse (Image 1 silhouette: 2-story gable + porch + glowing windows)
  {
    const hy = terrainY(HOUSE_POS[0], HOUSE_POS[1]) - 0.15;
    const h = makeLocal(HOUSE_POS[0], hy, HOUSE_POS[1], 0.34);
    // Main two-story timber volume & foundation
    h.box(0, 2.5, 0, 7.2, 5.0, 6.0, 1, 0.92);
    h.prism(0, 5.0, 0, 7.9, 2.9, 6.6, 1, 0.88);
    // Side wing
    h.box(-4.8, 1.75, 0.4, 3.2, 3.5, 4.6, 1, 0.9);
    h.prism(-4.8, 3.5, 0.4, 3.7, 1.7, 5.1, 1, 0.88);
    // Chimney
    h.box(1.9, 6.8, -1.2, 0.8, 2.8, 0.8, 1, 0.85);
    // Dormer on front roof slope
    h.box(1.1, 5.5, 1.6, 1.9, 1.6, 2.0, 1, 0.92);
    h.prism(1.1, 6.3, 1.6, 2.2, 0.9, 2.3, 1, 0.88);
    // Front wrap porch floor, overhang roof & posts
    h.box(0, 0.25, 3.9, 7.6, 0.45, 2.2, 1, 0.82);
    h.box(0, 2.65, 3.9, 7.8, 0.22, 2.4, 1, 0.85, 0.16, 0, 0);
    for (const px of [-3.4, -1.2, 1.2, 3.4]) {
      h.box(px, 1.45, 4.85, 0.16, 2.4, 0.16, 1, 0.85);
    }
    // Glowing warm windows (front, sides, upper gable, dormer)
    h.box(-2.0, 1.65, 3.03, 1.05, 1.25, 0.12, 2, 1.05);
    h.box( 0.0, 1.45, 3.03, 0.95, 1.85, 0.12, 2, 1.15); // porch door glass
    h.box( 2.0, 1.65, 3.03, 1.05, 1.25, 0.12, 2, 1.0);
    h.box(-1.6, 3.85, 3.03, 0.95, 1.15, 0.12, 2, 0.95);
    h.box( 1.1, 5.55, 2.63, 0.95, 0.90, 0.12, 2, 1.05); // dormer window
    // Side & back windows so it glows from every angle
    h.box( 3.63, 1.65, -0.8, 0.12, 1.25, 1.05, 2, 0.95);
    h.box( 3.63, 1.65,  1.2, 0.12, 1.25, 1.05, 2, 0.9);
    h.box( 3.63, 3.85,  0.0, 0.12, 1.15, 1.00, 2, 0.9);
    h.box(-6.43, 1.70,  0.4, 0.12, 1.15, 1.05, 2, 0.95);
    h.box( 0.0,  1.65, -3.03, 1.15, 1.25, 0.12, 2, 0.95);
    h.box(-1.6,  3.85, -3.03, 0.95, 1.15, 0.12, 2, 0.9);
  }

  // ---- 2. Pickup Truck (Image 1 silhouette on the prairie track)
  {
    const ty = terrainY(TRUCK_POS[0], TRUCK_POS[1]) + 0.04;
    const t = makeLocal(TRUCK_POS[0], ty, TRUCK_POS[1], 1.54);
    // Lower chassis & fenders
    t.box(0, 0.62, 0.25, 1.92, 0.36, 4.95, 3, 0.96);
    // Hood (sloped slightly forward) & front grille
    t.box(0, 0.94, -1.40, 1.88, 0.36, 1.58, 3, 0.98, -0.05, 0, 0);
    // Truck bed walls (hollow bed silhouette)
    t.box(-0.84, 0.98, 1.55, 0.16, 0.46, 2.25, 3, 0.95);
    t.box( 0.84, 0.98, 1.55, 0.16, 0.46, 2.25, 3, 0.95);
    t.box(0, 0.98, 2.60, 1.84, 0.46, 0.16, 3, 0.95);
    // Cab base, sloped windshield & cab roof
    t.box(0, 1.24, -0.08, 1.80, 0.42, 1.48, 3, 1.0);
    t.box(0, 1.54, -0.08, 1.66, 0.52, 1.05, 3, 1.0);
    t.box(0, 1.48, -0.55, 1.66, 0.55, 0.24, 4, 1.0, -0.42, 0, 0); // slanted windshield
    t.box(0, 1.50,  0.02, 1.69, 0.44, 0.85, 4, 1.0); // side windows
    // Bumpers & taillights
    t.box(0, 0.44, -2.26, 1.98, 0.16, 0.18, 3, 0.9);
    t.box(0, 0.44,  2.76, 1.98, 0.16, 0.18, 3, 0.9);
    t.box(-0.78, 0.90, 2.70, 0.16, 0.14, 0.06, 7, 0.8);
    t.box( 0.78, 0.90, 2.70, 0.16, 0.14, 0.06, 7, 0.8);
    // 4 chunky tires
    for (const wz of [-1.42, 1.52]) {
      for (const wx of [-0.90, 0.90]) {
        t.limb(wx - 0.14, 0.44, wz, wx + 0.14, 0.44, wz, 0.44, 0.44, 16, 4, 0.9);
      }
    }
  }

  // ---- 3. Lone Astronaut in the Violet Meadow (Image 2 hero silhouette)
  {
    const ay = terrainY(ASTRO_POS[0], ASTRO_POS[1]) - 0.05;
    const a = makeLocal(ASTRO_POS[0], ay, ASTRO_POS[1], 0.34);
    // Legs planted in the deep flowers
    a.limb(-0.14, 0.0, 0.0, -0.13, 0.84, 0.02, 0.12, 0.135, 12, 5, 0.9);
    a.limb( 0.14, 0.0, 0.0,  0.13, 0.84, 0.02, 0.12, 0.135, 12, 5, 0.9);
    // Torso & shoulder caps
    a.ellipsoid(0, 1.12, 0.02, 0.24, 0.34, 0.17, 16, 12, 5, 1.0);
    a.ellipsoid(-0.23, 1.33, 0.01, 0.10, 0.10, 0.10, 12, 10, 5, 1.0);
    a.ellipsoid( 0.23, 1.33, 0.01, 0.10, 0.10, 0.10, 12, 10, 5, 1.0);
    // Life-support backpack (PLSS)
    a.box(0, 1.16, 0.20, 0.34, 0.44, 0.19, 5, 0.95);
    // Pulsing red status beacon on upper-left backpack
    a.ellipsoid(-0.11, 1.31, 0.305, 0.020, 0.020, 0.016, 10, 8, 7, 1.0);
    // Neck collar ring
    a.limb(0, 1.41, 0.0, 0, 1.47, -0.01, 0.14, 0.135, 16, 5, 0.95);
    // Helmet shell & dark gold-tinted visor turned gently toward the black hole
    a.ellipsoid(0, 1.60, -0.02, 0.175, 0.185, 0.185, 20, 16, 5, 1.0, -0.10, -0.18);
    a.ellipsoid(0.02, 1.61, -0.075, 0.145, 0.135, 0.145, 18, 14, 6, 1.0, -0.12, -0.18);
    // Arms hanging naturally into the blossoms
    a.limb(-0.24, 1.33, 0.01, -0.32, 1.02, -0.04, 0.088, 0.076, 10, 5, 0.96);
    a.limb(-0.32, 1.02, -0.04, -0.29, 0.76, -0.12, 0.076, 0.062, 10, 5, 0.94);
    a.limb( 0.24, 1.33, 0.01,  0.31, 1.03, -0.03, 0.088, 0.076, 10, 5, 0.96);
    a.limb( 0.31, 1.03, -0.03,  0.27, 0.77, -0.11, 0.076, 0.062, 10, 5, 0.94);
  }

  return m.build();
}

// ---------------------------------------------------------------- Instanced Grass, Wheat & Violet Flowers
function makeField() {
  rseed(101);
  const nCells = CELLS * CELLS;
  const cells = Array.from({ length: nCells }, () => []);
  const cellOf = (x, z) =>
    clamp(floor((x + WORLD_R) / CELL_W), 0, CELLS - 1) +
    CELLS * clamp(floor((z + WORLD_R) / CELL_W), 0, CELLS - 1);

  const pushBlade = (x, z, h, w, yaw, mZone, seed) => {
    const y = terrainY(x, z) - 0.04;
    cells[cellOf(x, z)].push(x, y, z, h, yaw, w, mZone, seed);
  };

  // Clearings inside farmhouse footprint and directly under truck wheels
  const inHouseOrTruck = (x, z) => {
    const dx = x - HOUSE_POS[0], dz = z - HOUSE_POS[1];
    const cY = cos(-0.34), sY = sin(-0.34);
    const lx = dx * cY + dz * sY, lz = -dx * sY + dz * cY;
    if (abs(lx) < 4.3 && abs(lz - 0.8) < 4.5) return true;
    if (lx < -3.0 && lx > -6.8 && abs(lz - 0.4) < 2.8) return true;
    if (hypot(x - TRUCK_POS[0], z - TRUCK_POS[1]) < 2.1) return true;
    return false;
  };

  // 1. Broad world carpet (~130k blades on High, scaled by GRASS_MUL)
  const totalBroad = round(130000 * GRASS_MUL);
  for (let i = 0; i < totalBroad; i++) {
    const r = pow(rnd(), 0.72) * (WORLD_R - 2);
    const a = rnd() * TAU;
    const x = cos(a) * r;
    const z = sin(a) * r;
    if (inHouseOrTruck(x, z)) continue;

    const mZone = meadowMask(x, z);
    const cl = fbm2(x * 0.18 + 9.2, z * 0.18 - 4.7, 2);
    const h = mix(0.60, 1.15, cl) * mix(0.95, 1.08, mZone) * rr(0.78, 1.22);
    const w = mix(0.015, 0.028, rnd()) * (1.0 + (1.0 - GRASS_MUL) * 0.45);
    pushBlade(x, z, h, w, rr(0, TAU), mZone, rnd());
  }

  // 2. Smooth Gaussian-tapered hero foreground density around Violet Meadow & Prairie (zero sharp edge!)
  const heroZones = [
    [ASTRO_POS[0] + 0.8, ASTRO_POS[1] + 2.0, 34, 56000, 1.12], // Image 2 violet meadow & bokeh foreground
    [1.5, 58, 38, 44000, 1.0],                                 // Image 1 farmhouse & truck wheat foreground
  ];
  for (const [cx, cz, rad, count, hBoost] of heroZones) {
    const n = round(count * GRASS_MUL);
    for (let i = 0; i < n; i++) {
      // Exponential radial distribution: dense at center, seamlessly tapering to zero by rad
      const r = pow(rnd(), 1.45) * rad;
      const a = rnd() * TAU;
      const x = cx + cos(a) * r;
      const z = cz + sin(a) * r;
      if (abs(x) >= WORLD_R || abs(z) >= WORLD_R || inHouseOrTruck(x, z)) continue;
      if (hypot(x - ASTRO_POS[0], z - ASTRO_POS[1]) < 0.26) continue;
      const mZone = meadowMask(x, z);
      const h = mix(0.66, 1.08, rnd()) * mix(0.92, 1.06, mZone) * hBoost;
      const w = rr(0.013, 0.023) * (1.0 + (1.0 - GRASS_MUL) * 0.35);
      pushBlade(x, z, h, w, rr(0, TAU), mZone, rnd());
    }
  }

  // Pack contiguous instance buffer + cell ranges & vertical bounds for frustum culling
  let totalFloats = 0;
  for (const c of cells) totalFloats += c.length;
  const data = new Float32Array(totalFloats);
  const start = new Uint32Array(nCells);
  const count = new Uint32Array(nCells);
  const lo = new Float32Array(nCells).fill(1e9);
  const hi = new Float32Array(nCells).fill(-1e9);

  let off = 0;
  for (let c = 0; c < nCells; c++) {
    const arr = cells[c];
    const nInst = arr.length / 8;
    start[c] = off / 8;
    count[c] = nInst;
    for (let k = 0; k < arr.length; k += 8) {
      const y = arr[k + 1], h = arr[k + 3];
      if (y < lo[c]) lo[c] = y;
      if (y + h + 0.3 > hi[c]) hi[c] = y + h + 0.3;
    }
    data.set(arr, off);
    off += arr.length;
  }

  // 3. Drifting golden dust motes / bokeh sparks
  const nSparks = round(3800 * GRASS_MUL);
  const sparks = new Float32Array(nSparks * 8);
  for (let i = 0; i < nSparks; i++) {
    const nearAstro = i < nSparks * 0.45;
    const x = nearAstro ? ASTRO_POS[0] + rr(-24, 24) : rr(-95, 95);
    const z = nearAstro ? ASTRO_POS[1] + rr(-20, 20) : rr(-75, 75);
    const y = terrainY(x, z) + rr(0.25, nearAstro ? 2.4 : 4.2);
    const sz = nearAstro ? rr(0.022, 0.055) : rr(0.03, 0.075);
    const o = i * 8;
    sparks[o] = x; sparks[o + 1] = y; sparks[o + 2] = z; sparks[o + 3] = sz;
    sparks[o + 4] = rr(0, TAU);
    sparks[o + 5] = rr(0.35, 1.1);
    sparks[o + 6] = rr(0.45, 1.35);
    sparks[o + 7] = meadowMask(x, z);
  }

  return { data, start, count, lo, hi, sparks, nSparks };
}
