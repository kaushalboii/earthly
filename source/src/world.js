// ============================================================================
// Orbital World: High-Detail Broken & Unique Restored Spacecraft + Live AI
// ============================================================================
const SUN_DIR = (() => {
  const x = -0.64, y = 0.14, z = -0.755;
  const inv = 1 / hypot(x, y, z);
  return [x * inv, y * inv, z * inv];
})();

function buildDebrisArchetypes() {
  // 0: Defunct Gold-Foil Communications Satellite
  const sat = new MeshPack();
  sat.addLathe([[0.34, 0.24], [0.30, 0.35], [-0.30, 0.35], [-0.34, 0.24]], 10, 0.96, 0.72, 0.22, 1); // gold Kapton bus
  sat.addLathe([[0.36, 0.26], [0.34, 0.26]], 16, 0.78, 0.80, 0.85, 0); // top collar
  sat.addLathe([[-0.34, 0.26], [-0.36, 0.26]], 16, 0.78, 0.80, 0.85, 0); // bottom collar
  // Main parabolic dish + tripod struts + feed horn
  sat.addLathe([[0.54, 0.26], [0.42, 0.12], [0.36, 0.06]], 20, 0.84, 0.87, 0.92, 0, 0.26, 0, 0);
  sat.addBox(0, 0.56, 0.06, 0.014, 0.16, 0.014, 0.9, 0.92, 0.95, 0, 0.26, 0, 0);
  sat.addBox(0, 0.70, 0.09, 0.032, 0.025, 0.032, 0.2, 0.25, 0.3, 5, 0.26, 0, 0); // feed beacon
  // Whip antennas
  sat.addBox(0.18, -0.45, 0.12, 0.008, 0.16, 0.008, 0.82, 0.84, 0.88, 0, 0.15, 0, -0.18);
  sat.addBox(-0.18, -0.45, -0.12, 0.008, 0.16, 0.008, 0.82, 0.84, 0.88, 0, -0.15, 0, 0.18);
  // Intact starboard solar wing + frame
  sat.addBox(0.36, 0.0, 0.0, 0.14, 0.022, 0.028, 0.78, 0.81, 0.86, 0);
  sat.addBox(0.98, 0.0, 0.0, 0.58, 0.018, 0.27, 0.07, 0.16, 0.40, 2, 0.22, 0, 0.03);
  sat.addBox(0.98, 0.0, 0.275, 0.59, 0.022, 0.015, 0.75, 0.78, 0.82, 0, 0.22, 0, 0.03);
  sat.addBox(0.98, 0.0, -0.275, 0.59, 0.022, 0.015, 0.75, 0.78, 0.82, 0, 0.22, 0, 0.03);
  // Damaged/snapped port wing stub
  sat.addBox(-0.35, 0.0, 0.0, 0.12, 0.022, 0.028, 0.78, 0.81, 0.86, 0);
  sat.addBox(-0.62, 0.03, 0.04, 0.26, 0.018, 0.22, 0.07, 0.16, 0.40, 2, -0.38, 0.22, -0.24);

  // 1: Spent Rocket Upper Stage + Gimbal Nozzle + Umbilical Lines
  const stage = new MeshPack();
  stage.addLathe([
    [0.76, 0.18], [0.68, 0.27], [0.22, 0.28], [0.18, 0.295],
    [-0.34, 0.295], [-0.42, 0.26], [-0.46, 0.16],
  ], 24, 0.88, 0.89, 0.91, 0);
  stage.addLathe([[0.22, 0.30], [-0.04, 0.30]], 24, 0.95, 0.70, 0.20, 1); // gold thermal band
  stage.addLathe([[0.58, 0.285], [0.52, 0.285]], 24, 0.22, 0.24, 0.28, 3); // structural rib
  stage.addLathe([[-0.26, 0.30], [-0.32, 0.30]], 24, 0.22, 0.24, 0.28, 3);
  stage.addLathe([[-0.46, 0.10], [-0.62, 0.17], [-0.84, 0.26]], 24, 0.18, 0.19, 0.22, 3); // bell nozzle
  stage.addBox(0.30, 0.12, 0, 0.024, 0.42, 0.024, 0.72, 0.75, 0.80, 0);
  stage.addBox(-0.30, 0.12, 0, 0.020, 0.38, 0.020, 0.72, 0.75, 0.80, 0);

  // 2: Torn Solar Array Panel + Hinged Truss
  const wing = new MeshPack();
  wing.addBox(0, 0, 0, 0.84, 0.018, 0.34, 0.07, 0.15, 0.38, 2);
  wing.addBox(0, 0, 0.35, 0.86, 0.026, 0.02, 0.78, 0.80, 0.85, 0);
  wing.addBox(0, 0, -0.35, 0.86, 0.026, 0.02, 0.78, 0.80, 0.85, 0);
  wing.addBox(0, 0, 0, 0.024, 0.026, 0.35, 0.78, 0.80, 0.85, 0);
  wing.addBox(-0.92, -0.05, 0, 0.18, 0.024, 0.028, 0.80, 0.82, 0.86, 0, 0, 0, 0.32);

  // 3: Damaged Observatory Pod / Payload Shroud
  const pod = new MeshPack();
  pod.addLathe([
    [0.42, 0.20], [0.36, 0.26], [-0.26, 0.26], [-0.36, 0.21], [-0.40, 0.14],
  ], 20, 0.84, 0.85, 0.88, 0);
  pod.addLathe([[0.12, 0.27], [-0.14, 0.27]], 20, 0.96, 0.72, 0.22, 1);
  pod.addBox(0.28, 0.06, 0.14, 0.18, 0.02, 0.12, 0.86, 0.88, 0.90, 0, -0.25, 0.3, 0.15); // crooked baffle
  pod.addBox(-0.26, -0.08, -0.14, 0.15, 0.028, 0.028, 0.85, 0.22, 0.18, 0, 0.4, 0.1, 0.3); // red/alu strut

  return [sat.finish(), stage.finish(), wing.finish(), pod.finish()];
}

