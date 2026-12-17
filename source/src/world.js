// ============================================================================
// Orbital World: Procedural Spacecraft Meshes, Micro-Debris, Tether & Re-entry
// ============================================================================
const SUN_DIR = (() => {
  const x = -0.64, y = 0.14, z = -0.755;
  const inv = 1 / hypot(x, y, z);
  return [x * inv, y * inv, z * inv];
})();

function buildDebrisArchetypes() {
  // 0: Defunct Gold-Foil Satellite with Dish & Torn Solar Wing
  const sat = new MeshPack();
  sat.addLathe([[0.32, 0.28], [0.28, 0.34], [-0.28, 0.34], [-0.32, 0.28]], 8, 0.96, 0.72, 0.22, 1); // gold foil bus
  sat.addLathe([[0.50, 0.22], [0.38, 0.08], [0.32, 0.05]], 12, 0.82, 0.85, 0.90, 0, 0.3, 0, 0); // dish
  sat.addBox(0, 0.52, 0, 0.015, 0.14, 0.015, 0.9, 0.9, 0.92, 0, 0.3, 0, 0); // feed horn
  sat.addBox(0.95, 0.0, 0.0, 0.58, 0.018, 0.26, 0.08, 0.16, 0.38, 2, 0.25, 0, 0.04); // intact solar wing
  sat.addBox(0.36, 0.0, 0.0, 0.14, 0.02, 0.03, 0.78, 0.8, 0.84, 0); // yoke
  sat.addBox(-0.62, 0.02, 0.04, 0.28, 0.018, 0.22, 0.08, 0.16, 0.38, 2, -0.35, 0.2, -0.22); // bent broken wing
  sat.addBox(-0.34, 0.0, 0.0, 0.12, 0.02, 0.03, 0.78, 0.8, 0.84, 0);

  // 1: Spent Rocket Upper Stage + Bell Nozzle
  const stage = new MeshPack();
  stage.addLathe([
    [0.72, 0.22], [0.64, 0.28], [0.15, 0.28], [0.12, 0.29],
    [-0.36, 0.29], [-0.42, 0.26], [-0.45, 0.16],
  ], 16, 0.86, 0.87, 0.89, 0); // white/alu tank
  stage.addLathe([[0.22, 0.295], [-0.04, 0.295]], 16, 0.95, 0.70, 0.20, 1); // gold foil band
  stage.addLathe([[-0.45, 0.10], [-0.62, 0.17], [-0.82, 0.25]], 16, 0.18, 0.19, 0.22, 3); // charred nozzle
  stage.addBox(0.29, 0.1, 0, 0.025, 0.42, 0.025, 0.7, 0.72, 0.76, 0); // raceway

  // 2: Torn Solar Panel Array + Truss
  const wing = new MeshPack();
  wing.addBox(0, 0, 0, 0.82, 0.018, 0.34, 0.07, 0.15, 0.36, 2);
  wing.addBox(0, 0, 0.35, 0.84, 0.025, 0.02, 0.78, 0.8, 0.85, 0);
  wing.addBox(0, 0, -0.35, 0.84, 0.025, 0.02, 0.78, 0.8, 0.85, 0);
  wing.addBox(-0.88, -0.05, 0, 0.18, 0.025, 0.03, 0.8, 0.82, 0.86, 0, 0, 0, 0.32);

  // 3: Fairing Shard / Astronaut Tool Fragment
  const shard = new MeshPack();
  shard.addBox(0, 0, 0, 0.36, 0.035, 0.28, 0.84, 0.85, 0.88, 0, 0.12, 0.2, -0.1);
  shard.addBox(0.18, 0.06, 0.08, 0.22, 0.022, 0.14, 0.96, 0.72, 0.22, 1, -0.25, 0.4, 0.15);
  shard.addBox(-0.22, -0.03, -0.12, 0.16, 0.03, 0.03, 0.85, 0.22, 0.18, 0, 0.4, 0.1, 0.3);

  return [sat.finish(), stage.finish(), wing.finish(), shard.finish()];
}

