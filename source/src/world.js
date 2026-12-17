// ============================================================================
// Orbital World: 4 Distinct Broken Debris -> 4 Distinct Restored Hero Craft
// ============================================================================
const SUN_DIR = (() => {
  const x = -0.56, y = 0.36, z = -0.74;
  const inv = 1 / hypot(x, y, z);
  return [x * inv, y * inv, z * inv];
})();

function buildDebrisArchetypes() {
  // 0: Broken Comm Sat (dented gold bus, crooked dish, 1 bent wing stub)
  const sat = new MeshPack();
  sat.addLathe([[0.32, 0.24], [0.28, 0.34], [-0.28, 0.34], [-0.32, 0.24]], 10, 0.92, 0.68, 0.20, 1);
  sat.addLathe([[0.50, 0.22], [0.40, 0.10], [0.34, 0.05]], 18, 0.65, 0.68, 0.72, 0, 0.34, 0.1, -0.1);
  sat.addBox(-0.34, 0, 0, 0.12, 0.02, 0.025, 0.72, 0.74, 0.78, 0);
  sat.addBox(-0.62, 0.04, 0.05, 0.26, 0.016, 0.20, 0.07, 0.15, 0.36, 2, -0.42, 0.22, -0.26);
  sat.addBox(0.32, -0.12, 0.08, 0.10, 0.016, 0.016, 0.75, 0.78, 0.82, 0, 0.2, 0.3, -0.5);

  // 1: Spent Rocket Booster (charred tank + dark nozzle)
  const stage = new MeshPack();
  stage.addLathe([
    [0.74, 0.18], [0.66, 0.27], [0.20, 0.28], [-0.36, 0.28], [-0.44, 0.23], [-0.48, 0.15],
  ], 24, 0.82, 0.83, 0.86, 0);
  stage.addLathe([[0.20, 0.29], [-0.04, 0.29]], 24, 0.78, 0.58, 0.18, 1);
  stage.addLathe([[-0.48, 0.10], [-0.64, 0.17], [-0.84, 0.26]], 24, 0.16, 0.17, 0.20, 3);
  stage.addBox(0.29, 0.10, 0, 0.022, 0.38, 0.022, 0.65, 0.67, 0.72, 0);

  // 2: Torn Solar Wing Shard (bent cobalt panel + snapped frame)
  const wing = new MeshPack();
  wing.addBox(0, 0, 0, 0.76, 0.018, 0.32, 0.07, 0.15, 0.36, 2, 0.12, 0, 0.06);
  wing.addBox(0, 0, 0.33, 0.78, 0.024, 0.018, 0.74, 0.76, 0.80, 0, 0.12, 0, 0.06);
  wing.addBox(-0.84, -0.06, 0, 0.16, 0.022, 0.025, 0.74, 0.76, 0.80, 0, 0, 0, 0.36);

  // 3: Drifting Payload Fairing & Lost Red Tool
  const pod = new MeshPack();
  pod.addLathe([[0.38, 0.18], [0.30, 0.25], [-0.24, 0.25], [-0.34, 0.16]], 18, 0.76, 0.78, 0.82, 0);
  pod.addBox(0.26, 0.05, 0.14, 0.18, 0.02, 0.12, 0.90, 0.68, 0.20, 1, -0.25, 0.3, 0.15);
  pod.addBox(-0.28, -0.08, -0.14, 0.16, 0.032, 0.032, 0.88, 0.22, 0.18, 0, 0.4, 0.1, 0.3);

  return [sat.finish(), stage.finish(), wing.finish(), pod.finish()];
}

