// ============================================================================
// Orbital World: Articulated Multi-Part Spacecraft & Live Mechanical Repair
// ============================================================================
const SUN_DIR = (() => {
  const x = -0.48, y = 0.54, z = -0.69;
  const inv = 1 / hypot(x, y, z);
  return [x * inv, y * inv, z * inv];
})();

// Each archetype has articulated sub-meshes animated live during repair (0 -> 1):
//   core       - central hull/bus (always visible)
//   brokenStub - damaged/bent scrap that unbolts & drifts off during repair
//   wingL      - left wing / left sunshield / radiator set / cross-lab module
//   wingR      - right wing / right sunshield / docking collar & windows / copper arrays
//   head       - dish & beacons / sapphire ion engine / golden hex mirror & boom / amber cupola
function buildSpacecraftParts() {
  // 0: Communications Satellite -> Live Twin-Wing Relay Satellite
  const satCore = new MeshPack();
  satCore.addLathe([[0.34, 0.24], [0.30, 0.34], [-0.30, 0.34], [-0.34, 0.24]], 12, 0.96, 0.72, 0.22, 1); // gold bus
  satCore.addLathe([[0.36, 0.26], [0.34, 0.26]], 18, 0.84, 0.86, 0.90, 0);
  satCore.addLathe([[-0.34, 0.26], [-0.36, 0.26]], 18, 0.84, 0.86, 0.90, 0);
  satCore.addBox(0, -0.39, 0, 0.04, 0.04, 0.04, 1.0, 0.74, 0.24, 6); // bottom amber beacon

  const satStub = new MeshPack();
  satStub.addBox(-0.18, 0.02, 0.03, 0.22, 0.016, 0.18, 0.06, 0.13, 0.30, 2, -0.35, 0.15, -0.25); // crooked snapped wing
  satStub.addBox(0.08, 0.0, 0.0, 0.09, 0.02, 0.02, 0.55, 0.56, 0.60, 0);

  const satWingL = new MeshPack();
  satWingL.addBox(-0.12, 0, 0, 0.14, 0.02, 0.026, 0.85, 0.87, 0.92, 0);
  satWingL.addBox(-0.82, 0, 0, 0.64, 0.016, 0.28, 0.08, 0.20, 0.48, 2);
  satWingL.addBox(-0.82, 0, 0.29, 0.66, 0.022, 0.014, 0.86, 0.88, 0.92, 0);
  satWingL.addBox(-0.82, 0, -0.29, 0.66, 0.022, 0.014, 0.86, 0.88, 0.92, 0);
  satWingL.addBox(-1.50, 0, 0, 0.03, 0.035, 0.035, 0.2, 0.85, 1.0, 5); // wingtip cyan beacon

  const satWingR = new MeshPack();
  satWingR.addBox(0.12, 0, 0, 0.14, 0.02, 0.026, 0.85, 0.87, 0.92, 0);
  satWingR.addBox(0.82, 0, 0, 0.64, 0.016, 0.28, 0.08, 0.20, 0.48, 2);
  satWingR.addBox(0.82, 0, 0.29, 0.66, 0.022, 0.014, 0.86, 0.88, 0.92, 0);
  satWingR.addBox(0.82, 0, -0.29, 0.66, 0.022, 0.014, 0.86, 0.88, 0.92, 0);
  satWingR.addBox(1.50, 0, 0, 0.03, 0.035, 0.035, 0.2, 0.85, 1.0, 5);

  const satHead = new MeshPack();
  satHead.addLathe([[0.22, 0.32], [0.08, 0.14], [0.0, 0.06]], 24, 0.92, 0.94, 0.96, 0); // parabolic dish
  satHead.addBox(0, 0.24, 0, 0.014, 0.18, 0.014, 0.90, 0.92, 0.95, 0);
  satHead.addBox(0, 0.42, 0, 0.04, 0.035, 0.04, 0.2, 0.85, 1.0, 5); // cyan feed beacon

  // 1: Rocket Booster -> Refueled Orbital Tug (Horizontal Cruiser + Radiators + Ion Engine)
  const tugCore = new MeshPack();
  tugCore.addLathe([
    [0.68, 0.28], [0.22, 0.29], [-0.36, 0.29], [-0.46, 0.24], [-0.50, 0.16],
  ], 24, 0.90, 0.91, 0.93, 0);
  tugCore.addLathe([[0.22, 0.305], [-0.04, 0.305]], 24, 0.96, 0.72, 0.22, 1);
  tugCore.addLathe([[-0.50, 0.10], [-0.66, 0.19], [-0.88, 0.28]], 24, 0.20, 0.22, 0.25, 3); // bell nozzle
  tugCore.addBox(0.30, 0.12, 0, 0.022, 0.40, 0.022, 0.72, 0.75, 0.80, 0);

  const tugStub = new MeshPack();
  tugStub.addBox(-0.18, -0.10, 0.18, 0.14, 0.22, 0.02, 0.45, 0.46, 0.50, 3, 0.2, 0.4, -0.3);

  const tugWingL = new MeshPack(); // Top/Bottom thermal radiator wings unfolding radially
  tugWingL.addBox(0.38, 0.05, 0, 0.22, 0.30, 0.014, 0.93, 0.95, 0.97, 0);
  tugWingL.addBox(-0.38, 0.05, 0, 0.22, 0.30, 0.014, 0.93, 0.95, 0.97, 0);

  const tugWingR = new MeshPack(); // Port/Starboard radiators + lit amber cabin portholes
  tugWingR.addBox(0, 0.05, 0.38, 0.014, 0.30, 0.22, 0.93, 0.95, 0.97, 0);
  tugWingR.addBox(0, 0.05, -0.38, 0.014, 0.30, 0.22, 0.93, 0.95, 0.97, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    tugWingR.addBox(cos(a) * 0.305, 0.44, sin(a) * 0.305, 0.04, 0.04, 0.04, 1.0, 0.76, 0.28, 6);
  }

  const tugHead = new MeshPack(); // Forward docking collar + aft sapphire ion engine core
  tugHead.addLathe([[0.92, 0.14], [0.84, 0.24], [0.70, 0.26]], 20, 0.92, 0.93, 0.95, 0);
  tugHead.addLathe([[0.94, 0.11], [0.90, 0.11]], 18, 0.2, 0.85, 1.0, 5);
  tugHead.addLathe([[-0.76, 0.23], [-0.86, 0.24]], 20, 0.25, 0.88, 1.0, 5);

  // 2: Torn Solar Shard -> Golden Hexagonal James-Webb Space Telescope
  const webbCore = new MeshPack();
  webbCore.addBox(0, 0.12, -0.05, 0.30, 0.28, 0.036, 0.18, 0.20, 0.24, 3); // central mirror backplane
  webbCore.addBox(0, -0.26, 0, 0.34, 0.012, 0.42, 0.86, 0.84, 0.88, 0, 0, 0.785, 0); // center sunshield core

  const webbStub = new MeshPack();
  webbStub.addBox(-0.46, 0.04, 0.08, 0.38, 0.018, 0.22, 0.07, 0.15, 0.36, 2, 0.2, 0.1, 0.32); // torn cobalt shard detaching

  const webbWingL = new MeshPack(); // Left diamond sunshield layers + left hex mirrors
  webbWingL.addBox(-0.28, -0.26, 0, 0.32, 0.010, 0.46, 0.88, 0.84, 0.90, 0, 0, 0.785, 0);
  webbWingL.addBox(-0.34, -0.34, 0, 0.36, 0.010, 0.50, 0.84, 0.80, 0.86, 0, 0, 0.785, 0);
  for (const [hx, hy] of [[-0.22, 0.12], [-0.22, -0.12]]) {
    webbWingL.addLathe([[0.05, 0.125], [-0.02, 0.125]], 6, 1.0, 0.78, 0.24, 1, PI * 0.5, 0, 0, hx, 0.12 + hy, 0.04);
  }

  const webbWingR = new MeshPack(); // Right diamond sunshield layers + right hex mirrors
  webbWingR.addBox(0.28, -0.26, 0, 0.32, 0.010, 0.46, 0.88, 0.84, 0.90, 0, 0, 0.785, 0);
  webbWingR.addBox(0.34, -0.34, 0, 0.36, 0.010, 0.50, 0.84, 0.80, 0.86, 0, 0, 0.785, 0);
  for (const [hx, hy] of [[0.22, 0.12], [0.22, -0.12]]) {
    webbWingR.addLathe([[0.05, 0.125], [-0.02, 0.125]], 6, 1.0, 0.78, 0.24, 1, PI * 0.5, 0, 0, hx, 0.12 + hy, 0.04);
  }

  const webbHead = new MeshPack(); // Center 3 golden hex mirrors + tripod secondary mirror boom
  for (const [hx, hy] of [[0, 0], [0, 0.24], [0, -0.24]]) {
    webbHead.addLathe([[0.05, 0.125], [-0.02, 0.125]], 6, 1.0, 0.78, 0.24, 1, PI * 0.5, 0, 0, hx, 0.12 + hy, 0.04);
  }
  webbHead.addBox(0, 0.38, 0.32, 0.014, 0.014, 0.36, 0.18, 0.20, 0.24, 3, -0.45, 0, 0);
  webbHead.addBox(-0.22, 0.0, 0.32, 0.014, 0.014, 0.36, 0.18, 0.20, 0.24, 3, 0.28, -0.35, 0);
  webbHead.addBox(0.22, 0.0, 0.32, 0.014, 0.014, 0.36, 0.18, 0.20, 0.24, 3, 0.28, 0.35, 0);
  webbHead.addLathe([[0.04, 0.08], [-0.02, 0.08]], 12, 1.0, 0.80, 0.30, 6, PI * 0.5, 0, 0, 0, 0.14, 0.64);
  webbHead.addBox(0, -0.46, 0, 0.04, 0.04, 0.04, 0.2, 0.85, 1.0, 5);

  // 3: Fairing & Tool -> Cross-Truss Orbital Research Station
  const stCore = new MeshPack();
  stCore.addLathe([[0.64, 0.14], [0.56, 0.22], [-0.56, 0.22], [-0.64, 0.14]], 24, 0.90, 0.92, 0.95, 0, 0, 0, PI * 0.5);
  stCore.addLathe([[0.66, 0.12], [0.62, 0.12]], 18, 0.2, 0.85, 1.0, 5, 0, 0, PI * 0.5);
  stCore.addLathe([[-0.62, 0.12], [-0.66, 0.12]], 18, 0.2, 0.85, 1.0, 5, 0, 0, PI * 0.5);

  const stStub = new MeshPack();
  stStub.addBox(-0.26, -0.06, -0.14, 0.16, 0.032, 0.032, 0.88, 0.22, 0.18, 0, 0.4, 0.1, 0.3); // red drifting wrench

  const stWingL = new MeshPack(); // Crossing perpendicular lab module
  stWingL.addLathe([[0.48, 0.14], [0.42, 0.20], [-0.42, 0.20], [-0.48, 0.14]], 24, 0.88, 0.90, 0.94, 0, PI * 0.5, 0, 0);

  const stWingR = new MeshPack(); // Twin copper-gold thermal arrays
  for (const side of [-1, 1]) {
    stWingR.addBox(side * 0.36, 0, 0.54, 0.14, 0.014, 0.30, 0.92, 0.62, 0.22, 1);
    stWingR.addBox(side * 0.36, 0, -0.54, 0.14, 0.014, 0.30, 0.92, 0.62, 0.22, 1);
  }

  const stHead = new MeshPack(); // Amber cupola observation dome
  stHead.addLathe([[0.32, 0.09], [0.24, 0.16], [0.18, 0.17]], 18, 1.0, 0.76, 0.28, 6);

  // 4: Flat-Sat Shard -> Starlink-Style Optical Constellation Node (Flat Bus + Standing Solar Sail + Cyan Crosslinks)
  const linkCore = new MeshPack();
  linkCore.addBox(0, -0.06, 0, 0.42, 0.03, 0.26, 0.86, 0.88, 0.92, 0); // sleek flat silver chassis
  linkCore.addBox(0, -0.095, 0, 0.36, 0.01, 0.20, 0.16, 0.18, 0.22, 3); // underside phased array

  const linkStub = new MeshPack();
  linkStub.addBox(0.14, 0.06, 0.04, 0.22, 0.015, 0.14, 0.07, 0.15, 0.36, 2, 0.3, -0.2, 0.4); // bent broken wing

  const linkWingL = new MeshPack(); // Standing tall single-wing cobalt solar sail
  linkWingL.addBox(0, 0.44, 0, 0.40, 0.42, 0.014, 0.07, 0.18, 0.44, 2);
  linkWingL.addBox(0.41, 0.44, 0, 0.014, 0.43, 0.018, 0.85, 0.87, 0.92, 0);
  linkWingL.addBox(-0.41, 0.44, 0, 0.014, 0.43, 0.018, 0.85, 0.87, 0.92, 0);

  const linkWingR = new MeshPack(); // Laser optical crosslink pods on front & rear
  linkWingR.addBox(0.44, -0.04, 0, 0.03, 0.03, 0.03, 0.2, 0.85, 1.0, 5);
  linkWingR.addBox(-0.44, -0.04, 0, 0.03, 0.03, 0.03, 0.2, 0.85, 1.0, 5);

  const linkHead = new MeshPack(); // Star-tracker optical dome + amber beacon
  linkHead.addLathe([[0.06, 0.04], [0.01, 0.07]], 14, 0.96, 0.74, 0.22, 1, 0, 0, 0, -0.24, -0.02, 0);
  linkHead.addBox(-0.24, 0.04, 0, 0.025, 0.025, 0.025, 1.0, 0.74, 0.24, 6);

  return [
    { core: satCore.finish(), stub: satStub.finish(), wingL: satWingL.finish(), wingR: satWingR.finish(), head: satHead.finish() },
    { core: tugCore.finish(), stub: tugStub.finish(), wingL: tugWingL.finish(), wingR: tugWingR.finish(), head: tugHead.finish() },
    { core: webbCore.finish(), stub: webbStub.finish(), wingL: webbWingL.finish(), wingR: webbWingR.finish(), head: webbHead.finish() },
    { core: stCore.finish(), stub: stStub.finish(), wingL: stWingL.finish(), wingR: stWingR.finish(), head: stHead.finish() },
    { core: linkCore.finish(), stub: linkStub.finish(), wingL: linkWingL.finish(), wingR: linkWingR.finish(), head: linkHead.finish() },
  ];
}