// Unique high-detail restoration upgrade module per archetype
function buildRepairModules() {
  // 0: Relay Satellite Upgrade — Pristine Twin Solar Wings, Secondary Dish & Navigation Beacons
  const m0 = new MeshPack();
  // Port & Starboard expanded precision wings
  for (const side of [-1, 1]) {
    const x0 = side * 1.18;
    m0.addBox(x0, 0.0, 0.0, 0.74, 0.016, 0.32, 0.08, 0.20, 0.48, 2);
    m0.addBox(x0, 0.0, 0.33, 0.76, 0.024, 0.016, 0.85, 0.88, 0.92, 0);
    m0.addBox(x0, 0.0, -0.33, 0.76, 0.024, 0.016, 0.85, 0.88, 0.92, 0);
    m0.addBox(side * 1.94, 0.0, 0.0, 0.025, 0.032, 0.032, 0.2, 0.8, 1.0, 5); // cyan wingtip beacons
  }
  // Top relay transponder & amber beacon
  m0.addLathe([[0.48, 0.16], [0.40, 0.07]], 16, 0.96, 0.76, 0.24, 1, -0.3, 0, 0, 0, 0, -0.22);
  m0.addBox(0, 0.62, -0.26, 0.034, 0.034, 0.034, 1.0, 0.72, 0.22, 6);
  m0.addBox(0, -0.40, 0, 0.04, 0.04, 0.04, 0.2, 0.8, 1.0, 5);

  // 1: Refueled Orbital Tug Upgrade — Docking Collar, 4 Radiator Fins, Lit Portholes & Sapphire Ion Ring
  const m1 = new MeshPack();
  m1.addLathe([[0.90, 0.14], [0.84, 0.22], [0.74, 0.22]], 20, 0.92, 0.93, 0.95, 0); // forward docking collar
  m1.addLathe([[0.92, 0.10], [0.88, 0.10]], 16, 0.2, 0.8, 1.0, 5); // docking cyan guide ring
  // 4 radial thermal radiator fins
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + PI * 0.25;
    m1.addBox(cos(a) * 0.44, 0.12, sin(a) * 0.44, 0.18, 0.26, 0.014, 0.92, 0.94, 0.96, 0, 0, -a, 0);
  }
  // Lit cabin/avionics portholes along upper hull
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    m1.addBox(cos(a) * 0.305, 0.42, sin(a) * 0.305, 0.036, 0.036, 0.036, 1.0, 0.74, 0.25, 6);
  }
  // Glowing sapphire Hall-effect Ion Thruster core inside engine bell
  m1.addLathe([[-0.76, 0.21], [-0.82, 0.23]], 20, 0.2, 0.8, 1.0, 5);
  m1.addLathe([[-0.70, 0.11], [-0.74, 0.13]], 16, 0.3, 0.9, 1.0, 5);

  // 2: Autonomous 4-Wing Solar Collector Rosette + Amber Power Hub
  const m2 = new MeshPack();
  m2.addLathe([[0.12, 0.18], [-0.12, 0.18]], 20, 0.96, 0.74, 0.22, 1); // golden core hub
  m2.addLathe([[0.14, 0.12], [0.10, 0.12]], 16, 1.0, 0.72, 0.22, 6); // glowing amber collector lens
  m2.addLathe([[-0.10, 0.12], [-0.14, 0.12]], 16, 0.2, 0.8, 1.0, 5); // cyan telemetry ring
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    const cx = cos(a) * 0.72, cz = sin(a) * 0.72;
    m2.addBox(cx, 0.0, cz, 0.52, 0.014, 0.26, 0.08, 0.20, 0.46, 2, 0.06, -a, 0);
    m2.addBox(cx * 1.04, 0.016, cz * 1.04, 0.54, 0.014, 0.014, 0.95, 0.74, 0.24, 1, 0, -a, 0);
    m2.addBox(cos(a) * 1.26, 0.0, sin(a) * 1.26, 0.025, 0.025, 0.025, 1.0, 0.72, 0.22, 6);
  }

  // 3: Active Deep-Space Telescope — 4 Optical Baffle Petals, Golden Primary Mirror & Star Tracker
  const m3 = new MeshPack();
  // Mirror-polished golden primary optics inside top aperture
  m3.addLathe([[0.43, 0.19], [0.39, 0.19]], 24, 1.0, 0.78, 0.28, 6);
  // 4 unfolded optical sun-shield baffle petals
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    m3.addBox(cos(a) * 0.34, 0.48, sin(a) * 0.34, 0.14, 0.20, 0.014, 0.94, 0.74, 0.24, 4, 0.48, -a, 0);
  }
  // Star-tracker mast & twin cyan optical comms beacons
  m3.addBox(0.28, 0.18, 0.0, 0.16, 0.018, 0.018, 0.85, 0.88, 0.92, 0);
  m3.addBox(0.42, 0.24, 0.0, 0.026, 0.06, 0.026, 0.2, 0.8, 1.0, 5);
  m3.addBox(-0.30, -0.18, 0.0, 0.028, 0.028, 0.028, 0.2, 0.8, 1.0, 5);

  return [m0.finish(), m1.finish(), m2.finish(), m3.finish()];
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
    const r = rr(rng, 14, 58);
    const ang0 = rr(rng, -0.95, 0.95);
    const yOff = rr(rng, -5.5, 8.5);
    const speed = (0.045 / pow(r / 20, 0.5)) * (rng() < 0.15 ? -0.6 : 1);
    orbit[i * 4] = ang0; orbit[i * 4 + 1] = r; orbit[i * 4 + 2] = yOff; orbit[i * 4 + 3] = speed;
    misc[i * 4] = rr(rng, 0.024, 0.085);
    misc[i * 4 + 1] = rr(rng, 0.6, 3.2);
    misc[i * 4 + 2] = rng();
    misc[i * 4 + 3] = rng() * TAU;
  }
  return { orbit, misc, count };
}

