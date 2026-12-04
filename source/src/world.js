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

// Builds the Ronin in local space (0, 0, 0) with +Z forward walking direction
function buildRonin() {
  const m = new MeshBuilder();

  // Organic woven-bamboo Kasa hat (pivoted near crown so forward tilt stays seated on head)
  m.lathe(0, 1.73, 0.03, [
    [0.001, 0.21, 0],
    [0.045, 0.195, 0],
    [0.14,  0.145, 0],
    [0.27,  0.070, 0],
    [0.41, -0.008, 0],
    [0.49, -0.062, 0],
    [0.515, -0.080, 0],
    [0.495, -0.090, 0],
    [0.43, -0.072, 0],
    [0.21, -0.018, 0],
    [0.08,  0.010, 0],
    [0.001, 0.020, 0],
  ], 48, 1, 0.24, -0.06, 0.96, 1.06);

  // Head, jaw, and wrapped neck scarf blending cleanly into shoulders
  m.lathe(0, 0, 0.02, [
    [0.001, 1.73, 0],
    [0.088, 1.65, 0],
    [0.092, 1.58, 0],
    [0.085, 1.52, 0],
    [0.125, 1.46, 0],
    [0.165, 1.38, 0],
    [0.001, 1.34, 0],
  ], 28, 1);

  // Striding hakama legs (mat = 4, mask = -1 left / +1 right)
  m.limb( 0.095, 0.88, 0.0,  0.105, 0.02, 0.02, 0.11, 0.058, 14, 4, -1.0);
  m.limb(-0.095, 0.88, 0.0, -0.105, 0.02, 0.02, 0.11, 0.058, 14, 4,  1.0);

  // Sloped shoulder mantle, cinched obi waist, and gracefully flowing haori cloak (clothMask 0 -> 1)
  m.lathe(0, 0, 0, [
    [0.095, 1.54, 0.00],
    [0.165, 1.48, 0.03],
    [0.215, 1.38, 0.07],
    [0.215, 1.24, 0.13],
    [0.185, 1.10, 0.22],
    [0.142, 0.98, 0.30],
    [0.172, 0.85, 0.46],
    [0.215, 0.68, 0.66],
    [0.265, 0.50, 0.86],
    [0.305, 0.32, 1.00],
    [0.001, 0.28, 0.60],
  ], 40, 2, 0.07, 0.0, 0.76, 1.06);

  // Curved katana (organic sori arc) across the Z-Y profile plane on camera-facing side (-X)
  const saya = [
    [-0.140, 1.72, -0.92, 0.004],
    [-0.150, 1.52, -0.66, 0.011],
    [-0.160, 1.32, -0.39, 0.014],
    [-0.170, 1.13, -0.12, 0.015],
    [-0.178, 0.95,  0.14, 0.016],
    [-0.185, 0.82,  0.34, 0.017],
    [-0.190, 0.71,  0.49, 0.016],
    [-0.195, 0.60,  0.62, 0.010],
  ];
  for (let i = 0; i < saya.length - 1; i++) {
    const a = saya[i], b = saya[i + 1];
    m.limb(a[0], a[1], a[2], b[0], b[1], b[2], a[3], b[3], 10, 1, 0);
  }
  // Slender tsuba handguard disc between scabbard mouth and wrapped tsuka hilt
  m.limb(-0.185, 0.835, 0.32, -0.185, 0.805, 0.36, 0.050, 0.050, 16, 1, 0);

  return m.build();
}

