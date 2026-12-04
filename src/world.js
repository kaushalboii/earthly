// ============================================================================
// full 4-arm spiral galaxy + 8 explorable hero star systems
// ============================================================================
// Galaxy coordinates: 1.0 unit ~ 500 light-years (galaxy radius ~ 115 units)
// System local coordinates: 1.0 unit ~ 2,000 km (planets r ~ 1.2..5.5, orbits 18..75)

const BODY_STAR = 0;
const BODY_TERRAN = 1;
const BODY_GAS = 2;
const BODY_LAVA = 3;
const BODY_ICE = 4;
const BODY_ROCK = 5;
const BODY_BH = 6;
const BODY_PULSAR = 7;

// 8 curated star systems arranged from the Galactic Core outward along the spiral arms.
// Each system has:
//   gal: [x, y, z] in galaxy space
//   approach: camera arrival offset in local system coordinates
//   lookOffset: initial look target offset in local system coordinates
//   bodies: list of celestial objects (stars, black holes, pulsars, planets, moons, rings)
const SYSTEMS = [
  {
    id: 0,
    name: 'Sagittarius Core',
    sub: 'Supermassive Black Hole · S-Star Cluster',
    spectral: 'SMBH · 4.3M M☉',
    gal: [0.0, 0.0, 0.0],
    approach: [14.5, 4.2, 26.0],
    look: [0.0, 0.0, 0.0],
    nebTint: [1.0, 0.68, 0.34],
    nebStrength: 0.45,
    bodies: [
      { type: BODY_BH, pos: [0, 0, 0], radius: 3.4, ringIn: 5.8, ringOut: 22.0, col: [1.0, 0.65, 0.25], seed: 1.1, orbitR: 0, orbitSpd: 0 },
      { type: BODY_STAR, pos: [-22, 2.5, -14], radius: 1.65, col: [0.68, 0.84, 1.0], seed: 2.3, orbitR: 26, orbitSpd: 0.16 },
      { type: BODY_STAR, pos: [19, -3.0, -21], radius: 1.35, col: [1.0, 0.78, 0.48], seed: 4.7, orbitR: 28, orbitSpd: -0.12 },
      { type: BODY_LAVA, pos: [15, 0.4, 13], radius: 1.15, col: [1.0, 0.45, 0.14], seed: 8.2, orbitR: 20, orbitSpd: 0.22 },
    ],
  },
  {
    id: 1,
    name: 'Carina Nursery',
    sub: 'Binary O-Type Giants · Ionized Nebula Pillars',
    spectral: 'O4V + O6V · H-II Region',
    gal: [22.0, 1.1, -18.0],
    approach: [-6.0, 3.8, 34.0],
    look: [1.0, 0.2, 0.0],
    nebTint: [1.0, 0.28, 0.62],
    nebStrength: 1.35,
    bodies: [
      { type: BODY_STAR, pos: [-3.8, 0.4, -2.0], radius: 3.2, col: [0.58, 0.78, 1.0], seed: 11.4, orbitR: 4.2, orbitSpd: 0.25 },
      { type: BODY_STAR, pos: [4.2, -0.3, 1.8], radius: 2.4, col: [0.92, 0.96, 1.0], seed: 13.7, orbitR: 4.5, orbitSpd: 0.25 },
      { type: BODY_GAS, pos: [12.0, -0.6, 14.5], radius: 2.8, col: [0.45, 0.72, 1.0], ringIn: 3.7, ringOut: 6.4, seed: 15.9, orbitR: 18.8, orbitSpd: 0.08 },
      { type: BODY_ROCK, pos: [16.5, 0.3, 16.0], radius: 0.62, col: [0.65, 0.58, 0.62], seed: 19.1, orbitR: 23.0, orbitSpd: 0.14 },
    ],
  },
  {
    id: 2,
    name: 'Aurelia Prime',
    sub: 'Ringed Jovian Giant · Cassini Band System',
    spectral: 'K1V · Gas Giant + Rings',
    gal: [44.0, -0.8, 12.0],
    approach: [14.0, 4.6, 22.0],
    look: [3.0, 0.2, 2.0],
    nebTint: [0.42, 0.68, 1.0],
    nebStrength: 0.45,
    bodies: [
      { type: BODY_STAR, pos: [26.0, 10.0, 22.0], radius: 3.4, col: [1.0, 0.78, 0.46], seed: 21.0, orbitR: 0, orbitSpd: 0 },
      { type: BODY_GAS, pos: [3.0, 0.0, 2.0], radius: 4.6, col: [0.92, 0.74, 0.54], ringIn: 6.1, ringOut: 11.8, seed: 24.6, orbitR: 44, orbitSpd: 0.03 },
      { type: BODY_ICE, pos: [13.5, 1.1, 8.2], radius: 0.95, col: [0.74, 0.85, 0.96], seed: 27.3, orbitR: 12.2, orbitSpd: 0.15, parent: 1 },
      { type: BODY_ROCK, pos: [-7.2, -0.7, 9.5], radius: 0.58, col: [0.62, 0.56, 0.50], seed: 29.8, orbitR: 12.8, orbitSpd: -0.18, parent: 1 },
    ],
  },
  {
    id: 3,
    name: 'Gaia-9 Haven',
    sub: 'Terran Ocean World · Clouds & Rayleigh Sky',
    spectral: 'G2V · Habitable Exoplanet',
    gal: [58.0, 0.5, 38.0],
    approach: [6.5, 2.4, 14.5],
    look: [1.0, 0.0, 0.5],
    nebTint: [0.35, 0.75, 1.0],
    nebStrength: 0.30,
    bodies: [
      { type: BODY_STAR, pos: [28.0, 8.0, 18.0], radius: 3.2, col: [1.0, 0.94, 0.82], seed: 31.2, orbitR: 0, orbitSpd: 0 },
      { type: BODY_TERRAN, pos: [1.0, 0.0, 0.5], radius: 3.6, col: [0.24, 0.52, 0.94], seed: 33.8, orbitR: 51, orbitSpd: 0.025 },
      { type: BODY_ROCK, pos: [9.8, 1.0, 4.4], radius: 0.92, col: [0.68, 0.66, 0.64], seed: 36.1, orbitR: 9.6, orbitSpd: 0.12, parent: 1 },
    ],
  },
  {
    id: 4,
    name: 'Pyros Binary',
    sub: 'Tidally Locked Magma World · Twin Suns',
    spectral: 'M0V + B8V · Volcanic Hell',
    gal: [-34.0, -1.2, 42.0],
    approach: [8.8, 3.0, 15.5],
    look: [1.0, 0.0, 0.0],
    nebTint: [1.0, 0.36, 0.14],
    nebStrength: 0.80,
    bodies: [
      { type: BODY_STAR, pos: [-26.0, 2.2, -22.0], radius: 4.5, col: [1.0, 0.52, 0.22], seed: 41.5, orbitR: 0, orbitSpd: 0 },
      { type: BODY_STAR, pos: [-16.0, -1.5, -28.0], radius: 1.9, col: [0.65, 0.82, 1.0], seed: 43.2, orbitR: 12, orbitSpd: 0.18 },
      { type: BODY_LAVA, pos: [1.2, 0.0, 0.0], radius: 3.3, col: [1.0, 0.35, 0.08], seed: 45.7, orbitR: 34, orbitSpd: 0.04 },
      { type: BODY_ROCK, pos: [-6.5, 0.9, 6.2], radius: 0.72, col: [0.42, 0.34, 0.32], seed: 47.9, orbitR: 9.5, orbitSpd: 0.16, parent: 2 },
    ],
  },
  {
    id: 5,
    name: 'Vela Pulsar',
    sub: 'Millisecond Neutron Star · Synchrotron Jets',
    spectral: 'PSR · Magnetized Remnant',
    gal: [-62.0, 1.6, -16.0],
    approach: [13.0, 4.5, 22.0],
    look: [0.0, 0.5, 0.0],
    nebTint: [0.45, 0.58, 1.0],
    nebStrength: 1.15,
    bodies: [
      { type: BODY_PULSAR, pos: [0.0, 0.0, 0.0], radius: 1.25, col: [0.55, 0.82, 1.0], seed: 51.3, orbitR: 0, orbitSpd: 0 },
      { type: BODY_ROCK, pos: [14.0, -1.2, 6.0], radius: 1.45, col: [0.48, 0.52, 0.62], seed: 54.0, orbitR: 15.2, orbitSpd: 0.14 },
      { type: BODY_ICE, pos: [-11.0, 1.6, 13.5], radius: 1.9, col: [0.62, 0.78, 0.96], ringIn: 2.6, ringOut: 4.1, seed: 57.6, orbitR: 17.5, orbitSpd: -0.09 },
    ],
  },
  {
    id: 6,
    name: 'Borealis Rim',
    sub: 'Cryogenic Ocean Exoplanet · Full Galaxy View',
    spectral: 'K5V · Outer Arm Edge',
    gal: [-26.0, 8.5, -86.0],
    approach: [7.5, 2.6, 14.0],
    look: [0.5, 0.0, 1.0],
    nebTint: [0.35, 0.82, 0.95],
    nebStrength: 0.35,
    bodies: [
      { type: BODY_STAR, pos: [28.0, 5.0, -32.0], radius: 2.8, col: [1.0, 0.64, 0.34], seed: 61.1, orbitR: 0, orbitSpd: 0 },
      { type: BODY_ICE, pos: [0.5, 0.0, 0.8], radius: 3.4, col: [0.72, 0.88, 1.0], ringIn: 4.5, ringOut: 7.5, seed: 63.9, orbitR: 42, orbitSpd: 0.03 },
      { type: BODY_ROCK, pos: [-7.0, 0.8, 5.2], radius: 0.78, col: [0.58, 0.62, 0.70], seed: 66.4, orbitR: 8.6, orbitSpd: 0.17, parent: 1 },
    ],
  },
  {
    id: 7,
    name: 'Galactic Zenith',
    sub: 'Full 4-Arm Spiral Galaxy Overview',
    spectral: '100,000 ly Span · High Inclination',
    gal: [0.0, 52.0, 94.0],
    approach: [0.0, 0.0, 0.0],
    look: [0.0, -52.0, -94.0],
    nebTint: [0.85, 0.75, 1.0],
    nebStrength: 0.25,
    bodies: [],
  },
];

