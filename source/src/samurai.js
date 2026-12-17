// ============================================================================
// Hierarchically Rigged 20-Bone Samurai (THREE.SkinnedMesh + THREE.Skeleton)
// Anatomical proportions (1.80m), pleated Hakama, Kosode/Haori cloth rig,
// Kasa straw hat, Kote bracers & hip-mounted Daisho (Katana + Wakizashi)
// ============================================================================
import * as THREE from 'three';
import { sin, cos, sqrt, abs, min, max, PI, TAU, clamp } from './math.js';

const smooth = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

// SkinMesh builder emitting pos, nor, col, specRim(vec2), skinIndex(u16x4), skinWeight(f32x4)
class SkinBuilder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.mat = []; // spec, rim
    this.si = [];
    this.sw = [];
    this.idx = [];
  }
  get nv() { return this.pos.length / 3; }

  addV(x, y, z, nx, ny, nz, r, g, b, spec, rim, wPairs) {
    const idx = this.nv;
    const nl = Math.hypot(nx, ny, nz) || 1;
    this.pos.push(x, y, z);
    this.nor.push(nx / nl, ny / nl, nz / nl);
    this.col.push(r, g, b);
    this.mat.push(spec, rim);

    const bIdx = [0, 0, 0, 0];
    const bW = [0, 0, 0, 0];
    let sum = 0;
    for (let k = 0; k < min(4, wPairs.length); k++) {
      bIdx[k] = wPairs[k][0];
      bW[k] = max(0, wPairs[k][1]);
      sum += bW[k];
    }
    if (sum <= 1e-6) { bW[0] = 1; sum = 1; }
    for (let k = 0; k < 4; k++) bW[k] /= sum;
    this.si.push(bIdx[0], bIdx[1], bIdx[2], bIdx[3]);
    this.sw.push(bW[0], bW[1], bW[2], bW[3]);
    return idx;
  }

  tri(a, b, c) { this.idx.push(a, b, c); }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }

  // Skinned lathe with profile [r, y], optional pleats/ribs, and per-ring bone weights
  lathe(cx, cy, cz, pts, seg, cfg) {
    const {
      tiltX = 0, tiltZ = 0, sx = 1, sz = 1,
      ribAmp = 0, ribCount = 12, colorFn, spec = 0.06, rim = 0.28, weightFn,
    } = cfg;
    const cX = cos(tiltX), sX = sin(tiltX), cZ = cos(tiltZ), sZ = sin(tiltZ);
    const xf = (x, y, z, dir) => {
      const y1 = y * cX - z * sX, z1 = y * sX + z * cX;
      const x2 = x * cZ - y1 * sZ, y2 = x * sZ + y1 * cZ;
      return dir ? [x2, y2, z1] : [cx + x2, cy + y2, cz + z1];
    };
    const base = this.nv;
    for (let ip = 0; ip < pts.length; ip++) {
      const [r0, y0] = pts[ip];
      const pPrev = pts[max(0, ip - 1)], pNext = pts[min(pts.length - 1, ip + 1)];
      const dr = pNext[0] - pPrev[0], dy = pNext[1] - pPrev[1];
      const nl = Math.hypot(dy, -dr) || 1;
      const nr = dy / nl, ny = -dr / nl;
      const vFrac = ip / max(1, pts.length - 1);
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * TAU;
        const ca = cos(a), sa = sin(a);
        const rib = ribAmp !== 0 ? 1 + ribAmp * cos(a * ribCount) * min(r0 * 4.5, 1) : 1;
        const px = r0 * rib * ca * sx, pz = r0 * rib * sa * sz;
        const p = xf(px, y0, pz, false);
        const n = xf(nr * ca, ny, nr * sa, true);
        const [cr, cg, cb] = colorFn(p[0], p[1], p[2], a, vFrac, n[1]);
        const w = weightFn(p[0], p[1], p[2], vFrac);
        this.addV(p[0], p[1], p[2], n[0], n[1], n[2], cr, cg, cb, spec, rim, w);
      }
    }
    const row = seg + 1;
    for (let ip = 0; ip < pts.length - 1; ip++) {
      for (let s = 0; s < seg; s++) {
        const a = base + ip * row + s;
        this.quad(a, a + row, a + row + 1, a + 1);
      }
    }
  }

  // Skinned parallel-transport curved tube [x, y, z, rx, rz?]
  tube(pts, seg, cfg) {
    const { colorFn, spec = 0.08, rim = 0.25, weightFn, pleatAmp = 0, pleatCount = 6 } = cfg;
    const n = pts.length;
    if (n < 2) return;
    const base = this.nv;
    let rx = 1, ry = 0, rz = 0;
    for (let i = 0; i < n; i++) {
      const pPrev = pts[max(0, i - 1)], pNext = pts[min(n - 1, i + 1)];
      let tx = pNext[0] - pPrev[0], ty = pNext[1] - pPrev[1], tz = pNext[2] - pPrev[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      if (i === 0) {
        const ax0 = abs(ty) < 0.9 ? 0 : 1, ay0 = abs(ty) < 0.9 ? 1 : 0;
        rx = ay0 * tz; ry = -ax0 * tz; rz = ax0 * ty - ay0 * tx;
      } else {
        const d = rx * tx + ry * ty + rz * tz;
        rx -= d * tx; ry -= d * ty; rz -= d * tz;
      }
      const rl = Math.hypot(rx, ry, rz) || 1;
      rx /= rl; ry /= rl; rz /= rl;
      const ux = ty * rz - tz * ry, uy = tz * rx - tx * rz, uz = tx * ry - ty * rx;
      const [px, py, pz, rA, rB] = pts[i];
      const radX = rA, radZ = rB ?? rA;
      const vFrac = i / (n - 1);
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * TAU, ca = cos(a), sa = sin(a);
        const pFac = pleatAmp !== 0 ? 1 + pleatAmp * abs(cos(a * pleatCount * 0.5)) * smooth(0.15, 0.85, vFrac) : 1;
        const dx = rx * ca * radX * pFac + ux * sa * radZ * pFac;
        const dy = ry * ca * radX * pFac + uy * sa * radZ * pFac;
        const dz = rz * ca * radX * pFac + uz * sa * radZ * pFac;
        const vx = px + dx, vy = py + dy, vz = pz + dz;
        const nx = rx * ca + ux * sa, ny = ry * ca + uy * sa, nz = rz * ca + uz * sa;
        const [cr, cg, cb] = colorFn(vx, vy, vz, a, vFrac, ny);
        const w = weightFn(vx, vy, vz, vFrac);
        this.addV(vx, vy, vz, nx, ny, nz, cr, cg, cb, spec, rim, w);
      }
    }
    const row = seg + 1;
    for (let i = 0; i < n - 1; i++) {
      for (let s = 0; s < seg; s++) {
        const a = base + i * row + s;
        this.quad(a, a + 1, a + row + 1, a + row);
      }
    }
  }

  // Open draped Haori coat shell wrapping back + sides without pinching
  clothArc(rings, seg, aStart, aEnd, cfg) {
    const { colorFn, spec = 0.05, rim = 0.35, weightFn } = cfg;
    const base = this.nv;
    for (let j = 0; j < rings.length; j++) {
      const [y, rx, rz, cz, hemFlap] = rings[j];
      const vFrac = j / max(1, rings.length - 1);
      for (let i = 0; i <= seg; i++) {
        const u = i / seg;
        const ang = aStart + (aEnd - aStart) * u;
        const ca = cos(ang), sa = sin(ang);
        const fold = 1 + hemFlap * 0.06 * sin(ang * 5.0);
        const x = sin(ang) * rx * fold;
        const z = -cos(ang) * rz * fold + cz;
        const nx = x / max(rx, 0.05), nz = (z - cz) / max(rz, 0.05);
        const [cr, cg, cb] = colorFn(x, y, z, ang, vFrac, 0);
        const w = weightFn(x, y, z, vFrac);
        this.addV(x, y, z, nx, 0.08, nz, cr, cg, cb, spec, rim, w);
      }
    }
    const row = seg + 1;
    for (let j = 0; j < rings.length - 1; j++) {
      for (let i = 0; i < seg; i++) {
        const a = base + j * row + i;
        this.quad(a, a + row, a + row + 1, a + 1);
      }
    }
  }

  toBufferGeometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.mat, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setIndex(this.idx);
    return g;
  }
}