function buildMicroShardMesh() {
  const pos = new Float32Array([
    0, 0.6, 0, -0.5, -0.4, 0.3, 0.5, -0.3, 0.3,
    0, 0.6, 0, 0.5, -0.3, 0.3, 0.0, -0.4, -0.5,
    0, 0.6, 0, 0.0, -0.4, -0.5, -0.5, -0.4, 0.3,
    -0.5, -0.4, 0.3, 0.0, -0.4, -0.5, 0.5, -0.3, 0.3,
  ]);
  const nor = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 9) {
    const ux = pos[i + 3] - pos[i], uy = pos[i + 4] - pos[i + 1], uz = pos[i + 5] - pos[i + 2];
    const vx = pos[i + 6] - pos[i], vy = pos[i + 7] - pos[i + 1], vz = pos[i + 8] - pos[i + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const nl = hypot(nx, ny, nz) || 1;
    for (let k = 0; k < 3; k++) { nor[i + k * 3] = nx / nl; nor[i + k * 3 + 1] = ny / nl; nor[i + k * 3 + 2] = nz / nl; }
  }
  return { pos, nor, count: 12 };
}

function buildMicroDebrisInstances(count) {
  const rng = mkRng(8842);
  const orbit = new Float32Array(count * 4);
  const misc = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const r = rr(rng, 22, 66);
    const ang0 = rr(rng, -0.95, 0.95);
    const yOff = rr(rng, 0.2, 4.8); // Clean thin orbital dust band above horizon
    const speed = (0.036 / pow(r / 20, 0.5)) * (rng() < 0.12 ? -0.6 : 1);
    orbit[i * 4] = ang0; orbit[i * 4 + 1] = r; orbit[i * 4 + 2] = yOff; orbit[i * 4 + 3] = speed;
    misc[i * 4] = rr(rng, 0.014, 0.036);
    misc[i * 4 + 1] = rr(rng, 0.6, 2.8);
    misc[i * 4 + 2] = rng();
    misc[i * 4 + 3] = rng() * TAU;
  }
  return { orbit, misc, count };
}

