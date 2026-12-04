// ============================================================================
// WGSL shader sources: Crimson Sun, Mountain Mist, Ronin, Grass, Birds, Post
// ============================================================================

const W_COMMON = /*wgsl*/`
struct U {
  vp: mat4x4f,
  cam: vec4f,       // xyz = camera pos, w = time
  camFwd: vec4f,    // xyz = fwd, w = tanHalfFov
  camRight: vec4f,  // xyz = right, w = aspect
  camUp: vec4f,     // xyz = up, w = drawDist
  sunDir: vec4f,    // xyz = dir to crimson sun, w = sunRad
  params: vec4f,    // x = exposure, y = bloom, z = wind, w = unused
  ronin: vec4f,     // xyz = world pos, w = yaw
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

fn skyColorAt(rd: vec3f, sunDir: vec3f, sunRad: f32, time: f32) -> vec3f {
  let mu = max(dot(rd, sunDir), 0.0);
  let ang = acos(clamp(dot(rd, sunDir), -1.0, 1.0));

  // Deep blood-crimson sky matching reference (saturated scarlet, zero yellow cast)
  let skyDark = vec3f(0.16, 0.004, 0.004);
  let skyMid = vec3f(0.32, 0.007, 0.005);
  let skyBright = vec3f(0.56, 0.014, 0.007);
  var col = mix(skyMid, skyDark, smoothstep(0.05, 0.55, max(rd.y, 0.0)));
  col = mix(col, skyBright, pow(mu, 4.0) * 0.65);

  let skyBands = fbm2(vec2f(rd.x * 3.5 + time * 0.004, rd.y * 42.0), 3);
  col *= 0.88 + 0.20 * skyBands;

  // Tight crimson atmospheric glow halo around the sun
  let halo = exp(-max(ang - sunRad * 0.94, 0.0) * 14.0);
  col += vec3f(0.65, 0.018, 0.006) * halo * 0.45;

  // Colossal Crimson Sun disc with horizontal atmospheric striations
  let edge = 1.0 - smoothstep(sunRad * 0.985, sunRad * 1.012, ang);
  if (edge > 0.001) {
    let rNorm = clamp(ang / sunRad, 0.0, 1.0);
    let limb = pow(max(1.0 - rNorm * rNorm, 0.0), 0.26);
    let streak1 = fbm2(vec2f(rd.x * 4.5 + time * 0.010, rd.y * 140.0 + 3.1), 3);
    let streak2 = fbm2(vec2f(rd.x * 11.0 - time * 0.007, rd.y * 310.0 + 9.4), 2);
    let striation = 0.70 + 0.38 * streak1 * (0.7 + 0.4 * streak2);
    let edgeNoise = (streak1 - 0.5) * 0.08 * smoothstep(0.78, 1.0, rNorm);
    let crispEdge = 1.0 - smoothstep(sunRad * (0.97 + edgeNoise), sunRad * (1.006 + edgeNoise), ang);

    // Pure scarlet-vermilion sun (ultra-low green/blue so it never shifts orange/yellow)
    let sunCore = vec3f(1.85, 0.036, 0.007);
    let sunRim = vec3f(0.92, 0.009, 0.004);
    let sunCol = mix(sunRim, sunCore, limb) * striation;
    col = mix(col, sunCol, crispEdge);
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
  return vec4f(skyColorAt(rd, normalize(u.sunDir.xyz), u.sunDir.w, u.cam.w), 1.0);
}
`;

