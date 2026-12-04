// ============================================================================
// WGSL shaders: 24-Hour Sky/Sun/Moon/Stars, Mountain Mist, Ronin, Bonsai, Grass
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
  mtnDark: vec3f,
  mtnLit: vec3f,
  mistCol: vec3f,
  grassBase: vec3f,
  grassTip: vec3f,
  treeLeaf: vec3f,
  emberCol: vec3f,
  fogCol: vec3f,
  starVis: f32,
  striation: f32,
  horizonBand: f32,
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
  // 0: 00:00 Midnight Moon (deep teal night + glowing silver moon, ref pin 4)
  if (idx == 0) {
    return Pal(
      vec3f(0.010, 0.042, 0.064), vec3f(0.032, 0.125, 0.155),
      vec3f(0.95, 0.96, 0.90), vec3f(0.18, 0.34, 0.36),
      vec3f(0.008, 0.036, 0.046), vec3f(0.035, 0.115, 0.130),
      vec3f(0.025, 0.095, 0.115), vec3f(0.002, 0.010, 0.011),
      vec3f(0.16, 0.36, 0.34), vec3f(0.003, 0.012, 0.014),
      vec3f(0.28, 0.62, 0.58), vec3f(0.022, 0.082, 0.098),
      0.95, 0.10, 0.12
    );
  }
  // 1: 05:30 Dawn Amber Horizon (vivid teal upper sky + molten gold/orange horizon, ref pin 7)
  if (idx == 1) {
    return Pal(
      vec3f(0.015, 0.110, 0.185), vec3f(1.45, 0.50, 0.12),
      vec3f(2.15, 0.85, 0.20), vec3f(1.55, 0.55, 0.14),
      vec3f(0.018, 0.052, 0.075), vec3f(0.32, 0.15, 0.085),
      vec3f(0.62, 0.26, 0.10), vec3f(0.002, 0.005, 0.005),
      vec3f(1.15, 0.42, 0.10), vec3f(0.004, 0.010, 0.012),
      vec3f(1.10, 0.48, 0.12), vec3f(0.22, 0.11, 0.08),
      0.08, 0.20, 1.00
    );
  }
  // 2: 08:30 Misty Pale Morning Sun (bright warm ivory haze + luminous coral-red morning sun, ref pin 1 & 8)
  if (idx == 2) {
    return Pal(
      vec3f(0.58, 0.56, 0.52), vec3f(1.08, 0.92, 0.82),
      vec3f(1.90, 0.30, 0.22), vec3f(1.22, 0.58, 0.48),
      vec3f(0.24, 0.20, 0.18), vec3f(0.56, 0.38, 0.32),
      vec3f(0.88, 0.72, 0.64), vec3f(0.020, 0.025, 0.016),
      vec3f(0.44, 0.18, 0.12), vec3f(0.016, 0.026, 0.018),
      vec3f(1.05, 0.82, 0.64), vec3f(0.72, 0.60, 0.54),
      0.0, 0.12, 0.18
    );
  }
  // 3: 12:30 Emerald Midday (crisp cerulean azure sky + sunny emerald meadow, ref pin 5 & 3)
  if (idx == 3) {
    return Pal(
      vec3f(0.14, 0.48, 0.92), vec3f(0.66, 0.88, 0.98),
      vec3f(2.40, 2.05, 1.45), vec3f(1.15, 1.05, 0.85),
      vec3f(0.075, 0.20, 0.25), vec3f(0.16, 0.36, 0.20),
      vec3f(0.46, 0.70, 0.78), vec3f(0.026, 0.110, 0.014),
      vec3f(0.36, 0.68, 0.08), vec3f(0.016, 0.068, 0.020),
      vec3f(0.95, 0.98, 0.72), vec3f(0.32, 0.56, 0.64),
      0.0, 0.04, 0.12
    );
  }
  // 4: 16:30 Golden-Rose Afternoon Sunset (steel-indigo zenith + warm apricot-rose cliff glow, ref pin 6)
  if (idx == 4) {
    return Pal(
      vec3f(0.10, 0.16, 0.28), vec3f(1.18, 0.56, 0.36),
      vec3f(1.95, 0.92, 0.48), vec3f(1.28, 0.54, 0.34),
      vec3f(0.068, 0.095, 0.16), vec3f(0.55, 0.30, 0.22),
      vec3f(0.68, 0.34, 0.28), vec3f(0.018, 0.030, 0.020),
      vec3f(0.76, 0.24, 0.26), vec3f(0.024, 0.052, 0.018),
      vec3f(1.08, 0.62, 0.48), vec3f(0.34, 0.20, 0.22),
      0.0, 0.14, 0.55
    );
  }
  // 5: 18:30 Blood-Crimson Dusk (intense scarlet sky + striated red sun + black/crimson grass)
  if (idx == 5) {
    return Pal(
      vec3f(0.16, 0.004, 0.004), vec3f(0.42, 0.010, 0.006),
      vec3f(1.85, 0.036, 0.007), vec3f(0.75, 0.018, 0.006),
      vec3f(0.026, 0.022, 0.016), vec3f(0.14, 0.016, 0.008),
      vec3f(0.22, 0.022, 0.008), vec3f(0.0012, 0.0026, 0.0018),
      vec3f(0.74, 0.010, 0.003), vec3f(0.0014, 0.0018, 0.0018),
      vec3f(0.65, 0.025, 0.005), vec3f(0.045, 0.009, 0.005),
      0.05, 0.95, 0.18
    );
  }
  // 6: 20:30 Frosted Silver Moonrise (steel-blue dusk + luminous full moon + frosted silver blades, ref pin 2)
  return Pal(
    vec3f(0.048, 0.115, 0.175), vec3f(0.16, 0.28, 0.36),
    vec3f(1.25, 1.22, 1.15), vec3f(0.32, 0.44, 0.52),
    vec3f(0.026, 0.062, 0.095), vec3f(0.08, 0.16, 0.22),
    vec3f(0.12, 0.22, 0.28), vec3f(0.014, 0.020, 0.025),
    vec3f(0.46, 0.50, 0.54), vec3f(0.012, 0.020, 0.026),
    vec3f(0.55, 0.65, 0.72), vec3f(0.08, 0.15, 0.20),
    0.55, 0.12, 0.15
  );
}

