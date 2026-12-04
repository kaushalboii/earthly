// ============================================================================
// WGSL shader sources
// ============================================================================

const W_COMMON = /*wgsl*/`
struct U {
  vp: mat4x4f,
  shMat: mat4x4f,
  cam: vec4f,       // xyz = cam pos, w = time
  camFwd: vec4f,    // xyz = fwd, w = tanHalfFov
  camRight: vec4f,  // xyz = right, w = aspect
  camUp: vec4f,     // xyz = up, w = focusDist
  bhDir: vec4f,     // xyz = normalized dir to black hole, w = bhScale
  params: vec4f,    // x = diskTilt, y = exposure, z = bloom, w = dof
  params2: vec4f,   // x = windSpeed, y = drawDist, z = meadowMix, w = shadowBias
  housePos: vec4f,  // xyz = farmhouse glow center, w = radius/strength
};

fn h12(p: vec2f) -> f32 {
  var q = fract(p * vec2f(123.34, 456.21));
  q += dot(q, q + 45.32);
  return fract(q.x * q.y);
}
fn h31(p: vec3f) -> f32 {
  var q = fract(p * vec3f(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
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

// Deep cosmic night sky + tight horizon dust warmth
fn skyHazeColor(rd: vec3f, bhDir: vec3f, diskGlow: f32) -> vec3f {
  let mu = max(dot(rd, bhDir), 0.0);
  let hBand = exp(-max(rd.y, 0.0) * 16.0);
  let zenith = vec3f(0.004, 0.003, 0.010);
  let midSky = vec3f(0.012, 0.008, 0.024);
  let warmHoriz = vec3f(0.45, 0.20, 0.06) * (0.12 + 0.88 * pow(mu, 2.4) + diskGlow * 0.35);
  var col = mix(midSky, zenith, smoothstep(0.0, 0.45, max(rd.y, 0.0)));
  col += warmHoriz * hBand * 0.65;
  col += vec3f(0.95, 0.48, 0.14) * pow(mu, 10.0) * exp(-max(rd.y, 0.0) * 7.5) * 0.38;
  return col;
}

fn applyAerial(col: vec3f, pos: vec3f, cam: vec3f, bhDir: vec3f, fogScale: f32) -> vec3f {
  let d = length(pos - cam);
  let rd = (pos - cam) / max(d, 0.001);
  // Subtle near-zero haze in foreground so grass stays rich, rising cleanly toward horizon
  let fogAmt = (1.0 - exp(-max(d - 8.0, 0.0) * 0.0052 * fogScale)) * 0.86;
  let fogCol = skyHazeColor(vec3f(rd.x, max(rd.y, 0.015), rd.z), bhDir, 0.35);
  return mix(col, fogCol, fogAmt);
}
`;

// ---------------------------------------------------------------- Sky + Geodesic Black Hole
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

fn starLayer(dir: vec3f, scale: f32, thresh: f32) -> vec3f {
  let p = dir * scale;
  let id = floor(p);
  let f = fract(p) - 0.5;
  let rnd = h31(id);
  if (rnd < thresh) { return vec3f(0.0); }
  let j = (vec3f(h31(id + 7.1), h31(id + 19.3), h31(id + 37.7)) - 0.5) * 0.48;
  let d = length(f - j);
  let b = smoothstep(0.20, 0.012, d) * pow((rnd - thresh) / (1.0 - thresh), 2.4);
  let tint = mix(vec3f(0.75, 0.82, 1.0), vec3f(1.0, 0.82, 0.58), h31(id + 53.2));
  return tint * b * 1.45;
}