const CRAFT_CATALOG = [
  { alive: 'GEOSYNC RELAY SAT', debris: 'DAMAGED COMM BUS' },
  { alive: 'ORBITAL ION TUG', debris: 'SPENT BOOSTER STAGE' },
  { alive: 'JWST OBSERVATORY', debris: 'TORN SOLAR ARRAY' },
  { alive: 'ISS-CLASS STATION', debris: 'DERELICT PAYLOAD POD' },
  { alive: 'STARLINK NODE', debris: 'DRIFTING FLAT-SAT' },
];

// ---- Interactive Orbital World: Live Satellites + Debris Sweep/Repair ----
class SpaceWorld {
  constructor() {
    this.rng = mkRng(2099);
    this.debris = [];
    this.sparks = [];
    this.grab = null;
    this.hoverDebris = null;
    this.hasInteracted = false;
    this.spawnTimer = 2.0;

    // Seed live real-world satellites already orbiting Earth cleanly!
    this.spawnLiveSat(3, -3.5, 2.1, -20.5, 0.98, 0.34);  // ISS-Class Station
    this.spawnLiveSat(2, 6.2, 3.4, -27.0, 0.94, 0.28);   // JWST Observatory
    this.spawnLiveSat(0, -10.5, 1.8, -24.5, 0.92, 0.38); // Geosync Relay Sat
    // Graceful Starlink-style optical constellation train in high orbit
    for (let k = 0; k < 3; k++) {
      this.spawnLiveSat(4, -7.5 + k * 2.2, 4.9 + k * 0.12, -33.0, 0.72, 0.56);
    }

    // Broken orbital debris objects ready to fix into live satellites OR de-orbit
    for (let i = 0; i < 8; i++) this.spawnDebris(false, i % 5);
  }

