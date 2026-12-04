// ============================================================================
// WGSL shader sources: 3D volumetric spiral galaxy, 220k stars,
// analytic ray-traced planets / rings / black holes / pulsars, HDR post
// ============================================================================

const W_COMMON = /*wgsl*/`
struct Body {
  posR: vec4f,     // xyz = camera-relative position, w = radius
  colType: vec4f,  // rgb = color, w = type (0..7)
  ringSeed: vec4f, // x = ringIn, y = ringOut, z = seed, w = spinTime
  extra: vec4f,    // x = ringTiltX, y = ringTiltZ, z = fade (0..1), w = unused
};

struct U {
  camGal: vec4f,       // xyz = camera in galaxy coords, w = time
  camFwd: vec4f,       // xyz = forward, w = tanHalfFov
  camRight: vec4f,     // xyz = right, w = aspect
  camUp: vec4f,        // xyz = up, w = sysFade
  vpGal: mat4x4f,      // camera-relative view-projection for stars
  params: vec4f,       // x = exposure, y = bloom, z = nebDensity, w = starBright
  sysNeb: vec4f,       // rgb = local nebula tint, w = localNebStrength
  sysCenter: vec4f,    // xyz = active system center rel to cam, w = volSteps
  bodies: array<Body, 6>,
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
fn h33(p: vec3f) -> vec3f {
  var q = fract(p * vec3f(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yxz + 33.33);
  return fract((q.xxy + q.yxx) * q.zyx);
}
fn vn3(p: vec3f) -> f32 {
  let i = floor(p); let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(h31(i), h31(i + vec3f(1.,0.,0.)), u.x), mix(h31(i + vec3f(0.,1.,0.)), h31(i + vec3f(1.,1.,0.)), u.x), u.y),
    mix(mix(h31(i + vec3f(0.,0.,1.)), h31(i + vec3f(1.,0.,1.)), u.x), mix(h31(i + vec3f(0.,1.,1.)), h31(i + vec3f(1.,1.,1.)), u.x), u.y),
    u.z
  );
}
fn fbm3(p: vec3f, n: i32) -> f32 {
  var s = 0.0; var a = 0.5; var q = p; var norm = 0.0;
  for (var i = 0; i < n; i++) {
    s += a * vn3(q);
    norm += a;
    q = q * 2.04 + vec3f(13.7, 29.3, 7.1);
    a *= 0.5;
  }
  return s / norm;
}
fn worley3(p: vec3f) -> f32 {
  let i = floor(p); let f = fract(p);
  var d = 9.0;
  for (var x = -1; x <= 1; x++) {
    for (var y = -1; y <= 1; y++) {
      for (var z = -1; z <= 1; z++) {
        let o = vec3f(f32(x), f32(y), f32(z));
        let r = o + h33(i + o) - f;
        d = min(d, dot(r, r));
      }
    }
  }
  return sqrt(d);
}

// Galactic dust density at galaxy-space point p (used by both volumetric pass and star occlusion)
fn galaxyField(p: vec3f) -> vec3f {
  let r = length(p.xz);
  if (r > 125.0 || abs(p.y) > 12.0) { return vec3f(0.0); }
  let ang = atan2(p.z, p.x);
  let wind = 2.65 * log(1.0 + r * 0.14);
  let phase = (ang - wind) * 4.0;
  let arm = pow(max(cos(phase) * 0.5 + 0.5, 0.0), 2.2);
  let dustRidge = pow(max(cos(phase + 0.65) * 0.5 + 0.5, 0.0), 4.0);

  let diskH = mix(3.2, 1.15, smoothstep(8.0, 55.0, r));
  let vert = exp(-pow(p.y / diskH, 2.0));
  let bulge = exp(-r / 11.5) * exp(-pow(p.y / 4.2, 2.0));
  let radial = smoothstep(4.0, 18.0, r) * exp(-max(r - 18.0, 0.0) / 48.0);

  return vec3f(bulge, arm * radial * vert, dustRidge * radial * exp(-pow(p.y / 0.85, 2.0)));
}
`;