// JS terrain heightfield matching W_EDEN GPU shader for grounded walking on Eden Horizon
function hash2Eden(x, z) {
  const s = sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - floor(s);
}
function vn2Eden(x, z) {
  const ix = floor(x), iz = floor(z);
  let fx = x - ix, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  return mix(
    mix(hash2Eden(ix, iz), hash2Eden(ix + 1, iz), fx),
    mix(hash2Eden(ix, iz + 1), hash2Eden(ix + 1, iz + 1), fx),
    fz
  );
}
function terrainEden(x, z) {
  let sx = x * 0.0048, sz = z * 0.0048;
  let a = 0.5, s = 0, norm = 0;
  for (let i = 0; i < 4; i++) {
    s += a * vn2Eden(sx, sz);
    norm += a;
    const nx = sx * 1.62 + sz * 1.18 + 11.3;
    const nz = -sx * 1.18 + sz * 1.62 + 27.1;
    sx = nx; sz = nz; a *= 0.5;
  }
  const mac = (s / norm) * 44.0;
  const hills = (vn2Eden(x * 0.022 + 3.1, z * 0.022 - 1.7) - 0.5) * 9.0;
  const valley = sstep(60, 420, abs(x)) * 16.0;
  return mac + hills + valley - 18.0;
}

// Generates ~220,000 instanced stars along a realistic 4-arm barred spiral galaxy
// Instance layout: 32 bytes (8 floats): x, y, z, size, r, g, b, seed
function generateGalaxyStars() {
  rseed(4242);
  const N_BULGE = round(55000 * STAR_MUL);
  const N_ARMS = round(140000 * STAR_MUL);
  const N_HALO = round(25000 * STAR_MUL);
  const total = N_BULGE + N_ARMS + N_HALO;
  const data = new Float32Array(total * 8);
  let o = 0;

  const pushStar = (x, y, z, sz, col, lum) => {
    data[o++] = x; data[o++] = y; data[o++] = z; data[o++] = sz;
    data[o++] = col[0] * lum; data[o++] = col[1] * lum; data[o++] = col[2] * lum;
    data[o++] = rnd();
  };

  // 1. Warm golden central bulge & galactic bar
  for (let i = 0; i < N_BULGE; i++) {
    const r = pow(rnd(), 1.85) * 24.0;
    const th = rnd() * TAU;
    const ph = Math.acos(rr(-1, 1));
    // Slightly triaxial bar along X
    let x = r * sin(ph) * cos(th) * 1.35;
    let y = r * cos(ph) * 0.42;
    let z = r * sin(ph) * sin(th) * 0.85;
    // Rotate bar 28 deg
    const cb = cos(0.49), sb = sin(0.49);
    const rx = x * cb - z * sb, rz = x * sb + z * cb;
    const temp = rr(3400, 6200);
    const col = starColor(temp);
    const lum = mix(0.65, 2.8, pow(rnd(), 3.2)) * (1.2 - 0.5 * (r / 24.0));
    const sz = mix(0.11, 0.34, pow(rnd(), 4.5));
    pushStar(rx, y, rz, sz, col, lum);
  }

  // 2. 4 logarithmic spiral arms with young blue giants, H-II knots, and warm disk stars
  const ARMS = 4;
  for (let i = 0; i < N_ARMS; i++) {
    const arm = i % ARMS;
    const r = 8.0 + pow(rnd(), 0.78) * 108.0;
    const armOffset = (arm / ARMS) * TAU;
    const windAngle = 2.65 * log(1.0 + r * 0.14);
    // Tighter arm concentration for bright blue stars, wider scatter for older stars
    const isYoung = rnd() < 0.34;
    const spread = isYoung ? rr(-0.22, 0.22) * (1.0 + r * 0.008) : gauss() * 0.36;
    const angle = armOffset + windAngle + spread;

    const diskH = (isYoung ? 0.55 : 1.45) * exp(-r / 95.0) + 0.35;
    const y = gauss() * diskH;
    const x = cos(angle) * r;
    const z = sin(angle) * r;

    const temp = isYoung ? rr(8500, 26000) : rr(3100, 6600);
    const col = starColor(temp);
    // Occasional pink H-II emission star clusters along the arms
    if (isYoung && rnd() < 0.12) {
      col[0] = min(1.0, col[0] + 0.55);
      col[1] *= 0.65;
      col[2] = min(1.0, col[2] + 0.30);
    }
    const lum = mix(0.45, isYoung ? 4.2 : 2.1, pow(rnd(), 3.4));
    const sz = mix(0.10, isYoung ? 0.42 : 0.26, pow(rnd(), 4.2));
    pushStar(x, y, z, sz, col, lum);
  }

  // 3. Faint outer galactic halo & foreground stars
  for (let i = 0; i < N_HALO; i++) {
    const r = pow(rnd(), 0.6) * 145.0;
    const th = rnd() * TAU;
    const ph = Math.acos(rr(-1, 1));
    const x = r * sin(ph) * cos(th);
    const y = r * cos(ph) * 0.55;
    const z = r * sin(ph) * sin(th);
    const col = starColor(rr(3500, 12000));
    const lum = mix(0.25, 1.8, pow(rnd(), 3.6));
    const sz = mix(0.09, 0.25, pow(rnd(), 4.5));
    pushStar(x, y, z, sz, col, lum);
  }

  return { data, count: total };
}