// ---- Interactive Orbital World: De-orbit OR Restore & Bring Back to Life ---
class SpaceWorld {
  constructor() {
    this.rng = mkRng(2099);
    this.debris = [];
    this.sparks = [];
    this.grab = null;
    this.hoverDebris = null;
    this.hasInteracted = false;
    this.spawnTimer = 1.5;

    for (let i = 0; i < 16; i++) this.spawnDebris(false);
  }

  spawnDebris(fromEdge = true) {
    const type = (this.rng() * 4) | 0;
    const z = rr(this.rng, -40, -13);
    const maxX = abs(z) * 0.44 + 4;
    const x = fromEdge ? -maxX - rr(this.rng, 1, 5) : rr(this.rng, -maxX, maxX);
    const y = rr(this.rng, -2.0, 6.2);
    const vx = rr(this.rng, 0.28, 0.65);
    const scale = type === 1 ? rr(this.rng, 0.78, 1.05) : rr(this.rng, 0.80, 1.15);
    const radius = (type === 0 || type === 2 ? 1.0 : 0.76) * scale;
    this.debris.push({
      type, x, y, z, vx, vy: rr(this.rng, -0.04, 0.04), vz: 0,
      rx: this.rng() * TAU, ry: this.rng() * TAU, rz: this.rng() * TAU,
      vrx: rr(this.rng, -0.45, 0.45), vry: rr(this.rng, -0.5, 0.5), vrz: rr(this.rng, -0.35, 0.35),
      scale, radius,
      state: 'orbit', // 'orbit' | 'held' | 'reentry' | 'alive'
      heat: 0,
      repair: 0,
      alive: 0,
      holdTime: 0,
      sparkCd: 0,
      rcsCd: rr(this.rng, 1.5, 4.0),
      dragMoved: false,
      startX: x, startY: y,
      seed: this.rng(),
    });
  }

