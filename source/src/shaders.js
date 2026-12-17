// ============================================================================
// WGSL shaders: Infinite Terrain, Woolgathering Grass & Daisies, Granite Sanctuary
// ============================================================================

const W_COMMON = /*wgsl*/`
struct U {
  vp: mat4x4f,       // 0..15
  cam: vec4f,        // 16..19: xyz = camera pos, w = time
  camFwd: vec4f,     // 20..23: xyz = fwd, w = tanHalfFov
  camRight: vec4f,   // 24..27: xyz = right, w = aspect
  camUp: vec4f,      // 28..31: xyz = up, w = drawDist
  sunDir: vec4f,     // 32..35: xyz = dir to sun, w = sunRad
  params: vec4f,     // 36..39: x = exposure, y = bloom, z = wind, w = dayLight
  sanctuary: vec4f,  // 40..43: xyz = lantern fire pos, w = lanternGlow
  tod: vec4f,        // 44..47: x = tod [0..1), y = hours [0..24), z = sunVis, w = moonVis
  poke: vec4f,       // 48..51: xy = grass wake/poke XZ, z = poke strength, w = unused
  moonDir: vec4f,    // 52..55: xyz = dir to moon, w = moonRad
  terrainOff: vec4f, // 56..59: xy = grid snap offset, z = climateWind, w = focusDist
};

struct Pal {
  skyTop: vec3f,
  skyHor: vec3f,
  sunCol: vec3f,
  haloCol: vec3f,
  mtnForest: vec3f,
  mtnRock: vec3f,
  mistCol: vec3f,
  grassLush: vec3f,
  grassDry: vec3f,
  grassTip: vec3f,
  cloudCol: vec3f,
  emberCol: vec3f,
  sunAmb: f32,
  starVis: f32,
  horBand: f32,
  cloudCov: f32,
  mistAmt: f32,
};

fn h12(p: vec2f) -> f32 {
  var q = fract(p * vec2f(123.34, 456.21));
  q += dot(q, q + 45.32);
  return fract(q.x * q.y);
}
fn vn2(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(h12(i), h12(i + vec2f(1.0, 0.0)), u.x),
    mix(h12(i + vec2f(0.0, 1.0)), h12(i + vec2f(1.0, 1.0)), u.x),
    u.y
  );
}
fn fbm2(p: vec2f, n: i32) -> f32 {
  var s = 0.0; var a = 0.5; var q = p; var norm = 0.0;
  for (var i = 0; i < n; i++) {
    s += a * vn2(q);
    norm += a;
    q = mat2x2f(1.6, -1.2, 1.2, 1.6) * q + vec2f(13.7, 29.3);
    a *= 0.5;
  }
  return s / norm;
}
fn ridge2(p: vec2f, n: i32) -> f32 {
  var s = 0.0; var a = 0.5; var q = p; var norm = 0.0;
  for (var i = 0; i < n; i++) {
    let v = 1.0 - abs(vn2(q) * 2.0 - 1.0);
    s += a * v * v;
    norm += a;
    q = mat2x2f(1.65, -1.15, 1.15, 1.65) * q + vec2f(11.7, 23.3);
    a *= 0.5;
  }
  return s / norm;
}

// Exact GPU mirror of CPU terrainY(x, z) so infinite walk & grass never drift
fn terrainY(x: f32, z: f32) -> f32 {
  let worldRoll = (fbm2(vec2f(x * 0.0085 + 7.1, z * 0.0085 + 3.4), 3) - 0.5) * 14.0;
  let fgRoll = (fbm2(vec2f(x * 0.024 + 2.1, z * 0.024 - 1.4), 3) - 0.5) * 2.2;
  let micro = (vn2(vec2f(x * 0.16, z * 0.16)) - 0.5) * 0.22;
  let dRonin = length(vec2f(x + 2.4, z + 11.5)) / 16.0;
  let roninMound = exp(-(dRonin * dRonin)) * 0.95;
  let valleyDip = -9.0 * smoothstep(-22.0, -65.0, z) * (1.0 - smoothstep(-145.0, -210.0, z));

  let mz = (z + 245.0) / 72.0;
  let zMask = exp(-mz * mz);
  let mx = (x + 115.0) / 195.0;
  let xExp = select(mx * 0.88, mx * 1.4, x < -115.0);
  let xShape = exp(-(xExp * xExp));
  let crag = ridge2(vec2f(x * 0.011 + 4.3, z * 0.011 - 2.1), 6);
  let subCrag = ridge2(vec2f(x * 0.032 - 1.7, z * 0.032 + 5.1), 4);
  let mtnDetail = 0.68 + 0.32 * crag + 0.12 * subCrag;
  let mountain = 96.0 * zMask * xShape * mtnDetail;

  let distXZ = length(vec2f(x, z));
  let farHills = max(0.0, ridge2(vec2f(x * 0.0045 - 9.2, z * 0.0045 + 6.3), 4) - 0.38) * 62.0 * smoothstep(220.0, 420.0, distXZ);
  let startBlend = 1.0 - smoothstep(25.0, 110.0, length(vec2f(x, z + 10.0)));
  return worldRoll * (1.0 - startBlend * 0.85) + (fgRoll + micro) * (0.4 + 0.6 * startBlend) + roninMound + valleyDip + mountain + farHills;
}

fn terrainN(x: f32, z: f32) -> vec3f {
  let e = 0.55;
  let hx = terrainY(x - e, z) - terrainY(x + e, z);
  let hz = terrainY(x, z - e) - terrainY(x, z + e);
  return normalize(vec3f(hx, 2.0 * e, hz));
}

fn gustAt(p: vec2f, time: f32) -> f32 {
  let wDir = normalize(vec2f(0.92, 0.36));
  let perp = vec2f(-wDir.y, wDir.x);
  let w = dot(p, wDir);
  let u = dot(p, perp);
  let g1 = 0.5 + 0.5 * sin(w * 0.14 - time * 1.95 + sin(u * 0.11 + time * 0.35) * 1.6);
  let g2 = vn2(p * 0.065 - wDir * (time * 0.95));
  let g3 = vn2(p * 0.16 - wDir * (time * 1.75) + vec2f(5.1, 2.3));
  return clamp((g1 * 0.48 + g2 * 0.34 + g3 * 0.18) * 1.15, 0.02, 1.45);
}

fn lanternLit(wPos: vec3f, n: vec3f, time: f32) -> vec3f {
  let glow = u.sanctuary.w;
  if (glow < 0.01) { return vec3f(0.0); }
  let toL = u.sanctuary.xyz - wPos;
  let d2 = dot(toL, toL);
  if (d2 > 180.0) { return vec3f(0.0); }
  let d = sqrt(max(d2, 0.04));
  let lDir = toL / d;
  let flicker = 0.90 + 0.10 * sin(time * 7.3) * cos(time * 11.1);
  let atten = glow * flicker / (1.0 + d2 * 0.18);
  let diff = max(dot(n, lDir), 0.18);
  return vec3f(2.45, 1.25, 0.42) * atten * diff;
}

fn palKey(idx: i32) -> Pal {
  // 0: 00:00 Clear Crisp Midnight (dark indigo night sky, bright stars, cool nocturnal valley mist)
  if (idx == 0) {
    return Pal(
      vec3f(0.005, 0.012, 0.028), vec3f(0.016, 0.038, 0.068),
      vec3f(0.90, 0.94, 1.00), vec3f(0.14, 0.24, 0.36),
      vec3f(0.008, 0.016, 0.024), vec3f(0.016, 0.024, 0.038),
      vec3f(0.022, 0.044, 0.068), vec3f(0.005, 0.012, 0.014),
      vec3f(0.010, 0.016, 0.018), vec3f(0.14, 0.24, 0.34),
      vec3f(0.025, 0.042, 0.068), vec3f(0.28, 0.68, 0.72),
      0.05, 1.00, 0.12, 0.14, 0.65
    );
  }
  // 1: 05:45 Misty Amber Dawn (cool twilight top, warm rose-amber sunrise, thick low morning valley mist)
  if (idx == 1) {
    return Pal(
      vec3f(0.048, 0.125, 0.285), vec3f(1.22, 0.56, 0.22),
      vec3f(2.95, 1.32, 0.45), vec3f(1.32, 0.54, 0.18),
      vec3f(0.038, 0.058, 0.072), vec3f(0.14, 0.11, 0.12),
      vec3f(0.68, 0.38, 0.22), vec3f(0.022, 0.042, 0.016),
      vec3f(0.048, 0.045, 0.018), vec3f(0.95, 0.44, 0.14),
      vec3f(0.95, 0.54, 0.36), vec3f(0.95, 0.58, 0.24),
      0.38, 0.08, 0.90, 0.26, 0.88
    );
  }
  // 2: 08:30 Warm Crisp Morning (warm golden-peach morning sun horizon fading into clear morning blue)
  if (idx == 2) {
    return Pal(
      vec3f(0.14, 0.42, 0.88), vec3f(1.08, 0.84, 0.68),
      vec3f(3.40, 2.55, 1.70), vec3f(1.18, 0.84, 0.56),
      vec3f(0.068, 0.155, 0.082), vec3f(0.28, 0.25, 0.24),
      vec3f(0.92, 0.78, 0.68), vec3f(0.052, 0.142, 0.022),
      vec3f(0.135, 0.120, 0.034), vec3f(0.65, 0.62, 0.22),
      vec3f(1.25, 1.10, 0.96), vec3f(1.00, 0.90, 0.72),
      0.95, 0.0, 0.40, 0.18, 0.50
    );
  }
  // 3: 12:30 Bright Azure Midday (vivid sunny sky, bright white cumulus clouds, sunlit hills)
  if (idx == 3) {
    return Pal(
      vec3f(0.085, 0.44, 1.05), vec3f(0.58, 0.84, 1.08),
      vec3f(4.20, 3.90, 3.35), vec3f(1.12, 1.12, 1.08),
      vec3f(0.058, 0.195, 0.075), vec3f(0.32, 0.33, 0.34),
      vec3f(0.62, 0.82, 0.98), vec3f(0.062, 0.185, 0.022),
      vec3f(0.175, 0.160, 0.038), vec3f(0.55, 0.78, 0.16),
      vec3f(1.62, 1.65, 1.68), vec3f(0.98, 1.00, 0.78),
      1.32, 0.0, 0.05, 0.24, 0.14
    );
  }
  // 4: 15:30 Golden Afternoon Breeze (warm cobalt sky, golden sunlit clouds & breezy golden-green slopes)
  if (idx == 4) {
    return Pal(
      vec3f(0.10, 0.34, 0.82), vec3f(0.78, 0.72, 0.62),
      vec3f(3.40, 2.55, 1.65), vec3f(1.12, 0.78, 0.48),
      vec3f(0.064, 0.148, 0.072), vec3f(0.28, 0.24, 0.21),
      vec3f(0.72, 0.64, 0.54), vec3f(0.050, 0.138, 0.020),
      vec3f(0.145, 0.125, 0.032), vec3f(0.62, 0.56, 0.18),
      vec3f(1.12, 0.98, 0.82), vec3f(1.00, 0.82, 0.52),
      0.98, 0.0, 0.26, 0.36, 0.24
    );
  }
  // 5: 18:15 Dramatic Sunset (deep dusk violet top, fiery crimson-orange sunset clouds & evening breeze)
  if (idx == 5) {
    return Pal(
      vec3f(0.055, 0.075, 0.190), vec3f(1.45, 0.30, 0.09),
      vec3f(2.75, 0.68, 0.16), vec3f(1.42, 0.36, 0.10),
      vec3f(0.028, 0.032, 0.048), vec3f(0.16, 0.080, 0.065),
      vec3f(0.46, 0.16, 0.10), vec3f(0.012, 0.018, 0.008),
      vec3f(0.028, 0.022, 0.010), vec3f(0.86, 0.20, 0.06),
      vec3f(1.10, 0.38, 0.26), vec3f(0.92, 0.24, 0.08),
      0.28, 0.06, 0.85, 0.44, 0.46
    );
  }
  // 6: 20:00 Blue Hour Twilight (cobalt twilight + cool misty valley & silver rising moon)
  return Pal(
    vec3f(0.018, 0.042, 0.105), vec3f(0.095, 0.155, 0.240),
    vec3f(0.98, 1.00, 0.96), vec3f(0.24, 0.34, 0.45),
    vec3f(0.016, 0.032, 0.052), vec3f(0.042, 0.065, 0.098),
    vec3f(0.078, 0.130, 0.195), vec3f(0.009, 0.016, 0.018),
    vec3f(0.016, 0.022, 0.024), vec3f(0.26, 0.35, 0.44),
    vec3f(0.11, 0.15, 0.22), vec3f(0.45, 0.62, 0.76),
    0.09, 0.56, 0.22, 0.20, 0.55
  );
}

fn mixPal(a: Pal, b: Pal, w: f32) -> Pal {
  let t = w * w * (3.0 - 2.0 * w);
  return Pal(
    mix(a.skyTop, b.skyTop, t), mix(a.skyHor, b.skyHor, t),
    mix(a.sunCol, b.sunCol, t), mix(a.haloCol, b.haloCol, t),
    mix(a.mtnForest, b.mtnForest, t), mix(a.mtnRock, b.mtnRock, t),
    mix(a.mistCol, b.mistCol, t), mix(a.grassLush, b.grassLush, t),
    mix(a.grassDry, b.grassDry, t), mix(a.grassTip, b.grassTip, t),
    mix(a.cloudCol, b.cloudCol, t), mix(a.emberCol, b.emberCol, t),
    mix(a.sunAmb, b.sunAmb, t), mix(a.starVis, b.starVis, t),
    mix(a.horBand, b.horBand, t), mix(a.cloudCov, b.cloudCov, t),
    mix(a.mistAmt, b.mistAmt, t)
  );
}

fn samplePalette(hr: f32) -> Pal {
  let h = hr - 24.0 * floor(hr / 24.0);
  if (h < 5.75)  { return mixPal(palKey(0), palKey(1), smoothstep(3.8, 5.75, h)); }
  if (h < 8.5)   { return mixPal(palKey(1), palKey(2), (h - 5.75) / 2.75); }
  if (h < 12.5)  { return mixPal(palKey(2), palKey(3), (h - 8.5) / 4.0); }
  if (h < 15.5)  { return mixPal(palKey(3), palKey(4), (h - 12.5) / 3.0); }
  if (h < 18.25) { return mixPal(palKey(4), palKey(5), (h - 15.5) / 2.75); }
  if (h < 20.0)  { return mixPal(palKey(5), palKey(6), (h - 18.25) / 1.75); }
  return mixPal(palKey(6), palKey(0), (h - 20.0) / 4.0);
}

fn skyColorAt(rd: vec3f, pal: Pal, uSun: vec4f, uMoon: vec4f, sunVis: f32, moonVis: f32, time: f32) -> vec3f {
  let sunDir = normalize(uSun.xyz);
  let moonDir = normalize(uMoon.xyz);

  // Clear natural Rayleigh gradient: vibrant azure overhead transitions softly into sunlit horizon
  let hCurve = pow(1.0 - clamp(max(rd.y, 0.0), 0.0, 1.0), mix(1.4, 3.2, pal.horBand));
  var col = mix(pal.skyTop, pal.skyHor, hCurve);

  // Dawn / sunset luminous ribbon along the lower horizon
  let horRibbon = pow(1.0 - clamp(abs(rd.y), 0.0, 1.0), 8.5);
  col += pal.haloCol * horRibbon * 0.45 * pal.horBand;

  // Stars at night / twilight (drawn cleanly before sparse clouds)
  if (pal.starVis > 0.01 && rd.y > 0.02) {
    let sp = rd.xz / max(rd.y + 0.32, 0.32) * 130.0;
    let id = floor(sp);
    let f = fract(sp) - 0.5;
    let h = h12(id);
    if (h > 0.985) {
      let twk = 0.55 + 0.45 * sin(time * 2.2 + h * 115.0);
      let st = exp(-dot(f, f) * 52.0) * smoothstep(0.02, 0.25, rd.y);
      col += mix(vec3f(0.75, 0.88, 1.0), vec3f(1.0, 0.88, 0.72), fract(h * 37.0)) * st * twk * pal.starVis * 1.65;
    }
  }

  // 3D Volumetric Raymarched Cumulus Clouds (Beer-Lambert + Henyey-Greenstein silver lining)
  if (rd.y > 0.02) {
    let t0 = 190.0 / max(rd.y, 0.02);
    let t1 = 355.0 / max(rd.y, 0.02);
    let span = min(t1 - t0, 1150.0);
    let steps = 10;
    let dt = span / f32(steps);
    let lightV = normalize(mix(moonDir, sunDir, smoothstep(0.05, 0.25, sunVis)));
    let cosTh = dot(rd, lightV);
    let g = 0.62;
    let hg = (1.0 - g * g) / (4.0 * 3.14159 * pow(max(1.0 + g * g - 2.0 * g * cosTh, 0.05), 1.5));
    let phase = mix(0.28, 0.95 * hg + 0.22, smoothstep(0.05, 0.25, sunVis));
    let thresh = mix(0.62, 0.44, pal.cloudCov);
    let drift = vec2f(time * 8.5, time * 3.2);

    var trans = 1.0;
    var accum = vec3f(0.0);
    let jitter = h12(rd.xz * 417.3 + vec2f(fract(time) * 19.7)) * dt;
    let baseAmb = mix(pal.skyTop * 0.62 + pal.skyHor * 0.38, pal.cloudCol * 0.55, 0.45);
    let litCol = pal.cloudCol * 1.15 + pal.haloCol * (0.45 * pow(max(cosTh, 0.0), 4.0));

    for (var i = 0; i < steps; i++) {
      if (trans < 0.03) { break; }
      let tm = t0 + (f32(i) + 0.35) * dt + jitter * 0.5;
      let p = rd * tm;
      let h = clamp((p.y - 190.0) / 165.0, 0.0, 1.0);
      let env = smoothstep(0.0, 0.22, h) * (1.0 - smoothstep(0.48, 1.0, h));
      if (env > 0.01) {
        let q = p.xz * 0.0024 + drift * 0.0024 + vec2f(h * 0.14, -h * 0.08);
        let baseN = fbm2(q, 4);
        let detailN = fbm2(q * 2.9 - vec2f(h * 0.45, time * 0.018), 3);
        let shape = baseN * 0.76 + detailN * 0.24;
        let dens = max(shape - thresh, 0.0) * 3.4 * env * (0.65 + 0.75 * pal.cloudCov);
        if (dens > 0.005) {
          // 2-step shadow ray toward sun/moon for volumetric self-shadowing & powder silver lining
          let pL1 = p + lightV * 34.0;
          let hL1 = clamp((pL1.y - 190.0) / 165.0, 0.0, 1.0);
          let qL1 = pL1.xz * 0.0024 + drift * 0.0024 + vec2f(hL1 * 0.14, -hL1 * 0.08);
          let dL1 = max(fbm2(qL1, 3) - thresh, 0.0) * 2.6 * smoothstep(0.0, 0.25, hL1) * (1.0 - smoothstep(0.55, 1.0, hL1));
          let sunTrans = exp(-dL1 * 1.8);
          let powder = 1.0 - exp(-dens * 1.9);
          let stepScat = baseAmb * (0.72 + 0.28 * h) + litCol * sunTrans * phase * mix(0.65, 1.35, powder);
          let stepTrans = exp(-dens * dt * 0.011);
          accum += trans * stepScat * (1.0 - stepTrans);
          trans *= stepTrans;
        }
      }
    }
    let horFade = smoothstep(0.02, 0.16, rd.y);
    let cloudAlpha = (1.0 - trans) * horFade * 0.94;
    col = mix(col, accum / max(1.0 - trans, 0.001), cloudAlpha);
  }

  // Sun disc + Mie atmospheric glare
  if (sunVis > 0.005) {
    let angS = acos(clamp(dot(rd, sunDir), -1.0, 1.0));
    let muS = max(dot(rd, sunDir), 0.0);
    col += pal.haloCol * pow(muS, 6.0) * 0.35 * sunVis;
    col += pal.sunCol * pow(muS, 42.0) * 0.45 * sunVis;

    let elevFade = smoothstep(0.05, 0.36, sunDir.y);
    let rSun = mix(0.068, 0.028, elevFade);
    let halo = exp(-max(angS - rSun, 0.0) * (18.0 + 18.0 * elevFade));
    col += pal.sunCol * halo * 0.32 * sunVis;

    let crisp = 1.0 - smoothstep(rSun * 0.90, rSun * 1.15, angS);
    col = mix(col, pal.sunCol * 1.35, crisp * sunVis);
  }

  // Cratered Full Moon
  if (moonVis > 0.005) {
    let angM = acos(clamp(dot(rd, moonDir), -1.0, 1.0));
    let rMoon = 0.048;
    let haloM = exp(-max(angM - rMoon, 0.0) * 18.0);
    col += vec3f(0.32, 0.46, 0.62) * haloM * 0.35 * moonVis;

    let edgeM = 1.0 - smoothstep(rMoon * 0.96, rMoon * 1.05, angM);
    if (edgeM > 0.001) {
      let mr = normalize(cross(vec3f(0.0, 1.0, 0.0), moonDir));
      let mu = cross(moonDir, mr);
      let diskUV = vec2f(dot(rd - moonDir, mr), dot(rd - moonDir, mu)) / rMoon;
      let sphereZ = sqrt(max(1.0 - dot(diskUV, diskUV), 0.01));
      let maria = fbm2(diskUV * 2.8 + vec2f(1.4, -0.7), 4);
      let fine = fbm2(diskUV * 8.5 + vec2f(4.2, 2.1), 3);
      let surf = mix(vec3f(0.62, 0.65, 0.68), vec3f(1.45, 1.42, 1.32), smoothstep(0.32, 0.68, maria * 0.72 + fine * 0.28));
      col = mix(col, surf * (0.76 + 0.28 * pow(sphereZ, 0.28)), edgeM * moonVis);
    }
  }

  return col;
}
`;