fn sampleDisk(p: vec3f, v: vec3f, rs: f32, time: f32) -> vec4f {
  let rIn = rs * 1.90;
  let rOut = rs * 15.5;
  let rad = length(p.xz);
  if (rad < rIn * 0.90 || rad > rOut) { return vec4f(0.0); }
  let uR = clamp((rad - rIn) / (rOut - rIn), 0.0, 1.0);

  // Differential Keplerian shear + filamentous spiral plasma arcs
  let ang = atan2(p.z, p.x);
  let spin = time * (0.22 / pow(max(rad / rIn, 1.0), 0.72));
  let phi = ang - spin;

  // Seamless periodic azimuthal coords wrapped around the disk
  let c1 = cos(phi); let s1 = sin(phi);
  let c2 = cos(phi * 2.0 + rad * 0.45); let s2 = sin(phi * 2.0 + rad * 0.45);
  let f1 = fbm2(vec2f(rad * 1.65, c1 * 2.8 + s1 * 2.8 + rad * 0.75), 4);
  let f2 = fbm2(vec2f(rad * 4.4 + 11.0, c2 * 4.8 - s2 * 4.8), 3);
  let filaments = pow(clamp(f1 * 0.75 + f2 * 0.55, 0.0, 1.2), 1.65);

  let ring1 = 0.55 + 0.45 * sin(rad * 5.2 + f1 * 4.0);
  let ring2 = 0.70 + 0.30 * sin(rad * 14.0 - f2 * 3.5);

  let innerFade = smoothstep(rIn * 0.90, rIn * 1.05, rad);
  let midDecay = exp(-max(rad - rIn * 2.2, 0.0) / (rs * 3.6));
  let outerFade = 1.0 - smoothstep(rOut * 0.45, rOut, rad);
  let innerRim = exp(-pow((rad - rIn * 1.06) / (rs * 0.22), 2.0)) * 2.2;

  var density = innerFade * outerFade * (0.22 + 1.05 * filaments * ring1) * ring2 * (0.25 + 0.75 * midDecay);
  density += innerRim * (0.55 + 0.45 * f2);

  // Relativistic Doppler beaming
  let tang = normalize(vec3f(-p.z, 0.0, p.x));
  let doppler = 1.0 + 0.32 * dot(tang, -v);
  let temp = clamp(1.0 - uR * 1.15 + (doppler - 1.0) * 0.42 + innerRim * 0.22, 0.0, 1.35);

  let cCool = vec3f(0.42, 0.12, 0.02);
  let cMid  = vec3f(0.95, 0.46, 0.11);
  let cHot  = vec3f(1.65, 1.26, 0.78);
  var col = mix(cCool, cMid, smoothstep(0.0, 0.42, temp));
  col = mix(col, cHot, smoothstep(0.42, 1.10, temp));
  col *= (3.1 * density * pow(max(doppler, 0.4), 1.3));

  let alpha = clamp(density * 1.05, 0.0, 1.0);
  return vec4f(col, alpha);
}