function buildProps() {
  const m = new MeshBuilder();

  // ---- Gnarled Japanese Black Pine: Catmull-Rom smoothed organic branches tapering to fine twigs
  const drawBranch = (pts, seg0, mask0, mask1) => {
    const dense = [];
    const n = pts.length - 1;
    const sub = 3;
    for (let i = 0; i < n; i++) {
      const p0 = pts[max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[min(n, i + 2)];
      const steps = i === n - 1 ? sub : sub;
      for (let s = 0; s < steps; s++) {
        const t = s / sub, t2 = t * t, t3 = t2 * t;
        const c = [0, 1, 2, 3].map((k) =>
          0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)
        );
        c[3] = max(0.0035, c[3]);
        dense.push(c);
      }
    }
    dense.push(pts[n]);
    const dn = dense.length - 1;
    for (let i = 0; i < dn; i++) {
      const a = dense[i], b = dense[i + 1];
      const seg = max(6, round(seg0 - (i / dn) * 4));
      m.limb(a[0], a[1], a[2], b[0], b[1], b[2], a[3], b[3], seg, 3, mix(mask0, mask1, i / dn));
    }
  };

  {
    const tx = -11.4, tz = -15.4;
    const ty = terrainY(tx, tz) - 0.42;

    // Windswept gnarled main trunk tapering seamlessly into fine upper-crown twig
    drawBranch([
      [tx,        ty,        tz,       0.27],
      [tx - 0.45, ty + 0.95, tz - 0.1, 0.21],
      [tx - 0.25, ty + 1.95, tz + 0.1, 0.16],
      [tx + 0.55, ty + 2.85, tz - 0.1, 0.125],
      [tx + 1.45, ty + 3.45, tz - 0.1, 0.092],
      [tx + 2.35, ty + 3.78, tz,       0.062],
      [tx + 3.10, ty + 3.95, tz + 0.05,0.036],
      [tx + 3.75, ty + 4.04, tz + 0.06,0.016],
      [tx + 4.20, ty + 4.08, tz + 0.05,0.005],
    ], 12, 0.0, 0.88);

    // Primary & secondary gnarled boughs + delicate terminal twigs (zero chopped caps)
    const branches = [
      [[tx - 0.22, ty + 2.00, tz + 0.08, 0.095], [tx - 1.15, ty + 2.42, tz + 0.18, 0.064], [tx - 2.05, ty + 2.66, tz + 0.16, 0.038], [tx - 2.75, ty + 2.78, tz + 0.10, 0.016], [tx - 3.25, ty + 2.82, tz + 0.08, 0.005]],
      [[tx - 1.25, ty + 2.45, tz + 0.16, 0.042], [tx - 1.75, ty + 2.82, tz + 0.26, 0.020], [tx - 2.25, ty + 3.00, tz + 0.24, 0.006]],
      [[tx + 0.55, ty + 2.85, tz - 0.10, 0.088], [tx + 1.65, ty + 2.82, tz + 0.16, 0.055], [tx + 2.65, ty + 2.94, tz + 0.26, 0.030], [tx + 3.45, ty + 3.04, tz + 0.28, 0.013], [tx + 3.95, ty + 3.10, tz + 0.26, 0.004]],
      [[tx + 1.75, ty + 2.84, tz + 0.18, 0.038], [tx + 2.20, ty + 3.22, tz + 0.34, 0.018], [tx + 2.68, ty + 3.38, tz + 0.36, 0.005]],
      [[tx + 0.18, ty + 2.58, tz - 0.06, 0.078], [tx - 0.65, ty + 3.18, tz - 0.18, 0.048], [tx - 1.48, ty + 3.55, tz - 0.20, 0.024], [tx - 2.15, ty + 3.74, tz - 0.18, 0.010], [tx - 2.58, ty + 3.80, tz - 0.16, 0.004]],
      [[tx + 1.50, ty + 3.46, tz - 0.10, 0.052], [tx + 1.22, ty + 3.98, tz - 0.16, 0.026], [tx + 1.48, ty + 4.30, tz - 0.10, 0.011], [tx + 1.85, ty + 4.44, tz - 0.06, 0.004]],
      [[tx + 2.40, ty + 3.78, tz,        0.036], [tx + 2.88, ty + 4.18, tz - 0.12, 0.018], [tx + 3.35, ty + 4.36, tz - 0.14, 0.005]],
    ];
    for (const bg of branches) drawBranch(bg, 9, 0.30, 0.95);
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

  // 3. Layered Bonsai Pine Needle Cloud Pads (dense fine organic rosette needle tufts)
  rseed(77);
  {
    const tx = -11.4, tz = -15.4, ty = terrainY(tx, tz) - 0.42;
    const pads = [
      [tx + 3.45, ty + 4.02, tz + 0.04, 1.45, 0.34, 1300],
      [tx - 2.60, ty + 2.84, tz + 0.12, 1.25, 0.30, 950],
      [tx + 3.30, ty + 3.12, tz + 0.26, 1.25, 0.30, 950],
      [tx - 2.05, ty + 3.74, tz - 0.18, 1.15, 0.28, 900],
      [tx + 1.72, ty + 4.38, tz - 0.08, 1.05, 0.26, 800],
      [tx + 2.75, ty + 4.30, tz - 0.10, 0.95, 0.24, 720],
    ];
    for (const [cx, cy, cz, radX, radY, cnt] of pads) {
      const n = round(cnt * GRASS_MUL);
      for (let i = 0; i < n; i++) {
        const r = pow(rnd(), 0.68) * radX, a = rnd() * TAU;
        const px = cx + cos(a) * r;
        const pz = cz + sin(a) * r * 0.62;
        const dome = sqrt(max(0, 1 - pow(r / radX, 2.0)));
        const py = cy + (rnd() - 0.42) * 2.0 * radY * dome;
        if (px >= GX0 && px <= GX1 && pz >= GZ0 && pz <= GZ1) {
          // Negative curve marks pine needle tuft in W_GRASS
          cells[cellOf(px, pz)].push(px, py, pz, rr(0.22, 0.52), rr(0, TAU), rr(0.011, 0.022), -rr(0.18, 0.55), -rr(0.02, 0.98));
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