// 4 COMPLETELY DISTINCT Operational Hero Spacecraft (zero overlap with broken junk!)
function buildAliveSpacecraft() {
  // 0: Geosync Relay Satellite — Wide Twin 3-Panel Wings + Dish + Strobing Beacons
  const relay = new MeshPack();
  relay.addLathe([[0.36, 0.24], [0.32, 0.34], [-0.32, 0.34], [-0.36, 0.24]], 12, 0.98, 0.75, 0.24, 1);
  relay.addLathe([[0.38, 0.26], [0.36, 0.26]], 18, 0.86, 0.88, 0.92, 0);
  relay.addLathe([[0.60, 0.32], [0.46, 0.14], [0.38, 0.06]], 24, 0.92, 0.94, 0.96, 0, 0.22, 0, 0); // main dish
  relay.addBox(0, 0.64, 0.06, 0.014, 0.18, 0.014, 0.9, 0.92, 0.95, 0, 0.22, 0, 0);
  relay.addBox(0, 0.82, 0.10, 0.04, 0.035, 0.04, 0.2, 0.85, 1.0, 5, 0.22, 0, 0); // cyan feed beacon
  relay.addBox(0, -0.40, 0, 0.045, 0.045, 0.045, 1.0, 0.74, 0.24, 6); // amber bottom beacon
  for (const side of [-1, 1]) {
    relay.addBox(side * 0.44, 0, 0, 0.16, 0.022, 0.03, 0.86, 0.88, 0.92, 0);
    relay.addBox(side * 1.18, 0, 0, 0.66, 0.016, 0.28, 0.08, 0.20, 0.48, 2);
    relay.addBox(side * 1.18, 0, 0.29, 0.68, 0.022, 0.014, 0.86, 0.88, 0.92, 0);
    relay.addBox(side * 1.18, 0, -0.29, 0.68, 0.022, 0.014, 0.86, 0.88, 0.92, 0);
    relay.addBox(side * 1.88, 0, 0, 0.03, 0.035, 0.035, 0.2, 0.85, 1.0, 5); // wingtip nav beacons
  }

  // 1: Refueled Orbital Station Tug — Horizontal Cruiser + Radiators + Lit Windows + Sapphire Ion Engine
  const tug = new MeshPack();
  tug.addLathe([
    [0.92, 0.14], [0.84, 0.24], [0.74, 0.24], [0.68, 0.30], [-0.38, 0.30], [-0.46, 0.24], [-0.50, 0.16],
  ], 24, 0.92, 0.93, 0.95, 0);
  tug.addLathe([[0.94, 0.11], [0.90, 0.11]], 18, 0.2, 0.85, 1.0, 5); // docking cyan ring
  tug.addLathe([[0.28, 0.315], [-0.02, 0.315]], 24, 0.97, 0.74, 0.22, 1); // gold collar
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    tug.addBox(cos(a) * 0.31, 0.48, sin(a) * 0.31, 0.04, 0.04, 0.04, 1.0, 0.76, 0.28, 6); // lit amber windows
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + PI * 0.25;
    tug.addBox(cos(a) * 0.48, 0.02, sin(a) * 0.48, 0.22, 0.30, 0.014, 0.93, 0.95, 0.97, 0, 0, -a, 0); // white thermal radiators
  }
  tug.addLathe([[-0.50, 0.10], [-0.66, 0.19], [-0.88, 0.28]], 24, 0.22, 0.24, 0.28, 3);
  tug.addLathe([[-0.76, 0.24], [-0.86, 0.25]], 20, 0.25, 0.88, 1.0, 5); // glowing sapphire ion thruster core

  // 2: James-Webb-Style Golden Hexagonal Space Telescope (ZERO blue solar wings — iconic gold hex mirror + sunshield!)
  const webb = new MeshPack();
  // 3 stacked silver/rose-gold diamond sunshield layers
  for (let k = 0; k < 3; k++) {
    const y = -0.26 - k * 0.085;
    const s = 1.0 + k * 0.10;
    webb.addBox(0, y, 0, 0.74 * s, 0.010, 0.56 * s, 0.88, 0.84, 0.88, 0, 0, 0.785, 0);
  }
  // 7-segment honeycomb GOLDEN HEXAGONAL PRIMARY MIRROR!
  const hexPts = [[0, 0]];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    hexPts.push([cos(a) * 0.24, sin(a) * 0.24]);
  }
  for (const [hx, hy] of hexPts) {
    webb.addLathe([[0.05, 0.125], [-0.02, 0.125]], 6, 1.0, 0.78, 0.24, 1, PI * 0.5, 0, 0, hx, 0.16 + hy, 0.04);
  }
  // Mirror backplane & tripod secondary mirror boom
  webb.addBox(0, 0.16, -0.05, 0.32, 0.30, 0.04, 0.18, 0.20, 0.24, 3);
  webb.addBox(0, 0.42, 0.32, 0.014, 0.014, 0.36, 0.18, 0.20, 0.24, 3, -0.45, 0, 0);
  webb.addBox(-0.22, 0.04, 0.32, 0.014, 0.014, 0.36, 0.18, 0.20, 0.24, 3, 0.28, -0.35, 0);
  webb.addBox(0.22, 0.04, 0.32, 0.014, 0.014, 0.36, 0.18, 0.20, 0.24, 3, 0.28, 0.35, 0);
  webb.addLathe([[0.04, 0.08], [-0.02, 0.08]], 12, 1.0, 0.80, 0.30, 6, PI * 0.5, 0, 0, 0, 0.18, 0.64); // glowing gold secondary mirror
  webb.addBox(0, -0.46, 0, 0.04, 0.04, 0.04, 0.2, 0.85, 1.0, 5); // cyan telemetry beacon

  // 3: Cross-Truss Orbital Research Station (Twin White Modules + Amber Cupola Dome + Copper Arrays)
  const station = new MeshPack();
  // Main horizontal pressurized module
  station.addLathe([[0.64, 0.14], [0.56, 0.22], [-0.56, 0.22], [-0.64, 0.14]], 24, 0.92, 0.94, 0.96, 0, 0, 0, PI * 0.5);
  // Perpendicular crossing node module
  station.addLathe([[0.48, 0.14], [0.42, 0.20], [-0.42, 0.20], [-0.48, 0.14]], 24, 0.88, 0.90, 0.94, 0, PI * 0.5, 0, 0);
  // Glowing amber cupola observation dome on top
  station.addLathe([[0.32, 0.09], [0.24, 0.16], [0.18, 0.17]], 18, 1.0, 0.76, 0.28, 6);
  // Cyan docking airlock rings on ends
  station.addLathe([[0.66, 0.12], [0.62, 0.12]], 18, 0.2, 0.85, 1.0, 5, 0, 0, PI * 0.5);
  station.addLathe([[-0.62, 0.12], [-0.66, 0.12]], 18, 0.2, 0.85, 1.0, 5, 0, 0, PI * 0.5);
  // Twin compact copper-gold thermal wings
  for (const side of [-1, 1]) {
    station.addBox(side * 0.36, 0, 0.56, 0.14, 0.014, 0.32, 0.92, 0.62, 0.22, 1);
    station.addBox(side * 0.36, 0, -0.56, 0.14, 0.014, 0.32, 0.92, 0.62, 0.22, 1);
  }

  return [relay.finish(), tug.finish(), webb.finish(), station.finish()];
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
    const r = rr(rng, 16, 62);
    const ang0 = rr(rng, -0.95, 0.95);
    // Concentrate glittering micro-debris in upper orbital belt so Earth stays crisp
    const yOff = rr(rng, -1.8, 8.8);
    const speed = (0.042 / pow(r / 20, 0.5)) * (rng() < 0.15 ? -0.6 : 1);
    orbit[i * 4] = ang0; orbit[i * 4 + 1] = r; orbit[i * 4 + 2] = yOff; orbit[i * 4 + 3] = speed;
    misc[i * 4] = rr(rng, 0.018, 0.062);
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

    for (let i = 0; i < 14; i++) this.spawnDebris(false, i % 4);
  }

  spawnDebris(fromEdge = true, forcedType = null) {
    const type = forcedType !== null ? forcedType : ((this.rng() * 4) | 0);
    const z = rr(this.rng, -38, -13);
    const maxX = abs(z) * 0.42 + 3.5;
    const x = fromEdge ? -maxX - rr(this.rng, 1, 5) : rr(this.rng, -maxX, maxX);
    const y = rr(this.rng, -1.6, 5.8);
    const vx = rr(this.rng, 0.25, 0.58);
    const scale = rr(this.rng, 0.85, 1.15);
    const radius = 0.95 * scale;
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
    // Generous 1.85-unit tolerance so slight pointer drift never interrupts long-press repair!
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
    if (d.type === 0) { trx = 0.18; try_ = 0.25; trz = 0.02; }         // Relay Sat
    else if (d.type === 1) { trx = 0.08; try_ = 0.10; trz = -PI * 0.5; } // Rocket Tug cruising +X
    else if (d.type === 2) { trx = -0.18; try_ = 0.45; trz = 0.05; }   // Golden Hex Mirror Webb Telescope
    else if (d.type === 3) { trx = 0.22; try_ = -0.25; trz = 0.08; }   // Cross-Truss Research Station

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
    if (brokenCount < 10 && this.debris.length < 22 && this.spawnTimer <= 0) {
      this.spawnDebris(true);
      this.spawnTimer = 2.0;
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

          if (!d.dragMoved && !g.wasAlive) {
            d.holdTime += dt;
            if (d.holdTime > 0.14) {
              d.repair = clamp(d.repair + dt * 0.92, 0, 1);
              this.stabilizeAttitude(d, dt, 4.5);
              AudioEngine.setRepair(d.repair);
              if (d.repair >= 1.0) {
                d.state = 'alive';
                d.alive = 1.0;
                d.vx = d.type === 1 ? 0.88 : rr(this.rng, 0.26, 0.50);
                d.vy = 0; d.vz = 0;
                this.grab = null;
                AudioEngine.setTether(0);
                AudioEngine.setRepair(0);
                AudioEngine.playBootSuccess(clamp(d.x / 18, -0.8, 0.8));
                this.emitSparks(d.x, d.y, d.z, 22, d.vx * 0.3, 0.3, 0, false);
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
        d.y += sin(time * 0.55 + d.seed * TAU) * 0.003;
        const wrapX = abs(d.z) * 0.52 + 8;
        if (d.x > wrapX) d.x = -wrapX;
        if (d.x < -wrapX) d.x = wrapX;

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
        d.repair = max(0, d.repair - dt * 2.2);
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