@fragment fn fs(in: VSOut) -> @location(0) vec4f {
  let rd = normalize(
    u.camFwd.xyz +
    u.camRight.xyz * (in.ndc.x * u.camFwd.w * u.camRight.w) +
    u.camUp.xyz * (in.ndc.y * u.camFwd.w)
  );

  let bhF = normalize(u.bhDir.xyz);
  let bhR = normalize(cross(vec3f(0.0, 1.0, 0.0), bhF));
  let bhU = cross(bhF, bhR);

  let tilt = u.params.x;
  let roll = -tilt * 0.36;
  let cT = cos(tilt); let sT = sin(tilt);
  let cL = cos(roll); let sL = sin(roll);
  let dU0 = bhU * cT - bhF * sT;
  let dF0 = bhU * sT + bhF * cT;
  let dR = bhR * cL + dU0 * sL;
  let dU = -bhR * sL + dU0 * cL;
  let dF = dF0;

  let D = 26.0;
  let rs = 1.18 * u.bhDir.w;
  var p = vec3f(dot(-bhF * D, dR), dot(-bhF * D, dU), dot(-bhF * D, dF));
  var v = normalize(vec3f(dot(rd, dR), dot(rd, dU), dot(rd, dF)));

  var accum = vec3f(0.0);
  var trans = 1.0;
  var captured = false;
  var minR = 1e6;

  let hVec = cross(p, v);
  let h2 = dot(hVec, hVec);

  for (var i = 0; i < 88; i++) {
    let r = length(p);
    minR = min(minR, r);
    if (r <= rs * 1.01) {
      captured = true;
      break;
    }
    if (r > D * 1.65 && dot(p, v) > 0.0) {
      break;
    }
    let dt = clamp((r - rs * 0.92) * 0.18, 0.04, 0.78);
    let r5 = r * r * r * r * r;
    let acc = -1.5 * rs * h2 * p / max(r5, 1e-4);

    let pNext = p + v * dt + 0.5 * acc * dt * dt;
    let vNext = normalize(v + acc * dt);

    if ((p.y > 0.0 && pNext.y <= 0.0) || (p.y < 0.0 && pNext.y >= 0.0)) {
      let tHit = clamp(abs(p.y) / max(abs(p.y - pNext.y), 1e-5), 0.0, 1.0);
      let pHit = mix(p, pNext, tHit);
      let ds = sampleDisk(pHit, v, rs, u.cam.w);
      accum += trans * ds.rgb;
      trans *= (1.0 - ds.a * 0.85);
    }

    // Subtle swirling corona dust closely hugging the disk
    let rad = length(p.xz);
    if (abs(p.y) < rs * 1.35 && rad > rs * 1.45 && rad < rs * 12.0) {
      let hFall = exp(-pow(p.y / (rs * 0.34), 2.0));
      let rFall = smoothstep(rs * 1.45, rs * 2.3, rad) * exp(-max(rad - rs * 2.3, 0.0) / (rs * 4.5));
      let ang = atan2(p.z, p.x) - u.cam.w * 0.10;
      let dust = fbm2(vec2f(rad * 0.9, cos(ang) * 2.0 + sin(ang) * 2.0 + rad * 0.6), 3);
      let halo = vec3f(0.75, 0.36, 0.09) * hFall * rFall * (0.20 + 0.85 * dust) * dt * 0.22;
      accum += trans * halo;
      trans *= exp(-hFall * rFall * dt * 0.10);
    }

    p = pNext;
    v = vNext;
    if (trans < 0.015) { break; }
  }

  // Crisp photon ring ONLY for non-captured grazing rays
  let bCrit = 2.598 * rs;
  let bRay = sqrt(h2);
  let photonGlow = exp(-pow(abs(bRay - bCrit) / (rs * 0.07), 2.0)) * 0.95;
  if (!captured) {
    accum += trans * vec3f(1.45, 0.92, 0.44) * photonGlow * smoothstep(rs * 1.04, rs * 1.38, minR);
  }

  var bg = vec3f(0.0);
  if (!captured) {
    let bentWorld = normalize(dR * v.x + dU * v.y + dF * v.z);
    let stars = starLayer(bentWorld, 95.0, 0.986) + starLayer(bentWorld, 190.0, 0.992) * 0.65;
    let neb = fbm2(bentWorld.xy * 3.5 + bentWorld.yz * 2.1, 3);
    let dustBand = vec3f(0.04, 0.022, 0.065) * pow(neb, 2.4) * smoothstep(-0.05, 0.55, bentWorld.y);
    bg = skyHazeColor(rd, bhF, 0.25) + (stars + dustBand) * smoothstep(-0.02, 0.22, rd.y);
  }

  var col = accum + trans * bg;

  // Low horizon dust veil (kept faint over the shadow so the black hole stays velvet black)
  let cloudN = fbm2(vec2f(rd.x * 5.0 + u.cam.w * 0.004, rd.y * 24.0 + 1.7), 3);
  let horizMist = exp(-pow(max(rd.y, 0.0) * 26.0, 2.0)) * (0.35 + 0.65 * cloudN);
  let mu = max(dot(rd, bhF), 0.0);
  let mistScale = select(0.55, 0.08, captured);
  col += vec3f(0.82, 0.38, 0.11) * horizMist * (0.12 + 0.88 * pow(mu, 1.8)) * mistScale;

  return vec4f(col, 1.0);
}
`;

// ---------------------------------------------------------------- Solid geometry + Terrain + Shadows
const W_SOLID = W_COMMON + /*wgsl*/`
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var tShadow: texture_depth_2d;
@group(0) @binding(2) var sCmp: sampler_comparison;

struct VIn {
  @location(0) pos: vec3f,
  @location(1) norm: vec3f,
  @location(2) data: vec2f,
};

struct VOut {
  @builtin(position) clip: vec4f,
  @location(0) wPos: vec3f,
  @location(1) norm: vec3f,
  @location(2) data: vec2f,
};