function createRiggedSamurai(material) {
  // 1. Hierarchical 20-Bone Skeleton
  const B = {
    hips: 0, spine: 1, chest: 2, neck: 3, head: 4,
    shoulderL: 5, upperArmL: 6, forearmL: 7, handL: 8,
    shoulderR: 9, upperArmR: 10, forearmR: 11, handR: 12,
    thighL: 13, shinL: 14, footL: 15,
    thighR: 16, shinR: 17, footR: 18,
    haoriBack: 19, haoriTip: 20,
  };

  const bones = Array.from({ length: 21 }, () => new THREE.Bone());
  const link = (p, c, x, y, z) => { bones[p].add(bones[c]); bones[c].position.set(x, y, z); };

  bones[B.hips].position.set(0, 0.94, 0);
  link(B.hips, B.spine, 0, 0.14, 0);
  link(B.spine, B.chest, 0, 0.22, 0);
  link(B.chest, B.neck, 0, 0.16, 0);
  link(B.neck, B.head, 0, 0.10, 0.01);

  link(B.chest, B.shoulderL, -0.15, 0.12, 0);
  link(B.shoulderL, B.upperArmL, -0.055, -0.02, 0);
  link(B.upperArmL, B.forearmL, -0.015, -0.25, 0.01);
  link(B.forearmL, B.handL, 0.01, -0.24, 0.03);

  link(B.chest, B.shoulderR, 0.15, 0.12, 0);
  link(B.shoulderR, B.upperArmR, 0.055, -0.02, 0);
  link(B.upperArmR, B.forearmR, 0.015, -0.25, 0.01);
  link(B.forearmR, B.handR, -0.01, -0.24, 0.03);

  link(B.hips, B.thighL, -0.10, -0.02, 0);
  link(B.thighL, B.shinL, 0, -0.43, 0);
  link(B.shinL, B.footL, 0, -0.41, 0);

  link(B.hips, B.thighR, 0.10, -0.02, 0);
  link(B.thighR, B.shinR, 0, -0.43, 0);
  link(B.shinR, B.footR, 0, -0.41, 0);

  link(B.chest, B.haoriBack, 0, 0.05, -0.09);
  link(B.haoriBack, B.haoriTip, 0, -0.34, -0.04);

  const m = new SkinBuilder();

  // ---- Color Palettes (linear HDR-ready albedos tuned for Woolgathering lighting) ----
  const cSkin = [0.28, 0.175, 0.125];
  const cHair = [0.024, 0.022, 0.028];
  const cKosode = [0.036, 0.052, 0.088];
  const cHaori = [0.026, 0.034, 0.052];
  const cHakama = [0.022, 0.026, 0.040];
  const cObi = [0.135, 0.032, 0.035];
  const cArmor = [0.048, 0.046, 0.056];
  const cGold = [0.34, 0.24, 0.09];
  const cStraw = [0.22, 0.155, 0.080];
  const cCord = [0.095, 0.024, 0.026];

  const torsoW = (_, y) => {
    const tS = smooth(0.92, 1.12, y), tC = smooth(1.12, 1.38, y);
    if (y < 1.12) return [[B.hips, 1 - tS], [B.spine, tS]];
    return [[B.spine, 1 - tC], [B.chest, tC]];
  };

  // 2. Sculpted Anatomical Torso (Kosode jacket + Crimson Obi sash + collar fold)
  m.lathe(0, 0, 0, [
    [0.001, 0.86],
    [0.148, 0.88],
    [0.162, 0.96], // Obi lower
    [0.158, 1.04], // Obi upper
    [0.154, 1.14], // tapered waist
    [0.178, 1.30], // chest / pectorals
    [0.186, 1.41], // shoulders span
    [0.125, 1.46], // tailored kimono collar
    [0.068, 1.50],
    [0.001, 1.50],
  ], 32, {
    sx: 1.16, sz: 0.78, spec: 0.07, rim: 0.30,
    colorFn: (x, y, z) => {
      if (y >= 0.95 && y <= 1.055) return cObi;
      if (y >= 1.41 && z > 0.01 && abs(x) < 0.06) return [0.72, 0.70, 0.66]; // white juban under-collar
      return cKosode;
    },
    weightFn: torsoW,
  });

  // 3. Open-Front Draped Haori Coat & Flowing Cloth Tails (Skinned to Chest -> HaoriBack -> HaoriTip)
  m.clothArc([
    [1.45, 0.145, 0.115, 0.00, 0.0],
    [1.34, 0.205, 0.148, -0.01, 0.2],
    [1.14, 0.202, 0.155, -0.02, 0.45],
    [0.92, 0.228, 0.180, -0.04, 0.8],
    [0.68, 0.260, 0.215, -0.06, 1.15],
  ], 24, -PI * 0.86, PI * 0.86, {
    spec: 0.05, rim: 0.38,
    colorFn: (_, y, z) => {
      const sheen = 0.90 + 0.18 * smooth(0.68, 1.45, y) - 0.12 * smooth(-0.08, 0.06, z);
      return [cHaori[0] * sheen, cHaori[1] * sheen, cHaori[2] * sheen];
    },
    weightFn: (_, y, z) => {
      if (y >= 1.24) return [[B.chest, 1]];
      if (y >= 0.96) {
        const wB = smooth(1.24, 0.96, y) * (z < 0 ? 1.0 : 0.45);
        return [[B.chest, 1 - wB], [B.haoriBack, wB]];
      }
      const wT = smooth(0.96, 0.68, y);
      return [[B.haoriBack, 1 - wT], [B.haoriTip, wT]];
    },
  });

  // 4. Anatomically Sculpted Head, Neck, Hair Chonmage Topknot & Bamboo Kasa Hat (Neck -> Head)
  m.lathe(0, 0, 0.01, [
    [0.001, 1.44],
    [0.054, 1.46], // neck base
    [0.050, 1.54], // neck mid
    [0.066, 1.58], // jaw line
    [0.082, 1.64], // cheekbones
    [0.084, 1.70], // brow
    [0.072, 1.76], // cranium
    [0.025, 1.79], // crown
    [0.001, 1.80],
  ], 24, {
    sx: 0.90, sz: 1.04, spec: 0.04, rim: 0.20,
    colorFn: (_, y, z) => {
      const isHair = y > 1.70 || (z < 0.02 && y > 1.57);
      return isHair ? cHair : cSkin;
    },
    weightFn: (_, y) => {
      const wH = smooth(1.48, 1.60, y);
      return [[B.neck, 1 - wH], [B.head, wH]];
    },
  });
  // Topknot chonmage
  m.tube([
    [0, 1.77, -0.02, 0.022],
    [0, 1.81, -0.04, 0.018],
    [0, 1.82,  0.02, 0.016],
  ], 10, {
    colorFn: () => cHair, spec: 0.08, rim: 0.15,
    weightFn: () => [[B.head, 1]],
  });

  // Woven Straw Conical Kasa Hat (wide ribbed straw dome, dark inner shadow, finial tie, chin cord)
  m.lathe(0, 1.71, 0.015, [
    [0.001,  0.220],
    [0.022,  0.214],
    [0.032,  0.194],
    [0.022,  0.180],
    [0.145,  0.118],
    [0.305,  0.036],
    [0.435, -0.040],
    [0.468, -0.068],
    [0.472, -0.076],
    [0.445, -0.080],
    [0.335, -0.056],
    [0.145,  0.002],
    [0.001,  0.040],
  ], 48, {
    tiltX: -0.07, sx: 1.01, sz: 1.03, ribAmp: 0.022, ribCount: 28, spec: 0.09, rim: 0.25,
    colorFn: (x, y, z, a, _, ny) => {
      const weave = 0.85 + 0.24 * sin(a * 28.0);
      const isKnot = y > 1.88 && Math.hypot(x, z - 0.015) < 0.042;
      if (isKnot) return cCord;
      const top = smooth(-0.1, 0.25, ny);
      return [
        (0.05 + (cStraw[0] * weave - 0.05) * top),
        (0.035 + (cStraw[1] * weave - 0.035) * top),
        (0.02 + (cStraw[2] * weave - 0.02) * top),
      ];
    },
    weightFn: () => [[B.head, 1]],
  });
  // Kasa chin strap cord (himo)
  m.tube([
    [-0.105, 1.71, 0.02, 0.006],
    [-0.088, 1.63, 0.04, 0.006],
    [-0.042, 1.56, 0.07, 0.006],
    [0.000,  1.545, 0.075, 0.007],
    [0.042,  1.56, 0.07, 0.006],
    [0.088,  1.63, 0.04, 0.006],
    [0.105,  1.71, 0.02, 0.006],
  ], 8, {
    colorFn: () => cCord, spec: 0.04, rim: 0.15,
    weightFn: () => [[B.head, 1]],
  });

  // 5. Left & Right Arms: Sode Pauldron + Draped Kosode Sleeve + Kote Bracer + Sculpted Hand
  for (const side of [-1, 1]) {
    const sh = side < 0 ? B.shoulderL : B.shoulderR;
    const ua = side < 0 ? B.upperArmL : B.upperArmR;
    const fa = side < 0 ? B.forearmL : B.forearmR;
    const hd = side < 0 ? B.handL : B.handR;
    const sx = side * 0.195;

    // Shoulder Sode layered armor plate
    m.clothArc([
      [1.42, 0.068, 0.082, 0.0, 0.0],
      [1.33, 0.086, 0.095, 0.0, 0.0],
      [1.24, 0.090, 0.098, 0.0, 0.0],
    ], 12, side < 0 ? -PI * 0.92 : -PI * 0.08, side < 0 ? -PI * 0.08 : PI * 0.92, {
      spec: 0.28, rim: 0.22,
      colorFn: (_, y) => (sin(y * 120) > 0.65 ? cCord : cArmor),
      weightFn: () => [[B.chest, 0.35], [sh, 0.65]],
    });

    // Sculpted Arm: draped sleeve upper + tight wrapped Kote forearm + rounded hand
    m.tube([
      [sx * 0.92, 1.38, 0.00, 0.056],
      [sx * 1.06, 1.27, 0.00, 0.072],
      [sx * 1.12, 1.15, 0.01, 0.076],
      [sx * 1.13, 1.07, 0.02, 0.044], // elbow taper
      [sx * 1.14, 0.96, 0.035, 0.040], // Kote forearm
      [sx * 1.13, 0.87, 0.048, 0.031], // wrist
      [sx * 1.11, 0.82, 0.056, 0.028, 0.022], // palm
      [sx * 1.10, 0.77, 0.062, 0.018, 0.014], // fingers
    ], 14, {
      spec: 0.09, rim: 0.26,
      colorFn: (_, y) => {
        if (y < 0.86) return cSkin;
        if (y < 1.06) return cArmor;
        return cKosode;
      },
      weightFn: (_, y) => {
        if (y > 1.30) return [[sh, 0.5], [ua, 0.5]];
        if (y > 1.14) return [[ua, 1]];
        if (y > 1.04) {
          const t = smooth(1.14, 1.04, y);
          return [[ua, 1 - t], [fa, t]];
        }
        if (y > 0.87) return [[fa, 1]];
        const th = smooth(0.87, 0.82, y);
        return [[fa, 1 - th], [hd, th]];
      },
    });
  }

  // 6. Sculpted 5-Pleat Wide Hakama Trousers + Tied Kyahan Shin Wraps + Tabi & Waraji Sandals
  for (const side of [-1, 1]) {
    const th = side < 0 ? B.thighL : B.thighR;
    const sn = side < 0 ? B.shinL : B.shinR;
    const ft = side < 0 ? B.footL : B.footR;
    const sx = side * 0.102;

    // Wide pleated Hakama upper leg (hips -> thigh -> shin knee blend)
    m.tube([
      [sx, 0.94, 0.00, 0.125, 0.120],
      [sx, 0.76, 0.005, 0.132, 0.128],
      [sx, 0.56, 0.01, 0.118, 0.114],
      [sx, 0.38, 0.005, 0.072, 0.070],
      [sx, 0.34, 0.00, 0.048, 0.048],
    ], 18, {
      pleatAmp: 0.085, pleatCount: 10, spec: 0.05, rim: 0.30,
      colorFn: (_, y, z, a) => {
        const fold = 0.88 + 0.18 * cos(a * 5.0);
        return [cHakama[0] * fold, cHakama[1] * fold, cHakama[2] * fold];
      },
      weightFn: (_, y) => {
        if (y > 0.86) {
          const t = smooth(0.95, 0.82, y);
          return [[B.hips, 1 - t], [th, t]];
        }
        if (y > 0.58) return [[th, 1]];
        const tk = smooth(0.58, 0.40, y);
        return [[th, 1 - tk], [sn, tk]];
      },
    });

    // Wrapped Kyahan Shin Guards + Tabi Sock & Woven Straw Waraji Sandal
    m.tube([
      [sx, 0.37, 0.00, 0.052],
      [sx, 0.24, 0.00, 0.046],
      [sx, 0.12, 0.00, 0.040],
      [sx, 0.075, 0.02, 0.042], // ankle
      [sx, 0.040, 0.08, 0.045, 0.036], // arch
      [sx, 0.025, 0.15, 0.044, 0.028], // toe cap
      [sx, 0.015, 0.175, 0.018, 0.012],
    ], 14, {
      spec: 0.06, rim: 0.18,
      colorFn: (_, y) => {
        if (y < 0.028) return cStraw;
        if (y < 0.09) return [0.76, 0.74, 0.70]; // white tabi foot wrap
        return [0.034, 0.032, 0.038]; // kyahan shin guard
      },
      weightFn: (_, y) => {
        if (y > 0.12) return [[sn, 1]];
        const tf = smooth(0.12, 0.06, y);
        return [[sn, 1 - tf], [ft, tf]];
      },
    });
  }

  // 7. Hip-Slung Paired Daisho (Katana + Wakizashi tucked cleanly through Left Obi Sash)
  const addBlade = (pts, tsubaPt) => {
    m.tube(pts, 10, {
      spec: 0.42, rim: 0.22,
      colorFn: (_, y, z) => (z > tsubaPt[2] ? cCord : [0.022, 0.020, 0.026]), // hilt ito cord vs lacquered saya
      weightFn: () => [[B.hips, 0.78], [B.spine, 0.22]],
    });
    // Bronze circular Tsuba handguard
    const [tx, ty, tz] = tsubaPt;
    m.lathe(tx, ty, tz, [
      [0.001, -0.006],
      [0.046, -0.006],
      [0.048,  0.000],
      [0.046,  0.006],
      [0.001,  0.006],
    ], 16, {
      tiltX: 1.32, spec: 0.55, rim: 0.2,
      colorFn: () => cGold,
      weightFn: () => [[B.hips, 0.78], [B.spine, 0.22]],
    });
  };
  // Long Katana curving cleanly along left hip
  addBlade([
    [-0.185, 0.80, -0.48, 0.014],
    [-0.195, 0.90, -0.18, 0.016],
    [-0.190, 0.98,  0.10, 0.017],
    [-0.178, 1.07,  0.34, 0.014], // hilt pommel (Kashira) forward left
  ], [-0.190, 0.99, 0.11]);

  // Companion short Wakizashi
  addBlade([
    [-0.172, 0.90, -0.16, 0.012],
    [-0.175, 0.95,  0.02, 0.013],
    [-0.165, 1.02,  0.22, 0.012],
  ], [-0.173, 0.96, 0.05]);

  const geom = m.toBufferGeometry();
  const mesh = new THREE.SkinnedMesh(geom, material);
  mesh.frustumCulled = false;

  const skeleton = new THREE.Skeleton(bones);
  mesh.add(bones[0]);
  mesh.updateMatrixWorld(true);
  mesh.bind(skeleton);

  return { mesh, bones, skeleton, B };
}