// ---------------------------------------------------------------- Sky Pass
const W_SKY = W_COMMON + /*wgsl*/`
@group(0) @binding(0) var<uniform> u: U;

struct VSOut {
  @builtin(position) pos: vec4f,
  @location(0) ndc: vec2f,
};

@vertex fn vs(@builtin(vertex_index) i: u32) -> VSOut {
  let x = f32(i32(i & 1u) * 4 - 1);
  let y = f32(i32(i >> 1u) * 4 - 1);
  var o: VSOut;
  o.pos = vec4f(x, y, 0.0, 1.0);
  o.ndc = vec2f(x, y);
  return o;
}

@fragment fn fs(in: VSOut) -> @location(0) vec4f {
  let rd = normalize(
    u.camFwd.xyz +
    u.camRight.xyz * (in.ndc.x * u.camFwd.w * u.camRight.w) +
    u.camUp.xyz * (in.ndc.y * u.camFwd.w)
  );
  let pal = samplePalette(u.tod.y);
  return vec4f(skyColorAt(rd, pal, u.sunDir, u.moonDir, u.tod.z, u.tod.w, u.cam.w), 500.0);
}
`;

// ---------------------------------------------------------------- Infinite Velvet Terrain, Sanctuary Lantern & Moyogi Bonsai
const W_SOLID = W_COMMON + /*wgsl*/`
@group(0) @binding(0) var<uniform> u: U;

struct VIn {
  @location(0) pos: vec3f,
  @location(1) norm: vec3f,
  @location(2) data: vec2f, // x = matId (0=terrain, 3=bark, 5=bonsai pads, 10=mossy granite, 11=lantern flame), y = mask
};

struct VOut {
  @builtin(position) clip: vec4f,
  @location(0) wPos: vec3f,
  @location(1) norm: vec3f,
  @location(2) data: vec2f,
  @location(3) lPos: vec3f,
};

fn microRelief(p: vec2f) -> f32 {
  let a = vn2(p * 0.14);
  let b = vn2(p * 0.38 + vec2f(11.3, 4.7));
  let c = vn2(p * 1.15 + vec2f(3.1, 19.4));
  return a * 0.50 + b * 0.32 + c * 0.18;
}

@vertex fn vs(v: VIn) -> VOut {
  var p = v.pos;
  var n = v.norm;
  let mat = i32(round(v.data.x));
  let mask = v.data.y;
  let wt = u.cam.w * u.params.z;

  if (mat == 0) {
    let wx = p.x + u.terrainOff.x;
    let wz = p.z + u.terrainOff.y;
    p = vec3f(wx, terrainY(wx, wz), wz);
    n = terrainN(wx, wz);
  } else if ((mat == 3 || mat == 5) && mask > 0.01) {
    let sway = sin(p.x * 0.35 + p.y * 0.55 - wt * 1.8) + 0.3 * cos(p.y * 1.2 - wt * 2.9);
    p.x += sway * 0.11 * mask * u.terrainOff.z;
    p.y -= abs(sway) * 0.02 * mask * u.terrainOff.z;
  }

  var o: VOut;
  o.clip = u.vp * vec4f(p, 1.0);
  o.wPos = p;
  o.norm = n;
  o.data = v.data;
  o.lPos = v.pos;
  return o;
}

@fragment fn fs(in: VOut) -> @location(0) vec4f {
  var n = normalize(in.norm);
  let V = normalize(u.cam.xyz - in.wPos);
  let lightDir = normalize(mix(u.moonDir.xyz, u.sunDir.xyz, smoothstep(0.05, 0.25, u.tod.z)));
  let pal = samplePalette(u.tod.y);
  let mat = i32(round(in.data.x));
  let dist = length(in.wPos - u.cam.xyz);

  let skyFill = mix(pal.skyHor * 0.45, pal.skyTop * 0.55, 0.5 + 0.5 * n.y);
  let ndlBase = max(dot(n, lightDir), 0.0);
  let dirLight = mix(vec3f(0.14, 0.22, 0.34), pal.sunCol * 0.34, smoothstep(0.05, 0.35, u.tod.z)) * ndlBase;
  let totalLight = skyFill * (0.28 + 0.22 * pal.sunAmb) + dirLight * pal.sunAmb;
  let minAmb = mix(0.024, 0.15, min(pal.sunAmb, 1.0));
  let lGlow = lanternLit(in.wPos, n, u.cam.w);

  if (mat == 0) {
    // Woolgathering-grade seamless meadow hill surface + micro-relief normals + rocky crags
    let hillMask = smoothstep(26.0, 82.0, dist);
    if (hillMask > 0.01) {
      let eps = mix(0.28, 0.90, smoothstep(80.0, 380.0, dist));
      let h0 = microRelief(in.wPos.xz);
      let hx = microRelief(in.wPos.xz + vec2f(eps, 0.0));
      let hz = microRelief(in.wPos.xz + vec2f(0.0, eps));
      let grad = vec2f(hx - h0, hz - h0) / eps;
      let bump = hillMask * mix(0.55, 0.32, smoothstep(140.0, 480.0, dist));
      n = normalize(vec3f(n.x - grad.x * bump, n.y, n.z - grad.y * bump));
    }

    let clumps = vn2(in.wPos.xz * 0.12) * 0.55 + vn2(in.wPos.xz * 0.27 + 4.0) * 0.45;
    let fine = vn2(in.wPos.xz * 0.45) * 0.55 + vn2(in.wPos.xz * 1.85) * 0.45;
    let wDir = normalize(vec2f(0.92, 0.36));
    let perp = vec2f(-wDir.y, wDir.x);
    let streak = vn2(vec2f(dot(in.wPos.xz, wDir) * 0.16, dot(in.wPos.xz, perp) * 0.65));
    let dry = smoothstep(0.46, 0.78, fbm2(in.wPos.xz * 0.016 + 24.0, 3));

    var meadowAlb = mix(pal.grassLush * 0.72, pal.grassLush * 1.38, fbm2(in.wPos.xz * 0.03, 3));
    meadowAlb = mix(meadowAlb, pal.grassDry * 1.05, dry * 0.52);
    meadowAlb *= mix(0.76, 1.18, fine) * mix(0.74, 1.20, clumps) * mix(0.88, 1.12, streak);

    let underFloor = pal.grassLush * vec3f(0.62, 0.74, 0.56) * mix(0.82, 1.16, clumps);
    let underMask = 1.0 - smoothstep(36.0, 82.0, dist);
    var alb = mix(meadowAlb, underFloor, underMask);

    let rockTex = fbm2(in.wPos.xz * 0.06, 4);
    let crispCrag = fbm2(vec2f(in.wPos.x * 0.22, in.wPos.y * 0.65), 3);
    let slope = clamp(1.0 - n.y, 0.0, 1.0);
    let rockMask = smoothstep(0.18, 0.42, slope + (rockTex - 0.5) * 0.24 + smoothstep(24.0, 56.0, in.wPos.y) * 0.35);
    let rockAlb = pal.mtnRock * (0.72 + 0.40 * fine + 0.24 * crispCrag) * mix(0.78, 1.16, clumps);
    alb = mix(alb, rockAlb, rockMask);

    let ndl = dot(n, lightDir);
    let wrap = clamp((ndl + 0.26) / 1.26, 0.0, 1.0);
    let facing = clamp(dot(n, V), 0.0, 1.0);
    let velvet = pow(max(1.0 - facing, 1e-4), 2.2) * (1.0 - rockMask);
    let toward = pow(clamp(dot(-V, lightDir), 0.0, 1.0), 3.0);
    let sheen = velvet * (0.28 + 0.48 * toward) * max(pal.sunAmb, 0.15) * 0.55;
    let sunTerm = mix(vec3f(0.08, 0.13, 0.20), pal.sunCol * 0.36, smoothstep(0.05, 0.35, u.tod.z)) * wrap * pal.sunAmb;
    let skyTerm = skyFill * (0.34 + 0.26 * pal.sunAmb);

    var col = alb * (vec3f(minAmb) + skyTerm + sunTerm + sheen) + alb * lGlow * 1.45;

    let fogCol = mix(pal.skyHor, pal.mistCol, 0.35);
    let hazeRate = mix(0.0014, 0.0032, pal.mistAmt);
    let haze = 1.0 - exp(-max(dist - 46.0, 0.0) * hazeRate);
    col = mix(col, fogCol, haze * mix(0.26, 0.56, pal.mistAmt));

    let mistBand = smoothstep(10.0, -4.0, in.wPos.y) * smoothstep(42.0, 92.0, dist) * (1.0 - smoothstep(175.0, 275.0, dist));
    let mistTex = fbm2(in.wPos.xz * 0.020 - vec2f(u.cam.w * 0.09, 0.0), 3);
    col = mix(col, pal.mistCol, mistBand * (0.14 + 0.28 * mistTex) * pal.mistAmt);
    return vec4f(col, clamp(dist, 0.0, 500.0));
  }

  if (mat == 3) {
    let bark = fbm2(vec2f(in.lPos.x * 18.0 + in.lPos.z * 18.0, in.lPos.y * 5.0), 3);
    let albedo = mix(vec3f(0.055, 0.038, 0.028), vec3f(0.115, 0.082, 0.058), bark);
    return vec4f(albedo * (vec3f(minAmb) + totalLight + lGlow), clamp(dist, 0.0, 500.0));
  }

  if (mat == 5) {
    let topShade = 0.45 + 0.55 * clamp(n.y * 0.7 + 0.3, 0.0, 1.0);
    let albedo = pal.grassLush * vec3f(0.55, 0.72, 0.55);
    return vec4f(albedo * (vec3f(minAmb * 1.2) + totalLight + lGlow) * topShade, clamp(dist, 0.0, 500.0));
  }

  if (mat == 11) {
    // Warm flickering flame paper lantern core inside Toro firebox
    let flk = 0.90 + 0.12 * sin(u.cam.w * 7.8) * cos(u.cam.w * 12.3);
    let paper = vec3f(0.55, 0.46, 0.36) * (vec3f(minAmb) + totalLight);
    let fire = vec3f(3.2, 1.55, 0.42) * flk * u.sanctuary.w;
    return vec4f(paper * (1.0 - u.sanctuary.w * 0.65) + fire, clamp(dist, 0.0, 500.0));
  }

  // mat == 10: Weathered speckled granite with lush emerald moss on top-facing eaves & river stones
  let speck = vn2(in.wPos.xz * 26.0 + vec2f(in.wPos.y * 19.0)) * 0.6 + fbm2(in.wPos.xz * 4.5 + in.wPos.y * 2.5, 3) * 0.4;
  let stoneAlb = mix(vec3f(0.11, 0.115, 0.12), vec3f(0.24, 0.235, 0.225), speck);
  let mossTex = fbm2(in.wPos.xz * 3.8 + vec2f(2.1, -1.7), 3);
  let mossMask = smoothstep(0.36, 0.78, n.y) * smoothstep(0.34, 0.66, mossTex) * smoothstep(0.25, 0.85, in.data.y);
  let mossAlb = mix(pal.grassLush * 0.95, vec3f(0.08, 0.16, 0.04), 0.45);
  let alb = mix(stoneAlb, mossAlb, mossMask * 0.85);
  let spec = pow(max(dot(n, normalize(lightDir + V)), 0.0), 18.0) * 0.06 * (1.0 - mossMask) * pal.sunAmb;
  return vec4f(alb * (vec3f(minAmb) + totalLight + lGlow) + pal.sunCol * spec, clamp(dist, 0.0, 500.0));
}
`;