// ---------------------------------------------------------------- Terrain, Mountain, Ronin & Pine Tree
const W_SOLID = W_COMMON + /*wgsl*/`
@group(0) @binding(0) var<uniform> u: U;

struct VIn {
  @location(0) pos: vec3f,
  @location(1) norm: vec3f,
  @location(2) data: vec2f, // x = matId (0=terrain, 1=ronin/katana, 2=cloak, 3=pine tree), y = clothMask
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

  // Live walking Ronin animation (mat == 1 body/hat/katana, mat == 2 cloak, mat == 4 left/right stride legs)
  if (mat == 1 || mat == 2 || mat == 4) {
    let gait = u.cam.w * 2.35;
    let bob = abs(sin(gait)) * 0.048;
    let sway = sin(gait) * 0.032;

    if (mat == 4) {
      // Hakama stride legs (mask < 0 = left leg, mask > 0 = right leg)
      let legPhase = select(sin(gait), -sin(gait), mask < 0.0);
      let footMask = clamp(1.0 - p.y / 0.85, 0.0, 1.0);
      p.z += legPhase * 0.24 * footMask;
      p.y += max(legPhase, 0.0) * 0.055 * footMask;
    } else if (mat == 2 && mask > 0.01) {
      // Flowing wind-blown cloak trailing naturally behind stride (-Z) with layered organic ripples
      let w1 = sin(p.y * 4.5 + p.z * 3.8 - wt * 3.4);
      let w2 = cos(p.y * 9.2 - p.x * 5.0 - wt * 5.2) * 0.42;
      let fold = sin(atan2(p.z, p.x) * 5.0 + p.y * 3.0 - wt * 1.8) * 0.022;
      p.z -= (0.14 + 0.08 * (w1 + w2)) * mask + sin(gait) * 0.04 * mask;
      p.x += (0.055 * w1 + 0.045 * w2 + fold) * mask + sway * (1.0 - mask * 0.5);
    } else {
      // Upper body / Kasa hat / katana subtle stride bob & hip sway
      p.x += sway * smoothstep(0.65, 1.65, p.y);
      // Calm contemplative head/hat micro-turn looking across the horizon
      if (p.y > 1.54) {
        let lookA = sin(u.cam.w * 0.48) * 0.10;
        let cl = cos(lookA); let sl = sin(lookA);
        let rx = p.x * cl + p.z * sl;
        let rz = -p.x * sl + p.z * cl;
        p.x = rx; p.z = rz;
      }
    }
    p.y += bob;

    // Transform Ronin local space -> world pos & yaw (+Z local aligns with velocity)
    let cy = cos(u.ronin.w); let sy = sin(u.ronin.w);
    let wx = p.x * cy + p.z * sy;
    let wz = -p.x * sy + p.z * cy;
    p = vec3f(u.ronin.x + wx, u.ronin.y + p.y, u.ronin.z + wz);
    n = vec3f(n.x * cy + n.z * sy, n.y, -n.x * sy + n.z * cy);
  } else if (mat == 3 && mask > 0.01) {
    // Organic gnarled bonsai pine flex in wind gusts
    let sway = sin(p.x * 0.45 + p.y * 0.65 - wt * 1.9) + 0.35 * cos(p.y * 1.4 - wt * 3.1);
    p.x += sway * 0.14 * mask;
    p.y -= abs(sway) * 0.025 * mask;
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
  let L = normalize(u.sunDir.xyz);
  let mat = i32(round(in.data.x));
  let dist = length(in.wPos - u.cam.xyz);
  let rd = (in.wPos - u.cam.xyz) / max(dist, 0.001);

  if (mat == 0) {
    // Pitch-black foreground -> soft drifting valley mist -> dusty volcanic mountain silhouette
    let mDetail = fbm2(in.wPos.xz * 0.065, 4);
    let fgCol = vec3f(0.0012, 0.0022, 0.0016);
    let hazeFactor = 1.0 - exp(-max(dist - 17.0, 0.0) * 0.0068);
    let mu = max(dot(rd, L), 0.0);
    let valleyTint = mix(vec3f(0.026, 0.024, 0.018), vec3f(0.145, 0.014, 0.006), pow(mu, 2.0));
    var mtnShade = mix(fgCol, valleyTint * (0.84 + 0.26 * mDetail), hazeFactor);
    // Low wispy atmospheric mist resting in the hollow between grass crest and mountain
    let mistBand = smoothstep(14.0, -4.0, in.wPos.y) * smoothstep(20.0, 70.0, dist) * (1.0 - smoothstep(165.0, 260.0, dist));
    let mistTex = fbm2(in.wPos.xz * 0.022 - vec2f(u.cam.w * 0.12, 0.0), 3);
    let mistCol = mix(vec3f(0.09, 0.018, 0.008), vec3f(0.28, 0.025, 0.008), pow(mu, 2.6));
    mtnShade = mix(mtnShade, mistCol, mistBand * (0.35 + 0.45 * mistTex));
    return vec4f(mtnShade, 1.0);
  }

  // Ultra-matte charcoal/ink silhouette with razor-thin grazing edge glow only (zero plastic highlights)
  let ndv = clamp(abs(dot(n, V)), 0.0, 1.0);
  let fres = pow(1.0 - ndv, 11.0);
  let back = pow(max(dot(-V, L), 0.0), 3.0);
  let rim = vec3f(0.22, 0.007, 0.003) * fres * back * select(0.22, 0.08, mat == 3);
  let base = vec3f(0.0010, 0.0014, 0.0014);
  return vec4f(base + rim, 1.0);
}
`;