@vertex fn vs(v: VIn) -> VOut {
  var o: VOut;
  o.clip = u.vp * vec4f(v.pos, 1.0);
  o.wPos = v.pos;
  o.norm = v.norm;
  o.data = v.data;
  return o;
}

@vertex fn vsShadow(v: VIn) -> @builtin(position) vec4f {
  return u.shMat * vec4f(v.pos, 1.0);
}

fn shadowVis(wPos: vec3f, n: vec3f, lDir: vec3f) -> f32 {
  let sp = u.shMat * vec4f(wPos + n * 0.06, 1.0);
  let uv = sp.xy * vec2f(0.5, -0.5) + 0.5;
  if (uv.x < 0.01 || uv.x > 0.99 || uv.y < 0.01 || uv.y > 0.99 || sp.z < 0.0 || sp.z > 1.0) {
    return 1.0;
  }
  let texel = 1.0 / 2048.0;
  let bias = u.params2.w + 0.0005 * (1.0 - max(dot(n, lDir), 0.0));
  var s = 0.0;
  s += textureSampleCompareLevel(tShadow, sCmp, uv + vec2f(-texel, -texel), sp.z - bias);
  s += textureSampleCompareLevel(tShadow, sCmp, uv + vec2f(texel, -texel), sp.z - bias);
  s += textureSampleCompareLevel(tShadow, sCmp, uv + vec2f(-texel, texel), sp.z - bias);
  s += textureSampleCompareLevel(tShadow, sCmp, uv + vec2f(texel, texel), sp.z - bias);
  return s * 0.25;
}