// ---------------------------------------------------------------- Infinite Woolgathering-Grade Grass & Bonsai Needles
const W_GRASS = W_COMMON + /*wgsl*/`
@group(0) @binding(0) var<uniform> u: U;

override ROWS: u32 = 8u;

struct Inst {
  @location(0) posH: vec4f,   // xyz = base/tile pos (y = span for grass), w = blade H
  @location(1) shape: vec4f,  // x = W, y = bladeYaw, z = lean, w = outAng (clump radial)
  @location(2) motion: vec4f, // x = shadeFlag, y = clumpPhase, z = seed (<0 = bonsai needle), w = unused
};

struct VOut {
  @builtin(position) clip: vec4f,
  @location(0) wPos: vec3f,
  @location(1) norm: vec3f,
  @location(2) uv: vec2f,     // x = t (0..1), y = shadeFlag
  @location(3) info: vec2f,   // x = seed (<0 = needle), y = gust
};

fn bladePalette(s: f32, pal: Pal) -> vec3f {
  let deep  = pal.grassLush * vec3f(0.55, 0.62, 0.72);
  let lush  = pal.grassLush * 1.15;
  let fresh = mix(pal.grassLush * 1.65, pal.grassTip * 0.62, 0.42);
  let straw = pal.grassDry * 1.35;
  if (s < 0.32) { return mix(deep, lush, s / 0.32); }
  if (s < 0.84) { return mix(lush, fresh, (s - 0.32) / 0.52); }
  return mix(fresh, straw, (s - 0.84) / 0.16 * 0.35);
}

@vertex fn vs(inst: Inst, @builtin(vertex_index) vid: u32) -> VOut {
  let row = vid >> 1u;
  let side = f32(i32(vid & 1u) * 2 - 1);
  let t = f32(row) / f32(ROWS);
  let seed = inst.motion.z;
  let isNeedle = select(0.0, 1.0, seed < 0.0);

  var root = inst.posH.xyz;
  var slopeGrass = 1.0;
  if (isNeedle < 0.5) {
    let span = inst.posH.y;
    let wx = u.cam.x + (fract((inst.posH.x - u.cam.x) / span + 0.5) * span - 0.5 * span);
    let wz = u.cam.z + (fract((inst.posH.z - u.cam.z) / span + 0.5) * span - 0.5 * span);
    let wy = terrainY(wx, wz);
    let tn = terrainN(wx, wz);
    slopeGrass = smoothstep(0.66, 0.88, tn.y) * (1.0 - smoothstep(36.0, 66.0, wy));
    root = vec3f(wx, wy - 0.04, wz);
  }

  let distCam = length(root - u.cam.xyz);
  let fadeMax = select(u.camUp.w, inst.posH.y * 0.48, isNeedle < 0.5);
  let fade = (1.0 - smoothstep(fadeMax * 0.72, fadeMax, distCam)) * select(1.0, smoothstep(0.04, 0.25, slopeGrass), isNeedle < 0.5);

  let H = inst.posH.w * select(1.0, (0.36 + 0.64 * slopeGrass) * fade, isNeedle < 0.5);
  let W = inst.shape.x * fade;
  let bYaw = inst.shape.y;
  let lean = clamp(inst.shape.z, 0.1, 1.05);
  let radial = vec2f(cos(inst.shape.w), sin(inst.shape.w));
  let clumpPhase = inst.motion.y;

  let wDir = normalize(vec2f(0.92, 0.36));
  let crossW = vec2f(-wDir.y, wDir.x);
  let clumpLag = sin(clumpPhase * 1.37) * 0.55;
  let wt = u.cam.w * u.terrainOff.z;
  let g = gustAt(root.xz + wDir * clumpLag, wt);
  let peak = pow(max(g, 1e-4), 2.1);
  let breath = sin(wt * (0.86 + sin(clumpPhase) * 0.14) + clumpPhase) * 0.5 + 0.5;
  let wind = clamp((0.10 + g * 0.64 + breath * 0.10) * u.terrainOff.z, 0.03, 2.2);

  if (isNeedle > 0.5) {
    // Moyogi bonsai pine needle clusters anchored to branches
    let cY = cos(bYaw); let sY = sin(bYaw);
    let right = vec3f(cY, 0.0, -sY);
    let fwd = vec3f(sY, 0.0, cY);
    let taper = pow(max(1.0 - t * 0.96, 0.015), 0.75);
    let nLift = 0.08 + 0.30 * fract(abs(seed) * 13.7);
    let bendN = (0.04 + 0.06 * (g - 0.5)) * H * t;
    let wPos = root + vec3f(0.0, H * t * nLift, 0.0) + right * (side * W * taper) + fwd * (H * lean * t * t) + vec3f(wDir.x, 0.0, wDir.y) * bendN;
    var o: VOut;
    o.clip = u.vp * vec4f(wPos, 1.0);
    o.wPos = wPos;
    o.norm = vec3f(0.0, 1.0, 0.0);
    o.uv = vec2f(t, 0.0);
    o.info = vec2f(-1.0, g);
    return o;
  }

  // Full Woolgathering botanical blade physics + player/cursor poke wake
  let ts = max(t, 1e-4);
  let arch = pow(ts, 1.38);
  let curve = t * t;
  let tipw = pow(ts, 2.15);
  let taper = pow(max(1.0 - t, 1e-4), 0.68);

  let curlAngle = sin(seed * 27.3) * 0.34 * arch + sin(seed * 13.7) * 0.12 * tipw;
  let cc = cos(curlAngle); let cs = sin(curlAngle);
  var rawBend = radial * (1.28 * lean + 0.08 - wind * 0.22) + wDir * (0.06 + wind * 0.72);

  let toPoke = root.xz - u.poke.xy;
  let pokeD = length(toPoke);
  if (pokeD < 2.2 && pokeD > 0.001 && u.poke.z > 0.01) {
    rawBend += normalize(toPoke) * (1.0 - pokeD / 2.2) * u.poke.z * 1.15;
  }
  let bendBase = select(wDir, normalize(rawBend), length(rawBend) > 1e-4);
  let bendDir = vec2f(bendBase.x * cc - bendBase.y * cs, bendBase.x * cs + bendBase.y * cc);

  let flutter = sin(seed * 41.0 + wt * (4.8 + seed * 2.4) + t * 3.1) + 0.48 * sin(seed * 17.0 - wt * (7.1 + seed) + t * 5.0);
  let reachLean = lean * 0.72;
  let reachWind = wind * (0.18 + 0.26 * peak);
  let reach = H * (0.04 * t + reachLean * arch + reachWind * curve);

  let bladeSide = vec2f(cos(bYaw), sin(bYaw));
  var p = root;
  p.x += bendDir.x * reach + crossW.x * flutter * H * (0.014 + g * 0.042) * tipw;
  p.z += bendDir.y * reach + crossW.y * flutter * H * (0.014 + g * 0.042) * tipw;
  let lift = max(0.08, 1.0 - lean * 0.56 * arch - wind * 0.20 * tipw - peak * 0.38 * tipw);
  p.y += H * t * lift;
  p.x += bladeSide.x * side * W * taper;
  p.z += bladeSide.y * side * W * taper;

  let dReach = H * (0.04 + reachLean * 1.38 * pow(ts, 0.38) + reachWind * 2.0 * t);
  let tangent = normalize(vec3f(bendDir.x * dReach, max(H * lift, 1e-3), bendDir.y * dReach));
  let sideV = vec3f(bladeSide.x, 0.0, bladeSide.y);
  let rawN = cross(sideV, tangent);
  let n = select(vec3f(0.0, 1.0, 0.0), normalize(rawN), dot(rawN, rawN) > 1e-6);
  let bentN = n + sideV * side * 0.38;

  var o: VOut;
  o.clip = u.vp * vec4f(p, 1.0);
  o.wPos = p;
  o.norm = select(vec3f(0.0, 1.0, 0.0), normalize(bentN), dot(bentN, bentN) > 1e-6);
  o.uv = vec2f(t, inst.motion.x);
  o.info = vec2f(seed, g * 0.78 + wind * 0.15);
  return o;
}

@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let t = in.uv.x;
  let shadeFlag = in.uv.y;
  let seed = in.info.x;
  let gust = in.info.y;
  let pal = samplePalette(u.tod.y);

  let V = normalize(u.cam.xyz - in.wPos);
  var N = normalize(in.norm);
  if (dot(N, V) < 0.0) { N = -N; }

  let lightDir = normalize(mix(u.moonDir.xyz, u.sunDir.xyz, smoothstep(0.05, 0.25, u.tod.z)));
  let skyLight = pal.skyHor * 0.38 + pal.skyTop * 0.34;
  let dirLight = pal.sunCol * 0.26 * max(lightDir.y, 0.15) * smoothstep(0.05, 0.35, u.tod.z);
  let lGlow = lanternLit(in.wPos, N, u.cam.w);
  let dist = length(in.wPos - u.cam.xyz);

  if (seed < 0.0) {
    let pineBase = pal.grassLush * vec3f(0.45, 0.65, 0.52);
    let nightMin = mix(0.03, 0.22, min(pal.sunAmb, 1.0));
    let tip = (0.35 + 0.65 * t) * (vec3f(nightMin) + skyLight * 0.4 + dirLight * 0.55 + lGlow);
    return vec4f(pineBase * tip, clamp(dist, 0.0, 500.0));
  }

  let strayStem = step(2.0, shadeFlag);
  let flattened = step(1.0, shadeFlag) * (1.0 - strayStem);
  let shade = fract(shadeFlag);

  var alb = bladePalette(shade, pal);
  alb = mix(alb, alb * vec3f(0.84, 0.90, 0.88), flattened * 0.32);
  alb = mix(alb, pal.grassDry * 1.45, strayStem * smoothstep(0.55, 1.0, t) * 0.24);
  alb *= mix(0.88, 1.12, fract(shade * 7.31));

  let selfShadow = mix(0.18, 1.0, smoothstep(0.0, 0.78, t));
  alb = mix(alb * vec3f(0.76, 0.86, 0.68), alb, smoothstep(0.0, 0.48, t));

  let ndl = dot(N, lightDir);
  let direct = max(ndl, 0.0) * 0.82 + 0.18;
  let toward = pow(clamp(dot(-V, lightDir), 0.0, 1.0), 3.0);
  let through = max(-ndl, 0.0);
  let hv = lightDir + V;
  let H = select(N, normalize(hv), dot(hv, hv) > 1e-6);
  let spec = pow(max(dot(N, H), 0.0), 34.0);
  let rim = pow(clamp(1.0 - abs(dot(N, V)), 0.0, 1.0), 5.0);

  let nightDim = smoothstep(0.05, 0.35, pal.sunAmb);
  let sunLit = pal.sunCol * 0.38 * pal.sunAmb * selfShadow;
  let skyTerm = (skyLight * 0.95 + pal.grassLush * 0.25) * mix(0.32, 1.0, t) * mix(0.24, 0.85, nightDim);
  let glowCol = alb * vec3f(1.45, 1.50, 0.58) + pal.grassTip * 0.32;

  var col = alb * (mix(0.18, 0.45, nightDim) + skyTerm + sunLit * direct + lGlow * 1.65);
  col += glowCol * (sunLit * 1.35 + pal.grassTip * 0.22 * nightDim) * (toward * 0.92 + through * 0.40) * (0.35 + 0.65 * t);
  col += sunLit * spec * 0.18 * t;
  col += pal.skyHor * rim * 0.26 * t * nightDim;
  col *= 1.0 + gust * 0.26 * t;

  let fogCol = mix(pal.skyHor, pal.mistCol, 0.35);
  let fog = (1.0 - exp(-max(dist - 36.0, 0.0) * mix(0.0016, 0.0034, pal.mistAmt))) * 0.45;
  col = mix(col, fogCol, fog);
  return vec4f(col, clamp(dist, 0.0, 500.0));
}
`;

