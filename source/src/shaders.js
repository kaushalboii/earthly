// ============================================================================
// WGSL shaders: Eye-accurate 24h Rayleigh Sky, Clouds, PBR Mountains, Ronin & Grass
// ============================================================================

const W_COMMON = /*wgsl*/`
struct U {
  vp: mat4x4f,      // 0..15
  cam: vec4f,       // 16..19: xyz = camera pos, w = time
  camFwd: vec4f,    // 20..23: xyz = fwd, w = tanHalfFov
  camRight: vec4f,  // 24..27: xyz = right, w = aspect
  camUp: vec4f,     // 28..31: xyz = up, w = drawDist
  sunDir: vec4f,    // 32..35: xyz = dir to sun, w = sunRad
  params: vec4f,    // 36..39: x = exposure, y = bloom, z = wind, w = dayLight
  ronin: vec4f,     // 40..43: xyz = world pos, w = yaw
  tod: vec4f,       // 44..47: x = tod [0..1), y = hours [0..24), z = sunVis, w = moonVis
  roninAnim: vec4f, // 48..51: x = walkPhase, y = walkBlend [0..1], z = breath, w = unused
  moonDir: vec4f,   // 52..55: xyz = dir to moon, w = moonRad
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
    q = mat2x2f(1.6, 1.2, -1.2, 1.6) * q + vec2f(13.7, 29.3);
    a *= 0.5;
  }
  return s / norm;
}

fn palKey(idx: i32) -> Pal {
  // 0: 00:00 Clear Starry Midnight (deep navy-teal night sky & crisp moonlight)
  if (idx == 0) {
    return Pal(
      vec3f(0.005, 0.012, 0.028), vec3f(0.018, 0.042, 0.070),
      vec3f(0.90, 0.94, 1.00), vec3f(0.14, 0.24, 0.34),
      vec3f(0.008, 0.016, 0.024), vec3f(0.016, 0.024, 0.036),
      vec3f(0.022, 0.046, 0.068), vec3f(0.005, 0.012, 0.014),
      vec3f(0.010, 0.016, 0.018), vec3f(0.16, 0.26, 0.34),
      vec3f(0.026, 0.044, 0.068), vec3f(0.28, 0.65, 0.72),
      0.06, 0.95, 0.12
    );
  }
  // 1: 05:45 Amber Dawn (cool twilight zenith + golden-peach sunrise horizon)
  if (idx == 1) {
    return Pal(
      vec3f(0.055, 0.135, 0.285), vec3f(1.10, 0.50, 0.20),
      vec3f(2.80, 1.20, 0.42), vec3f(1.20, 0.48, 0.16),
      vec3f(0.035, 0.052, 0.065), vec3f(0.12, 0.10, 0.11),
      vec3f(0.55, 0.28, 0.16), vec3f(0.020, 0.036, 0.015),
      vec3f(0.045, 0.042, 0.018), vec3f(0.88, 0.38, 0.12),
      vec3f(0.82, 0.46, 0.34), vec3f(0.95, 0.54, 0.22),
      0.34, 0.10, 0.85
    );
  }
  // 2: 08:30 Fresh Morning (crisp azure morning sky + golden-peach morning sun horizon)
  if (idx == 2) {
    return Pal(
      vec3f(0.14, 0.44, 0.88), vec3f(0.95, 0.72, 0.56),
      vec3f(3.20, 2.35, 1.55), vec3f(1.10, 0.72, 0.48),
      vec3f(0.065, 0.145, 0.085), vec3f(0.24, 0.22, 0.22),
      vec3f(0.76, 0.68, 0.64), vec3f(0.045, 0.125, 0.022),
      vec3f(0.115, 0.110, 0.032), vec3f(0.56, 0.54, 0.22),
      vec3f(1.02, 0.92, 0.84), vec3f(0.98, 0.86, 0.68),
      0.86, 0.0, 0.34
    );
  }
  // 3: 12:30 Midday Daylight (natural azure blue sky + sunlit clouds & true green hills)
  if (idx == 3) {
    return Pal(
      vec3f(0.11, 0.39, 0.88), vec3f(0.60, 0.79, 0.94),
      vec3f(3.80, 3.55, 3.05), vec3f(0.95, 0.96, 0.92),
      vec3f(0.055, 0.165, 0.072), vec3f(0.24, 0.25, 0.26),
      vec3f(0.56, 0.74, 0.88), vec3f(0.052, 0.155, 0.020),
      vec3f(0.145, 0.135, 0.035), vec3f(0.45, 0.62, 0.14),
      vec3f(1.08, 1.10, 1.12), vec3f(0.92, 0.96, 0.74),
      1.15, 0.0, 0.08
    );
  }
  // 4: 15:30 Sunny Late Afternoon (natural warm-blue sky + golden daylight)
  if (idx == 4) {
    return Pal(
      vec3f(0.13, 0.36, 0.78), vec3f(0.76, 0.74, 0.68),
      vec3f(3.30, 2.65, 1.85), vec3f(1.05, 0.78, 0.54),
      vec3f(0.062, 0.145, 0.075), vec3f(0.26, 0.23, 0.21),
      vec3f(0.68, 0.65, 0.60), vec3f(0.048, 0.135, 0.020),
      vec3f(0.135, 0.120, 0.032), vec3f(0.54, 0.52, 0.16),
      vec3f(1.02, 0.95, 0.84), vec3f(0.98, 0.82, 0.56),
      0.95, 0.0, 0.22
    );
  }
  // 5: 18:15 Golden-Crimson Evening Sunset (deep indigo dusk + blazing orange-red horizon)
  if (idx == 5) {
    return Pal(
      vec3f(0.065, 0.085, 0.195), vec3f(1.38, 0.28, 0.09),
      vec3f(2.60, 0.65, 0.16), vec3f(1.35, 0.34, 0.10),
      vec3f(0.028, 0.032, 0.048), vec3f(0.14, 0.075, 0.065),
      vec3f(0.42, 0.14, 0.09), vec3f(0.012, 0.018, 0.008),
      vec3f(0.028, 0.022, 0.010), vec3f(0.82, 0.18, 0.05),
      vec3f(0.75, 0.26, 0.22), vec3f(0.88, 0.22, 0.08),
      0.28, 0.05, 0.78
    );
  }
  // 6: 20:00 Blue Hour & Rising Moon (cool cobalt dusk + frosty silver highlights)
  return Pal(
    vec3f(0.018, 0.045, 0.105), vec3f(0.095, 0.155, 0.235),
    vec3f(0.98, 1.00, 0.96), vec3f(0.24, 0.34, 0.44),
    vec3f(0.016, 0.032, 0.052), vec3f(0.042, 0.065, 0.095),
    vec3f(0.075, 0.125, 0.185), vec3f(0.009, 0.016, 0.018),
    vec3f(0.016, 0.022, 0.024), vec3f(0.28, 0.36, 0.44),
    vec3f(0.085, 0.115, 0.165), vec3f(0.45, 0.58, 0.72),
    0.10, 0.52, 0.22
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
    mix(a.horBand, b.horBand, t)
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

  // Real atmospheric Rayleigh zenith -> horizon gradient
  let hCurve = pow(1.0 - clamp(max(rd.y, 0.0), 0.0, 1.0), mix(1.25, 3.0, pal.horBand));
  var col = mix(pal.skyTop, pal.skyHor, hCurve);

  // Warm solar horizon ribbon at dawn / sunset
  let horRibbon = pow(1.0 - clamp(abs(rd.y), 0.0, 1.0), 9.0);
  col += pal.haloCol * horRibbon * 0.45 * pal.horBand;

  // Natural multi-octave sky clouds (cumulus wisps & high cirrus illuminated by current sun/moon)
  if (rd.y > 0.005) {
    let uvC = rd.xz / (rd.y + 0.16) * 0.85;
    let drift = vec2f(time * 0.008, time * 0.003);
    let cBase = fbm2(uvC + drift, 4);
    let cDetail = fbm2(uvC * 2.7 - drift * 1.4, 3);
    let dens = smoothstep(0.47, 0.82, cBase * 0.72 + cDetail * 0.34) * smoothstep(0.01, 0.22, rd.y);
    let lightV = normalize(mix(moonDir, sunDir, smoothstep(0.05, 0.25, sunVis)));
    let muC = max(dot(rd, lightV), 0.0);
    let edgeGlow = pow(muC, 5.0) * 0.65;
    let cShade = mix(pal.skyTop * 0.7 + pal.skyHor * 0.35, pal.cloudCol, 0.55 + 0.45 * (1.0 - cDetail)) + pal.haloCol * edgeGlow * dens;
    col = mix(col, cShade, dens * 0.72);
  }

  // Night stars (only when visible at twilight/midnight, hidden behind dense cloud patches)
  if (pal.starVis > 0.01 && rd.y > 0.02) {
    let sp = rd.xz / max(rd.y + 0.32, 0.32) * 125.0;
    let id = floor(sp);
    let f = fract(sp) - 0.5;
    let h = h12(id);
    if (h > 0.985) {
      let twk = 0.55 + 0.45 * sin(time * 2.2 + h * 115.0);
      let st = exp(-dot(f, f) * 52.0) * smoothstep(0.02, 0.28, rd.y);
      col += mix(vec3f(0.75, 0.88, 1.0), vec3f(1.0, 0.88, 0.72), fract(h * 37.0)) * st * twk * pal.starVis * 1.6;
    }
  }

  // Real-scale Solar disc + Mie forward aureole glare
  if (sunVis > 0.005) {
    let angS = acos(clamp(dot(rd, sunDir), -1.0, 1.0));
    let muS = max(dot(rd, sunDir), 0.0);
    // Broad warm atmospheric scatter around sun
    col += pal.haloCol * pow(muS, 6.0) * 0.35 * sunVis;
    col += pal.sunCol * pow(muS, 42.0) * 0.45 * sunVis;

    // Realistic sun radius: crisp small noon sun (~0.028) gently widening via horizon refraction at dawn/sunset (~0.072)
    let elevFade = smoothstep(0.05, 0.36, sunDir.y);
    let rSun = mix(0.070, 0.028, elevFade);
    let halo = exp(-max(angS - rSun, 0.0) * (18.0 + 18.0 * elevFade));
    col += pal.sunCol * halo * 0.32 * sunVis;

    let crisp = 1.0 - smoothstep(rSun * 0.90, rSun * 1.15, angS);
    col = mix(col, pal.sunCol * 1.35, crisp * sunVis);
  }

  // Natural cratered Full Moon (night / blue hour)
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

// ---------------------------------------------------------------- PBR Terrain, Mountain, Ronin & Bonsai
const W_SOLID = W_COMMON + /*wgsl*/`
@group(0) @binding(0) var<uniform> u: U;