// ---------------------------------------------------------------- Pass 1: Deep Space + 3D Volumetric Spiral Galaxy
const W_GALAXY = W_COMMON + /*wgsl*/`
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

fn bgStars(dir: vec3f, scale: f32, thresh: f32) -> vec3f {
  let p = dir * scale;
  let id = floor(p);
  let f = fract(p) - 0.5;
  let rnd = h31(id);
  if (rnd < thresh) { return vec3f(0.0); }
  let j = (vec3f(h31(id + 7.1), h31(id + 19.3), h31(id + 37.7)) - 0.5) * 0.45;
  let d = length(f - j);
  let b = smoothstep(0.18, 0.01, d) * pow((rnd - thresh) / (1.0 - thresh), 2.5);
  let tint = mix(vec3f(0.68, 0.80, 1.0), vec3f(1.0, 0.82, 0.60), h31(id + 53.2));
  return tint * b * 1.1;
}

@fragment fn fs(in: VSOut) -> @location(0) vec4f {
  let rd = normalize(
    u.camFwd.xyz +
    u.camRight.xyz * (in.ndc.x * u.camFwd.w * u.camRight.w) +
    u.camUp.xyz * (in.ndc.y * u.camFwd.w)
  );

  // 1. Infinitely distant background galaxies & faint starfield
  var bg = vec3f(0.0005, 0.0007, 0.0016);
  bg += bgStars(rd, 130.0, 0.988) + bgStars(rd, 240.0, 0.993) * 0.6;

  // 2. Raymarch 3D volumetric spiral galaxy bounded by disk slab |y| < 12 and sphere r < 140
  let ro = u.camGal.xyz;
  let bDot = dot(ro, rd);
  let cSph = dot(ro, ro) - 135.0 * 135.0;
  let disc = bDot * bDot - cSph;

  var volCol = vec3f(0.0);
  var trans = 1.0;

  if (disc > 0.0) {
    let sD = sqrt(disc);
    var t0 = max(0.0, -bDot - sD);
    var t1 = max(0.0, -bDot + sD);

    // Narrow to disk slab y in [-11.0, 11.0] if ray crosses y
    if (abs(rd.y) > 1e-4) {
      let tyA = (-11.0 - ro.y) / rd.y;
      let tyB = ( 11.0 - ro.y) / rd.y;
      t0 = max(t0, min(tyA, tyB));
      t1 = min(t1, max(tyA, tyB));
    } else if (abs(ro.y) > 11.0) {
      t1 = t0;
    }

    if (t1 > t0 + 0.1) {
      let steps = i32(u.sysCenter.w);
      let dt = (t1 - t0) / f32(steps);
      let jitter = h12(in.pos.xy + fract(u.camGal.w) * 19.7);
      let nebScale = u.params.z;

      for (var i = 0; i < 48; i++) {
        if (i >= steps || trans < 0.02) { break; }
        let t = t0 + (f32(i) + jitter) * dt;
        let p = ro + rd * t;
        let gf = galaxyField(p); // x = bulge, y = arm, z = dustRidge

        if (gf.x + gf.y + gf.z > 0.002) {
          let n1 = fbm3(p * 0.075, 3);
          let n2 = fbm3(p * 0.22 + vec3f(4.2, -1.7, 9.1), 2);
          let cloud = smoothstep(0.28, 0.78, n1 * 0.72 + n2 * 0.35);

          // Fade out volumetric emission very close to camera so local space stays deep & clear
          let camFade = smoothstep(3.5, 18.0, t);

          // Galactic core warm golden-cream glow (controlled so core never blows out to white)
          let coreCol = vec3f(1.15, 0.72, 0.36) * gf.x * (0.60 + 0.50 * n1) * 0.032;

          // Spiral arms: sapphire-cyan starlight + rose-magenta H-II emission knots
          let h2Knot = pow(smoothstep(0.54, 0.82, n2), 1.6) * gf.y;
          let armCol = (vec3f(0.22, 0.46, 0.98) * cloud * 0.038 + vec3f(1.25, 0.22, 0.56) * h2Knot * 0.085) * gf.y;

          let emit = (coreCol + armCol) * nebScale * camFade;
          let dust = (gf.z * (0.45 + 0.9 * n2) + gf.y * 0.08) * 0.068 * nebScale;

          volCol += trans * emit * dt;
          trans *= exp(-dust * dt);
        }
      }
    }
  }

  // 3. Optional local emission nebula shell around active system (e.g. Carina Nursery, Vela Pulsar)
  let locStr = u.sysNeb.w * u.camUp.w;
  if (locStr > 0.01) {
    let sc = u.sysCenter.xyz;
    let bS = dot(-sc, rd);
    let cS = dot(sc, sc) - 55.0 * 55.0;
    let dS = bS * bS - cS;
    if (dS > 0.0) {
      let s0 = max(0.0, -bS - sqrt(dS));
      let s1 = max(0.0, -bS + sqrt(dS));
      if (s1 > s0 + 0.2) {
        let sdt = (s1 - s0) / 14.0;
        let jit = h12(in.pos.xy + 7.3);
        for (var j = 0; j < 14; j++) {
          let tp = s0 + (f32(j) + jit) * sdt;
          let lp = (rd * tp) - sc;
          let lr = length(lp);
          let fall = exp(-pow(lr / 26.0, 2.0));
          if (fall > 0.02) {
            let fn1 = fbm3(lp * 0.08 + vec3f(1.3, 4.1, -2.2), 3);
            let fn2 = fbm3(lp * 0.19 - vec3f(5.1, 0.7, 3.3), 2);
            let pillar = pow(smoothstep(0.46, 0.80, fn1 * 0.68 + fn2 * 0.40), 1.9);
            let tint = mix(u.sysNeb.rgb, vec3f(0.22, 0.72, 1.0), smoothstep(0.45, 0.75, fn2));
            volCol += trans * tint * pillar * fall * locStr * sdt * 0.009 * smoothstep(5.0, 20.0, tp);
            trans *= exp(-pillar * fall * locStr * sdt * 0.008);
          }
        }
      }
    }
  }

  return vec4f(volCol + trans * bg, 1.0);
}
`;

// ---------------------------------------------------------------- Pass 2: 220,000 Instanced 3D Galaxy Stars
const W_STARS = W_COMMON + /*wgsl*/`
@group(0) @binding(0) var<uniform> u: U;

struct SIn {
  @location(0) posSz: vec4f, // xyz = galaxy pos, w = size
  @location(1) colSd: vec4f, // rgb = HDR color, w = seed
};

struct VOut {
  @builtin(position) clip: vec4f,
  @location(0) uv: vec2f,
  @location(1) col: vec4f, // rgb = attenuated color, w = spikeStrength
};

@vertex fn vs(s: SIn, @builtin(vertex_index) vid: u32) -> VOut {
  let sx = f32(i32(vid & 1u) * 2 - 1);
  let sy = f32(i32(vid >> 1u) * 2 - 1);

  let rel = s.posSz.xyz - u.camGal.xyz;
  let dist = length(rel);
  let viewZ = dot(rel, u.camFwd.xyz);

  var o: VOut;
  if (viewZ <= 0.08) {
    o.clip = vec4f(2.0, 2.0, 2.0, 1.0);
    o.uv = vec2f(0.0);
    o.col = vec4f(0.0);
    return o;
  }

  // Approximate dust extinction along ray between camera and star (3 samples)
  var dust = 0.0;
  for (var k = 1; k <= 3; k++) {
    let sp = mix(u.camGal.xyz, s.posSz.xyz, f32(k) * 0.25);
    let gf = galaxyField(sp);
    dust += gf.z * 0.35 + gf.y * 0.06;
  }
  let ext = exp(-dust * min(dist * 0.025, 1.8) * u.params.z);

  // Perspective billboard size with subpixel clamp and clean circular falloff
  let minWorldR = viewZ * u.camFwd.w * 0.0022;
  let rad = max(s.posSz.w * 0.24, minWorldR);
  let subpxFade = clamp((s.posSz.w * 0.24) / max(minWorldR, 1e-5), 0.15, 1.0);
  // Keep stars very close to the camera subtle & calm dense galactic-core overlap
  let nearFade = smoothstep(1.2, 7.5, dist);
  let coreCalm = mix(0.26, 1.0, smoothstep(3.0, 26.0, length(s.posSz.xyz)));

  let spike = smoothstep(0.012, 0.036, rad / max(viewZ, 0.1)) * step(0.88, s.colSd.w);
  let quadScale = 1.0 + spike * 1.8;
  let worldPos = rel + (u.camRight.xyz * sx + u.camUp.xyz * sy) * rad * quadScale;

  o.clip = u.vpGal * vec4f(worldPos, 1.0);
  o.uv = vec2f(sx, sy) * quadScale;
  o.col = vec4f(s.colSd.rgb * ext * subpxFade * nearFade * coreCalm * u.params.w * 0.58, spike);
  return o;
}

@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let maxR = 1.0 + in.col.w * 1.8;
  let r2 = dot(in.uv, in.uv);
  let rNorm = r2 / (maxR * maxR);
  if (rNorm >= 1.0) { discard; }
  // Smooth edge window guarantees zero visible square quads
  let win = pow(1.0 - rNorm, 2.2);
  let core = exp(-r2 * 6.5);
  let halo = exp(-r2 * 2.4) * 0.07;
  let spk = (exp(-abs(in.uv.x) * 14.0) * exp(-abs(in.uv.y) * 1.8) +
             exp(-abs(in.uv.y) * 14.0) * exp(-abs(in.uv.x) * 1.8)) * in.col.w * 0.42;
  let c = in.col.rgb * (core + halo + spk) * win;
  return vec4f(c, 1.0);
}
`;