fn mixPal(a: Pal, b: Pal, w: f32) -> Pal {
  let t = w * w * (3.0 - 2.0 * w);
  return Pal(
    mix(a.skyTop, b.skyTop, t), mix(a.skyHor, b.skyHor, t),
    mix(a.sunCol, b.sunCol, t), mix(a.haloCol, b.haloCol, t),
    mix(a.mtnDark, b.mtnDark, t), mix(a.mtnLit, b.mtnLit, t),
    mix(a.mistCol, b.mistCol, t), mix(a.grassBase, b.grassBase, t),
    mix(a.grassTip, b.grassTip, t), mix(a.treeLeaf, b.treeLeaf, t),
    mix(a.emberCol, b.emberCol, t), mix(a.fogCol, b.fogCol, t),
    mix(a.starVis, b.starVis, t), mix(a.striation, b.striation, t),
    mix(a.horizonBand, b.horizonBand, t)
  );
}

fn samplePalette(hr: f32) -> Pal {
  let h = hr - 24.0 * floor(hr / 24.0);
  if (h < 5.5)  { return mixPal(palKey(0), palKey(1), smoothstep(2.0, 5.5, h)); }
  if (h < 8.5)  { return mixPal(palKey(1), palKey(2), (h - 5.5) / 3.0); }
  if (h < 12.5) { return mixPal(palKey(2), palKey(3), (h - 8.5) / 4.0); }
  if (h < 16.5) { return mixPal(palKey(3), palKey(4), (h - 12.5) / 4.0); }
  if (h < 18.5) { return mixPal(palKey(4), palKey(5), (h - 16.5) / 2.0); }
  if (h < 20.5) { return mixPal(palKey(5), palKey(6), (h - 18.5) / 2.0); }
  return mixPal(palKey(6), palKey(0), (h - 20.5) / 3.5);
}