// ---------------------------------------------------------------- Curved Needle-Thin Grass, Plumes & Pine Needles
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

  // Cohesive sweeping rightward wind gusts (matching reference)
  let wt = u.cam.w * u.params.z;
  let g1 = sin(root.x * 0.16 + root.z * 0.12 - wt * 2.4 + seed * 1.8);
  let g2 = cos(root.x * 0.38 - root.z * 0.30 - wt * 4.1 + seed * 5.7) * 0.40;
  let gust = g1 + g2;

  let cY = cos(yaw); let sY = sin(yaw);
  let right = vec3f(cY, 0.0, -sY);
  let fwd = vec3f(sY, 0.0, cY);
  let windDir = normalize(vec3f(0.94, 0.0, 0.34));

  // Organic S-curve & graceful arched gravity droop toward the tip (or radially tufted pine spray)
  let bendG = (0.24 + 0.18 * gust) * h * (0.45 * t * t + 0.55 * t * t * t);
  let bendN = (0.04 + 0.07 * gust) * h * t;
  let bend = select(bendG, bendN, isNeedle > 0.5);

  let droopG = t * t * t * (0.15 + 0.07 * max(gust, 0.0));
  let yGrass = h * (t - droopG);
  let nLift = 0.20 + 0.45 * fract(abs(seed) * 13.7);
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

  // Bonsai pine needles stay deep charcoal-black silhouette
  if (seed < 0.0) {
    return vec4f(0.0012, 0.0016, 0.0016, 1.0);
  }

  let V = normalize(u.cam.xyz - in.wPos);
  let L = normalize(u.sunDir.xyz);
  let back = pow(max(dot(-V, L), 0.0), 2.5);

  // Soft feathery plume edge modulation & smooth crimson tip translucency (zero binary sparkles)
  let isPlume = smoothstep(0.85, 0.92, seed);
  let edgeSoft = 1.0 - isPlume * 0.45 * abs(in.uv.x);
  let baseCol = vec3f(0.0012, 0.0026, 0.0018);
  let tipWeight = smoothstep(0.66, 0.99, t) * (0.18 + 0.82 * gust);
  let bladeSelect = smoothstep(0.36, 0.86, fract(seed * 19.7)) + isPlume * 0.45;
  let crimsonRim = vec3f(0.72, 0.010, 0.003) * pow(t, 3.2) * back * tipWeight * min(bladeSelect, 1.0) * edgeSoft;

  var col = baseCol + crimsonRim;
  let dist = length(in.wPos - u.cam.xyz);
  let fog = (1.0 - exp(-max(dist - 19.0, 0.0) * 0.0052)) * 0.65;
  col = mix(col, vec3f(0.042, 0.009, 0.005), fog);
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

  // 4-triangle V-wing silhouette (6 vertices: left wing, body, right wing)
  let flap = sin(u.cam.w * b.info.w + b.info.x * 7.0) * 0.48;
  let sc = b.info.z;
  var lx = 0.0; var ly = 0.0; var lz = 0.0;
  // 2 triangles forming a gull silhouette: 0,1,2 (left wing) 3,4,5 (right wing)
  if (vid == 0u || vid == 3u) { lx = 0.0; ly = 0.0; lz = 0.35 * sc; }
  else if (vid == 1u || vid == 4u) { lx = 0.0; ly = 0.0; lz = -0.35 * sc; }
  else if (vid == 2u) { lx = -1.0 * sc; ly = flap * sc; lz = -0.15 * sc; }
  else { lx = 1.0 * sc; ly = flap * sc; lz = -0.15 * sc; }

  // Orient bird facing tangent direction or broadly across the sun plane
  let tang = normalize(vec3f(-sin(ang), 0.0, cos(ang) * 0.35));
  let side = normalize(cross(tang, vec3f(0.0, 1.0, 0.0)));
  let wPos = pos + side * lx + vec3f(0.0, ly, 0.0) + tang * lz;
  return u.vp * vec4f(wPos, 1.0);
}