// ---------------------------------------------------------------- Pass 3: Analytic Ray-Traced Star System
const W_SYSTEM = W_COMMON + /*wgsl*/`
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

fn hitSphere(ro: vec3f, rd: vec3f, c: vec3f, r: f32) -> vec2f {
  let oc = ro - c;
  let b = dot(oc, rd);
  let h = b * b - (dot(oc, oc) - r * r);
  if (h < 0.0) { return vec2f(-1.0); }
  let s = sqrt(h);
  return vec2f(-b - s, -b + s);
}

// Ring basis from body tilt
fn ringNormal(b: Body) -> vec3f {
  let tx = b.extra.x; let tz = b.extra.y;
  return normalize(vec3f(sin(tz), cos(tx) * cos(tz), sin(tx)));
}

fn sampleRing(pLocal: vec3f, b: Body, lightDir: vec3f, rd: vec3f, planetCenter: vec3f, planetR: f32) -> vec4f {
  let rIn = b.ringSeed.x;
  let rOut = b.ringSeed.y;
  let r = length(pLocal);
  if (r < rIn || r > rOut) { return vec4f(0.0); }
  let uR = (r - rIn) / max(rOut - rIn, 0.01);

  // Cassini & Encke divisions + multi-frequency concentric ringlets
  let fine = 0.55 + 0.45 * sin(uR * 185.0 + sin(uR * 32.0) * 1.5);
  let med = 0.65 + 0.35 * cos(uR * 46.0 + b.ringSeed.z);
  let cassini = smoothstep(0.012, 0.045, abs(uR - 0.64));
  let encke = smoothstep(0.006, 0.018, abs(uR - 0.87));
  let edge = smoothstep(0.0, 0.07, uR) * (1.0 - smoothstep(0.91, 1.0, uR));
  let alpha = clamp(edge * cassini * encke * (0.28 + 0.62 * fine * med), 0.0, 0.92);
  if (alpha < 0.01) { return vec4f(0.0); }

  // Ray-sphere shadow cast by the host planet onto the ring plane
  let hitPl = hitSphere(pLocal + planetCenter, lightDir, planetCenter, planetR * 0.99);
  var shadow = 1.0;
  if (hitPl.x > 0.0) {
    shadow = 0.03;
  } else {
    // Soft penumbra graze
    let oc = pLocal;
    let dClose = length(oc - lightDir * dot(oc, lightDir));
    shadow = smoothstep(planetR * 0.97, planetR * 1.06, dClose);
  }

  let ringTint = mix(b.colType.rgb * 0.85, vec3f(0.95, 0.86, 0.74), uR * 0.6 + 0.25);
  let phase = 0.65 + 0.55 * pow(max(dot(rd, lightDir), 0.0), 3.0);
  let col = ringTint * (0.04 + 1.45 * shadow * phase);
  return vec4f(col * alpha, alpha);
}

// Compute shadow factor from a planet's rings onto a surface point
fn ringShadowOnPlanet(wPos: vec3f, lightDir: vec3f, b: Body) -> f32 {
  if (b.ringSeed.y <= 0.0) { return 1.0; }
  let rn = ringNormal(b);
  let denom = dot(lightDir, rn);
  if (abs(denom) < 1e-4) { return 1.0; }
  let t = dot(b.posR.xyz - wPos, rn) / denom;
  if (t <= 0.0) { return 1.0; }
  let hit = wPos + lightDir * t - b.posR.xyz;
  let r = length(hit);
  if (r < b.ringSeed.x || r > b.ringSeed.y) { return 1.0; }
  let uR = (r - b.ringSeed.x) / max(b.ringSeed.y - b.ringSeed.x, 0.01);
  let cassini = smoothstep(0.012, 0.045, abs(uR - 0.64));
  let fine = 0.45 + 0.45 * sin(uR * 185.0);
  return 1.0 - 0.78 * cassini * fine * smoothstep(0.0, 0.06, uR) * (1.0 - smoothstep(0.92, 1.0, uR));
}

fn rotateY(v: vec3f, a: f32) -> vec3f {
  let c = cos(a); let s = sin(a);
  return vec3f(v.x * c + v.z * s, v.y, -v.x * s + v.z * c);
}

// Surface height + material evaluation for solid planets
fn planetSurface(dirSpin: vec3f, b: Body, lightDir: vec3f, rd: vec3f, ringSh: f32) -> vec3f {
  let tp = i32(round(b.colType.w));
  let sd = b.ringSeed.z;
  let t = b.ringSeed.w;
  let p = dirSpin * 2.6 + vec3f(sd, sd * 0.7, -sd * 1.3);

  var albedo = b.colType.rgb;
  var rough = 0.75;
  var spec = 0.04;
  var emit = vec3f(0.0);
  var n = dirSpin;

  if (tp == 1) {
    // TERRAN OCEAN-CLOUD WORLD
    let cont = fbm3(p * 0.85, 5);
    let detail = fbm3(p * 3.8, 3);
    let elev = cont + (detail - 0.5) * 0.22;
    let sea = 0.505;
    let polar = smoothstep(0.68, 0.88, abs(dirSpin.y) + (detail - 0.5) * 0.12);

    if (elev < sea && polar < 0.5) {
      // Deep ocean -> turquoise coastal shelf
      let depth = clamp((sea - elev) * 14.0, 0.0, 1.0);
      albedo = mix(vec3f(0.04, 0.28, 0.42), vec3f(0.012, 0.055, 0.16), depth);
      rough = 0.14;
      spec = 0.75;
    } else {
      // Land biomes: coastal forest -> savannah -> rocky highland -> snow peaks
      let hLand = clamp((elev - sea) * 5.5, 0.0, 1.0);
      let moisture = fbm3(p * 1.4 + 11.0, 3);
      let veg = mix(vec3f(0.05, 0.14, 0.04), vec3f(0.28, 0.22, 0.11), smoothstep(0.35, 0.72, moisture));
      let rock = vec3f(0.26, 0.24, 0.22);
      albedo = mix(veg, rock, smoothstep(0.35, 0.78, hLand));
      albedo = mix(albedo, vec3f(0.88, 0.92, 0.96), max(polar, smoothstep(0.75, 0.92, hLand)));
      rough = 0.82;
      spec = 0.06;
      // Bump normal from terrain gradient
      let e = 0.03;
      let gx = fbm3(p * 0.85 + vec3f(e,0.,0.), 4) - cont;
      let gy = fbm3(p * 0.85 + vec3f(0.,e,0.), 4) - cont;
      let gz = fbm3(p * 0.85 + vec3f(0.,0.,e), 4) - cont;
      n = normalize(dirSpin - vec3f(gx, gy, gz) * 4.5);
    }

    // Night-side city lights along coastal land
    let ndlRaw = dot(dirSpin, lightDir);
    if (ndlRaw < 0.05 && elev >= sea && elev < sea + 0.12 && polar < 0.3) {
      let cNoise = pow(fbm3(p * 12.0, 2), 4.5);
      let cities = smoothstep(0.06, 0.14, cNoise);
      emit += vec3f(1.2, 0.75, 0.32) * cities * smoothstep(0.05, -0.22, ndlRaw) * 0.9;
    }
    // Polar aurora ribbons on dark side
    let aurBand = exp(-pow((abs(dirSpin.y) - 0.79) * 14.0, 2.0));
    if (aurBand > 0.02) {
      let aurW = fbm3(vec3f(dirSpin.xz * 5.0, t * 0.12), 3);
      emit += mix(vec3f(0.12, 0.95, 0.45), vec3f(0.55, 0.20, 0.95), aurW) * aurBand * pow(aurW, 2.0) * 0.55;
    }

    // Swirling clouds + offset cloud shadows
    let cPos = rotateY(dirSpin, t * 0.018) * 2.9 + vec3f(sd * 2.0);
    let warp = vec3f(fbm3(cPos * 0.8, 2), fbm3(cPos * 0.8 + 4.1, 2), fbm3(cPos * 0.8 + 8.7, 2)) - 0.5;
    let cVal = smoothstep(0.46, 0.76, fbm3(cPos + warp * 1.1, 4));
    let cShPos = rotateY(normalize(dirSpin + lightDir * 0.03), t * 0.018) * 2.9 + vec3f(sd * 2.0);
    let cShadow = 1.0 - 0.55 * smoothstep(0.48, 0.76, fbm3(cShPos + warp * 1.1, 3));

    let ndl = max(dot(n, lightDir), 0.0) * ringSh * cShadow;
    let H = normalize(lightDir - rd);
    let ggx = pow(max(dot(n, H), 0.0), mix(140.0, 8.0, rough)) * spec * ndl;
    var lit = albedo * (vec3f(0.008, 0.012, 0.025) + vec3f(2.4, 2.25, 2.05) * ndl) + vec3f(2.4, 2.2, 1.95) * ggx + emit;
    // Blend elevated white cloud tops
    let cNdl = max(dot(dirSpin, lightDir), 0.0) * ringSh;
    let cloudCol = vec3f(0.95, 0.96, 0.98) * (0.015 + 2.15 * cNdl);
    return mix(lit, cloudCol, cVal * 0.88);
  }
  else if (tp == 2) {
    // GAS GIANT: Zonal jet belts + swirling storms
    let swirl = fbm3(p * 1.8 + vec3f(t * 0.015, 0.0, 0.0), 4);
    let lat = dirSpin.y * 6.5 + (swirl - 0.5) * 1.35;
    let bands = sin(lat * 3.1) * 0.5 + 0.5;
    let fine = fbm3(vec3f(dirSpin.x * 2.0, lat * 2.2, dirSpin.z * 2.0), 3);
    let c1 = b.colType.rgb * 1.05;
    let c2 = b.colType.rgb * vec3f(0.55, 0.42, 0.34);
    let c3 = mix(b.colType.rgb, vec3f(0.98, 0.86, 0.72), 0.55);
    albedo = mix(c2, c1, bands);
    albedo = mix(albedo, c3, smoothstep(0.45, 0.82, fine) * 0.6);
    // Anticyclonic storm oval
    let spotD = length((dirSpin - normalize(vec3f(0.45, -0.32, 0.83))) * vec3f(1.0, 1.8, 1.0));
    let spot = exp(-spotD * spotD * 42.0);
    albedo = mix(albedo, vec3f(0.88, 0.38, 0.20), spot * 0.78);
    let ndl = pow(max(dot(dirSpin, lightDir) * 0.9 + 0.1, 0.0), 0.85) * ringSh;
    return albedo * (0.012 + 2.1 * ndl);
  }
  else if (tp == 3) {
    // TECTONIC LAVA WORLD
    let crust = fbm3(p * 1.5, 4);
    let w = worley3(p * 2.4 + (crust - 0.5) * 0.85);
    let crack = 1.0 - smoothstep(0.03, 0.16, w);
    let seaMagma = smoothstep(0.58, 0.76, crust);
    let magma = max(crack, seaMagma);
    albedo = mix(vec3f(0.04, 0.035, 0.035), vec3f(0.12, 0.08, 0.07), crust);
    let lavaCol = mix(vec3f(1.4, 0.22, 0.02), vec3f(3.6, 1.85, 0.45), pow(magma, 1.8));
    emit = lavaCol * magma;
    let ndl = max(dot(dirSpin, lightDir), 0.0) * ringSh;
    return albedo * (0.01 + 1.85 * ndl) + emit;
  }
  else if (tp == 4) {
    // CRYO-ICE EXOPLANET (Europa cracks)
    let f = fbm3(p * 1.6, 4);
    let rifts = 1.0 - smoothstep(0.0, 0.08, abs(fbm3(p * 2.5 + 3.1, 3) - 0.5));
    albedo = mix(vec3f(0.64, 0.76, 0.92), vec3f(0.88, 0.94, 1.0), f);
    albedo = mix(albedo, vec3f(0.24, 0.42, 0.62), rifts * 0.85);
    let ndl = max(dot(dirSpin, lightDir), 0.0) * ringSh;
    let H = normalize(lightDir - rd);
    let specIce = pow(max(dot(dirSpin, H), 0.0), 48.0) * 0.45 * ndl;
    return albedo * (0.015 + 2.0 * ndl) + vec3f(1.5, 1.75, 2.0) * specIce;
  }
  else {
    // CRATERED ROCKY MOON (consistent p-space normal perturbation)
    let cr1 = worley3(p * 2.4);
    let cr2 = worley3(p * 6.2 + 4.1);
    let f = fbm3(p * 2.2, 4);
    let crater = smoothstep(0.14, 0.52, cr1) * 0.65 + smoothstep(0.12, 0.45, cr2) * 0.35;
    albedo = b.colType.rgb * (0.45 + 0.55 * f) * (0.62 + 0.38 * crater);
    let e = 0.04;
    let gx = worley3(p * 2.4 + vec3f(e, 0.0, 0.0)) - cr1;
    let gy = worley3(p * 2.4 + vec3f(0.0, e, 0.0)) - cr1;
    let gz = worley3(p * 2.4 + vec3f(0.0, 0.0, e)) - cr1;
    n = normalize(dirSpin - vec3f(gx, gy, gz) * 1.6);
    let ndl = max(dot(n, lightDir), 0.0) * ringSh;
    return albedo * (0.012 + 1.85 * ndl);
  }
}

// Ray-traced Black Hole (Sagittarius Core)
fn traceBlackHole(rd: vec3f, b: Body) -> vec4f {
  let c = b.posR.xyz;
  let dist = length(c);
  let rs = b.posR.w * 0.42;
  let bhF = normalize(c);
  let bhR = normalize(cross(vec3f(0.0, 1.0, 0.0), bhF));
  let bhU = cross(bhF, bhR);

  let tilt = 0.24;
  let roll = -0.14;
  let cT = cos(tilt); let sT = sin(tilt);
  let cL = cos(roll); let sL = sin(roll);
  let dU0 = bhU * cT - bhF * sT;
  let dF0 = bhU * sT + bhF * cT;
  let dR = bhR * cL + dU0 * sL;
  let dU = -bhR * sL + dU0 * cL;
  let dF = dF0;

  var p = vec3f(dot(-c, dR), dot(-c, dU), dot(-c, dF));
  var v = normalize(vec3f(dot(rd, dR), dot(rd, dU), dot(rd, dF)));

  let hVec = cross(p, v);
  let h2 = dot(hVec, hVec);
  var accum = vec3f(0.0);
  var trans = 1.0;
  var captured = false;
  var minR = 1e6;

  let rIn = b.ringSeed.x;
  let rOut = b.ringSeed.y;
  let time = b.ringSeed.w;

  for (var i = 0; i < 72; i++) {
    let r = length(p);
    minR = min(minR, r);
    if (r <= rs * 1.02) { captured = true; break; }
    if (r > max(dist * 1.35, rOut * 1.4) && dot(p, v) > 0.0) { break; }
    let dt = clamp((r - rs * 0.90) * 0.20, 0.05, 1.2);
    let r5 = r * r * r * r * r;
    let acc = -1.5 * rs * h2 * p / max(r5, 1e-4);
    let pNext = p + v * dt + 0.5 * acc * dt * dt;
    let vNext = normalize(v + acc * dt);

    if ((p.y > 0.0 && pNext.y <= 0.0) || (p.y < 0.0 && pNext.y >= 0.0)) {
      let tHit = clamp(abs(p.y) / max(abs(p.y - pNext.y), 1e-5), 0.0, 1.0);
      let pHit = mix(p, pNext, tHit);
      let rad = length(pHit.xz);
      if (rad >= rIn * 0.85 && rad <= rOut) {
        let ang = atan2(pHit.z, pHit.x) - time * (0.45 / pow(max(rad / rIn, 1.0), 0.72));
        let cP = cos(ang); let sP = sin(ang);
        let f1 = fbm3(vec3f(rad * 0.65, cP * 2.4 + sP * 2.4, rad * 0.35), 3);
        let f2 = fbm3(vec3f(rad * 1.6, cP * 4.5 - sP * 4.5, 4.0), 2);
        let dens = smoothstep(rIn * 0.85, rIn * 1.06, rad) * (1.0 - smoothstep(rOut * 0.4, rOut, rad)) *
                   (0.25 + 0.95 * pow(f1 * 0.7 + f2 * 0.5, 1.5)) * (0.6 + 0.4 * sin(rad * 2.6 + f1 * 3.0));
        let tang = normalize(vec3f(-pHit.z, 0.0, pHit.x));
        let dopp = 1.0 + 0.38 * dot(tang, -v);
        let uR = clamp((rad - rIn) / (rOut - rIn), 0.0, 1.0);
        let temp = clamp(1.0 - uR * 0.95 + (dopp - 1.0) * 0.45, 0.0, 1.3);
        var dCol = mix(vec3f(0.55, 0.14, 0.02), vec3f(1.15, 0.62, 0.16), smoothstep(0.0, 0.45, temp));
        dCol = mix(dCol, vec3f(2.1, 1.65, 1.08), smoothstep(0.45, 1.15, temp));
        accum += trans * dCol * dens * 3.4 * pow(max(dopp, 0.4), 1.35);
        trans *= (1.0 - clamp(dens * 1.05, 0.0, 0.94));
      }
    }
    p = pNext;
    v = vNext;
    if (trans < 0.015) { break; }
  }

  let bCrit = 2.598 * rs;
  let bRay = sqrt(h2);
  let pRing = exp(-pow(abs(bRay - bCrit) / (rs * 0.11), 2.0)) * 1.8;
  if (!captured) {
    accum += trans * vec3f(1.85, 1.22, 0.62) * pRing * smoothstep(rs * 1.02, rs * 1.35, minR);
  }
  let alpha = select(1.0 - trans, 1.0, captured);
  return vec4f(accum * b.extra.z, alpha * b.extra.z);
}

@fragment fn fs(in: VSOut) -> @location(0) vec4f {
  if (u.camUp.w < 0.005) { discard; }
  let rd = normalize(
    u.camFwd.xyz +
    u.camRight.xyz * (in.ndc.x * u.camFwd.w * u.camRight.w) +
    u.camUp.xyz * (in.ndc.y * u.camFwd.w)
  );

  // Locate primary light source (first Star or BH or Pulsar in system)
  var lightPos = vec3f(-35.0, 12.0, -35.0);
  var hasLight = false;
  for (var i = 0; i < 6; i++) {
    let bt = i32(round(u.bodies[i].colType.w));
    if (u.bodies[i].extra.z > 0.01 && (bt == 0 || bt == 6 || bt == 7)) {
      lightPos = u.bodies[i].posR.xyz;
      hasLight = true;
      break;
    }
  }

  // Find nearest opaque surface hit
  var tMin = 1e9;
  var hitIdx = -1;
  var bhResult = vec4f(0.0);
  var bhDist = 1e9;
  var hasBH = false;

  for (var i = 0; i < 6; i++) {
    let b = u.bodies[i];
    let fade = b.extra.z;
    if (fade < 0.01 || b.posR.w <= 0.0) { continue; }
    let tp = i32(round(b.colType.w));
    if (tp == 6) {
      let h = hitSphere(vec3f(0.0), rd, b.posR.xyz, b.ringSeed.y * 1.25);
      if (h.y > 0.0) {
        bhResult = traceBlackHole(rd, b);
        bhDist = length(b.posR.xyz);
        hasBH = true;
      }
      continue;
    }
    let h = hitSphere(vec3f(0.0), rd, b.posR.xyz, b.posR.w);
    if (h.x > 0.0 && h.x < tMin) {
      tMin = h.x;
      hitIdx = i;
    }
  }

  var surfCol = vec3f(0.0);
  var surfAlpha = 0.0;

  if (hitIdx >= 0) {
    let b = u.bodies[hitIdx];
    let tp = i32(round(b.colType.w));
    let wPos = rd * tMin;
    let n = normalize(wPos - b.posR.xyz);
    let lDir = select(normalize(vec3f(-0.6, 0.25, -0.75)), normalize(lightPos - wPos), hasLight);

    if (tp == 0 || tp == 7) {
      // STAR PHOTOSPHERE / PULSAR CORE
      let rotN = rotateY(n, b.ringSeed.w * select(0.06, 2.2, tp == 7));
      let gran = fbm3(rotN * 9.5 + b.ringSeed.z, 4);
      let cell = worley3(rotN * 14.0);
      let mu = max(dot(n, -rd), 0.0);
      let limb = pow(mu, 0.55);
      let tempVar = 0.65 + 0.65 * gran * (0.7 + 0.3 * cell);
      surfCol = b.colType.rgb * (2.6 * tempVar * (0.35 + 0.65 * limb));
      if (tp == 7) {
        let pole = pow(abs(rotN.y), 4.0);
        surfCol += vec3f(1.8, 2.6, 4.2) * pole;
      }
      surfAlpha = b.extra.z;
    } else {
      let dirSpin = rotateY(n, b.ringSeed.w * 0.045);
      let ringSh = ringShadowOnPlanet(wPos, lDir, b);
      surfCol = planetSurface(dirSpin, b, lDir, rd, ringSh);
      surfAlpha = b.extra.z;
    }
  }

  // Composite atmospheric shells, planetary rings, star coronas, and pulsar jets
  var frontCol = vec3f(0.0);
  var frontA = 0.0;
  var backCol = vec3f(0.0);
  var backA = 0.0;

  for (var i = 0; i < 6; i++) {
    let b = u.bodies[i];
    let fade = b.extra.z;
    if (fade < 0.01 || b.posR.w <= 0.0) { continue; }
    let tp = i32(round(b.colType.w));
    let lDir = select(normalize(vec3f(-0.6, 0.25, -0.75)), normalize(lightPos - b.posR.xyz), hasLight);

    // 1. Atmospheric limb scattering (Terran, Gas Giant, Lava, Ice)
    if (tp == 1 || tp == 2 || tp == 3 || tp == 4) {
      let rAtmo = b.posR.w * 1.075;
      let hAt = hitSphere(vec3f(0.0), rd, b.posR.xyz, rAtmo);
      if (hAt.y > 0.0) {
        let tStart = max(0.0, hAt.x);
        let tEnd = min(hAt.y, tMin);
        if (tEnd > tStart) {
          let midP = rd * ((tStart + tEnd) * 0.5) - b.posR.xyz;
          let midN = normalize(midP);
          let pathLen = (tEnd - tStart) / (b.posR.w * 0.35);
          let ndl = dot(midN, lDir);
          let day = smoothstep(-0.28, 0.45, ndl);
          let sunset = exp(-pow((ndl + 0.06) * 4.5, 2.0));
          let rayCol = select(
            select(vec3f(0.95, 0.32, 0.08), vec3f(0.55, 0.78, 1.0), tp == 4),
            select(vec3f(0.24, 0.58, 1.05), b.colType.rgb * 1.1, tp == 2),
            tp == 1 || tp == 2
          );
          let mie = pow(max(dot(rd, lDir), 0.0), 8.0) * 0.65;
          let atCol = mix(rayCol, vec3f(1.0, 0.48, 0.16), sunset * 0.65) * (day + mie * 0.4) * clamp(pathLen, 0.0, 1.5);
          let a = clamp(pathLen * 0.32, 0.0, 0.72) * fade;
          frontCol += atCol * a * 1.1;
          frontA = max(frontA, a * 0.65);
        }
      }
    }

    // 2. Analytic Planetary Rings (front & back of planet cleanly sorted!)
    if (b.ringSeed.y > 0.0 && tp != 6) {
      let rn = ringNormal(b);
      let denom = dot(rd, rn);
      if (abs(denom) > 1e-4) {
        let tR = dot(b.posR.xyz, rn) / denom;
        if (tR > 0.0) {
          let rSample = sampleRing(rd * tR - b.posR.xyz, b, lDir, rd, b.posR.xyz, b.posR.w);
          if (rSample.a > 0.005) {
            if (tR < tMin) {
              frontCol += rSample.rgb * fade;
              frontA = clamp(frontA + rSample.a * fade, 0.0, 1.0);
            } else {
              backCol += rSample.rgb * fade;
              backA = clamp(backA + rSample.a * fade, 0.0, 1.0);
            }
          }
        }
      }
    }

    // 3. Star Corona / Pulsar Relativistic Polar Jets
    if (tp == 0 || tp == 7) {
      let oc = -b.posR.xyz;
      let tProj = max(0.0, dot(-oc, rd));
      if (tProj < tMin + b.posR.w * 0.2) {
        let perp = length(rd * tProj - b.posR.xyz);
        let rNorm = perp / b.posR.w;
        let glow = exp(-max(rNorm - 0.9, 0.0) * 1.85) * 0.75 + exp(-max(rNorm - 0.9, 0.0) * 0.42) * 0.16;
        frontCol += b.colType.rgb * glow * fade * 0.85;
      }
      if (tp == 7) {
        // Volumetric twin relativistic polar jets (24 jittered steps + plasma swirl)
        let jAxis = normalize(vec3f(0.28 * sin(b.ringSeed.w * 3.5), 1.0, 0.28 * cos(b.ringSeed.w * 3.5)));
        let hJet = hitSphere(vec3f(0.0), rd, b.posR.xyz, 26.0);
        if (hJet.y > 0.0) {
          let j0 = max(0.0, hJet.x);
          let j1 = min(hJet.y, tMin);
          let jdt = (j1 - j0) / 24.0;
          if (jdt > 0.01) {
            let jJit = h12(in.pos.xy + fract(b.ringSeed.w) * 13.7);
            for (var k = 0; k < 24; k++) {
              let jp = rd * (j0 + (f32(k) + jJit) * jdt) - b.posR.xyz;
              let ax = dot(jp, jAxis);
              let prp = length(jp - jAxis * ax);
              let coneR = b.posR.w * 0.30 + abs(ax) * 0.11;
              let inCone = exp(-pow(prp / coneR, 2.0)) * exp(-abs(ax) * 0.095) * smoothstep(b.posR.w * 0.75, b.posR.w * 2.2, abs(ax));
              if (inCone > 0.01) {
                let turb = 0.45 + 0.75 * fbm3(jp * 0.35 - jAxis * (sign(ax) * b.ringSeed.w * 2.5), 2);
                frontCol += vec3f(0.55, 0.92, 1.95) * inCone * turb * jdt * 0.34 * fade;
              }
            }
          }
        }
      }
    }
  }

  // Blend back rings (+ far BH) -> opaque planet surface -> front rings/atmosphere -> near BH
  if (hasBH && bhDist > tMin) {
    backCol = backCol * (1.0 - bhResult.a) + bhResult.rgb;
    backA = clamp(backA + bhResult.a * (1.0 - backA), 0.0, 1.0);
  }
  var outCol = backCol * (1.0 - surfAlpha) + surfCol * surfAlpha;
  var outA = clamp(backA * (1.0 - surfAlpha) + surfAlpha, 0.0, 1.0);

  outCol = outCol * (1.0 - frontA) + frontCol;
  outA = clamp(outA + frontA * (1.0 - outA), 0.0, 1.0);

  if (hasBH && bhDist <= tMin) {
    outCol = outCol * (1.0 - bhResult.a) + bhResult.rgb;
    outA = clamp(outA * (1.0 - bhResult.a) + bhResult.a, 0.0, 1.0);
  }

  return vec4f(outCol * u.camUp.w, outA * u.camUp.w);
}
`;

