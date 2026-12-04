// ============================================================================
// procedural world: terrain & mountain, Ronin, pine tree, grass, birds, embers
// ============================================================================
const CELLS = 16;
const GX0 = -72, GX1 = 72, GZ0 = -48, GZ1 = 38;
const CWX = (GX1 - GX0) / CELLS, CWZ = (GZ1 - GZ0) / CELLS;
const RONIN_POS = [-2.2, -11.5];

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

function buildProps() {
  const m = new MeshBuilder();

  // ---- 1. Ronin / Samurai Silhouette (Kasa hat, flowing haori cloak, katana)
  {
    const rx = RONIN_POS[0], rz = RONIN_POS[1];
    const ry = terrainY(rx, rz) - 0.08;
    const yaw = -0.10; // facing toward the crimson sun
    const cY = cos(yaw), sY = sin(yaw);
    const pt = (lx, ly, lz) => [rx + lx * cY + lz * sY, ry + ly, rz - lx * sY + lz * cY];

    // Conical Kasa straw hat (smooth 48-seg lathe with slight forward tilt)
    const hp = pt(0, 0, 0);
    m.lathe(hp[0], hp[1], hp[2], [
      [0.001, 1.92, 0],
      [0.05, 1.90, 0],
      [0.24, 1.79, 0],
      [0.49, 1.66, 0],
      [0.51, 1.64, 0],
      [0.47, 1.635, 0],
      [0.16, 1.72, 0],
      [0.001, 1.73, 0],
    ], 48, 1, -0.15, 0.04, 1.0, 1.0);

    // Head & neck collar
    m.lathe(hp[0], hp[1], hp[2], [
      [0.001, 1.75, 0],
      [0.105, 1.65, 0],
      [0.085, 1.54, 0],
      [0.145, 1.48, 0],
      [0.001, 1.46, 0],
    ], 24, 1);

    // Flowing Haori cloak & hakama silhouette (sleeker, tall samurai proportions)
    m.lathe(hp[0], hp[1], hp[2], [
      [0.10, 1.50, 0.0],
      [0.24, 1.44, 0.05],
      [0.28, 1.28, 0.16],
      [0.29, 1.05, 0.35],
      [0.32, 0.78, 0.62],
      [0.36, 0.52, 0.85],
      [0.40, 0.22, 1.00],
      [0.001, 0.18, 0.6],
    ], 36, 2, 0, 0, 1.12, 0.74);

    // Trailing wind-swept shoulder cape fold on right side
    const cp = pt(0.18, 0, 0.06);
    m.lathe(cp[0], cp[1], cp[2], [
      [0.05, 1.44, 0.08],
      [0.11, 1.22, 0.35],
      [0.16, 0.94, 0.72],
      [0.19, 0.62, 1.0],
      [0.01, 0.55, 0.9],
    ], 20, 2, 0.06, -0.20, 1.0, 0.50);

    // Katana scabbard (Saya) & hilt (Tsuka) protruding cleanly on both sides
    const k0 = pt(-0.88, 0.72, 0.12);
    const k1 = pt( 0.72, 1.56, -0.14);
    m.limb(k0[0], k0[1], k0[2], k1[0], k1[1], k1[2], 0.018, 0.025, 12, 1, 0);
    const tg0 = pt(0.42, 1.37, -0.09), tg1 = pt(0.46, 1.40, -0.10);
    m.limb(tg0[0], tg0[1], tg0[2], tg1[0], tg1[1], tg1[2], 0.062, 0.062, 16, 1, 0);
  }

  // ---- 2. Gnarled Pine Tree framing the upper-left ridge (matching reference)
  {
    rseed(77);
    const tx = -12.5, tz = -21.0;
    const ty = terrainY(tx, tz) - 0.3;
    const branch = (ax, ay, az, dx, dy, dz, len, r, depth) => {
      const bx = ax + dx * len, by = ay + dy * len, bz = az + dz * len;
      const mask = clamp((3 - depth) * 0.33, 0, 1);
      m.limb(ax, ay, az, bx, by, bz, r, r * 0.66, max(6, depth * 3), 3, mask);
      if (depth <= 0) return;
      const nSub = depth === 3 ? 3 : 2;
      for (let i = 0; i < nSub; i++) {
        const sp = 0.45 + (3 - depth) * 0.15;
        let nx = dx + rr(-sp, sp) + 0.16; // windswept rightward lean
        let ny = dy + rr(-0.25, 0.35);
        let nz = dz + rr(-sp, sp);
        const l = hypot(nx, ny, nz) || 1;
        branch(bx, by, bz, nx / l, ny / l, nz / l, len * rr(0.62, 0.78), r * 0.64, depth - 1);
      }
    };
    branch(tx, ty, tz, 0.18, 0.96, -0.08, 3.6, 0.36, 3);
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

  // 1. Broad meadow grass carpet (~110k blades on High)
  const nBroad = round(110000 * GRASS_MUL);
  for (let i = 0; i < nBroad; i++) {
    const x = rr(GX0 + 0.5, GX1 - 0.5);
    const z = rr(GZ0 + 0.5, GZ1 - 0.5);
    const cl = fbm2(x * 0.22 + 3.1, z * 0.22 - 5.4, 2);
    const h = mix(0.55, 1.28, cl) * rr(0.75, 1.22);
    const w = rr(0.010, 0.019) * (1 + (1 - GRASS_MUL) * 0.4);
    pushBlade(x, z, h, w, rr(-0.8, 0.8), rr(0.16, 0.42), rnd());
  }

  // 2. Dense foreground & Ronin-surround blades (~95k on High)
  const nHero = round(95000 * GRASS_MUL);
  for (let i = 0; i < nHero; i++) {
    const r = pow(rnd(), 1.35) * 26.0;
    const a = rnd() * TAU;
    const x = RONIN_POS[0] + cos(a) * r;
    const z = RONIN_POS[1] + 5.5 + sin(a) * r * 0.85;
    if (x < GX0 || x > GX1 || z < GZ0 || z > GZ1) continue;
    const h = rr(0.62, 1.25);
    const w = rr(0.0085, 0.016) * (1 + (1 - GRASS_MUL) * 0.35);
    pushBlade(x, z, h, w, rr(-0.9, 0.9), rr(0.18, 0.46), rnd());
  }

  // 3. Pine needle tufts clinging to the left gnarled tree branches
  rseed(77);
  const addNeedles = (ax, ay, az, dx, dy, dz, len, depth) => {
    const bx = ax + dx * len, by = ay + dy * len, bz = az + dz * len;
    if (depth <= 1) {
      const nNeedles = round(240 * GRASS_MUL);
      for (let i = 0; i < nNeedles; i++) {
        const px = mix(ax, bx, rnd()) + rr(-1.1, 1.1);
        const py = mix(ay, by, rnd()) + rr(-0.6, 0.7);
        const pz = mix(az, bz, rnd()) + rr(-1.1, 1.1);
        if (px >= GX0 && px <= GX1 && pz >= GZ0 && pz <= GZ1) {
          cells[cellOf(px, pz)].push(px, py, pz, rr(0.32, 0.68), rr(0, TAU), rr(0.006, 0.010), rr(0.3, 0.7), 0.01);
        }
      }
    }
    if (depth <= 0) return;
    const nSub = depth === 3 ? 3 : 2;
    for (let i = 0; i < nSub; i++) {
      const sp = 0.45 + (3 - depth) * 0.15;
      let nx = dx + rr(-sp, sp) + 0.16, ny = dy + rr(-0.25, 0.35), nz = dz + rr(-sp, sp);
      const l = hypot(nx, ny, nz) || 1;
      addNeedles(bx, by, bz, nx / l, ny / l, nz / l, len * rr(0.62, 0.78), depth - 1);
    }
  };
  addNeedles(-12.5, terrainY(-12.5, -21.0) - 0.3, -21.0, 0.18, 0.96, -0.08, 3.6, 3);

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

  // 5. Drifting crimson embers
  const nEmbers = round(1800 * GRASS_MUL);
  const embers = new Float32Array(nEmbers * 8);
  for (let i = 0; i < nEmbers; i++) {
    const x = rr(-45, 45), z = rr(-35, 16);
    const y = terrainY(x, z) + rr(0.25, 4.8);
    const o = i * 8;
    embers[o] = x; embers[o + 1] = y; embers[o + 2] = z; embers[o + 3] = rr(0.016, 0.042);
    embers[o + 4] = rr(0, TAU); embers[o + 5] = rr(0.6, 1.5); embers[o + 6] = rr(0.5, 1.4); embers[o + 7] = 0;
  }

  return { grass, start, count, lo, hi, birds, nBirds, embers, nEmbers };
}