@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let n = normalize(in.norm);
  let V = normalize(u.cam.xyz - in.wPos);
  let L = normalize(vec3f(u.bhDir.x, max(u.bhDir.y * 0.9, 0.16), u.bhDir.z));
  let mat = i32(round(in.data.x));
  let extra = in.data.y;

  let vis = shadowVis(in.wPos, n, L);
  let ndl = max(dot(n, L), 0.0);
  let H = normalize(L + V);
  let ndh = max(dot(n, H), 0.0);
  let fres = pow(1.0 - max(dot(n, V), 0.0), 4.2);

  let mNoise = (fbm2(in.wPos.xz * 0.025 + vec2f(4.1, -2.3), 3) - 0.5) * 18.0;
  let mZone = smoothstep(10.0, -14.0, in.wPos.z + mNoise);

  var albedo = vec3f(0.05);
  var rough = 0.85;
  var specAmt = 0.04;
  var emit = vec3f(0.0);

  if (mat == 0) {
    // Deep dark soil underneath blades so gaps stay richly grounded
    let gr = fbm2(in.wPos.xz * 0.45, 3);
    let goldSoil = mix(vec3f(0.018, 0.008, 0.003), vec3f(0.055, 0.028, 0.009), gr);
    let violSoil = mix(vec3f(0.006, 0.004, 0.016), vec3f(0.022, 0.012, 0.044), gr);
    albedo = mix(goldSoil, violSoil, mZone);
  } else if (mat == 1) {
    // Farmhouse weathered clapboard timber
    let plank = 0.72 + 0.28 * sin(in.wPos.y * 22.0 + fbm2(in.wPos.xz * 2.0, 2) * 2.5);
    albedo = vec3f(0.065, 0.038, 0.025) * plank;
    rough = 0.9;
  } else if (mat == 2) {
    // Farmhouse warm windows with crisp dark mullions
    let wx = abs(fract(in.wPos.x * 2.2) - 0.5);
    let wy = abs(fract(in.wPos.y * 1.9) - 0.5);
    let wz = abs(fract(in.wPos.z * 2.2) - 0.5);
    let frame = smoothstep(0.045, 0.09, min(wx, wz)) * smoothstep(0.045, 0.09, wy);
    albedo = vec3f(0.02, 0.012, 0.008);
    emit = vec3f(2.45, 1.05, 0.28) * (0.12 + 0.88 * frame) * extra;
  } else if (mat == 3) {
    // Pickup truck dark steel silhouette
    albedo = vec3f(0.024, 0.020, 0.022);
    rough = 0.34;
    specAmt = 0.32;
  } else if (mat == 4) {
    // Truck tires / dark glass
    albedo = vec3f(0.010, 0.009, 0.012);
    rough = 0.18;
    specAmt = 0.55;
  } else if (mat == 5) {
    // Astronaut spacesuit (deep twilight slate with crisp golden rim edge)
    let weave = 0.92 + 0.08 * sin(in.wPos.y * 44.0);
    albedo = vec3f(0.052, 0.060, 0.105) * weave;
    rough = 0.72;
    specAmt = 0.14;
  } else if (mat == 6) {
    // Astronaut dark gold-mirrored visor
    albedo = vec3f(0.012, 0.010, 0.018);
    rough = 0.06;
    specAmt = 0.95;
    let R = reflect(-V, n);
    let diskRefl = pow(max(dot(R, L), 0.0), 20.0) * 1.9 + exp(-abs(R.y - 0.10) * 18.0) * max(dot(R, L), 0.0) * 0.75;
    emit += vec3f(1.35, 0.82, 0.32) * diskRefl;
  } else if (mat == 7) {
    // Astronaut pulsing red status LED
    let pulse = 0.55 + 0.45 * sin(u.cam.w * 2.6);
    emit = vec3f(4.2, 0.18, 0.10) * pulse;
  }

  let keyCol = vec3f(1.35, 0.72, 0.26);
  let ambUp = mix(vec3f(0.022, 0.016, 0.046), vec3f(0.055, 0.032, 0.018), 1.0 - mZone);
  let ambDown = vec3f(0.010, 0.007, 0.020);
  let amb = mix(ambDown, ambUp, n.y * 0.5 + 0.5);

  let diff = albedo * (amb + keyCol * ndl * vis);
  let specPow = mix(128.0, 10.0, rough);
  let spec = keyCol * pow(ndh, specPow) * specAmt * vis * (0.2 + 0.8 * fres);
  // Keep rim tightly scoped to vehicles/astronaut (not flat soil or rough timber)
  let rimMask = select(1.0, 0.0, mat == 0 || mat == 1);
  let rimStr = select(0.95, 0.28, mat == 5);
  let rimPow = select(1.8, 3.0, mat == 5);
  let rim = vec3f(1.05, 0.58, 0.20) * pow(fres, rimPow) * rimMask * rimStr * (0.25 + 0.75 * max(dot(V, -L), 0.0)) * (0.35 + 0.65 * vis);

  // Warm local point light from farmhouse windows
  let hVec = u.housePos.xyz - in.wPos;
  let hDist = length(hVec);
  let hAtt = exp(-hDist * 0.11) * u.housePos.w / (1.0 + hDist * hDist * 0.035);
  let hLit = albedo * vec3f(2.4, 1.15, 0.36) * max(dot(n, hVec / max(hDist, 0.01)), 0.15) * hAtt;

  var col = (diff + spec + rim + hLit) * mix(0.65, 1.0, extra) + emit;
  // Ground soil gets gentler aerial wash in near/midground so grass shadows stay deep
  let fogSc = select(1.0, 0.45, mat == 0);
  col = applyAerial(col, in.wPos, u.cam.xyz, u.bhDir.xyz, fogSc);
  return vec4f(col, 1.0);
}
`;

// ---------------------------------------------------------------- Instanced Grass & Violet Flowers
const W_GRASS = W_COMMON + /*wgsl*/`
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var tShadow: texture_depth_2d;
@group(0) @binding(2) var sCmp: sampler_comparison;

override ROWS: u32 = 5u;

struct Inst {
  @location(0) posH: vec4f,
  @location(1) data: vec4f,
};

struct VOut {
  @builtin(position) clip: vec4f,
  @location(0) wPos: vec3f,
  @location(1) uv: vec2f,
  @location(2) info: vec4f,
};