// ---------------------------------------------------------------- Pass 4: Karis Bloom + AgX Tone Mapping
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
  col *= smoothstep(0.95, 2.35, lum);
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
  let x2 = x * x; let x4 = x2 * x2;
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
  return clamp(mOut * v, vec3f(0.0), vec3f(1.0));
}

@fragment fn fsPost(in: VSOut) -> @location(0) vec4f {
  let hdr = max(textureSampleLevel(tSrc, sLin, in.uv, 0.0).rgb, vec3f(0.0));
  let bloom = textureSampleLevel(tAux, sLin, in.uv, 0.0).rgb;
  var col = (hdr + bloom * u.params.y) * u.params.x;
  let dC = in.uv - 0.5;
  col *= 1.0 - dot(dC, dC) * 0.28;
  col = agxTone(col);

  let n1 = h12(in.pos.xy + fract(u.camGal.w) * 137.0) - 0.5;
  let n2 = h12(in.pos.xy + 31.7 + fract(u.camGal.w) * 97.0) - 0.5;
  col += (n1 + n2) * (1.0 / 255.0);
  return vec4f(clamp(col, vec3f(0.0), vec3f(1.0)), 1.0);
}
`;

// ---------------------------------------------------------------- Option 9: Eden Horizon (Planetary Surface)
// Rolling sunlit green prairie + volumetric cumulus horizon clouds + colossal crescent planet
const W_EDEN = W_COMMON + /*wgsl*/`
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