struct VIn {
  @location(0) pos: vec3f,
  @location(1) norm: vec3f,
  @location(2) data: vec2f, // x = matId (0=terrain, 1=hat/head/katana, 2=cloak, 3=bark, 4=legs, 5=foliage, 6=sleeves), y = mask
};

struct VOut {
  @builtin(position) clip: vec4f,
  @location(0) wPos: vec3f,
  @location(1) norm: vec3f,
  @location(2) data: vec2f,
  @location(3) lPos: vec3f,
};

@vertex fn vs(v: VIn) -> VOut {
  var p = v.pos;
  var n = v.norm;
  let mat = i32(round(v.data.x));
  let mask = v.data.y;
  let wt = u.cam.w * u.params.z;

  if (mat == 1 || mat == 2 || mat == 4 || mat == 6) {
    let walkPhase = u.roninAnim.x;
    let walkBlend = u.roninAnim.y;
    let breath = u.roninAnim.z;

    let bob = (abs(sin(walkPhase)) * 0.048) * walkBlend + breath * 0.008;
    let hipSway = sin(walkPhase) * 0.025 * walkBlend;

    if (mat == 4) {
      let legPhase = select(sin(walkPhase), -sin(walkPhase), mask < 0.0) * walkBlend;
      let footMask = clamp(1.0 - p.y / 0.88, 0.0, 1.0);
      p.z += legPhase * 0.25 * footMask;
      p.y += max(legPhase, 0.0) * 0.055 * footMask;
    } else if (mat == 6) {
      let armPhase = select(-sin(walkPhase), sin(walkPhase), mask < 0.0) * walkBlend;
      let cuffMask = clamp((1.34 - p.y) / 0.42, 0.0, 1.0);
      p.z += (armPhase * 0.15 + sin(wt * 2.4 + p.x * 3.0) * 0.018) * cuffMask;
      p.x += sin(wt * 3.1 + p.y * 4.0) * 0.016 * cuffMask;
    } else if (mat == 2 && mask > 0.01) {
      let w1 = sin(p.y * 4.6 + p.z * 3.6 - wt * 3.2);
      let w2 = cos(p.y * 9.0 - p.x * 5.0 - wt * 5.0) * 0.38;
      p.z -= (0.04 + 0.14 * walkBlend + 0.065 * (w1 + w2)) * mask;
      p.x += (0.045 * w1 + 0.035 * w2) * mask + hipSway * (1.0 - mask * 0.5);
    } else if (mat == 1) {
      p.x += hipSway * smoothstep(0.65, 1.50, p.y);
    }
    p.y += bob;

    let cy = cos(u.ronin.w); let sy = sin(u.ronin.w);
    let wx = p.x * cy + p.z * sy;
    let wz = -p.x * sy + p.z * cy;
    p = vec3f(u.ronin.x + wx, u.ronin.y + p.y, u.ronin.z + wz);
    n = vec3f(n.x * cy + n.z * sy, n.y, -n.x * sy + n.z * cy);
  } else if ((mat == 3 || mat == 5) && mask > 0.01) {
    let sway = sin(p.x * 0.35 + p.y * 0.55 - wt * 1.8) + 0.3 * cos(p.y * 1.2 - wt * 2.9);
    p.x += sway * 0.11 * mask;
    p.y -= abs(sway) * 0.02 * mask;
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
  let rd = (in.wPos - u.cam.xyz) / max(dist, 0.001);

  let skyFill = mix(pal.skyHor * 0.45, pal.skyTop * 0.55, 0.5 + 0.5 * n.y);
  let ndl = max(dot(n, lightDir), 0.0);
  let dirLight = mix(vec3f(0.14, 0.22, 0.32), pal.sunCol * 0.35, smoothstep(0.05, 0.35, u.tod.z)) * ndl;
  let totalLight = skyFill * (0.28 + 0.22 * pal.sunAmb) + dirLight * pal.sunAmb;

  if (mat == 0) {
    // Ground soil under foreground grass -> alpine forest & granite mountain ridge with real slope relief
    let rockTex = fbm2(in.wPos.xz * 0.09, 4);
    let fineTex = fbm2(in.wPos.xz * 0.38, 3);
    let slope = clamp(1.0 - n.y, 0.0, 1.0);
    let rockMask = smoothstep(0.24, 0.52, slope + (rockTex - 0.5) * 0.25);

    let mtnAlbedo = mix(pal.mtnForest * (0.8 + 0.4 * rockTex), pal.mtnRock * (0.75 + 0.5 * fineTex), rockMask);
    let mtnLit = mtnAlbedo * (0.55 + 0.85 * ndl + 0.25 * (0.5 + 0.5 * n.y));
    let soilCol = pal.grassLush * vec3f(0.45, 0.38, 0.28) * (0.65 + 0.35 * fineTex);

    let nearMask = smoothstep(20.0, 48.0, dist);
    var col = mix(soilCol, mtnLit, nearMask);

    // Physical aerial perspective & valley morning/evening mist
    let fogCol = mix(pal.skyHor, pal.mistCol, 0.45);
    let haze = 1.0 - exp(-max(dist - 24.0, 0.0) * 0.0042);
    col = mix(col, fogCol, haze * 0.72);

    let mistBand = smoothstep(14.0, -4.0, in.wPos.y) * smoothstep(26.0, 75.0, dist) * (1.0 - smoothstep(170.0, 265.0, dist));
    let mistTex = fbm2(in.wPos.xz * 0.022 - vec2f(u.cam.w * 0.10, 0.0), 3);
    col = mix(col, pal.mistCol, mistBand * (0.22 + 0.38 * mistTex));
    return vec4f(col, 1.0);
  }

  let minAmb = mix(0.028, 0.16, min(pal.sunAmb, 1.0));

  if (mat == 3) {
    // Weathered Japanese pine bark with vertical bark fissures
    let bark = fbm2(vec2f(in.lPos.x * 18.0 + in.lPos.z * 18.0, in.lPos.y * 5.0), 3);
    let albedo = mix(vec3f(0.055, 0.038, 0.028), vec3f(0.115, 0.082, 0.058), bark);
    return vec4f(albedo * (vec3f(minAmb) + totalLight), 1.0);
  }

  if (mat == 5) {
    // Pine cushion foliage: evergreen needles reacting smoothly to real skylight & sun
    let topShade = 0.45 + 0.55 * clamp(n.y * 0.7 + 0.3, 0.0, 1.0);
    let albedo = pal.grassLush * vec3f(0.55, 0.72, 0.55);
    return vec4f(albedo * (vec3f(minAmb * 1.2) + totalLight) * topShade, 1.0);
  }

  // Ronin: woven Kasa bamboo hat, dark indigo/charcoal kimono cloth sleeves & hakama, metallic katana accent
  var albedo = vec3f(0.026, 0.030, 0.042);
  var specAmt = 0.04;
  if (mat == 1 && in.lPos.y > 1.52) {
    // Woven bamboo Kasa straw hat (warm natural tan-brown reeds catching light!)
    let weave = 0.85 + 0.25 * sin(atan2(in.lPos.z, in.lPos.x) * 28.0);
    albedo = vec3f(0.11, 0.078, 0.046) * weave;
    specAmt = 0.08;
  } else if (mat == 1 && abs(in.lPos.x) > 0.14) {
    // Lacquered steel Katana scabbard & tsuba glint
    albedo = vec3f(0.035, 0.036, 0.042);
    specAmt = 0.28;
  }

  let H = normalize(lightDir + V);
  let spec = pow(max(dot(n, H), 0.0), 28.0) * specAmt * pal.sunAmb;
  let rim = pal.haloCol * pow(1.0 - clamp(abs(dot(n, V)), 0.0, 1.0), 6.0) * (0.04 + 0.16 * pow(max(dot(-V, lightDir), 0.0), 2.5));
  return vec4f(albedo * (vec3f(minAmb) + totalLight * 1.15) + pal.sunCol * spec * 0.25 + rim, 1.0);
}
`;

// ---------------------------------------------------------------- Meadow Grass, Susuki Plumes & Bonsai Needles
const W_GRASS = W_COMMON + /*wgsl*/`
@group(0) @binding(0) var<uniform> u: U;

override ROWS: u32 = 8u;

struct Inst {
  @location(0) posH: vec4f, // xyz = root pos, w = blade height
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

  let root = inst.posH.xyz;
  let h = inst.posH.w;
  let yaw = inst.data.x;
  let wBase = inst.data.y;
  let curve = inst.data.z;
  let seed = inst.data.w;

  let isNeedle = select(0.0, 1.0, curve < 0.0);
  let isPlume = smoothstep(0.85, 0.90, seed) * (1.0 - isNeedle);

  let distCam = length(root - u.cam.xyz);
  let fade = 1.0 - smoothstep(u.camUp.w * 0.72, u.camUp.w, distCam);
  let taper = pow(max(1.0 - t * 0.96, 0.015), 0.75);
  let plumeSwell = 1.0 + isPlume * smoothstep(0.62, 0.80, t) * (1.0 - smoothstep(0.88, 1.0, t)) * 1.4;
  let halfW = wBase * taper * plumeSwell * fade;

  let wt = u.cam.w * u.params.z;
  let g1 = sin(root.x * 0.16 + root.z * 0.12 - wt * 2.4 + seed * 1.8);
  let g2 = cos(root.x * 0.38 - root.z * 0.30 - wt * 4.1 + seed * 5.7) * 0.40;
  let gust = g1 + g2;

  let cY = cos(yaw); let sY = sin(yaw);
  let right = vec3f(cY, 0.0, -sY);
  let fwd = vec3f(sY, 0.0, cY);
  let windDir = normalize(vec3f(0.94, 0.0, 0.34));

  let bendG = (0.24 + 0.18 * gust) * h * (0.45 * t * t + 0.55 * t * t * t);
  let bendN = (0.04 + 0.06 * gust) * h * t;
  let bend = select(bendG, bendN, isNeedle > 0.5);

  let droopG = t * t * t * (0.15 + 0.07 * max(gust, 0.0));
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

  // Pine needle rosettes: real shaded pine green reacting cleanly to day/sunset/moonlight
  if (seed < 0.0) {
    let pineBase = pal.grassLush * vec3f(0.45, 0.65, 0.52);
    let tip = (0.35 + 0.65 * t) * (vec3f(0.22) + skyLight * 0.4 + dirLight * 0.55);
    return vec4f(pineBase * tip, 1.0);
  }

  // Root-to-tip Ambient Occlusion + natural lush vs dry olive straw variation
  let ao = mix(0.20, 1.0, smoothstep(0.0, 0.44, t));
  let isDry = smoothstep(0.35, 0.90, fract(seed * 27.3));
  let bladeTint = mix(pal.grassLush, pal.grassDry, isDry * 0.52);

  // Sunlit subsurface translucency & waxy sky specular sheen on wind-bent blades
  let back = pow(max(dot(-V, lightDir), 0.0), 2.4);
  let sunSheen = pow(max(dot(normalize(vec3f(0.0, 1.0, 0.0) + lightDir), V), 0.0), 6.0) * 0.18 * pal.sunAmb;
  let nightDim = smoothstep(0.05, 0.35, pal.sunAmb);
  let sss = pal.grassTip * (0.28 + 0.72 * back) * smoothstep(0.45, 0.99, t) * (0.30 + 0.70 * gust) * mix(0.28, 1.0, nightDim);
  let isPlume = smoothstep(0.85, 0.92, seed);
  let plumeGlow = isPlume * smoothstep(0.65, 0.95, t) * pal.grassTip * mix(0.18, 0.45, nightDim);

  var col = (bladeTint * (mix(0.25, 0.55, nightDim) + 0.75 * pal.sunAmb + skyLight * 0.45) + sunSheen + sss + plumeGlow) * ao;

  let dist = length(in.wPos - u.cam.xyz);
  let fogCol = mix(pal.skyHor, pal.mistCol, 0.45);
  let fog = (1.0 - exp(-max(dist - 22.0, 0.0) * 0.0046)) * 0.65;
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

// ---------------------------------------------------------------- Drifting Embers / Pollen / Fireflies
const W_EMBER = W_COMMON + /*wgsl*/`
@group(0) @binding(0) var<uniform> u: U;

struct EIn {
  @location(0) posSz: vec4f, // xyz = base pos, w = size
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
  let t = u.cam.w * e.info.y * u.params.z + e.info.x;
  let driftX = fract((e.posSz.x + t * 2.2 + 45.0) / 90.0) * 90.0 - 45.0;
  let pos = vec3f(
    driftX,
    e.posSz.y + sin(t * 1.4 + e.info.x) * 0.45,
    e.posSz.z + cos(t * 1.1) * 0.6
  );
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
  let hdr = textureSampleLevel(tSrc, sLin, in.uv, 0.0).rgb;
  let blm = textureSampleLevel(tAux, sLin, in.uv, 0.0).rgb;
  let col = (hdr + blm * u.params.y) * u.params.x;
  let q = in.uv - 0.5;
  let vig = 1.0 - dot(q, q) * 0.16;
  var mapped = agx(col * vig);
  mapped += (h12(in.pos.xy) - 0.5) / 255.0;
  return vec4f(mapped, 1.0);
}
`;