// ---------------------------------------------------------------- Infinite Wrapping Meadow Daisies
const W_DAISY = W_COMMON + /*wgsl*/`
@group(0) @binding(0) var<uniform> u: U;

struct DIn {
  @location(0) posH: vec4f, // xyz = base tile pos (y = span), w = stem height
  @location(1) data: vec4f, // x = radius, y = seed, z = pinkTint, w = extra
};

struct VOut {
  @builtin(position) clip: vec4f,
  @location(0) wPos: vec3f,
  @location(1) uv: vec2f,
  @location(2) info: vec3f, // x = seed, y = pinkTint, z = distCam
};

@vertex fn vs(d: DIn, @builtin(vertex_index) vid: u32) -> VOut {
  let sx = f32(i32(vid & 1u) * 2 - 1);
  let sy = f32(i32(vid >> 1u) * 2 - 1);
  let span = d.posH.y;
  let wx = u.cam.x + (fract((d.posH.x - u.cam.x) / span + 0.5) * span - 0.5 * span);
  let wz = u.cam.z + (fract((d.posH.z - u.cam.z) / span + 0.5) * span - 0.5 * span);
  let wy = terrainY(wx, wz);
  let tn = terrainN(wx, wz);
  let slopeMask = smoothstep(0.70, 0.90, tn.y) * (1.0 - smoothstep(32.0, 58.0, wy));

  let distCam = length(vec3f(wx, wy, wz) - u.cam.xyz);
  let fade = (1.0 - smoothstep(span * 0.34, span * 0.47, distCam)) * slopeMask;
  let wt = u.cam.w * u.terrainOff.z;
  let g = gustAt(vec2f(wx, wz), wt);
  let sway = (0.14 * u.terrainOff.z + 0.14 * (g - 0.5)) * d.posH.w;

  let windDir = normalize(vec3f(0.92, 0.0, 0.36));
  var center = vec3f(wx, wy + d.posH.w * fade, wz) + windDir * sway * fade;
  let toPoke = vec2f(wx, wz) - u.poke.xy;
  let pokeD = length(toPoke);
  if (pokeD < 2.2 && pokeD > 0.001 && u.poke.z > 0.01) {
    let pk = (1.0 - pokeD / 2.2) * u.poke.z * 0.35;
    center.x += normalize(toPoke).x * pk;
    center.z += normalize(toPoke).y * pk;
    center.y -= pk * 0.25;
  }

  let rad = d.data.x * fade;
  let wPos = center + u.camRight.xyz * (sx * rad) + normalize(u.camUp.xyz + vec3f(0.0, 0.45, 0.0)) * (sy * rad);

  var o: VOut;
  o.clip = u.vp * vec4f(wPos, 1.0);
  o.wPos = wPos;
  o.uv = vec2f(sx, sy);
  o.info = vec3f(d.data.y, d.data.z, distCam);
  return o;
}

@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let r = length(in.uv);
  if (r > 1.0) { discard; }
  let ang = atan2(in.uv.y, in.uv.x) + in.info.x * 6.283;
  let petals = 0.58 + 0.38 * cos(ang * 10.0);
  let isCenter = 1.0 - smoothstep(0.22, 0.32, r);
  let isPetal = (1.0 - smoothstep(petals * 0.88, petals, r)) * (1.0 - isCenter);
  if (isCenter + isPetal < 0.12) { discard; }

  let pal = samplePalette(u.tod.y);
  let lGlow = lanternLit(in.wPos, vec3f(0.0, 1.0, 0.0), u.cam.w);
  let lit = mix(0.22, 0.98, smoothstep(0.05, 0.35, pal.sunAmb)) * (0.45 + 0.55 * pal.sunAmb) + (pal.skyHor + pal.skyTop) * 0.18 + lGlow * 1.4;
  let pinkCol = mix(vec3f(0.95, 0.93, 0.88), vec3f(0.96, 0.56, 0.66), in.info.y * smoothstep(0.32, 0.88, r));
  let petalCol = mix(pinkCol, pal.grassTip * 1.12, 0.18);
  let coreCol = vec3f(0.98, 0.72, 0.14);
  var col = mix(petalCol, coreCol, isCenter) * lit;

  let fogCol = mix(pal.skyHor, pal.mistCol, 0.35);
  let fog = (1.0 - exp(-max(in.info.z - 26.0, 0.0) * mix(0.0022, 0.0042, pal.mistAmt))) * 0.55;
  col = mix(col, fogCol, fog);
  return vec4f(col, clamp(in.info.z, 0.0, 500.0));
}
`;

