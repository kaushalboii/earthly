// ============================================================================
// WGSL shaders: Infinite Terrain & Grass, Time-of-Day Climate, Articulated Ronin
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
  ronin: vec4f,      // 40..43: xyz = world pos, w = yaw
  tod: vec4f,        // 44..47: x = tod [0..1), y = hours [0..24), z = sunVis, w = moonVis
  roninAnim: vec4f,  // 48..51: x = walkPhase, y = walkBlend [0..1], z = breath, w = unused
  moonDir: vec4f,    // 52..55: xyz = dir to moon, w = moonRad
  terrainOff: vec4f, // 56..59: xy = grid snap offset, z = climateWind, w = climateMist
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

  // Distinct scattered cumulus & cirrus clouds leaving clear open sky between patches
  if (rd.y > 0.012) {
    let uvC = rd.xz / (rd.y + 0.20) * 0.95;
    let drift = vec2f(time * 0.011, time * 0.004);
    let cMacro = fbm2(uvC + drift, 4);
    let cDetail = fbm2(uvC * 2.8 - drift * 1.3, 3);
    let shape = cMacro * 0.74 + cDetail * 0.26;
    let loT = mix(0.68, 0.52, pal.cloudCov);
    let dens = smoothstep(loT, loT + 0.24, shape) * smoothstep(0.012, 0.20, rd.y);
    let lightV = normalize(mix(moonDir, sunDir, smoothstep(0.05, 0.25, sunVis)));
    let muC = max(dot(rd, lightV), 0.0);
    let cRim = pow(muC, 4.5) * 0.55;
    let cShadow = mix(pal.skyTop * 0.65 + pal.skyHor * 0.35, pal.cloudCol, 0.58 + 0.42 * (1.0 - cDetail)) + pal.haloCol * cRim;
    col = mix(col, cShadow, dens * 0.82);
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
  return vec4f(skyColorAt(rd, pal, u.sunDir, u.moonDir, u.tod.z, u.tod.w, u.cam.w), 1.0);
}
`;

// ---------------------------------------------------------------- Infinite Terrain & Articulated Ronin
const W_SOLID = W_COMMON + /*wgsl*/`
@group(0) @binding(0) var<uniform> u: U;

struct VIn {
  @location(0) pos: vec3f,
  @location(1) norm: vec3f,
  @location(2) data: vec2f, // x = matId (0=terrain, 1=Kasa hat, 2=kimono/Obi, 3=bark, 4=hakama, 5=foliage, 6=sleeves/hands, 8=head, 9=katana), y = mask
};

struct VOut {
  @builtin(position) clip: vec4f,
  @location(0) wPos: vec3f,
  @location(1) norm: vec3f,
  @location(2) data: vec2f,
  @location(3) lPos: vec3f,
};