@vertex fn vs(inst: Inst, @builtin(vertex_index) vid: u32) -> VOut {
  let row = vid >> 1u;
  let side = f32(i32(vid & 1u) * 2 - 1);
  let t = f32(row) / f32(ROWS);

  let root = inst.posH.xyz;
  let h = inst.posH.w;
  let yaw = inst.data.x;
  let wBase = inst.data.y;
  let mZone = inst.data.z;
  let seed = inst.data.w;

  let distCam = length(root - u.cam.xyz);
  let fade = 1.0 - smoothstep(u.params2.y * 0.72, u.params2.y, distCam);

  // Subtle blossom clusters on ~50% of violet meadow stalks
  let isFlower = step(0.48, fract(seed * 17.3));
  let flowerFlare = mZone * isFlower * smoothstep(0.62, 0.90, t) * (1.0 - smoothstep(0.90, 1.0, t)) * 1.45;
  let taper = (1.0 - t * 0.86) + flowerFlare;
  let halfW = wBase * taper * fade;

  let wt = u.cam.w * u.params2.x;
  let g1 = sin(root.x * 0.14 + root.z * 0.11 - wt * 1.9 + seed * 1.7);
  let g2 = cos(root.x * 0.33 - root.z * 0.27 - wt * 3.1 + seed * 5.3) * 0.45;
  let gust = g1 + g2;
  let bend = (0.14 + 0.22 * gust) * h * (t * t);

  let cY = cos(yaw); let sY = sin(yaw);
  let right = vec3f(cY, 0.0, -sY);
  let fwd = vec3f(sY, 0.0, cY);
  let windDir = normalize(vec3f(0.65, 0.0, 0.75));

  var wPos = root;
  wPos += vec3f(0.0, h * t * (1.0 - 0.14 * t * t) * fade, 0.0);
  wPos += right * (side * halfW);
  wPos += fwd * (h * 0.25 * t * t);
  wPos += windDir * bend;

  let sp = u.shMat * vec4f(root + vec3f(0.0, 0.15, 0.0), 1.0);
  let suv = sp.xy * vec2f(0.5, -0.5) + 0.5;
  var vis = 1.0;
  if (suv.x > 0.01 && suv.x < 0.99 && suv.y > 0.01 && suv.y < 0.99 && sp.z > 0.0 && sp.z < 1.0) {
    vis = textureSampleCompareLevel(tShadow, sCmp, suv, sp.z - u.params2.w);
  }

  var o: VOut;
  o.clip = u.vp * vec4f(wPos, 1.0);
  o.wPos = wPos;
  o.uv = vec2f(side, t);
  o.info = vec4f(mZone, seed, vis, clamp(0.5 + 0.5 * gust, 0.0, 1.0));
  return o;
}

@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let t = in.uv.y;
  let mZone = in.info.x;
  let seed = in.info.y;
  let vis = in.info.z;
  let gust = in.info.w;

  let V = normalize(u.cam.xyz - in.wPos);
  let L = normalize(vec3f(u.bhDir.x, max(u.bhDir.y * 0.9, 0.16), u.bhDir.z));
  let back = pow(max(dot(-V, L), 0.0), 3.0);

  // Rich golden-amber dry wheat / prairie grass
  let goldBase = vec3f(0.022, 0.010, 0.003);
  let goldMid  = mix(vec3f(0.18, 0.085, 0.020), vec3f(0.32, 0.17, 0.042), fract(seed * 11.7));
  let goldTip  = vec3f(0.58, 0.34, 0.10);
  var colGold = mix(goldBase, goldMid, smoothstep(0.05, 0.65, t));
  colGold = mix(colGold, goldTip, smoothstep(0.65, 1.0, t));

  // Deep moody indigo-violet flower meadow (Image 2)
  let violBase = vec3f(0.008, 0.005, 0.022);
  let isBloom = step(0.48, fract(seed * 17.3));
  let petalHue = mix(vec3f(0.075, 0.038, 0.16), vec3f(0.18, 0.095, 0.36), fract(seed * 23.1));
  let violMid = mix(vec3f(0.028, 0.018, 0.068), petalHue, isBloom * smoothstep(0.50, 0.85, t));
  var colViol = mix(violBase, violMid, smoothstep(0.06, 0.88, t));

  var baseCol = mix(colGold, colViol, mZone);

  let ao = 0.16 + 0.84 * smoothstep(0.0, 0.78, t);
  let amb = mix(vec3f(0.035, 0.024, 0.070), vec3f(0.065, 0.038, 0.022), 1.0 - mZone);
  let sunLit = vec3f(0.82, 0.44, 0.15) * (0.20 + 0.80 * vis) * (0.25 + 0.75 * t);
  // Controlled golden translucency on upper wheat & select meadow tips
  let transAmt = mix(0.55, 0.24, mZone) * back * pow(t, 2.4) * vis * (0.45 + 0.55 * gust);
  let translucency = mix(vec3f(1.15, 0.65, 0.22), vec3f(0.85, 0.48, 0.28), mZone) * transAmt;

  // Sparse sparkling golden highlights on ~8% of violet flower heads (Image 2 bokeh sparkles)
  let sparkMask = step(0.91, fract(seed * 73.1));
  let tipSpark = vec3f(2.2, 1.35, 0.52) * mZone * isBloom * sparkMask * smoothstep(0.76, 0.96, t) * vis;

  // Farmhouse warm glow
  let hVec = u.housePos.xyz - in.wPos;
  let hDist = length(hVec);
  let hLit = baseCol * vec3f(2.2, 1.05, 0.35) * exp(-hDist * 0.11) * u.housePos.w / (1.0 + hDist * hDist * 0.035);

  var col = baseCol * (amb + sunLit) * ao + translucency + tipSpark + hLit;
  col = applyAerial(col, in.wPos, u.cam.xyz, u.bhDir.xyz, 1.0);
  return vec4f(col, 1.0);
}
`;

// ---------------------------------------------------------------- Floating Golden Dust Motes / Bokeh Sparks
const W_SPARK = W_COMMON + /*wgsl*/`
@group(0) @binding(0) var<uniform> u: U;