// Smooth biomechanical Samurai skeletal animation (idle stance + wind gusts + stride/sprint)
function updateSamuraiRig(rig, dt, time, walkPhase, walkBlend, slopeFwd, windGust) {
  const { bones, B } = rig;
  const sinP = sin(walkPhase);
  const cosP = cos(walkPhase);
  const wb = walkBlend;
  const idle = 1 - wb;

  const breath = sin(time * 1.6);
  const wind = clamp(windGust, 0, 1.4);

  // Hips / Pelvis bounce, sway & hero stance
  bones[B.hips].position.y = 0.94 + abs(sinP) * 0.042 * wb + breath * 0.005 * idle;
  bones[B.hips].position.x = sinP * 0.016 * wb;
  bones[B.hips].rotation.set(0.03 * wb, sinP * 0.06 * wb + 0.08 * idle, sinP * 0.025 * wb);

  // Spine & Chest counter-twist + breathing + slope lean
  bones[B.spine].rotation.set(0.05 * wb + slopeFwd * 0.25, -sinP * 0.08 * wb - 0.05 * idle, 0);
  bones[B.chest].rotation.set(breath * 0.015 * idle + 0.04 * wb, -sinP * 0.06 * wb, 0);

  // Calm horizon head scan when idle, steady gaze when walking
  bones[B.neck].rotation.set(0.04 * idle, sin(time * 0.42) * 0.14 * idle, 0);
  bones[B.head].rotation.set(0.05 * idle - breath * 0.01, sin(time * 0.35 + 0.5) * 0.10 * idle, 0);

  // Right arm: poised relaxed idle -> natural rhythmic swing while walking
  const rArm = -sinP * 0.48 * wb + 0.06 * idle;
  bones[B.shoulderR].rotation.set(0, 0, -0.06 - 0.04 * wb);
  bones[B.upperArmR].rotation.set(rArm, 0, 0.10);
  bones[B.forearmR].rotation.set(-0.22 - max(0, rArm) * 0.55 - 0.15 * wb, 0, -0.04);
  bones[B.handR].rotation.set(0, 0, -0.08);

  // Left arm: thumb poised gently near Katana Tsuba guard in idle, steadies scabbard in walk
  bones[B.shoulderL].rotation.set(0, 0, 0.06);
  bones[B.upperArmL].rotation.set(0.10 * idle + sinP * 0.18 * wb, 0.14, -0.14);
  bones[B.forearmL].rotation.set(-0.52 * idle - 0.38 * wb - max(0, sinP) * 0.15 * wb, -0.18, 0.10);
  bones[B.handL].rotation.set(0, 0, 0.12);

  // Left & Right Legs: hero wide planted idle + articulated knee flexion & ankle push-off
  const strideL = sinP * 0.48 * wb;
  const kneeL = (max(-sinP, 0) * 0.72 + max(sinP, 0) * 0.14) * wb + 0.06 * idle;
  const footL = (-sinP * 0.28 + max(-cosP, 0) * 0.22) * wb - 0.04 * idle;
  bones[B.thighL].rotation.set(-strideL - 0.05 * idle, 0.06 * idle, -0.04 * idle);
  bones[B.shinL].rotation.set(kneeL, 0, 0);
  bones[B.footL].rotation.set(footL, 0, 0);

  const strideR = -sinP * 0.48 * wb;
  const kneeR = (max(sinP, 0) * 0.72 + max(-sinP, 0) * 0.14) * wb + 0.04 * idle;
  const footR = (sinP * 0.28 + max(cosP, 0) * 0.22) * wb - 0.02 * idle;
  bones[B.thighR].rotation.set(-strideR + 0.04 * idle, -0.08 * idle, 0.04 * idle);
  bones[B.shinR].rotation.set(kneeR, 0, 0);
  bones[B.footR].rotation.set(footR, 0, 0);

  // Wind-driven flowing Haori coat tails
  const flap = 0.08 + wind * 0.16 + 0.20 * wb + sin(time * 3.4) * (0.06 + wind * 0.10);
  const flapTip = 0.05 + wind * 0.18 + cos(time * 4.7) * (0.08 + wind * 0.12);
  bones[B.haoriBack].rotation.set(flap, sin(time * 1.9) * 0.05 * wind, sin(time * 2.3) * 0.04 * wind);
  bones[B.haoriTip].rotation.set(flapTip, sin(time * 2.6) * 0.06 * wind, 0);

  rig.mesh.updateMatrixWorld(true);
}

export { createRiggedSamurai, updateSamuraiRig };