fn rotX(p: vec3f, pivY: f32, ang: f32) -> vec3f {
  let dy = p.y - pivY;
  let c = cos(ang); let s = sin(ang);
  return vec3f(p.x, pivY + dy * c - p.z * s, dy * s + p.z * c);
}
fn rotNX(n: vec3f, ang: f32) -> vec3f {
  let c = cos(ang); let s = sin(ang);
  return vec3f(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
}
fn rotY(p: vec3f, ang: f32) -> vec3f {
  let c = cos(ang); let s = sin(ang);
  return vec3f(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
}
fn rotNY(n: vec3f, ang: f32) -> vec3f {
  let c = cos(ang); let s = sin(ang);
  return vec3f(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);
}

@vertex fn vs(v: VIn) -> VOut {
  var p = v.pos;
  var n = v.norm;
  let mat = i32(round(v.data.x));
  let mask = v.data.y;
  let wt = u.cam.w * u.params.z;

  if (mat == 0) {
    // Infinite snapping terrain evaluation in world coordinates
    let wx = p.x + u.terrainOff.x;
    let wz = p.z + u.terrainOff.y;
    p = vec3f(wx, terrainY(wx, wz), wz);
    n = terrainN(wx, wz);
  } else if (mat == 1 || mat == 2 || mat == 4 || mat == 6 || mat == 8 || mat == 9) {
    // Natural multi-jointed Samurai locomotion + living wind & breathing presence
    let walkPhase = u.roninAnim.x;
    let walkBlend = u.roninAnim.y;
    let breath = u.roninAnim.z;
    let windStr = u.terrainOff.z;
    let sinP = sin(walkPhase);
    let cosP = cos(walkPhase);

    let bob = (abs(sinP) * 0.038) * walkBlend + breath * 0.006 * (1.0 - walkBlend);
    let hipSway = sinP * 0.018 * walkBlend + sin(wt * 0.72) * 0.008 * (1.0 - walkBlend) * smoothstep(0.45, 1.35, p.y);
    let idleScan = sin(wt * 0.45) * 0.08 * (1.0 - walkBlend);
    let walkLean = (0.065 * walkBlend + u.roninAnim.w * 0.14) * smoothstep(0.88, 1.45, p.y);
    let torsoTwist = -sinP * 0.085 * walkBlend * smoothstep(0.90, 1.40, p.y);

    if (mat == 4) {
      // Multi-jointed leg: knee flex (y < 0.52), ankle lift, then hip swing around y=0.94
      let side = select(1.0, -1.0, mask < 0.0);
      let kWeight = smoothstep(0.55, 0.41, p.y);
      let kneeAng = (max(-side * sinP, 0.0) * 0.56 + max(side * sinP, 0.0) * 0.16) * walkBlend * kWeight;
      p = rotX(p, 0.49, kneeAng);
      n = rotNX(n, kneeAng);

      let hipAng = side * sinP * 0.42 * walkBlend;
      p = rotX(p, 0.94, hipAng);
      n = rotNX(n, hipAng);
      let lift = max(side * sinP, 0.0) * walkBlend;
      p.y += lift * 0.045 * smoothstep(0.62, 0.10, p.y);
    } else if (mat == 6) {
      // Articulated shoulder swing + natural elbow flexion + breeze sway
      let isLeft = mask < 0.0;
      let sideScale = select(0.40, 0.18, isLeft);
      let armAng = select(-sinP, sinP, isLeft) * sideScale * walkBlend;
      let elWeight = smoothstep(1.16, 1.02, p.y);
      let elAng = -max(armAng, 0.0) * 0.55 * elWeight;
      p = rotX(p, 1.12, elAng);
      n = rotNX(n, elAng);
      p = rotX(p, 1.32, armAng);
      n = rotNX(n, armAng);
      let cuff = clamp((1.34 - p.y) / 0.50, 0.0, 1.0);
      p.x += sin(wt * 2.5 + p.y * 4.0) * 0.012 * windStr * cuff;
      p = rotY(p, torsoTwist); n = rotNY(n, torsoTwist);
      p = rotX(p, 0.94, walkLean); n = rotNX(n, walkLean);
    } else if (mat == 2) {
      // Breathing chest expansion, spine counter-twist & dynamic wind/stride haori flutter
      p.z += breath * 0.008 * smoothstep(1.05, 1.36, p.y);
      if (mask > 0.01) {
        let w1 = sin(p.y * 5.2 + p.z * 3.8 - wt * 3.2);
        let w2 = cos(p.y * 9.0 - p.x * 4.5 - wt * 4.8) * 0.35;
        p.z -= (0.014 + 0.075 * walkBlend + 0.032 * (w1 + w2) * windStr) * mask;
        p.x += (0.022 * w1 + 0.016 * w2) * windStr * mask;
      }
      p = rotY(p, torsoTwist); n = rotNY(n, torsoTwist);
      p = rotX(p, 0.94, walkLean); n = rotNX(n, walkLean);
      p.x += hipSway * (1.0 - mask * 0.45);
    } else if (mat == 8 || mat == 1) {
      // Head & Kasa hat calmly look across the horizon while idle and counterbalance stride
      p = rotY(p, idleScan + torsoTwist * 0.35);
      n = rotNY(n, idleScan + torsoTwist * 0.35);
      p = rotX(p, 0.94, walkLean);
      n = rotNX(n, walkLean);
      p.x += hipSway * 0.45;
    } else if (mat == 9) {
      p = rotY(p, torsoTwist * 0.45);
      n = rotNY(n, torsoTwist * 0.45);
      p = rotX(p, 0.94, walkLean * 0.5);
      n = rotNX(n, walkLean * 0.5);
      p.x += hipSway * 0.85;
    }
    p.y += bob;

    let cy = cos(u.ronin.w); let sy = sin(u.ronin.w);
    let wx = p.x * cy + p.z * sy;
    let wz = -p.x * sy + p.z * cy;
    p = vec3f(u.ronin.x + wx, u.ronin.y + p.y, u.ronin.z + wz);
    n = vec3f(n.x * cy + n.z * sy, n.y, -n.x * sy + n.z * cy);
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
  let n = normalize(in.norm);
  let V = normalize(u.cam.xyz - in.wPos);
  let lightDir = normalize(mix(u.moonDir.xyz, u.sunDir.xyz, smoothstep(0.05, 0.25, u.tod.z)));
  let pal = samplePalette(u.tod.y);
  let mat = i32(round(in.data.x));
  let dist = length(in.wPos - u.cam.xyz);

  let skyFill = mix(pal.skyHor * 0.45, pal.skyTop * 0.55, 0.5 + 0.5 * n.y);
  let ndl = max(dot(n, lightDir), 0.0);
  let dirLight = mix(vec3f(0.14, 0.22, 0.34), pal.sunCol * 0.34, smoothstep(0.05, 0.35, u.tod.z)) * ndl;
  let totalLight = skyFill * (0.28 + 0.22 * pal.sunAmb) + dirLight * pal.sunAmb;
  let minAmb = mix(0.024, 0.15, min(pal.sunAmb, 1.0));

  if (mat == 0) {
    // Infinite landscape topography: crisp strata rock crags & meadow loam without muddy fog blur
    let rockTex = fbm2(in.wPos.xz * 0.09, 4);
    let fineTex = fbm2(in.wPos.xz * 0.48, 3);
    let crispCrag = fbm2(vec2f(in.wPos.x * 0.22, in.wPos.y * 0.65), 3);
    let slope = clamp(1.0 - n.y, 0.0, 1.0);
    let rockMask = smoothstep(0.16, 0.40, slope + (rockTex - 0.5) * 0.24 + smoothstep(20.0, 52.0, in.wPos.y) * 0.35);

    let mtnAlbedo = mix(pal.mtnForest * (0.76 + 0.48 * rockTex), pal.mtnRock * (0.70 + 0.42 * fineTex + 0.26 * crispCrag), rockMask);
    let mtnLit = mtnAlbedo * (0.44 + 0.96 * ndl + 0.22 * (0.5 + 0.5 * n.y));
    let soilCol = pal.grassLush * vec3f(0.45, 0.38, 0.28) * (0.65 + 0.35 * fineTex);

    let nearMask = max(smoothstep(24.0, 52.0, dist), smoothstep(0.18, 0.38, slope));
    var col = mix(soilCol, mtnLit, nearMask);

    // Subtle aerial perspective keeping distant mountain crags crisp
    let fogCol = mix(pal.skyHor, pal.mistCol, 0.35);
    let hazeRate = mix(0.0015, 0.0034, pal.mistAmt);
    let haze = 1.0 - exp(-max(dist - 42.0, 0.0) * hazeRate);
    col = mix(col, fogCol, haze * mix(0.28, 0.58, pal.mistAmt));

    let mistBand = smoothstep(10.0, -4.0, in.wPos.y) * smoothstep(38.0, 88.0, dist) * (1.0 - smoothstep(175.0, 275.0, dist));
    let mistTex = fbm2(in.wPos.xz * 0.020 - vec2f(u.cam.w * 0.09, 0.0), 3);
    col = mix(col, pal.mistCol, mistBand * (0.14 + 0.30 * mistTex) * pal.mistAmt);
    return vec4f(col, 1.0);
  }

  if (mat == 3) {
    let bark = fbm2(vec2f(in.lPos.x * 18.0 + in.lPos.z * 18.0, in.lPos.y * 5.0), 3);
    let albedo = mix(vec3f(0.055, 0.038, 0.028), vec3f(0.115, 0.082, 0.058), bark);
    return vec4f(albedo * (vec3f(minAmb) + totalLight), 1.0);
  }

  if (mat == 5) {
    let topShade = 0.45 + 0.55 * clamp(n.y * 0.7 + 0.3, 0.0, 1.0);
    let albedo = pal.grassLush * vec3f(0.55, 0.72, 0.55);
    return vec4f(albedo * (vec3f(minAmb * 1.2) + totalLight) * topShade, 1.0);
  }

  // Articulated Samurai materials: bamboo Kasa hat (1), kimono/Obi (2), hakama/shin ties/sandals (4), sleeves/hands (6), head/hair (8), lacquered katana (9)
  var albedo = vec3f(0.026, 0.032, 0.048);
  var specAmt = 0.05;
  if (mat == 1) {
    // Woven bamboo Kasa hat with warm outer straw ribs & deep shadowed inner underside
    let weave = 0.84 + 0.26 * sin(atan2(in.lPos.z - 0.015, in.lPos.x) * 30.0);
    let isKnot = smoothstep(0.05, 0.02, length(in.lPos.xz - vec2f(0.0, 0.015))) * smoothstep(1.76, 1.80, in.lPos.y);
    let topMask = smoothstep(-0.12, 0.25, n.y);
    let topCol = mix(vec3f(0.145, 0.100, 0.054) * weave, vec3f(0.048, 0.034, 0.022), isKnot);
    albedo = mix(vec3f(0.036, 0.024, 0.016), topCol, topMask);
    specAmt = 0.08 * topMask;
  } else if (mat == 8) {
    // Hair cranium under hat vs warm natural skin on jaw/face/neck
    let hairMask = smoothstep(1.52, 1.59, in.lPos.y) + smoothstep(0.02, -0.04, in.lPos.z) * smoothstep(1.42, 1.50, in.lPos.y);
    albedo = mix(vec3f(0.165, 0.112, 0.082), vec3f(0.020, 0.018, 0.022), clamp(hairMask, 0.0, 1.0));
    specAmt = 0.03;
  } else if (mat == 6 && abs(in.data.y) > 1.5) {
    // Articulated left/right hands emerging from kimono sleeves
    albedo = vec3f(0.160, 0.108, 0.078);
    specAmt = 0.03;
  } else if (mat == 9) {
    // Lacquered dark diagonal katana scabbard, cord hilt, and circular tsuba guard
    let isTsuba = step(-0.22, in.lPos.z) * step(in.lPos.z, -0.15) * step(1.32, in.lPos.y);
    albedo = mix(vec3f(0.024, 0.024, 0.030), vec3f(0.068, 0.062, 0.054), isTsuba);
    specAmt = 0.38;
  } else if (mat == 2 && in.lPos.y >= 0.92 && in.lPos.y <= 1.02) {
    // Woven deep burgundy/slate silk Obi sash
    albedo = vec3f(0.068, 0.026, 0.028);
    specAmt = 0.09;
  } else if (mat == 4) {
    // Dark pleated hakama, tied calf wraps (kyahan), and woven waraji sandals
    let isShin = smoothstep(0.38, 0.32, in.lPos.y);
    let isSandal = smoothstep(0.065, 0.035, in.lPos.y);
    albedo = mix(vec3f(0.022, 0.025, 0.036), vec3f(0.034, 0.032, 0.038), isShin);
    albedo = mix(albedo, vec3f(0.085, 0.062, 0.038), isSandal);
    specAmt = 0.05;
  }

  let H = normalize(lightDir + V);
  let spec = pow(max(dot(n, H), 0.0), 28.0) * specAmt * pal.sunAmb;
  let rimUp = smoothstep(-0.20, 0.35, n.y);
  let rim = pal.haloCol * pow(1.0 - clamp(abs(dot(n, V)), 0.0, 1.0), 6.0) * (0.03 + 0.14 * pow(max(dot(-V, lightDir), 0.0), 2.5)) * rimUp;
  return vec4f(albedo * (vec3f(minAmb) + totalLight * 1.15) + pal.sunCol * spec * 0.25 + rim, 1.0);
}
`;

// ---------------------------------------------------------------- Infinite Wrapping Grass & Bonsai Needles
const W_GRASS = W_COMMON + /*wgsl*/`
@group(0) @binding(0) var<uniform> u: U;

override ROWS: u32 = 8u;

struct Inst {
  @location(0) posH: vec4f, // xyz = base/tile pos (y = tileSpan when grass), w = blade height
  @location(1) data: vec4f, // x = yaw, y = width, z = curveBias, w = seed
};

struct VOut {
  @builtin(position) clip: vec4f,
  @location(0) wPos: vec3f,
  @location(1) uv: vec2f,   // x = across, y = t (0..1)
  @location(2) info: vec2f, // x = seed, y = gust
};

@vertex fn vs(inst: Inst, @builtin(vertex_index) vid: u32) -> VOut {
  let row = vid >> 1u;
  let side = f32(i32(vid & 1u) * 2 - 1);
  let t = f32(row) / f32(ROWS);

  let curve = inst.data.z;
  let isNeedle = select(0.0, 1.0, curve < 0.0);

  var root = inst.posH.xyz;
  var slopeGrass = 1.0;
  if (isNeedle < 0.5) {
    // Wrap infinite meadow grass tile seamlessly around camera XZ and evaluate live terrain height!
    let span = inst.posH.y;
    let wx = u.cam.x + (fract((inst.posH.x - u.cam.x) / span + 0.5) * span - 0.5 * span);
    let wz = u.cam.z + (fract((inst.posH.z - u.cam.z) / span + 0.5) * span - 0.5 * span);
    let wy = terrainY(wx, wz);
    let tn = terrainN(wx, wz);
    slopeGrass = smoothstep(0.68, 0.88, tn.y) * (1.0 - smoothstep(38.0, 68.0, wy));
    root = vec3f(wx, wy - 0.05, wz);
  }

  let h = inst.posH.w * select(1.0, 0.35 + 0.65 * slopeGrass, isNeedle < 0.5);
  let yaw = inst.data.x;
  let wBase = inst.data.y;
  let seed = inst.data.w;
  let isPlume = smoothstep(0.85, 0.90, seed) * (1.0 - isNeedle);

  let distCam = length(root - u.cam.xyz);
  let fadeMax = select(u.camUp.w, inst.posH.y * 0.48, isNeedle < 0.5);
  let fade = (1.0 - smoothstep(fadeMax * 0.72, fadeMax, distCam)) * select(1.0, smoothstep(0.04, 0.25, slopeGrass), isNeedle < 0.5);
  let taper = pow(max(1.0 - t * 0.96, 0.015), 0.75);
  let plumeSwell = 1.0 + isPlume * smoothstep(0.62, 0.80, t) * (1.0 - smoothstep(0.88, 1.0, t)) * 1.4;
  let halfW = wBase * taper * plumeSwell * fade;

  let wt = u.cam.w * u.terrainOff.z;
  let g1 = sin(root.x * 0.16 + root.z * 0.12 - wt * 2.4 + seed * 1.8);
  let g2 = cos(root.x * 0.38 - root.z * 0.30 - wt * 4.1 + seed * 5.7) * 0.40;
  let gust = (g1 + g2) * (0.55 + 0.45 * u.terrainOff.z);

  let cY = cos(yaw); let sY = sin(yaw);
  let right = vec3f(cY, 0.0, -sY);
  let fwd = vec3f(sY, 0.0, cY);
  let windDir = normalize(vec3f(0.94, 0.0, 0.34));

  let bendG = (0.22 * u.terrainOff.z + 0.16 * gust) * h * (0.45 * t * t + 0.55 * t * t * t);
  let bendN = (0.04 + 0.06 * gust) * h * t;
  let bend = select(bendG, bendN, isNeedle > 0.5);

  let droopG = t * t * t * (0.14 + 0.07 * max(gust, 0.0));
  let yGrass = h * (t - droopG);
  let nLift = 0.08 + 0.30 * fract(abs(seed) * 13.7);
  let yNeedle = h * t * nLift;
  let yGrow = select(yGrass, yNeedle, isNeedle > 0.5);

  var wPos = root;
  wPos += vec3f(0.0, yGrow * fade, 0.0);
  wPos += right * (side * halfW);
  wPos += fwd * (h * abs(curve) * (t * t));
  wPos += windDir * bend;

  var o: VOut;
  o.clip = u.vp * vec4f(wPos, 1.0);
  o.wPos = wPos;
  o.uv = vec2f(side, t);
  o.info = vec2f(select(seed, -1.0, isNeedle > 0.5), clamp(0.5 + 0.5 * gust, 0.0, 1.0));
  return o;
}

@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let t = in.uv.y;
  let seed = in.info.x;
  let gust = in.info.y;
  let pal = samplePalette(u.tod.y);

  let V = normalize(u.cam.xyz - in.wPos);
  let lightDir = normalize(mix(u.moonDir.xyz, u.sunDir.xyz, smoothstep(0.05, 0.25, u.tod.z)));
  let skyLight = pal.skyHor * 0.38 + pal.skyTop * 0.30;
  let dirLight = pal.sunCol * 0.25 * max(lightDir.y, 0.15) * smoothstep(0.05, 0.35, u.tod.z);

  if (seed < 0.0) {
    let pineBase = pal.grassLush * vec3f(0.45, 0.65, 0.52);
    let nightMin = mix(0.03, 0.22, min(pal.sunAmb, 1.0));
    let tip = (0.35 + 0.65 * t) * (vec3f(nightMin) + skyLight * 0.4 + dirLight * 0.55);
    return vec4f(pineBase * tip, 1.0);
  }

  let ao = mix(0.20, 1.0, smoothstep(0.0, 0.44, t));
  let isDry = smoothstep(0.35, 0.90, fract(seed * 27.3));
  let bladeTint = mix(pal.grassLush, pal.grassDry, isDry * 0.52);

  let back = pow(max(dot(-V, lightDir), 0.0), 2.4);
  let sunSheen = pow(max(dot(normalize(vec3f(0.0, 1.0, 0.0) + lightDir), V), 0.0), 6.0) * 0.18 * pal.sunAmb;
  let nightDim = smoothstep(0.05, 0.35, pal.sunAmb);
  let sss = pal.grassTip * (0.28 + 0.72 * back) * smoothstep(0.45, 0.99, t) * (0.30 + 0.70 * gust) * mix(0.28, 1.0, nightDim);
  let isPlume = smoothstep(0.85, 0.92, seed);
  let plumeGlow = isPlume * smoothstep(0.65, 0.95, t) * pal.grassTip * mix(0.18, 0.45, nightDim);

  var col = (bladeTint * (mix(0.25, 0.55, nightDim) + 0.75 * pal.sunAmb + skyLight * 0.45) + sunSheen + sss + plumeGlow) * ao;

  let dist = length(in.wPos - u.cam.xyz);
  let fogCol = mix(pal.skyHor, pal.mistCol, 0.35);
  let fog = (1.0 - exp(-max(dist - 34.0, 0.0) * mix(0.0018, 0.0036, pal.mistAmt))) * 0.45;
  col = mix(col, fogCol, fog);
  return vec4f(col, 1.0);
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

@fragment fn fs() -> @location(0) vec4f {
  let pal = samplePalette(u.tod.y);
  return vec4f(mix(vec3f(0.015, 0.016, 0.020), pal.mtnRock * 0.45, 0.4), 1.0);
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
  let hdr = textureSampleLevel(tSrc, sLin, in.uv, 0.0).rgb;
  let n0 = textureSampleLevel(tSrc, sLin, in.uv + vec2f( tx.x, 0.0), 0.0).rgb;
  let n1 = textureSampleLevel(tSrc, sLin, in.uv + vec2f(-tx.x, 0.0), 0.0).rgb;
  let n2 = textureSampleLevel(tSrc, sLin, in.uv + vec2f(0.0,  tx.y), 0.0).rgb;
  let n3 = textureSampleLevel(tSrc, sLin, in.uv + vec2f(0.0, -tx.y), 0.0).rgb;
  let sharp = max(vec3f(0.0), hdr + (hdr * 4.0 - n0 - n1 - n2 - n3) * 0.16);
  let blm = textureSampleLevel(tAux, sLin, in.uv, 0.0).rgb;
  let col = (sharp + blm * u.params.y) * u.params.x;
  let q = in.uv - 0.5;
  let vig = 1.0 - dot(q, q) * 0.14;
  var mapped = agx(col * vig);
  mapped += (h12(in.pos.xy) - 0.5) / 255.0;
  return vec4f(mapped, 1.0);
}
`;