  spawnLiveSat(type, x, y, z, scale, vx) {
    const s = this.spawnDebris(false, type);
    s.x = x; s.y = y; s.z = z;
    s.scale = scale; s.radius = 0.95 * scale;
    s.vx = vx; s.vy = 0; s.vz = 0;
    s.state = 'alive';
    s.repair = 1; s.alive = 1;
    s.orbitR = hypot(x - EARTH_CENTER[0], y - EARTH_CENTER[1], z - EARTH_CENTER[2]);
    this.stabilizeAttitude(s, 1, 20);
    return s;
  }

  spawnDebris(fromEdge = true, forcedType = null) {
    const type = forcedType !== null ? forcedType : ((this.rng() * 5) | 0);
    const z = rr(this.rng, -36, -14);
    const maxX = abs(z) * 0.42 + 3.5;
    const x = fromEdge ? -maxX - rr(this.rng, 1, 5) : rr(this.rng, -maxX, maxX);
    const y = rr(this.rng, -1.2, 5.2);
    const vx = rr(this.rng, 0.24, 0.52);
    const scale = type === 4 ? 0.76 : rr(this.rng, 0.85, 1.12);
    const radius = 0.95 * scale;
    const d = {
      type, x, y, z, vx, vy: rr(this.rng, -0.03, 0.03), vz: 0,
      rx: this.rng() * TAU, ry: this.rng() * TAU, rz: this.rng() * TAU,
      vrx: rr(this.rng, -0.4, 0.4), vry: rr(this.rng, -0.45, 0.45), vrz: rr(this.rng, -0.3, 0.3),
      scale, radius,
      state: 'orbit',
      heat: 0, repair: 0, alive: 0, holdTime: 0,
      sparkCd: 0, weldCd: 0,
      dragMoved: false,
      startX: x, startY: y,
      orbitR: hypot(x - EARTH_CENTER[0], y - EARTH_CENTER[1], z - EARTH_CENTER[2]),
      seed: this.rng(),
    };
    this.debris.push(d);
    return d;
  }