// ---------------------------------------------------------------- Circling Silhouette Birds
const W_BIRD = W_COMMON + /*wgsl*/`
@group(0) @binding(0) var<uniform> u: U;

struct BIn {
  @location(0) centerR: vec4f, // xyz = orbit center, w = orbit radius
  @location(1) info: vec4f,    // x = phase, y = speed, z = scale, w = flapFreq
};

@vertex fn vs(b: BIn, @builtin(vertex_index) vid: u32) -> @builtin(position) vec4f {
  let ang = b.info.x + u.cam.w * b.info.y;
  let pos = b.centerR.xyz + vec3f(
    cos(ang) * b.centerR.w,
    sin(ang * 1.7 + b.info.x) * 3.5,
    sin(ang) * b.centerR.w * 0.35
  );

  let flap = sin(u.cam.w * b.info.w + b.info.x * 7.0) * 0.48;
  let sc = b.info.z;
  var lx = 0.0; var ly = 0.0; var lz = 0.0;
  if (vid == 0u || vid == 3u) { lx = 0.0; ly = 0.0; lz = 0.35 * sc; }
  else if (vid == 1u || vid == 4u) { lx = 0.0; ly = 0.0; lz = -0.35 * sc; }
  else if (vid == 2u) { lx = -1.0 * sc; ly = flap * sc; lz = -0.15 * sc; }
  else { lx = 1.0 * sc; ly = flap * sc; lz = -0.15 * sc; }

  let tang = normalize(vec3f(-sin(ang), 0.0, cos(ang) * 0.35));
  let side = normalize(cross(tang, vec3f(0.0, 1.0, 0.0)));
  let wPos = pos + side * lx + vec3f(0.0, ly, 0.0) + tang * lz;
  return u.vp * vec4f(wPos, 1.0);
}

@fragment fn fs(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let pal = samplePalette(u.tod.y);
  return vec4f(mix(vec3f(0.015, 0.016, 0.020), pal.mtnRock * 0.45, 0.4), 140.0);
}
`;