@fragment fn fs() -> @location(0) vec4f {
  return vec4f(0.018, 0.006, 0.005, 1.0);
}
`;

// ---------------------------------------------------------------- Drifting Crimson Embers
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

  var o: VOut;
  o.clip = u.vp * vec4f(wPos, 1.0);
  o.uv = vec2f(sx, sy);
  o.col = vec3f(0.55, 0.022, 0.004) * e.info.z * twk;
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
  col *= smoothstep(1.65, 3.35, lum);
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
  let t = 1.0 / vec2f(textureDimensions(tSrc));
  var col = textureSampleLevel(tSrc, sLin, in.uv, 0.0).rgb * 0.25;
  col += (textureSampleLevel(tSrc, sLin, in.uv + vec2f(-t.x, 0.0), 0.0).rgb +
          textureSampleLevel(tSrc, sLin, in.uv + vec2f( t.x, 0.0), 0.0).rgb +
          textureSampleLevel(tSrc, sLin, in.uv + vec2f(0.0, -t.y), 0.0).rgb +
          textureSampleLevel(tSrc, sLin, in.uv + vec2f(0.0,  t.y), 0.0).rgb) * 0.125;
  col += (textureSampleLevel(tSrc, sLin, in.uv + vec2f(-t.x, -t.y), 0.0).rgb +
          textureSampleLevel(tSrc, sLin, in.uv + vec2f( t.x, -t.y), 0.0).rgb +
          textureSampleLevel(tSrc, sLin, in.uv + vec2f(-t.x,  t.y), 0.0).rgb +
          textureSampleLevel(tSrc, sLin, in.uv + vec2f( t.x,  t.y), 0.0).rgb) * 0.0625;
  return vec4f(col, 1.0);
}

// Crimson-preserving filmic curve (keeps deep scarlet saturated without turning pastel)
fn crimsonFilmic(x: vec3f) -> vec3f {
  let a = x * 1.15;
  let mapped = (a * (2.51 * a + 0.03)) / (a * (2.43 * a + 0.59) + 0.14);
  return pow(clamp(mapped, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2));
}

@fragment fn fsPost(in: VSOut) -> @location(0) vec4f {
  let hdr = max(textureSampleLevel(tSrc, sLin, in.uv, 0.0).rgb, vec3f(0.0));
  let bloom = textureSampleLevel(tAux, sLin, in.uv, 0.0).rgb;
  var col = (hdr + bloom * u.params.y) * u.params.x;
  let dC = in.uv - 0.5;
  col *= 1.0 - dot(dC, dC) * 0.42;
  col = crimsonFilmic(col);

  let n1 = h12(in.pos.xy + fract(u.cam.w) * 137.0) - 0.5;
  let n2 = h12(in.pos.xy + 31.7 + fract(u.cam.w) * 97.0) - 0.5;
  col += (n1 + n2) * (1.0 / 255.0);
  return vec4f(clamp(col, vec3f(0.0), vec3f(1.0)), 1.0);
}
`;