  pickDebris(rayO, rayD, pad = 1.35) {
    let best = null, bestT = 1e9;
    for (const d of this.debris) {
      if (d.state === 'reentry') continue;
      const ox = d.x - rayO[0], oy = d.y - rayO[1], oz = d.z - rayO[2];
      const proj = ox * rayD[0] + oy * rayD[1] + oz * rayD[2];
      if (proj < 1.0) continue;
      const d2 = (ox * ox + oy * oy + oz * oz) - proj * proj;
      const r = d.radius * pad;
      if (d2 <= r * r && proj < bestT) { bestT = proj; best = { d, t: proj }; }
    }
    return best;
  }

  beginPointer(rayO, rayD) {
    const hit = this.pickDebris(rayO, rayD, 1.38);
    if (!hit) return false;
    const d = hit.d;
    this.hasInteracted = true;

    if (d.state === 'alive') {
      this.emitSparks(d.x, d.y, d.z, 10, d.vx * 0.2, 0.4, 0, false);
      AudioEngine.playAlivePing(clamp(d.x / 18, -0.8, 0.8));
      d.state = 'held';
      d.startX = d.x; d.startY = d.y;
      d.dragMoved = false; d.holdTime = 0;
      const ax = rayO[0] + rayD[0] * hit.t, ay = rayO[1] + rayD[1] * hit.t, az = rayO[2] + rayD[2] * hit.t;
      this.grab = { d, dist: hit.t, anchor: [ax, ay, az], target: [d.x, d.y, d.z], tension: 0, wasAlive: true };
      return true;
    }

    d.state = 'held';
    d.startX = d.x; d.startY = d.y;
    d.dragMoved = false;
    d.holdTime = 0;
    const ax = rayO[0] + rayD[0] * hit.t, ay = rayO[1] + rayD[1] * hit.t, az = rayO[2] + rayD[2] * hit.t;
    this.grab = { d, dist: hit.t, anchor: [ax, ay, az], target: [d.x, d.y, d.z], tension: 0, wasAlive: false };
    AudioEngine.playGrab();
    return true;
  }