function buildDragSailMesh() {
  const sail = new MeshPack();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    const cx = cos(a) * 0.65, cz = sin(a) * 0.65;
    sail.addBox(cx, 0.0, cz, 0.56, 0.008, 0.42, 0.98, 0.76, 0.26, 4, 0.08, a, 0.05);
    sail.addBox(cx * 1.05, 0.015, cz * 1.05, 0.62, 0.012, 0.012, 0.82, 0.84, 0.88, 0, 0, -a, 0);
  }
  return sail.finish();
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

// ---- Interactive Orbital Debris World --------------------------------------
class SpaceWorld {
  constructor() {
    this.rng = mkRng(2099);
    this.debris = [];
    this.sparks = [];
    this.grab = null;
    this.holdTarget = null;
    this.hoverDebris = null;
    this.hasSweptOnce = false;
    this.spawnTimer = 1.5;

    for (let i = 0; i < 16; i++) this.spawnDebris(false);
  }

  spawnDebris(fromEdge = true) {
    const type = (this.rng() * 4) | 0;
    const z = rr(this.rng, -42, -13);
    const maxX = abs(z) * 0.44 + 4;
    const x = fromEdge ? -maxX - rr(this.rng, 1, 5) : rr(this.rng, -maxX, maxX);
    const y = rr(this.rng, -2.5, 6.2);
    const vx = rr(this.rng, 0.28, 0.68);
    const scale = type === 1 ? rr(this.rng, 0.72, 1.02) : rr(this.rng, 0.75, 1.15);
    const radius = (type === 0 || type === 2 ? 0.95 : 0.72) * scale;
    this.debris.push({
      type, x, y, z, vx, vy: rr(this.rng, -0.05, 0.05), vz: 0,
      rx: this.rng() * TAU, ry: this.rng() * TAU, rz: this.rng() * TAU,
      vrx: rr(this.rng, -0.45, 0.45), vry: rr(this.rng, -0.5, 0.5), vrz: rr(this.rng, -0.35, 0.35),
      scale, radius,
      state: 'orbit', // 'orbit' | 'held' | 'reentry' | 'sail_descent'
      heat: 0,
      sail: 0,
      holdTime: 0,
      sparkCd: 0,
      dragMoved: false,
      startX: x, startY: y,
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
    d.state = 'held';
    d.startX = d.x; d.startY = d.y;
    d.dragMoved = false;
    d.holdTime = 0;
    const ax = rayO[0] + rayD[0] * hit.t;
    const ay = rayO[1] + rayD[1] * hit.t;
    const az = rayO[2] + rayD[2] * hit.t;
    this.grab = {
      d, dist: hit.t,
      anchor: [ax, ay, az],
      target: [d.x, d.y, d.z],
      tension: 0,
    };
    this.hasSweptOnce = true;
    AudioEngine.playGrab();
    return true;
  }

  updatePointer(rayO, rayD) {
    if (!this.grab) return;
    const g = this.grab;
    const d = g.d;
    const wx = rayO[0] + rayD[0] * g.dist;
    const wy = rayO[1] + rayD[1] * g.dist;
    const wz = rayO[2] + rayD[2] * g.dist;
    g.anchor = [wx, wy, wz];
    const moved = hypot(wx - d.startX, wy - d.startY);
    if (moved > 0.75) d.dragMoved = true;

    // Pull debris toward cursor, curving downward toward Earth's atmospheric limb
    const downT = clamp((d.startY - wy) / 7.5, 0, 1);
    g.target = [wx, wy, lerp(wz, -30, downT * 0.45)];
    const pull = hypot(g.target[0] - d.x, g.target[1] - d.y, g.target[2] - d.z);
    g.tension = clamp(pull / 4.5, 0, 1);
    AudioEngine.setTether(g.tension);
  }

  endPointer() {
    if (!this.grab) return;
    const d = this.grab.d;
    this.grab = null;
    AudioEngine.setSail(0);

    const alt = earthAltitude(d.x, d.y, d.z);
    if (d.sail >= 0.98) {
      d.state = 'sail_descent';
      AudioEngine.playRelease(true);
      return;
    }
    if (alt < 17.5 || d.vy < -2.4) {
      d.state = 'reentry';
      d.vx = max(d.vx, 1.4);
      d.vy = min(d.vy, -3.2);
      d.vz = -1.6;
      AudioEngine.playRelease(true);
    } else {
      d.state = 'orbit';
      d.vx = clamp(d.vx, 0.25, 0.85);
      d.vy = clamp(d.vy, -0.15, 0.15);
      d.vz = 0;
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
        age: 0,
        life: rr(this.rng, 0.45, 1.1),
        size: rr(this.rng, 45, 110),
        r: warm ? 3.2 : 0.6,
        g: warm ? rr(this.rng, 1.1, 2.4) : 1.6,
        b: warm ? rr(this.rng, 0.25, 0.8) : 2.6,
      });
    }
  }