  pickDebris(rayO, rayD, pad = 1.25) {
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
    const hit = this.pickDebris(rayO, rayD, 1.3);
    if (!hit) return false;
    const d = hit.d;
    this.hasInteracted = true;

    // Tapping an already-restored alive spacecraft emits a cheerful telemetry ping!
    if (d.state === 'alive') {
      this.emitSparks(d.x, d.y, d.z, 8, d.vx * 0.2, 0.4, 0, false);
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
    if (hypot(wx - d.startX, wy - d.startY) > 0.75) d.dragMoved = true;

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
        size: rr(this.rng, 45, 110),
        r: warm ? 3.2 : 0.6,
        g: warm ? rr(this.rng, 1.1, 2.4) : 1.7,
        b: warm ? rr(this.rng, 0.25, 0.8) : 2.8,
      });
    }
  }

  stabilizeAttitude(d, dt, rate = 3.2) {
    // Unique operational orientation per archetype!
    let trx = 0.12, try_ = 0, trz = 0;
    if (d.type === 0) { trx = 0.18; try_ = 0.35; trz = 0.04; }           // Relay Sat: upright, dish toward Earth
    else if (d.type === 1) { trx = 0.06; try_ = 0.12; trz = -PI * 0.5; } // Rocket Tug: engine pointing aft (-X), cruising +X
    else if (d.type === 2) { trx = -0.32; try_ = -0.55; trz = 0.12; }    // Solar Rosette: tilted toward golden sunrise
    else if (d.type === 3) { trx = -0.22; try_ = 0.42; trz = 0.08; }     // Telescope: optics aimed out into space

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
    // Keep broken junk entering orbit (while preserving restored alive craft!)
    const brokenCount = this.debris.filter((o) => o.state !== 'alive').length;
    this.spawnTimer -= dt;
    if (brokenCount < 11 && this.debris.length < 22 && this.spawnTimer <= 0) {
      this.spawnDebris(true);
      this.spawnTimer = 2.0;
    }

    let maxHeat = 0;
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];

      if (d.state === 'held') {
        const g = this.grab;
        if (g && g.d === d) {
          d.vx += ((g.target[0] - d.x) * 28 - d.vx * 7.5) * dt;
          d.vy += ((g.target[1] - d.y) * 28 - d.vy * 7.5) * dt;
          d.vz += ((g.target[2] - d.z) * 28 - d.vz * 7.5) * dt;
          d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;

          // Long-press steady -> REPAIR & RESTART spacecraft into live operation!
          if (!d.dragMoved && !g.wasAlive) {
            d.holdTime += dt;
            if (d.holdTime > 0.16) {
              d.repair = clamp(d.repair + dt * 0.85, 0, 1);
              // Smoothly damp tumbling as gyroscopes spin back up!
              this.stabilizeAttitude(d, dt, 4.2);
              AudioEngine.setRepair(d.repair);
              if (d.repair >= 1.0) {
                d.state = 'alive';
                d.alive = 1.0;
                d.vx = d.type === 1 ? 0.88 : rr(this.rng, 0.28, 0.52);
                d.vy = 0; d.vz = 0;
                this.grab = null;
                AudioEngine.setTether(0);
                AudioEngine.setRepair(0);
                AudioEngine.playBootSuccess(clamp(d.x / 18, -0.8, 0.8));
                this.emitSparks(d.x, d.y, d.z, 18, d.vx * 0.3, 0.3, 0, false);
              }
            }
          } else {
            if (!g.wasAlive) d.repair = max(0, d.repair - dt * 2.2);
            d.rx += d.vrx * dt * 0.4; d.ry += d.vry * dt * 0.4; d.rz += d.vrz * dt * 0.4;
          }
        }
      } else if (d.state === 'alive') {
        // Restored, actively working orbital spacecraft!
        this.stabilizeAttitude(d, dt, 3.0);
        d.x += d.vx * dt;
        d.y += sin(time * 0.55 + d.seed * TAU) * 0.003;
        const wrapX = abs(d.z) * 0.52 + 8;
        if (d.x > wrapX) d.x = -wrapX;
        if (d.x < -wrapX) d.x = wrapX;

        // Occasional tiny attitude RCS puffs on non-ion craft
        if (d.type !== 1) {
          d.rcsCd -= dt;
          if (d.rcsCd <= 0) {
            d.rcsCd = rr(this.rng, 2.8, 6.0);
            this.emitSparks(d.x, d.y, d.z, 2, -d.vx * 0.5, 0.35, 0, false);
          }
        }
      } else if (d.state === 'reentry') {
        d.rx += d.vrx * dt; d.ry += d.vry * dt; d.rz += d.vrz * dt;
        d.vx += 1.6 * dt; d.vy -= 4.8 * dt; d.vz -= 1.4 * dt;
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      } else {
        // Broken tumbling orbital debris
        d.repair = max(0, d.repair - dt * 2.2);
        d.rx += d.vrx * dt; d.ry += d.vry * dt; d.rz += d.vrz * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt + sin(time * 0.4 + d.rx) * 0.002;
        const wrapX = abs(d.z) * 0.52 + 8;
        if (d.x > wrapX) d.x = -wrapX;
        if (d.x < -wrapX) d.x = wrapX;
      }

      // Atmospheric heating from true 3D altitude above Earth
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