  updatePointer(rayO, rayD) {
    if (!this.grab) return;
    const g = this.grab, d = g.d;
    const wx = rayO[0] + rayD[0] * g.dist;
    const wy = rayO[1] + rayD[1] * g.dist;
    const wz = rayO[2] + rayD[2] * g.dist;
    g.anchor = [wx, wy, wz];
    if (hypot(wx - d.startX, wy - d.startY) > 1.85) d.dragMoved = true;

    const downT = clamp((d.startY - wy) / 7.5, 0, 1);
    g.target = [wx, wy, lerp(wz, -30, downT * 0.45)];
    g.tension = clamp(hypot(g.target[0] - d.x, g.target[1] - d.y, g.target[2] - d.z) / 4.5, 0, 1);
    if (d.dragMoved) AudioEngine.setTether(g.tension);
  }

  endPointer() {
    if (!this.grab) return;
    const g = this.grab, d = g.d;
    this.grab = null;
    AudioEngine.setTether(0);
    AudioEngine.setRepair(0);

    const alt = earthAltitude(d.x, d.y, d.z);
    if (alt < 17.5 || d.vy < -2.4) {
      d.state = 'reentry';
      d.vx = max(d.vx, 1.4); d.vy = min(d.vy, -3.2); d.vz = -1.6;
      AudioEngine.playRelease(true);
    } else if (g.wasAlive || d.repair >= 0.98) {
      d.state = 'alive';
      d.alive = 1; d.repair = 1;
      d.vx = d.type === 1 ? 0.85 : clamp(d.vx, 0.25, 0.55);
      d.vy = 0; d.vz = 0;
      d.orbitR = hypot(d.x - EARTH_CENTER[0], d.y - EARTH_CENTER[1], d.z - EARTH_CENTER[2]);
      AudioEngine.playRelease(false);
    } else {
      d.state = 'orbit';
      d.vx = clamp(d.vx, 0.25, 0.65); d.vy = clamp(d.vy, -0.1, 0.1); d.vz = 0;
      AudioEngine.playRelease(false);
    }
  }