fn hash2E(p: vec2f) -> f32 {
  return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453123);
}
fn vn2E(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash2E(i), hash2E(i + vec2f(1.0, 0.0)), u.x),
    mix(hash2E(i + vec2f(0.0, 1.0)), hash2E(i + vec2f(1.0, 1.0)), u.x),
    u.y
  );
}
fn edenH(p: vec2f) -> f32 {
  var q = p * 0.0048;
  var a = 0.5; var s = 0.0; var norm = 0.0;
  for (var i = 0; i < 4; i++) {
    s += a * vn2E(q);
    norm += a;
    q = mat2x2f(1.62, 1.18, -1.18, 1.62) * q + vec2f(11.3, 27.1);
    a *= 0.5;
  }
  let mac = (s / norm) * 44.0;
  let hills = (vn2E(p * 0.022 + vec2f(3.1, -1.7)) - 0.5) * 9.0;
  let valley = smoothstep(60.0, 420.0, abs(p.x)) * 16.0;
  return mac + hills + valley - 18.0;
}
fn edenHDetail(p: vec2f) -> f32 {
  return edenH(p) + (vn2E(p * 0.16) - 0.5) * 0.35;
}

fn edenNormal(p: vec2f, dist: f32) -> vec3f {
  let e = clamp(0.18 + dist * 0.0035, 0.18, 2.8);
  let hL = edenHDetail(p - vec2f(e, 0.0));
  let hR = edenHDetail(p + vec2f(e, 0.0));
  let hD = edenHDetail(p - vec2f(0.0, e));
  let hU = edenHDetail(p + vec2f(0.0, e));
  return normalize(vec3f(hL - hR, 2.0 * e, hD - hU));
}