struct SIn {
  @location(0) pos: vec4f,
  @location(1) info: vec4f,
};

struct VOut {
  @builtin(position) clip: vec4f,
  @location(0) uv: vec2f,
  @location(1) glow: vec4f,
};

@vertex fn vs(s: SIn, @builtin(vertex_index) vid: u32) -> VOut {
  let sx = f32(i32(vid & 1u) * 2 - 1);
  let sy = f32(i32(vid >> 1u) * 2 - 1);
  let t = u.cam.w * s.info.y + s.info.x;
  let pos = s.pos.xyz + vec3f(
    sin(t * 0.7) * 0.9 + cos(t * 0.31) * 0.5,
    sin(t * 0.53) * 0.45,
    cos(t * 0.61) * 0.9
  );
  let right = u.camRight.xyz;
  let up = u.camUp.xyz;
  let sz = s.pos.w * (0.7 + 0.3 * sin(t * 1.9));
  let wPos = pos + right * (sx * sz) + up * (sy * sz);

  // Strictly non-negative twinkle so additive sparks never subtract light
  let twinkle = 0.55 + 0.45 * sin(t * 2.3 + s.info.x * 5.0);
  let col = mix(vec3f(1.4, 0.85, 0.35), vec3f(1.8, 1.15, 0.52), s.info.w) * s.info.z * twinkle;

  var o: VOut;
  o.clip = u.vp * vec4f(wPos, 1.0);
  o.uv = vec2f(sx, sy);
  o.glow = vec4f(col, 1.0);
  return o;
}

@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let r2 = dot(in.uv, in.uv);
  if (r2 > 1.0) { discard; }
  let a = pow(1.0 - r2, 2.4);
  return vec4f(in.glow.rgb * a, a);
}
`;

// ---------------------------------------------------------------- Post: DoF, Bloom, AgX Composite
const W_POST = W_COMMON + /*wgsl*/`
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var tSrc: texture_2d<f32>;
@group(0) @binding(2) var tAux: texture_2d<f32>;
@group(0) @binding(3) var sLin: sampler;
@group(0) @binding(4) var tDepth: texture_depth_2d;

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