  emitSparks(x, y, z, count, vxBase, vyBase, vzBase, warm = true) {
    for (let i = 0; i < count; i++) {
      this.sparks.push({
        x: x + rr(this.rng, -0.35, 0.35),
        y: y + rr(this.rng, -0.35, 0.35),
        z: z + rr(this.rng, -0.35, 0.35),
        vx: vxBase + rr(this.rng, -1.8, 1.8),
        vy: vyBase + rr(this.rng, -1.2, 1.6),
        vz: vzBase + rr(this.rng, -1.8, 1.8),
        age: 0, life: rr(this.rng, 0.45, 1.1),
        size: rr(this.rng, 55, 125),
        r: warm ? 3.2 : 0.65,
        g: warm ? rr(this.rng, 1.1, 2.4) : 1.75,
        b: warm ? rr(this.rng, 0.25, 0.8) : 2.9,
      });
    }
  }

  stabilizeAttitude(d, dt, rate = 3.2) {
    let trx = 0.12, try_ = 0, trz = 0;
    if (d.type === 0) { trx = 0.18; try_ = 0.25; trz = 0.02; }
    else if (d.type === 1) { trx = 0.08; try_ = 0.10; trz = -PI * 0.5; }
    else if (d.type === 2) { trx = -0.18; try_ = 0.45; trz = 0.05; }
    else if (d.type === 3) { trx = 0.22; try_ = -0.25; trz = 0.08; }
    else { trx = 0.10; try_ = 0.18; trz = 0.0; }

    const wrapAngle = (a, target) => {
      let diff = ((target - a + PI) % TAU + TAU) % TAU - PI;
      if (diff < -PI) diff += TAU;
      return a + diff * clamp(dt * rate, 0, 1);
    };
    d.rx = wrapAngle(d.rx, trx);
    d.ry = wrapAngle(d.ry, try_);
    d.rz = wrapAngle(d.rz, trz);
  }

  update(dt, time) {
    const brokenCount = this.debris.filter((o) => o.state !== 'alive').length;
    this.spawnTimer -= dt;
    if (brokenCount < 7 && this.debris.length < 18 && this.spawnTimer <= 0) {
      this.spawnDebris(true);
      this.spawnTimer = 2.5;
    }

    let maxHeat = 0;
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];