fn cloudDensity(p: vec3f, time: f32) -> f32 {
  // Billowing cumulus towers grounded flush on the distant horizon (y = -8..450)
  let baseAlt = smoothstep(-8.0, 32.0, p.y) * (1.0 - smoothstep(160.0, 450.0, p.y));
  if (baseAlt < 0.01) { return 0.0; }
  let q = vec3f(p.x * 0.0042 + time * 0.0015, p.y * 0.0062, p.z * 0.0042);
  let n1 = fbm3(q, 4);
  let billow = 1.0 - abs(vn3(q * 2.8 + vec3f(2.1, -0.8, 5.4)) - 0.5) * 1.9;
  let n2 = fbm3(q * 5.6 + vec3f(4.2, -1.3, 8.9), 3);
  let d = (n1 * 0.62 + billow * 0.28 + n2 * 0.24) * baseAlt - 0.36;
  return clamp(d * 3.8, 0.0, 1.0);
}

@fragment fn fs(in: VSOut) -> @location(0) vec4f {
  let rd = normalize(
    u.camFwd.xyz +
    u.camRight.xyz * (in.ndc.x * u.camFwd.w * u.camRight.w) +
    u.camUp.xyz * (in.ndc.y * u.camFwd.w)
  );
  let ro = u.camGal.xyz;
  let time = u.camGal.w;
  let sunDir = normalize(vec3f(-0.76, 0.25, -0.60));

  // 1. Deep sapphire-teal twilight sky + colossal crescent planet
  let mu = max(dot(rd, sunDir), 0.0);
  let zenith = vec3f(0.008, 0.026, 0.062);
  let midSky = vec3f(0.022, 0.095, 0.19);
  let horizCol = vec3f(0.14, 0.35, 0.45) + vec3f(0.42, 0.22, 0.09) * pow(mu, 3.0);
  var sky = mix(midSky, zenith, smoothstep(0.04, 0.56, max(rd.y, 0.0)));
  sky = mix(horizCol, sky, smoothstep(0.0, 0.24, max(rd.y, 0.0)));

  // Crisp upper-sky stars
  let sp = rd * 185.0;
  let sid = floor(sp);
  let sf = fract(sp) - 0.5;
  let srnd = h31(sid);
  if (srnd > 0.991 && rd.y > 0.04) {
    let dSt = length(sf);
    let bSt = smoothstep(0.16, 0.01, dSt) * pow((srnd - 0.991) / 0.009, 2.4);
    sky += vec3f(0.84, 0.92, 1.0) * bSt * 1.5 * smoothstep(0.04, 0.32, rd.y);
  }

  // Colossal Crescent Planet rising behind the horizon clouds
  let pDir = normalize(vec3f(0.21, 0.26, -0.94));
  let pCenter = pDir * 4400.0;
  let pR = 2020.0;
  let ocP = -pCenter;
  let bP = dot(ocP, rd);
  let discP = bP * bP - (dot(ocP, ocP) - pR * pR);

  let angP = length(rd - pDir * max(dot(rd, pDir), 0.0));
  let limbDist = max(angP - (pR / 4400.0), 0.0);
  let haloP = exp(-limbDist * 30.0) * pow(max(dot(pDir, sunDir) * 0.5 + 0.5, 0.2), 1.4);
  sky += vec3f(0.24, 0.62, 0.90) * haloP * 0.48;

  if (discP > 0.0 && bP < 0.0) {
    let tP = -bP - sqrt(discP);
    if (tP > 0.0) {
      let pn = normalize(rd * tP - pCenter);
      let ndl = dot(pn, sunDir);
      let fres = pow(1.0 - max(dot(pn, -rd), 0.0), 2.8);

      // Sweeping atmospheric swirls + oceans
      let sw = vec3f(fbm3(pn * 3.4, 3), fbm3(pn * 3.4 + 5.1, 3), fbm3(pn * 3.4 + 9.7, 3)) - 0.5;
      let clouds = smoothstep(0.42, 0.76, fbm3(pn * 5.8 + sw * 1.8 + vec3f(time * 0.002, 0.0, 0.0), 4));
      let land = smoothstep(0.48, 0.62, fbm3(pn * 3.6, 3));
      let surf = mix(vec3f(0.015, 0.09, 0.22), vec3f(0.11, 0.20, 0.18), land);
      let dayCol = mix(surf, vec3f(0.96, 0.98, 1.0), clouds * 0.88);

      let lit = smoothstep(-0.08, 0.46, ndl);
      let limbRim = pow(fres, 1.25) * smoothstep(-0.22, 0.20, ndl);
      var pCol = dayCol * (vec3f(0.008, 0.025, 0.055) + vec3f(2.4, 2.3, 2.05) * lit);
      pCol += vec3f(0.42, 0.88, 1.48) * limbRim * 2.1;
      pCol += vec3f(2.3, 2.6, 3.1) * pow(fres, 4.5) * smoothstep(-0.04, 0.24, ndl) * 1.8;

      // Sharp pinpoint golden city-light webs & cyan star sparkles on shadowed face (zero blocky noise!)
      let nightMask = smoothstep(0.06, -0.26, ndl);
      let cityWeb = pow(fbm3(pn * 12.0 + sw * 1.3, 4), 2.2);
      let pinGold = pow(1.0 - smoothstep(0.0, 0.22, worley3(pn * 95.0)), 3.2);
      let pinCyan = pow(1.0 - smoothstep(0.0, 0.16, worley3(pn * 145.0 + 9.2)), 4.5);
      pCol += vec3f(2.1, 1.45, 0.65) * pinGold * smoothstep(0.16, 0.42, cityWeb) * nightMask * 2.4;
      pCol += vec3f(0.65, 1.05, 1.55) * pinCyan * smoothstep(0.12, 0.36, cityWeb) * nightMask * 2.2;

      sky = mix(sky, pCol, smoothstep(-0.02, 0.05, rd.y));
    }
  }

  // 2. Raymarch rolling green prairie terrain (0.2 .. 2050 m)
  var tHit = -1.0;
  var t = 0.25;
  for (var i = 0; i < 104; i++) {
    let p = ro + rd * t;
    let h = edenH(p.xz);
    let diff = p.y - h;
    if (diff < 0.08) {
      var tA = max(0.1, t - max(0.35, diff + t * 0.014));
      var tB = t;
      for (var k = 0; k < 4; k++) {
        let tm = 0.5 * (tA + tB);
        let pm = ro + rd * tm;
        if (pm.y < edenH(pm.xz)) { tB = tm; } else { tA = tm; }
      }
      tHit = 0.5 * (tA + tB);
      break;
    }
    if (t > 2050.0) { break; }
    t += max(0.28, diff * 0.42 + t * 0.015);
  }

  // 3. Raymarch sunlit cumulus clouds along the horizon (1250 .. 2450 m, behind terrain if closer)
  var cloudCol = vec3f(0.0);
  var cloudTrans = 1.0;
  if (rd.y > -0.02 && (tHit < 0.0 || tHit > 1250.0)) {
    let cStart = 1250.0;
    let cEnd = select(2450.0, min(tHit, 2450.0), tHit > 0.0);
    let steps = 32;
    let cdt = (cEnd - cStart) / f32(steps);
    if (cdt > 1.0) {
      let jit = h12(in.pos.xy + fract(time) * 11.3);
      for (var i = 0; i < 32; i++) {
        if (cloudTrans < 0.02) { break; }
        let ct = cStart + (f32(i) + jit) * cdt;
        let cp = ro + rd * ct;
        let dens = cloudDensity(cp, time);
        if (dens > 0.01) {
          var sh = 0.0;
          for (var s = 1; s <= 4; s++) {
            sh += cloudDensity(cp + sunDir * (f32(s) * 34.0), time);
          }
          let sunLit = pow(exp(-sh * 1.45), 1.2) * (1.0 - 0.35 * exp(-dens * 3.5));
          let hg = 0.65 + 0.55 * pow(mu, 4.0);
          let cLit = vec3f(2.35, 1.52, 0.92) * sunLit * hg + vec3f(0.07, 0.12, 0.21);
          cloudCol += cloudTrans * cLit * dens * cdt * 0.028;
          cloudTrans *= exp(-dens * cdt * 0.024);
        }
      }
    }
  }

  var finalCol = cloudCol + cloudTrans * sky;

  if (tHit > 0.0) {
    let wPos = ro + rd * tHit;
    let n = edenNormal(wPos.xz, tHit);
    let ndl = max(dot(n, sunDir), 0.0);

    var vis = 1.0;
    var st = 2.0;
    for (var s = 0; s < 12; s++) {
      let sp2 = wPos + sunDir * st;
      let sh = edenH(sp2.xz) - sp2.y;
      if (sh > 0.0) { vis = 0.06; break; }
      vis = min(vis, clamp(-sh * 0.35 + 0.14, 0.06, 1.0));
      st *= 1.44;
    }

    let forest = smoothstep(0.55, 0.72, vn2E(wPos.xz * 0.0085 + 7.2));
    let blade = vn2E(wPos.xz * 3.8) * 0.65 + vn2E(wPos.xz * 15.0) * 0.35;
    let grassCol = mix(vec3f(0.11, 0.15, 0.045), vec3f(0.25, 0.28, 0.095), blade);
    let albedo = mix(grassCol, vec3f(0.025, 0.055, 0.022), forest * 0.86);

    let sunCol = vec3f(2.25, 1.58, 0.96);
    let ambCol = vec3f(0.10, 0.17, 0.23);
    let tCol = albedo * (ambCol * (0.4 + 0.6 * n.y) + sunCol * ndl * vis);

    // Smooth aerial haze blending distant valley seamlessly into cloud base
    let fog = 1.0 - exp(-tHit * 0.00145);
    let fogCol = mix(vec3f(0.14, 0.29, 0.36) + vec3f(0.18, 0.12, 0.06) * pow(mu, 2.0), finalCol, smoothstep(1400.0, 2050.0, tHit));
    finalCol = mix(tCol, fogCol, clamp(fog * 0.96, 0.0, 1.0));
  }

  return vec4f(finalCol, 1.0);
}
`;