// ---------------------------------------------------------------- Infinite Wrapping Motes / Fireflies / Embers
const W_EMBER = W_COMMON + /*wgsl*/`
@group(0) @binding(0) var<uniform> u: U;

struct EIn {
  @location(0) posSz: vec4f, // xyz = base tile pos, w = size
  @location(1) info: vec4f,  // x = phase, y = speed, z = bright, w = unused
};

struct VOut {
  @builtin(position) clip: vec4f,
  @location(0) uv: vec2f,
  @location(1) col: vec3f,
};

@vertex fn vs(e: EIn, @builtin(vertex_index) vid: u32) -> VOut {
  let sx = f32(i32(vid & 1u) * 2 - 1);
  let sy = f32(i32(vid >> 1u) * 2 - 1);
  let t = u.cam.w * e.info.y * u.terrainOff.z + e.info.x;
  let span = 90.0;
  let wx = u.cam.x + (fract((e.posSz.x + t * 2.2 - u.cam.x) / span + 0.5) * span - 0.5 * span);
  let wz = u.cam.z + (fract((e.posSz.z + cos(t * 1.1) * 0.8 - u.cam.z) / span + 0.5) * span - 0.5 * span);
  let pos = vec3f(wx, terrainY(wx, wz) + e.posSz.y + sin(t * 1.4 + e.info.x) * 0.4, wz);
  let wPos = pos + u.camRight.xyz * (sx * e.posSz.w) + u.camUp.xyz * (sy * e.posSz.w);
  let twk = 0.55 + 0.45 * sin(t * 3.1 + e.info.x * 5.0);
  let pal = samplePalette(u.tod.y);

  var o: VOut;
  o.clip = u.vp * vec4f(wPos, 1.0);
  o.uv = vec2f(sx, sy);
  o.col = pal.emberCol * e.info.z * twk * 0.65;
  return o;
}

@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let r2 = dot(in.uv, in.uv);
  if (r2 > 1.0) { discard; }
  let a = pow(1.0 - r2, 2.2);
  return vec4f(in.col * a, a);
}
`;