fn skyColorAt(rd: vec3f, pal: Pal, uSun: vec4f, uMoon: vec4f, sunVis: f32, moonVis: f32, time: f32) -> vec3f {
  let sunDir = normalize(uSun.xyz);
  let sunRad = uSun.w;
  let moonDir = normalize(uMoon.xyz);
  let moonRad = uMoon.w;

  let horGlow = pow(1.0 - clamp(abs(rd.y), 0.0, 1.0), mix(3.2, 8.5, pal.horizonBand));
  var col = mix(pal.skyHor, pal.skyTop, smoothstep(0.03, 0.58, max(rd.y, 0.0)));
  let bands = fbm2(vec2f(rd.x * 3.2 + time * 0.004, rd.y * 28.0), 3);
  col *= 0.90 + 0.18 * bands;

  // Dawn / sunset luminous horizon ribbon
  col += pal.haloCol * horGlow * (0.28 + 0.85 * pal.horizonBand);

  // Subtle twinkling night stars
  if (pal.starVis > 0.01 && rd.y > 0.02) {
    let sp = rd.xz / max(rd.y + 0.35, 0.35) * 95.0;
    let id = floor(sp);
    let f = fract(sp) - 0.5;
    let h = h12(id);
    if (h > 0.986) {
      let twk = 0.55 + 0.45 * sin(time * 2.1 + h * 110.0);
      let st = exp(-dot(f, f) * 42.0) * smoothstep(0.02, 0.25, rd.y);
      col += vec3f(0.85, 0.92, 1.0) * st * twk * pal.starVis * 1.4;
    }
  }

  // Sun trajectory: crisp solar disc scales slightly smaller overhead at noon vs giant refracted dusk/morning orb
  if (sunVis > 0.005) {
    let angS = acos(clamp(dot(rd, sunDir), -1.0, 1.0));
    let muS = max(dot(rd, sunDir), 0.0);
    col += pal.haloCol * pow(muS, 4.5) * 0.48 * sunVis;
    let dayShrink = mix(1.0, 0.36, u.params.w);
    let rSun = sunRad * dayShrink;
    let halo = exp(-max(angS - rSun * 0.90, 0.0) * (10.0 + 12.0 * u.params.w));
    col += pal.haloCol * halo * 0.45 * sunVis;

    let edge = 1.0 - smoothstep(rSun * 0.985, rSun * 1.015, angS);
    if (edge > 0.001) {
      let rNorm = clamp(angS / rSun, 0.0, 1.0);
      let limb = pow(max(1.0 - rNorm * rNorm, 0.0), 0.28);
      let s1 = fbm2(vec2f(rd.x * 4.5 + time * 0.010, rd.y * 135.0 + 3.1), 3);
      let s2 = fbm2(vec2f(rd.x * 10.5 - time * 0.007, rd.y * 290.0 + 9.4), 2);
      let stria = mix(1.0, 0.70 + 0.38 * s1 * (0.7 + 0.4 * s2), pal.striation);
      let edgeNoise = (s1 - 0.5) * 0.06 * pal.striation * smoothstep(0.75, 1.0, rNorm);
      let crisp = 1.0 - smoothstep(rSun * (0.97 + edgeNoise), rSun * (1.008 + edgeNoise), angS);
      let orb = mix(pal.haloCol * 1.15, pal.sunCol, limb) * stria;
      col = mix(col, orb, crisp * sunVis);
    }
  }

  // Cratered Full Moon (Moonrise silver-slate pin 2 -> Midnight teal pin 4)
  if (moonVis > 0.005) {
    let angM = acos(clamp(dot(rd, moonDir), -1.0, 1.0));
    let haloM = exp(-max(angM - moonRad * 0.94, 0.0) * 11.0);
    col += vec3f(0.45, 0.56, 0.62) * haloM * 0.35 * moonVis;

    let edgeM = 1.0 - smoothstep(moonRad * 0.982, moonRad * 1.012, angM);
    if (edgeM > 0.001) {
      let mr = normalize(cross(vec3f(0.0, 1.0, 0.0), moonDir));
      let mu = cross(moonDir, mr);
      let diskUV = vec2f(dot(rd - moonDir, mr), dot(rd - moonDir, mu)) / moonRad;
      let rNorm = clamp(length(diskUV), 0.0, 1.0);
      let sphereN = normalize(vec3f(diskUV, sqrt(max(1.0 - dot(diskUV, diskUV), 0.01))));
      let maria = fbm2(diskUV * 2.8 + vec2f(1.4, -0.7), 4);
      let fine = fbm2(diskUV * 9.5 + vec2f(4.2, 2.1), 3);
      let surface = mix(vec3f(0.58, 0.60, 0.62), vec3f(1.38, 1.35, 1.24), smoothstep(0.32, 0.68, maria * 0.72 + fine * 0.28));
      let limb = pow(max(sphereN.z, 0.0), 0.24);
      col = mix(col, surface * (0.78 + 0.28 * limb), edgeM * moonVis);
    }
  }

  return col;
}
`;

// ---------------------------------------------------------------- Sky Pass (reverse-Z background)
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

// ---------------------------------------------------------------- Terrain, Mountain, Ronin & Bonsai
const W_SOLID = W_COMMON + /*wgsl*/`
@group(0) @binding(0) var<uniform> u: U;

