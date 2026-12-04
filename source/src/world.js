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

// Builds the Ronin in local space (0, 0, 0) so the GPU animates his walk smoothly
function buildRonin() {
  const m = new MeshBuilder();

  // Conical Kasa straw hat (crisp sharp silhouette angled into wind)
  m.lathe(0, 0, 0, [
    [0.001, 1.94, 0],
    [0.05, 1.92, 0],
    [0.24, 1.80, 0],
    [0.48, 1.66, 0],
    [0.50, 1.64, 0],
    [0.46, 1.635, 0],
    [0.14, 1.73, 0],
    [0.001, 1.74, 0],
  ], 48, 1, -0.22, 0.14, 1.0, 1.0);

  // Head & neck collar tucked under hat
  m.lathe(0, 0, 0, [
    [0.001, 1.74, 0],
    [0.095, 1.64, 0],
    [0.080, 1.54, 0],
    [0.130, 1.48, 0],
    [0.001, 1.46, 0],
  ], 24, 1);

  // Striding hakama legs (mat = 4, mask = -1 left / +1 right)
  m.limb(-0.11, 0.86, 0.0, -0.13, 0.02, 0.0, 0.115, 0.085, 12, 4, -1.0);
  m.limb( 0.11, 0.86, 0.0,  0.13, 0.02, 0.0, 0.115, 0.085, 12, 4,  1.0);

  // Lean flowing Haori cloak (clothMask 0 -> 1 from shoulder to waist/hem)
  m.lathe(0, 0, 0, [
    [0.09, 1.50, 0.0],
    [0.21, 1.44, 0.05],
    [0.24, 1.28, 0.16],
    [0.25, 1.04, 0.36],
    [0.28, 0.78, 0.64],
    [0.32, 0.54, 0.86],
    [0.35, 0.34, 1.00],
    [0.001, 0.30, 0.6],
  ], 36, 2, 0.04, 0.04, 1.05, 0.72);

  // Long katana scabbard & hilt slicing cleanly across both sides (~40 deg)
  m.limb(-0.92, 1.56, 0.05, 0.68, 0.68, -0.10, 0.019, 0.025, 12, 1, 0);
  m.limb(-0.56, 1.36, 0.01, -0.52, 1.34, 0.00, 0.060, 0.060, 16, 1, 0);

  return m.build();
}

function buildProps() {
  const m = new MeshBuilder();

  // ---- Gnarled Japanese Bonsai / Pine Tree (twisted S-trunk + horizontal layered boughs)
  {
    const tx = -9.6, tz = -15.5;
    const ty = terrainY(tx, tz) - 0.35;
    const trunkPts = [
      [tx, ty, tz, 0.28],
      [tx - 0.5, ty + 1.1, tz - 0.1, 0.23],
      [tx - 0.2, ty + 2.2, tz + 0.1, 0.19],
      [tx + 0.7, ty + 3.1, tz - 0.2, 0.15],
      [tx + 1.8, ty + 3.6, tz - 0.1, 0.11],
      [tx + 3.1, ty + 3.85, tz, 0.06],
    ];
    for (let i = 0; i < trunkPts.length - 1; i++) {
      const a = trunkPts[i], b = trunkPts[i + 1];
      m.limb(a[0], a[1], a[2], b[0], b[1], b[2], a[3], b[3], 12, 3, i / 5);
    }
    const boughs = [
      [[tx - 0.2, ty + 2.2, tz + 0.1, 0.11], [tx - 1.5, ty + 2.6, tz + 0.2, 0.07], [tx - 2.6, ty + 2.75, tz + 0.1, 0.03]],
      [[tx + 0.7, ty + 3.1, tz - 0.2, 0.10], [tx + 2.1, ty + 2.95, tz + 0.2, 0.06], [tx + 3.4, ty + 3.05, tz + 0.3, 0.025]],
      [[tx + 0.2, ty + 2.8, tz - 0.1, 0.09], [tx - 0.9, ty + 3.45, tz - 0.2, 0.055], [tx - 2.1, ty + 3.65, tz - 0.2, 0.022]],
    ];
    for (const bg of boughs) {
      for (let i = 0; i < bg.length - 1; i++) {
        m.limb(bg[i][0], bg[i][1], bg[i][2], bg[i + 1][0], bg[i + 1][1], bg[i + 1][2], bg[i][3], bg[i + 1][3], 8, 3, 0.4 + i * 0.3);
      }
    }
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

  // 3. Horizontal Bonsai Pine Foliage Pads (dense dark silhouette needle sprays)
  rseed(77);
  {
    const tx = -9.6, tz = -15.5, ty = terrainY(tx, tz) - 0.35;
    const pads = [
      [tx + 2.8, ty + 3.9, tz, 1.7, 0.45, 750],
      [tx - 2.3, ty + 2.8, tz + 0.1, 1.35, 0.38, 550],
      [tx + 3.1, ty + 3.1, tz + 0.3, 1.45, 0.40, 600],
      [tx - 1.9, ty + 3.7, tz - 0.2, 1.30, 0.36, 520],
    ];
    for (const [cx, cy, cz, radX, radY, cnt] of pads) {
      const n = round(cnt * GRASS_MUL);
      for (let i = 0; i < n; i++) {
        const r = sqrt(rnd()) * radX, a = rnd() * TAU;
        const px = cx + cos(a) * r;
        const pz = cz + sin(a) * r * 0.65;
        const py = cy + rr(-radY, radY) * (1 - 0.5 * (r / radX));
        if (px >= GX0 && px <= GX1 && pz >= GZ0 && pz <= GZ1) {
          // Negative curve marks horizontal pine needle spray in W_GRASS
          cells[cellOf(px, pz)].push(px, py, pz, rr(0.45, 0.95), rr(0, TAU), rr(0.008, 0.015), -rr(0.2, 0.6), 0.01);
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