@fragment fn fsDof(in: VSOut) -> @location(0) vec4f {
  let base = textureSampleLevel(tSrc, sLin, in.uv, 0.0).rgb;
  let dofAmt = u.params.w;
  if (dofAmt < 0.01) { return vec4f(base, 1.0); }

  let dim = vec2f(textureDimensions(tSrc));
  let dDim = vec2f(textureDimensions(tDepth));
  let dRaw = textureLoad(tDepth, vec2i(clamp(in.uv * dDim, vec2f(0.0), dDim - 1.0)), 0);
  let linZ = select(0.15 / max(dRaw, 1e-5), 500.0, dRaw < 1e-5);
  let focus = u.camUp.w;

  var coc = 0.0;
  if (linZ < focus) {
    coc = clamp((focus - linZ) / max(focus, 1.0), 0.0, 1.0);
    coc = pow(coc, 1.35) * dofAmt;
  } else {
    coc = clamp((linZ - focus) / max(linZ * 3.8, 1.0), 0.0, 0.18) * dofAmt;
  }
  if (coc < 0.02) { return vec4f(base, 1.0); }

  let rad = coc * 10.5 / dim;
  var acc = base;
  var wSum = 1.0;

  let ga = 2.39996323;
  for (var i = 1; i <= 12; i++) {
    let r = sqrt((f32(i) + 0.5) / 12.5);
    let a = f32(i) * ga;
    let suv = clamp(in.uv + vec2f(cos(a), sin(a)) * r * rad, vec2f(0.001), vec2f(0.999));
    let sCol = textureSampleLevel(tSrc, sLin, suv, 0.0).rgb;
    let sD = textureLoad(tDepth, vec2i(clamp(suv * dDim, vec2f(0.0), dDim - 1.0)), 0);
    let sZ = select(0.15 / max(sD, 1e-5), 500.0, sD < 1e-5);
    let w = select(0.25, 1.0, sZ < focus || linZ < focus);
    acc += sCol * w;
    wSum += w;
  }
  return vec4f(acc / wSum, 1.0);
}

fn karis(c: vec3f) -> f32 {
  let l = dot(c, vec3f(0.2126, 0.7152, 0.0722));
  return 1.0 / (1.0 + l);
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
  let soft = smoothstep(1.25, 2.85, lum);
  col *= soft;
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

fn agxDefaultContrastApprox(x: vec3f) -> vec3f {
  let x2 = x * x;
  let x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}

fn agxTone(colIn: vec3f) -> vec3f {
  let mIn = mat3x3f(
    0.84247906, 0.04232824, 0.04237565,
    0.07843360, 0.87846864, 0.07843360,
    0.07922375, 0.07916613, 0.87914297
  );
  let mOut = mat3x3f(
    1.19687900, -0.05289685, -0.05297163,
    -0.09802088, 1.15190313, -0.09804345,
    -0.09902974, -0.09896118, 1.15107367
  );
  var v = mIn * max(colIn, vec3f(0.0));
  v = clamp((log2(max(v, vec3f(1e-6))) + 12.47393) / 16.5, vec3f(0.0), vec3f(1.0));
  v = agxDefaultContrastApprox(v);
  v = mOut * v;
  return clamp(v, vec3f(0.0), vec3f(1.0));
}

@fragment fn fsPost(in: VSOut) -> @location(0) vec4f {
  let dC = in.uv - 0.5;
  let r2 = dot(dC, dC);
  let ca = dC * r2 * 0.004;
  let hdrR = textureSampleLevel(tSrc, sLin, clamp(in.uv + ca, vec2f(0.0), vec2f(1.0)), 0.0).r;
  let hdrG = textureSampleLevel(tSrc, sLin, in.uv, 0.0).g;
  let hdrB = textureSampleLevel(tSrc, sLin, clamp(in.uv - ca, vec2f(0.0), vec2f(1.0)), 0.0).b;
  let bloom = textureSampleLevel(tAux, sLin, in.uv, 0.0).rgb;

  var col = max(vec3f(hdrR, hdrG, hdrB), vec3f(0.0)) + bloom * u.params.z;
  col *= u.params.y;
  col *= 1.0 - r2 * 0.45;
  col = agxTone(col);

  let n1 = h12(in.pos.xy + fract(u.cam.w) * 137.0) - 0.5;
  let n2 = h12(in.pos.xy + 31.7 + fract(u.cam.w) * 97.0) - 0.5;
  col += (n1 + n2) * (1.0 / 255.0);

  return vec4f(clamp(col, vec3f(0.0), vec3f(1.0)), 1.0);
}
`;