struct VIn {
  @location(0) pos: vec3f,
  @location(1) norm: vec3f,
  @location(2) data: vec2f, // x = matId (0=terrain, 1=head/hat/katana, 2=cloak, 3=bark, 4=legs, 5=foliage pad, 6=sleeves), y = mask
};

struct VOut {
  @builtin(position) clip: vec4f,
  @location(0) wPos: vec3f,
  @location(1) norm: vec3f,
  @location(2) data: vec2f,
};

@vertex fn vs(v: VIn) -> VOut {
  var p = v.pos;
  var n = v.norm;
  let mat = i32(round(v.data.x));
  let mask = v.data.y;
  let wt = u.cam.w * u.params.z;

  // Ronin animation (mat == 1 hat/head/katana, 2 kimono/cloak, 4 stride legs, 6 hanging sleeves)
  // Stride only activates with user movement (u.roninAnim.y == walkBlend [0..1])
  if (mat == 1 || mat == 2 || mat == 4 || mat == 6) {
    let walkPhase = u.roninAnim.x;
    let walkBlend = u.roninAnim.y;
    let breath = u.roninAnim.z;

    let bob = (abs(sin(walkPhase)) * 0.048) * walkBlend + breath * 0.008;
    let hipSway = sin(walkPhase) * 0.025 * walkBlend;

    if (mat == 4) {
      // Striding hakama legs synced cleanly to user movement
      let legPhase = select(sin(walkPhase), -sin(walkPhase), mask < 0.0) * walkBlend;
      let footMask = clamp(1.0 - p.y / 0.88, 0.0, 1.0);
      p.z += legPhase * 0.25 * footMask;
      p.y += max(legPhase, 0.0) * 0.055 * footMask;
    } else if (mat == 6) {
      // Kimono sleeve gentle counter-swing & wind flutter
      let armPhase = select(-sin(walkPhase), sin(walkPhase), mask < 0.0) * walkBlend;
      let cuffMask = clamp((1.34 - p.y) / 0.42, 0.0, 1.0);
      p.z += (armPhase * 0.15 + sin(wt * 2.4 + p.x * 3.0) * 0.018) * cuffMask;
      p.x += sin(wt * 3.1 + p.y * 4.0) * 0.016 * cuffMask;
    } else if (mat == 2 && mask > 0.01) {
      // Wind-swept kimono skirt trailing smoothly backward when walking or standing in wind
      let w1 = sin(p.y * 4.6 + p.z * 3.6 - wt * 3.2);
      let w2 = cos(p.y * 9.0 - p.x * 5.0 - wt * 5.0) * 0.38;
      p.z -= (0.04 + 0.14 * walkBlend + 0.065 * (w1 + w2)) * mask;
      p.x += (0.045 * w1 + 0.035 * w2) * mask + hipSway * (1.0 - mask * 0.5);
    } else if (mat == 1) {
      // Upper body / symmetrically seated Kasa hat / Daisho swords: stay aligned around center neck axis
      p.x += hipSway * smoothstep(0.65, 1.50, p.y);
    }
    p.y += bob;

    // Transform Ronin local space -> world pos & user yaw
    let cy = cos(u.ronin.w); let sy = sin(u.ronin.w);
    let wx = p.x * cy + p.z * sy;
    let wz = -p.x * sy + p.z * cy;
    p = vec3f(u.ronin.x + wx, u.ronin.y + p.y, u.ronin.z + wz);
    n = vec3f(n.x * cy + n.z * sy, n.y, -n.x * sy + n.z * cy);
  } else if ((mat == 3 || mat == 5) && mask > 0.01) {
    // Moyogi bonsai trunk & cloud pad sway in the wind
    let sway = sin(p.x * 0.35 + p.y * 0.55 - wt * 1.8) + 0.3 * cos(p.y * 1.2 - wt * 2.9);
    p.x += sway * 0.11 * mask;
    p.y -= abs(sway) * 0.02 * mask;
  }

  var o: VOut;
  o.clip = u.vp * vec4f(p, 1.0);
  o.wPos = p;
  o.norm = n;
  o.data = v.data;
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
  let mu = max(dot(rd, lightDir), 0.0);

  if (mat == 0) {
    // Terrain & mountain ridge shaded continuously across 24 hours
    let mDetail = fbm2(in.wPos.xz * 0.06, 4);
    let sunLit = max(dot(n, lightDir), 0.0);
    let slopeLit = mix(pal.mtnDark, pal.mtnLit, 0.25 + 0.75 * sunLit);
    let mtnCol = slopeLit * (0.85 + 0.25 * mDetail);

    let haze = 1.0 - exp(-max(dist - 18.0, 0.0) * 0.0072);
    var col = mix(pal.grassBase * 0.9, mtnCol, haze);

    // Valley mist gently drifting between ridge grass and distant mountain massif
    let mistBand = smoothstep(14.0, -4.0, in.wPos.y) * smoothstep(22.0, 75.0, dist) * (1.0 - smoothstep(175.0, 270.0, dist));
    let mistTex = fbm2(in.wPos.xz * 0.022 - vec2f(u.cam.w * 0.12, 0.0), 3);
    let mistTone = mix(pal.fogCol, pal.mistCol, 0.35 + 0.65 * pow(mu, 1.8));
    col = mix(col, mistTone, mistBand * (0.35 + 0.45 * mistTex));
    return vec4f(col, 1.0);
  }

  if (mat == 5) {
    // Bonsai evergreen cloud cushions: rich pine canopy by day, deep silhouette by night/dusk
    let topLit = max(dot(n, normalize(lightDir + vec3f(0.0, 0.6, 0.0))), 0.0);
    let leaf = mix(pal.treeLeaf * 0.6, pal.treeLeaf * 1.45 + pal.haloCol * 0.04, topLit * 0.65);
    return vec4f(leaf, 1.0);
  }

  // Ronin & Bonsai bark: crisp ink charcoal silhouette with soft grazing bamboo/cloth highlight
  let ndv = clamp(abs(dot(n, V)), 0.0, 1.0);
  let fres = pow(1.0 - ndv, 9.0);
  let sunFace = max(dot(n, lightDir), 0.0);
  let back = pow(max(dot(-V, lightDir), 0.0), 2.5);
  let dayAmbient = vec3f(0.015, 0.016, 0.018) * pal.skyHor * sunFace;
  let rim = pal.haloCol * fres * (0.14 + 0.28 * back) * select(0.55, 0.12, mat == 3);
  let base = select(vec3f(0.0014, 0.0016, 0.0018), pal.treeLeaf * 0.25 + vec3f(0.002), mat == 3);
  return vec4f(base + dayAmbient + rim, 1.0);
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

  // Sculpted Bonsai outer pine needle rosettes match treeLeaf tone
  if (seed < 0.0) {
    return vec4f(pal.treeLeaf, 1.0);
  }

  let V = normalize(u.cam.xyz - in.wPos);
  let lightDir = normalize(mix(u.moonDir.xyz, u.sunDir.xyz, smoothstep(0.05, 0.25, u.tod.z)));
  let back = pow(max(dot(-V, lightDir), 0.0), 1.8);

  let isPlume = smoothstep(0.85, 0.92, seed);
  let edgeSoft = 1.0 - isPlume * 0.45 * abs(in.uv.x);
  let tipWeight = smoothstep(0.50, 0.98, t) * (0.25 + 0.75 * gust);
  let bladeSelect = smoothstep(0.28, 0.85, fract(seed * 19.7)) + isPlume * 0.45;
  let highlight = pal.grassTip * pow(t, 2.2) * (0.35 + 0.65 * back) * tipWeight * min(bladeSelect, 1.0) * edgeSoft;

  var col = mix(pal.grassBase * 0.65, pal.grassBase * 1.35, t * 0.7) + highlight;
  let dist = length(in.wPos - u.cam.xyz);
  let fog = (1.0 - exp(-max(dist - 20.0, 0.0) * 0.0055)) * 0.65;
  col = mix(col, pal.fogCol, fog);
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
  return vec4f(mix(vec3f(0.012, 0.008, 0.010), pal.mtnDark * 0.65, 0.35), 1.0);
}
`;

// ---------------------------------------------------------------- Drifting Embers / Petals / Pollen / Fireflies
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
  o.col = pal.emberCol * e.info.z * twk;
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
  col *= smoothstep(1.35, 3.10, lum);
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
  let vig = 1.0 - dot(q, q) * 0.24;
  var mapped = agx(col * vig);
  mapped += (h12(in.pos.xy) - 0.5) / 255.0;
  return vec4f(mapped, 1.0);
}
`;