  update(dt, time) {
    // Keep orbital ring populated with fresh tumbling debris
    this.spawnTimer -= dt;
    if (this.debris.length < 15 && this.spawnTimer <= 0) {
      this.spawnDebris(true);
      this.spawnTimer = 1.6;
    }

    let maxHeat = 0;
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.rx += d.vrx * dt; d.ry += d.vry * dt; d.rz += d.vrz * dt;

      if (d.state === 'held') {
        const g = this.grab;
        if (g && g.d === d) {
          d.vx += ((g.target[0] - d.x) * 28 - d.vx * 7.5) * dt;
          d.vy += ((g.target[1] - d.y) * 28 - d.vy * 7.5) * dt;
          d.vz += ((g.target[2] - d.z) * 28 - d.vz * 7.5) * dt;
          d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;

          // Hold steady -> unfurl origami gold drag sail!
          if (!d.dragMoved) {
            d.holdTime += dt;
            if (d.holdTime > 0.22) {
              d.sail = clamp(d.sail + dt * 0.9, 0, 1);
              AudioEngine.setSail(d.sail);
              if (d.sail >= 1.0) {
                d.state = 'sail_descent';
                this.grab = null;
                AudioEngine.setTether(0);
                AudioEngine.setSail(0);
                AudioEngine.playRelease(true);
              }
            }
          } else {
            d.sail = max(0, d.sail - dt * 2.5);
          }
        }
      } else if (d.state === 'sail_descent') {
        d.vx = lerp(d.vx, 1.8, clamp(dt * 1.2, 0, 1));
        d.vy -= 2.4 * dt;
        d.vz -= 0.9 * dt;
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        if (earthAltitude(d.x, d.y, d.z) < 16.5) d.state = 'reentry';
      } else if (d.state === 'reentry') {
        d.vx += 1.6 * dt;
        d.vy -= 4.8 * dt;
        d.vz -= 1.4 * dt;
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      } else {
        // Serene Keplerian orbital drift
        d.sail = max(0, d.sail - dt * 2.2);
        d.x += d.vx * dt;
        d.y += d.vy * dt + sin(time * 0.4 + d.rx) * 0.002;
        const wrapX = abs(d.z) * 0.52 + 8;
        if (d.x > wrapX) d.x = -wrapX;
        if (d.x < -wrapX) d.x = wrapX;
      }

      // Compute atmospheric heating from true 3D altitude above Earth
      const alt = earthAltitude(d.x, d.y, d.z);
      const targetHeat = d.state === 'reentry' || alt < 16.5 ? clamp((17.0 - alt) / 10.5, 0, 1) : 0;
      d.heat = lerp(d.heat, targetHeat, clamp(dt * 6, 0, 1));
      maxHeat = max(maxHeat, d.heat);

      if (d.heat > 0.28) {
        d.sparkCd -= dt;
        if (d.sparkCd <= 0) {
          d.sparkCd = 0.045;
          this.emitSparks(d.x, d.y, d.z, 2, -d.vx * 0.4, -d.vy * 0.3, -d.vz * 0.4, true);
        }
      }

      // Shooting-star burn-up above the cloud tops
      if ((d.state === 'reentry' || d.state === 'sail_descent') && alt < 6.2) {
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