      if (d.state === 'held') {
        const g = this.grab;
        if (g && g.d === d) {
          d.vx += ((g.target[0] - d.x) * 24 - d.vx * 7.5) * dt;
          d.vy += ((g.target[1] - d.y) * 24 - d.vy * 7.5) * dt;
          d.vz += ((g.target[2] - d.z) * 24 - d.vz * 7.5) * dt;
          d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;

          // Long-press steady -> Live mechanical repair & spot-welding!
          if (!d.dragMoved && !g.wasAlive) {
            d.holdTime += dt;
            if (d.holdTime > 0.12) {
              d.repair = clamp(d.repair + dt * 0.78, 0, 1);
              this.stabilizeAttitude(d, dt, 4.5);
              AudioEngine.setRepair(d.repair);

              // Spot-welding & laser alignment sparks around moving joints!
              d.weldCd -= dt;
              if (d.weldCd <= 0) {
                d.weldCd = 0.055;
                const offX = rr(this.rng, -0.65, 0.65) * d.scale;
                const offY = rr(this.rng, -0.35, 0.45) * d.scale;
                this.emitSparks(d.x + offX, d.y + offY, d.z, 2, rr(this.rng, -0.8, 0.8), rr(this.rng, -0.6, 0.8), 0, this.rng() < 0.45);
              }

              if (d.repair >= 1.0) {
                d.state = 'alive';
                d.alive = 1.0;
                d.vx = d.type === 1 ? 0.88 : rr(this.rng, 0.26, 0.50);
                d.vy = 0; d.vz = 0;
                d.orbitR = hypot(d.x - EARTH_CENTER[0], d.y - EARTH_CENTER[1], d.z - EARTH_CENTER[2]);
                this.grab = null;
                AudioEngine.setTether(0);
                AudioEngine.setRepair(0);
                AudioEngine.playBootSuccess(clamp(d.x / 18, -0.8, 0.8));
                this.emitSparks(d.x, d.y, d.z, 20, d.vx * 0.3, 0.3, 0, false);
              }
            }
          } else {
            if (!g.wasAlive) d.repair = max(0, d.repair - dt * 2.2);
            d.rx += d.vrx * dt * 0.4; d.ry += d.vry * dt * 0.4; d.rz += d.vrz * dt * 0.4;
          }
        }
      } else if (d.state === 'alive') {
        this.stabilizeAttitude(d, dt, 3.0);
        d.x += d.vx * dt;
        // Follow curved Keplerian orbital arc around Earth's center!
        const dxC = d.x - EARTH_CENTER[0], dzC = d.z - EARTH_CENTER[2];
        const r2 = d.orbitR * d.orbitR - dxC * dxC - dzC * dzC;
        if (r2 > 1) d.y = lerp(d.y, EARTH_CENTER[1] + sqrt(r2), clamp(dt * 8, 0, 1));
        const wrapX = abs(d.z) * 0.52 + 8;
        if (d.x > wrapX) d.x = -wrapX;
        if (d.x < -wrapX) d.x = wrapX;
      } else if (d.state === 'reentry') {
        d.rx += d.vrx * dt; d.ry += d.vry * dt; d.rz += d.vrz * dt;
        d.vx += 1.6 * dt; d.vy -= 4.8 * dt; d.vz -= 1.4 * dt;
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      } else {
        d.repair = max(0, d.repair - dt * 1.4);
        d.rx += d.vrx * dt; d.ry += d.vry * dt; d.rz += d.vrz * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt + sin(time * 0.4 + d.rx) * 0.002;
        const wrapX = abs(d.z) * 0.52 + 8;
        if (d.x > wrapX) d.x = -wrapX;
        if (d.x < -wrapX) d.x = wrapX;
      }

      const alt = earthAltitude(d.x, d.y, d.z);
      const targetHeat = d.state === 'reentry' || (d.state !== 'alive' && alt < 16.5) ? clamp((17.0 - alt) / 10.5, 0, 1) : 0;
      d.heat = lerp(d.heat, targetHeat, clamp(dt * 6, 0, 1));
      maxHeat = max(maxHeat, d.heat);

      if (d.heat > 0.28) {
        d.sparkCd -= dt;
        if (d.sparkCd <= 0) {
          d.sparkCd = 0.045;
          this.emitSparks(d.x, d.y, d.z, 2, -d.vx * 0.4, -d.vy * 0.3, -d.vz * 0.4, true);
        }
      }

      if (d.state === 'reentry' && alt < 6.2) {
        this.emitSparks(d.x, d.y, d.z, 26, d.vx * 0.35, d.vy * 0.25, d.vz * 0.25, true);
        AudioEngine.playBurnup(clamp(d.x / 18, -0.8, 0.8));
        this.debris.splice(i, 1);
      }
    }
    AudioEngine.setReentry(maxHeat);

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.age += dt;
      if (sp.age >= sp.life) { this.sparks.splice(i, 1); continue; }
      sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.z += sp.vz * dt;
      sp.vx *= 0.97; sp.vy *= 0.97; sp.vz *= 0.97;
    }
  }
}