// ---------------------------------------------------------------- HDR Post: Karis Bloom + AgX + Dither
const W_POST = W_COMMON + /*wgsl*/`
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var tSrc: texture_2d<f32>;
@group(0) @binding(2) var tAux: texture_2d<f32>;
@group(0) @binding(3) var sLin: sampler;

struct VSOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
};

@vertex fn vs(@builtin(vertex_index) i: u32) -> VSOut {
  let x = f32(i32(i & 1u) * 4 - 1);
  let y = f32(i32(i >> 1u) * 4 - 1);
  var o: VSOut;
  o.pos = vec4f(x, y, 0.0, 1.0);
  o.uv = vec2f(x * 0.5 + 0.5, 0.5 - y * 0.5);
  return o;
}

fn karis(c: vec3f) -> f32 {
  return 1.0 / (1.0 + dot(c, vec3f(0.2126, 0.7152, 0.0722)));
}

@fragment fn fsDown0(in: VSOut) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(tSrc));
  let a = max(textureSampleLevel(tSrc, sLin, in.uv + vec2f(-t.x, -t.y), 0.0).rgb, vec3f(0.0));
  let b = max(textureSampleLevel(tSrc, sLin, in.uv + vec2f( t.x, -t.y), 0.0).rgb, vec3f(0.0));
  let c = max(textureSampleLevel(tSrc, sLin, in.uv + vec2f(-t.x,  t.y), 0.0).rgb, vec3f(0.0));
  let d = max(textureSampleLevel(tSrc, sLin, in.uv + vec2f( t.x,  t.y), 0.0).rgb, vec3f(0.0));
  let wa = karis(a); let wb = karis(b); let wc = karis(c); let wd = karis(d);
  var col = (a * wa + b * wb + c * wc + d * wd) / (wa + wb + wc + wd);
  let lum = dot(col, vec3f(0.2126, 0.7152, 0.0722));
  col *= smoothstep(1.45, 3.20, lum);
  return vec4f(col, 1.0);
}

@fragment fn fsDown(in: VSOut) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(tSrc));
  var col = textureSampleLevel(tSrc, sLin, in.uv, 0.0).rgb * 0.25;
  col += textureSampleLevel(tSrc, sLin, in.uv + vec2f(-t.x, -t.y), 0.0).rgb * 0.1875;
  col += textureSampleLevel(tSrc, sLin, in.uv + vec2f( t.x, -t.y), 0.0).rgb * 0.1875;
  col += textureSampleLevel(tSrc, sLin, in.uv + vec2f(-t.x,  t.y), 0.0).rgb * 0.1875;
  col += textureSampleLevel(tSrc, sLin, in.uv + vec2f( t.x,  t.y), 0.0).rgb * 0.1875;
  return vec4f(col, 1.0);
}

@fragment fn fsUp(in: VSOut) -> @location(0) vec4f {
  let t = 1.5 / vec2f(textureDimensions(tSrc));
  var col = textureSampleLevel(tSrc, sLin, in.uv, 0.0).rgb * (4.0 / 16.0);
  col += (textureSampleLevel(tSrc, sLin, in.uv + vec2f(-t.x, 0.0), 0.0).rgb +
          textureSampleLevel(tSrc, sLin, in.uv + vec2f( t.x, 0.0), 0.0).rgb +
          textureSampleLevel(tSrc, sLin, in.uv + vec2f(0.0, -t.y), 0.0).rgb +
          textureSampleLevel(tSrc, sLin, in.uv + vec2f(0.0,  t.y), 0.0).rgb) * (2.0 / 16.0);
  col += (textureSampleLevel(tSrc, sLin, in.uv + vec2f(-t.x, -t.y), 0.0).rgb +
          textureSampleLevel(tSrc, sLin, in.uv + vec2f( t.x, -t.y), 0.0).rgb +
          textureSampleLevel(tSrc, sLin, in.uv + vec2f(-t.x,  t.y), 0.0).rgb +
          textureSampleLevel(tSrc, sLin, in.uv + vec2f( t.x,  t.y), 0.0).rgb) * (1.0 / 16.0);
  return vec4f(col, 1.0);
}

fn agx(c: vec3f) -> vec3f {
  let M1 = mat3x3f(
    0.84247906, 0.04232824, 0.04237565,
    0.07843360, 0.87846864, 0.07843360,
    0.07922375, 0.07916613, 0.87914297
  );
  let M2 = mat3x3f(
    1.1968790, -0.05289685, -0.05297163,
    -0.09802088, 1.1519031, -0.09804345,
    -0.09902975, -0.09896118, 1.1510737
  );
  var v = M1 * max(c, vec3f(0.0));
  v = (log2(max(v, vec3f(1e-10))) + 12.47393) / 16.5;
  v = clamp(v, vec3f(0.0), vec3f(1.0));
  let v2 = v * v; let v4 = v2 * v2;
  v = 15.5 * v4 * v2 * v - 40.14 * v4 * v2 + 31.96 * v4 * v - 6.868 * v4 + 0.4298 * v2 * v + 0.1191 * v2 - 0.00232 * v;
  return clamp(M2 * v, vec3f(0.0), vec3f(1.0));
}

@fragment fn fsPost(in: VSOut) -> @location(0) vec4f {
  let tx = 1.0 / vec2f(textureDimensions(tSrc));
  let center = textureSampleLevel(tSrc, sLin, in.uv, 0.0);
  let hdr = center.rgb;
  let depth = center.a;

  let n0 = textureSampleLevel(tSrc, sLin, in.uv + vec2f( tx.x, 0.0), 0.0).rgb;
  let n1 = textureSampleLevel(tSrc, sLin, in.uv + vec2f(-tx.x, 0.0), 0.0).rgb;
  let n2 = textureSampleLevel(tSrc, sLin, in.uv + vec2f(0.0,  tx.y), 0.0).rgb;
  let n3 = textureSampleLevel(tSrc, sLin, in.uv + vec2f(0.0, -tx.y), 0.0).rgb;
  let sharp = max(vec3f(0.0), hdr + (hdr * 4.0 - n0 - n1 - n2 - n3) * 0.16);

  // Depth-of-Field golden-angle bokeh focused dynamically on the Sanctuary or Meadow Horizon
  let focusDist = max(u.terrainOff.w, 1.5);
  var coc = clamp(abs(depth - focusDist) / max(depth, 1.5) * 2.1, 0.0, 2.8);
  if (depth > 95.0) { coc = min(coc, 2.1); }
  let dofBlend = smoothstep(0.45, 2.0, coc) * 0.72;

  var sceneCol = sharp;
  if (dofBlend > 0.02) {
    var acc = sharp;
    var wsum = 1.0;
    let ga = 2.39996323;
    for (var i = 1; i <= 8; i++) {
      let fi = f32(i);
      let rad = sqrt(fi / 8.0) * coc;
      let ang = fi * ga;
      let s = textureSampleLevel(tSrc, sLin, in.uv + vec2f(cos(ang), sin(ang)) * rad * tx * 2.2, 0.0);
      let w = 0.20 + 0.80 * smoothstep(0.35, 1.6, abs(s.a - focusDist) / max(s.a, 1.5));
      acc += max(s.rgb, vec3f(0.0)) * w;
      wsum += w;
    }
    sceneCol = mix(sharp, acc / wsum, dofBlend);
  }

  let blm = textureSampleLevel(tAux, sLin, in.uv, 0.0).rgb;
  var col = (sceneCol + blm * u.params.y) * u.params.x;

  // Signature cool shadow tint + AgX + subtle vibrance + aspect-aware film vignette + dither
  let lum = dot(col, vec3f(0.2126, 0.7152, 0.0722));
  col = mix(col, col * vec3f(0.92, 0.91, 1.10) + vec3f(0.004, 0.003, 0.009), (1.0 - smoothstep(0.0, 0.32, lum)) * 0.45);
  let q = (in.uv - 0.5) * vec2f(u.camRight.w, 1.0);
  let vig = 1.0 - 0.22 * smoothstep(0.42, 1.18, length(q));
  var mapped = agx(col * vig);
  let gray = dot(mapped, vec3f(0.2126, 0.7152, 0.0722));
  mapped = clamp(mix(vec3f(gray), mapped, 1.07), vec3f(0.0), vec3f(1.0));
  mapped += (h12(in.pos.xy) - 0.5) / 255.0;
  return vec4f(mapped, 1.0);
}
`;
