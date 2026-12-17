// ============================================================================
// GLSL 300 es Shaders: Earth & Rayleigh Limb, Starfield, Aurora, Hero Debris,
// Instanced Micro-Shards, Volumetric Tether & Plasma Wakes, DoF, Bloom, ACES
// ============================================================================
const QUAD_VS = /*glsl*/`#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID & 1) * 4 - 1, (gl_VertexID & 2) * 2 - 1);
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

// ---- 3D Perlin-Worley Noise Texture Baker ----------------------------------
const NOISE3D_FS = /*glsl*/`#version 300 es
precision highp float;
uniform float uLayer;
uniform float uSize;
in vec2 vUv;
out vec4 outColor;

vec3 hash33(vec3 p) {
  p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
  return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
}
float gradNoise(vec3 x, float freq) {
  vec3 p = floor(x), w = fract(x);
  vec3 u = w * w * w * (w * (w * 6.0 - 15.0) + 10.0);
  vec3 ga = hash33(mod(p + vec3(0,0,0), freq)), gb = hash33(mod(p + vec3(1,0,0), freq));
  vec3 gc = hash33(mod(p + vec3(0,1,0), freq)), gd = hash33(mod(p + vec3(1,1,0), freq));
  vec3 ge = hash33(mod(p + vec3(0,0,1), freq)), gf = hash33(mod(p + vec3(1,0,1), freq));
  vec3 gg = hash33(mod(p + vec3(0,1,1), freq)), gh = hash33(mod(p + vec3(1,1,1), freq));
  float va = dot(ga, w - vec3(0,0,0)), vb = dot(gb, w - vec3(1,0,0));
  float vc = dot(gc, w - vec3(0,1,0)), vd = dot(gd, w - vec3(1,1,0));
  float ve = dot(ge, w - vec3(0,0,1)), vf = dot(gf, w - vec3(1,0,1));
  float vg = dot(gg, w - vec3(0,1,1)), vh = dot(gh, w - vec3(1,1,1));
  return va + u.x*(vb-va) + u.y*(vc-va) + u.z*(ve-va)
       + u.x*u.y*(va-vb-vc+vd) + u.y*u.z*(va-vc-ve+vg)
       + u.z*u.x*(va-vb-ve+vf) + u.x*u.y*u.z*(-va+vb+vc-vd+ve-vf-vg+vh);
}
float worley(vec3 uv, float freq) {
  vec3 id = floor(uv), p = fract(uv);
  float minD = 1e4;
  for (float x = -1.0; x <= 1.0; x += 1.0)
  for (float y = -1.0; y <= 1.0; y += 1.0)
  for (float z = -1.0; z <= 1.0; z += 1.0) {
    vec3 off = vec3(x, y, z);
    vec3 h = hash33(mod(id + off, vec3(freq))) * 0.5 + 0.5 + off;
    vec3 d = p - h;
    minD = min(minD, dot(d, d));
  }
  return 1.0 - minD;
}
float perlinFbm(vec3 p, float freq) {
  float G = exp2(-0.85), amp = 1.0, s = 0.0;
  for (int i = 0; i < 5; i++) { s += amp * gradNoise(p * freq, freq); freq *= 2.0; amp *= G; }
  return s;
}
float worleyFbm(vec3 p, float freq) {
  return worley(p * freq, freq) * 0.625 + worley(p * freq * 2.0, freq * 2.0) * 0.25 + worley(p * freq * 4.0, freq * 4.0) * 0.125;
}
void main() {
  vec3 p = vec3(vUv, (uLayer + 0.5) / uSize);
  float pf = abs(mix(1.0, perlinFbm(p, 4.0), 0.5) * 2.0 - 1.0);
  float w1 = worleyFbm(p, 4.0);
  float w2 = worleyFbm(p, 8.0);
  outColor = vec4(clamp(pf * (1.0 - w1) + w1, 0.0, 1.0), clamp(w1, 0.0, 1.0), clamp(w2, 0.0, 1.0), 1.0);
}
`;

// ---- Deep Space + Ray-Traced Earth + Rayleigh Atmospheric Limb + Aurora ----
const SPACE_EARTH_FS = /*glsl*/`#version 300 es
precision highp float;
precision highp sampler3D;

uniform mat4 uVP;
uniform mat4 uInvVP;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uEarthCenter;
uniform float uEarthRadius;
uniform float uTime;
uniform sampler3D uNoise;

in vec2 vUv;
layout(location = 0) out vec4 outColor;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float vnoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i), hash31(i + vec3(1,0,0)), f.x), mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x), mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
    f.z
  );
}
float fbm3(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * vnoise3(p); p = p * 2.04 + vec3(7.1, 13.3, 3.7); a *= 0.5; }
  return s;
}

vec3 starfield(vec3 rd) {
  vec3 col = vec3(0.004, 0.007, 0.018);
  // Subtle Milky Way dust band
  float band = exp(-pow((rd.y * 0.72 - rd.x * 0.55 + 0.12) * 3.6, 2.0));
  float dust = fbm3(rd * 3.5 + vec3(1.2, 0.4, 2.1));
  float rift = smoothstep(0.38, 0.72, fbm3(rd * 7.5 + 4.0));
  col += vec3(0.032, 0.044, 0.088) * band * dust * (1.0 - rift * 0.55);

  // Multi-scale crisp anti-aliased stars
  for (int layer = 0; layer < 3; layer++) {
    float scale = layer == 0 ? 115.0 : (layer == 1 ? 210.0 : 360.0);
    vec3 p = rd * scale;
    vec3 id = floor(p);
    vec3 f = fract(p) - 0.5;
    float r1 = hash31(id);
    if (r1 > 0.965) {
      vec3 jitter = (vec3(hash31(id + 1.3), hash31(id + 7.1), hash31(id + 19.7)) - 0.5) * 0.65;
      float d = length(f - jitter);
      float sz = mix(0.04, 0.12, pow((r1 - 0.965) / 0.035, 2.0));
      float bright = smoothstep(sz, 0.0, d) * (layer == 0 ? 2.6 : (layer == 1 ? 1.5 : 0.85));
      float temp = hash31(id + 31.4);
      vec3 starCol = mix(vec3(1.0, 0.82, 0.64), vec3(0.72, 0.86, 1.05), temp);
      float twinkle = 0.85 + 0.15 * sin(uTime * (1.5 + temp * 2.5) + r1 * 80.0);
      col += starCol * bright * twinkle;
    }
  }
  return col;
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec4 farW = uInvVP * vec4(ndc, 1.0, 1.0);
  vec3 rd = normalize(farW.xyz / farW.w - uCamPos);
  vec3 ro = uCamPos;

  // Sun disc + corona flare in deep space
  float mu = dot(rd, uSunDir);
  vec3 spaceCol = starfield(rd);
  float sunDisc = smoothstep(0.99945, 0.99982, mu);
  spaceCol += vec3(4.2, 3.3, 2.2) * sunDisc;
  spaceCol += vec3(1.1, 0.72, 0.38) * pow(max(mu, 0.0), 48.0) * 0.85;
  spaceCol += vec3(0.35, 0.45, 0.75) * pow(max(mu, 0.0), 6.0) * 0.18;

  // Ray-sphere intersection against Planet Earth
  vec3 oc = ro - uEarthCenter;
  float b = dot(oc, rd);
  float c = dot(oc, oc) - uEarthRadius * uEarthRadius;
  float disc = b * b - c;

  // Closest approach to Earth center for atmospheric limb glow
  float tClosest = max(-b, 0.0);
  vec3 pClosest = ro + rd * tClosest;
  float limbAlt = length(pClosest - uEarthCenter) - uEarthRadius;

  if (disc >= 0.0) {
    float tHit = -b - sqrt(disc);
    if (tHit > 0.0) {
      vec3 wp = ro + rd * tHit;
      vec3 N = normalize(wp - uEarthCenter);
      vec3 V = -rd;

      // Rotate Earth serenely beneath orbit
      float rot = uTime * 0.0045;
      float cr = cos(rot), sr = sin(rot);
      vec3 sp = vec3(N.x * cr - N.z * sr, N.y, N.x * sr + N.z * cr);

      // Domain-warped fractal continents for natural coastlines, bays & islands
      vec3 warp = vec3(
        fbm3(sp * 2.4 + vec3(1.1, 2.7, 0.3)),
        fbm3(sp * 2.4 + vec3(5.2, 1.3, 4.1)),
        fbm3(sp * 2.4 + vec3(2.9, 6.4, 1.8))
      ) - 0.5;
      vec3 wpDom = sp + warp * 0.34;
      float cont = fbm3(wpDom * 2.5 + vec3(0.4, -0.7, 1.1));
      float ridge = 1.0 - abs(fbm3(wpDom * 7.2 + 2.3) * 2.0 - 1.0);
      float fine = vnoise3(wpDom * 26.0);
      float elev = cont + (fine - 0.5) * 0.065;
      float landMask = smoothstep(0.492, 0.514, elev);
      float coastShelf = smoothstep(0.435, 0.494, elev) * (1.0 - landMask);
      float polar = smoothstep(0.73, 0.87, abs(sp.y) + (cont - 0.5) * 0.14);

      // Natural ocean depth + turquoise coastal shelves
      vec3 oceanDeep = vec3(0.004, 0.036, 0.145);
      vec3 oceanMid = vec3(0.012, 0.095, 0.275);
      vec3 oceanCol = mix(oceanDeep, oceanMid, smoothstep(0.30, 0.49, elev));
      oceanCol = mix(oceanCol, vec3(0.022, 0.235, 0.39), coastShelf * 0.72);

      // Natural terrestrial biomes: rainforest, steppe, golden deserts, snow peaks
      float lat = abs(sp.y);
      float humid = fbm3(wpDom * 3.8 + vec3(9.1, 3.2, 1.7));
      float desertBand = smoothstep(0.10, 0.28, lat) * (1.0 - smoothstep(0.32, 0.54, lat)) * smoothstep(0.48, 0.68, 1.0 - humid);
      vec3 forestCol = mix(vec3(0.022, 0.088, 0.026), vec3(0.075, 0.135, 0.042), smoothstep(0.3, 0.7, lat));
      vec3 desertCol = mix(vec3(0.28, 0.19, 0.10), vec3(0.38, 0.27, 0.15), fine);
      vec3 landCol = mix(forestCol, desertCol, desertBand) * (0.76 + 0.42 * fine);
      float mtn = smoothstep(0.60, 0.78, cont + ridge * 0.22);
      landCol = mix(landCol, vec3(0.32, 0.30, 0.28), mtn * 0.65);
      float snow = smoothstep(0.74, 0.84, cont + ridge * 0.24 + lat * 0.14);
      landCol = mix(landCol, vec3(0.84, 0.88, 0.92), snow * 0.85);

      vec3 surfAlb = mix(oceanCol, landCol, landMask);
      surfAlb = mix(surfAlb, vec3(0.86, 0.91, 0.96), polar);

      // Subtle terrain relief normal perturbation over mountains/continents
      vec3 Ns = N;
      if (landMask > 0.05) {
        float h0 = elev + ridge * 0.15;
        float hx = fbm3((wpDom + vec3(0.008, 0.0, 0.0)) * 2.5 + vec3(0.4, -0.7, 1.1)) - h0;
        float hz = fbm3((wpDom + vec3(0.0, 0.0, 0.008)) * 2.5 + vec3(0.4, -0.7, 1.1)) - h0;
        Ns = normalize(N - vec3(hx, 0.0, hz) * landMask * 14.0);
      }

      // Live swirling weather fronts & trade-wind cloud systems (domain-warped 3D Perlin-Worley)
      vec3 windWarp = vec3(
        fbm3(sp * 3.1 + vec3(uTime * 0.003, 1.4, 2.2)),
        fbm3(sp * 3.1 + vec3(4.1, -uTime * 0.002, 0.8)),
        fbm3(sp * 3.1 + vec3(0.7, 3.3, uTime * 0.003))
      ) - 0.5;
      vec3 cp = sp * 2.7 + windWarp * 0.42 + vec3(uTime * 0.0038, 0.0, uTime * 0.0012);
      vec4 cn = texture(uNoise, cp);
      vec4 cn2 = texture(uNoise, cp * 2.8 + 0.37);
      float band = 0.88 + 0.16 * sin(sp.y * 9.5 + windWarp.x * 3.2);
      float rawCloud = (cn.r * 0.60 + cn2.g * 0.28 + cn2.b * 0.12) * band;
      float cloudDens = smoothstep(0.67, 0.86, rawCloud);

      // Cast cloud shadows onto Earth surface along sun direction
      vec4 cnSh = texture(uNoise, cp + uSunDir * 0.018);
      float cloudSh = smoothstep(0.68, 0.86, (cnSh.r * 0.70 + cn.g * 0.30) * band);

      float ndl = dot(N, uSunDir);
      float ndlSurf = dot(Ns, uSunDir);
      float term = smoothstep(-0.14, 0.10, ndl);
      float sunDiff = max(ndlSurf, 0.0);
      float sunsetBand = exp(-pow((ndl - 0.025) / 0.095, 2.0));
      vec3 sunTint = mix(vec3(1.0, 0.985, 0.965), vec3(1.25, 0.54, 0.20), sunsetBand * 0.86);
      vec3 sunLight = sunTint * 3.35 * sunDiff * (1.0 - cloudSh * 0.68);

      // Wave-rippled sunrise ocean sunglint
      float wave = vnoise3(sp * 85.0 + uTime * 0.08) * 0.08;
      vec3 Nw = normalize(N + vec3(wave, 0.0, -wave) * (1.0 - landMask));
      vec3 H = normalize(uSunDir + V);
      float specPow = mix(54.0, 14.0, landMask);
      float spec = pow(max(dot(Nw, H), 0.0), specPow) * (1.0 - landMask) * (1.0 - polar) * (1.0 - cloudDens * 0.9);

      vec3 col = surfAlb * (sunLight + vec3(0.012, 0.036, 0.092) * term);
      col += vec3(1.45, 1.18, 0.82) * spec * 0.72 * term;

      // Night-side clustered golden city lights
      float nightMask = 1.0 - smoothstep(-0.13, 0.02, ndl);
      float cities = pow(max(vnoise3(sp * 36.0) * vnoise3(sp * 13.0 + 2.0), 0.0), 4.8);
      col += vec3(1.5, 0.90, 0.38) * cities * landMask * (1.0 - polar) * nightMask * (1.0 - cloudDens * 0.75) * 3.0;

      // Sunlit cloud tops + subtle cloud bottom blue-grey self-shadow
      float cloudLit = max(ndl, 0.0);
      vec3 cloudBase = mix(vec3(0.66, 0.74, 0.88), vec3(1.14, 1.13, 1.12), smoothstep(0.67, 0.86, rawCloud));
      vec3 cloudCol = mix(vec3(0.016, 0.030, 0.068), cloudBase * sunTint * (0.28 + 1.18 * cloudLit), term);
      col = mix(col, cloudCol, cloudDens * 0.94);

      // Thin crisp Rayleigh sky-blue atmospheric limb over horizon
      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 6.2);
      float sunTerm = pow(max(dot(N, uSunDir) * 0.5 + 0.5, 0.0), 1.3);
      vec3 limbBlue = mix(vec3(0.12, 0.50, 1.48), vec3(1.38, 0.62, 0.24), sunsetBand * pow(max(dot(rd, uSunDir), 0.0), 2.5) * 0.62);
      col += limbBlue * fresnel * (0.42 + 1.9 * sunTerm);

      // Write exact depth so foreground orbital debris properly occludes/occludes behind Earth
      vec4 clip = uVP * vec4(wp, 1.0);
      gl_FragDepth = (clip.z / clip.w) * 0.5 + 0.5;
      outColor = vec4(col, 1.0);
      return;
    }
  }

  // Misses Earth surface: render deep space + glowing Rayleigh/Mie limb + Aurora
  gl_FragDepth = 0.99999;
  vec3 col = spaceCol;
  if (limbAlt < 16.0) {
    vec3 Nl = normalize(pClosest - uEarthCenter);
    float sunSide = smoothstep(-0.22, 0.45, dot(Nl, uSunDir));
    float h = clamp(limbAlt / 12.5, 0.0, 1.0);
    float rayleigh = exp(-h * 5.2) * (1.0 - smoothstep(0.68, 1.0, h));
    vec3 limbCol = mix(vec3(0.12, 0.50, 1.48), vec3(1.45, 0.64, 0.26), pow(max(mu, 0.0), 4.0) * 0.65);
    col += limbCol * rayleigh * (0.22 + 1.75 * sunSide);

    // Subtle emerald upper-atmosphere night airglow band + polar aurora
    float airglow = exp(-pow((limbAlt - 3.2) / 1.1, 2.0)) * (1.0 - sunSide * 0.7);
    col += vec3(0.08, 0.42, 0.22) * airglow * 0.28;
    float aurBand = exp(-pow((limbAlt - 2.6) / 1.8, 2.0)) * smoothstep(-0.15, 0.45, -Nl.x);
    float curtain = smoothstep(0.42, 0.82, vnoise3(Nl * 9.0 + vec3(uTime * 0.05, -uTime * 0.03, 0.0)));
    vec3 aurCol = mix(vec3(0.12, 0.95, 0.52), vec3(0.55, 0.25, 0.95), h);
    col += aurCol * aurBand * curtain * 0.44;
  }
  outColor = vec4(col, 1.0);
}
`;

// ---- Instanced Sun-Glinting Micro-Debris Swarms ----------------------------
const MICRO_VS = /*glsl*/`#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in vec4 aOrbit; // angle0, radius, yOffset, speed
layout(location=3) in vec4 aMisc;  // size, tumbleSpeed, seed, phase

uniform mat4 uVP;
uniform vec3 uCamPos;
uniform vec3 uEarthCenter;
uniform float uTime;
uniform vec3 uSweepPos; // world target of laser/ion sweep
uniform float uSweepStr;

out vec3 vW;
out vec3 vN;
out float vSeed;
out float vSweepGlow;

void main() {
  float ang = aOrbit.x + uTime * aOrbit.w;
  float r = aOrbit.y;
  float x = sin(ang) * r;
  float z = -cos(ang) * r * 0.42 - 18.0;
  float y = aOrbit.z + cos(ang * 1.4 + aMisc.w) * 1.6;
  vec3 center = vec3(x, y, z);

  // Subtle interactive sweep scatter & glow
  float dSweep = length(center - uSweepPos);
  float sweep = smoothstep(3.8, 0.2, dSweep) * uSweepStr;
  center.y -= sweep * 1.6;
  vSweepGlow = sweep;

  float t = uTime * aMisc.y + aMisc.w;
  float ct = cos(t), st = sin(t);
  mat3 rot = mat3(
    ct, st * 0.6, -st * 0.8,
    -st, ct * 0.8, st * 0.4,
    st * 0.5, -st * 0.4, ct
  );
  vec3 lp = rot * (aPos * aMisc.x * (1.0 - sweep * 0.45));
  vec3 wp = center + lp;
  vW = wp;
  vN = normalize(rot * aNor);
  vSeed = aMisc.z;
  gl_Position = uVP * vec4(wp, 1.0);
}
`;

const MICRO_FS = /*glsl*/`#version 300 es
precision highp float;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
in vec3 vW;
in vec3 vN;
in float vSeed;
in float vSweepGlow;
layout(location = 0) out vec4 outColor;

void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(uCamPos - vW);
  float ndl = max(dot(N, uSunDir), 0.0);
  vec3 H = normalize(uSunDir + V);
  float glint = pow(max(dot(N, H), 0.0), 84.0);
  vec3 metal = mix(vec3(0.72, 0.80, 0.92), vec3(1.0, 0.80, 0.42), step(0.68, vSeed));
  // Subtle sunlit glints without dark/repeated dot clutter over Earth
  vec3 col = metal * (0.22 + ndl * 0.65) + vec3(2.8, 2.4, 1.9) * glint * 2.4;
  col += vec3(0.45, 1.35, 1.85) * vSweepGlow * 2.2;
  outColor = vec4(col, 1.0);
}
`;

// ---- Hero Spacecraft & Debris Shader (PBR + Gold Foil + Solar + Beacons + Repair Scan)
const DEBRIS_VS = /*glsl*/`#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in vec3 aCol;
layout(location=3) in float aMat; // 0=alu, 1=gold foil, 2=solar, 3=dark, 4=gold sail, 5=cyan beacon/ion, 6=amber beacon/optics

uniform mat4 uVP;
uniform mat4 uModel;

out vec3 vW;
out vec3 vN;
out vec3 vLocal;
out vec3 vCol;
out float vMat;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vW = wp.xyz;
  vN = normalize(mat3(uModel) * aNor);
  vLocal = aPos;
  vCol = aCol;
  vMat = aMat;
  gl_Position = uVP * wp;
}
`;

const DEBRIS_FS = /*glsl*/`#version 300 es
precision highp float;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform float uHeat;
uniform vec3 uVelDir;
uniform float uHighlight;
uniform float uRepair;     // 0..1 active nanite repair sweep
uniform float uAlive;      // 0..1 restored operational state
uniform float uSeed;
uniform float uTime;

in vec3 vW;
in vec3 vN;
in vec3 vLocal;
in vec3 vCol;
in float vMat;
layout(location = 0) out vec4 outColor;

void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(uCamPos - vW);
  if (dot(N, V) < 0.0 && vMat > 3.5 && vMat < 4.5) N = -N;

  // Crinkled Kapton gold foil normal perturbation
  if ((vMat > 0.5 && vMat < 1.5) || (vMat > 3.5 && vMat < 4.5)) {
    float c1 = sin(vLocal.x * 38.0 + vLocal.y * 29.0) * cos(vLocal.z * 34.0);
    float c2 = sin(vLocal.y * 55.0 - vLocal.z * 42.0);
    N = normalize(N + vec3(c1, c2, c1 - c2) * 0.14);
  }

  vec3 alb = vCol;
  float rough = 0.24;
  float metal = 0.80;
  if (vMat > 1.5 && vMat < 2.5) {
    // Detailed photovoltaic grid + busbars + subtle alive power shimmer
    vec2 g = abs(fract(vLocal.xz * 8.0 + 0.5) - 0.5);
    float line = smoothstep(0.045, 0.085, min(g.x, g.y));
    float sub = smoothstep(0.02, 0.04, abs(fract(vLocal.x * 24.0) - 0.5));
    alb = mix(vec3(0.62, 0.70, 0.82), alb, line * (0.75 + 0.25 * sub));
    rough = 0.14; metal = 0.38;
  } else if (vMat > 2.5 && vMat < 3.5) {
    rough = 0.62; metal = 0.25;
  }

  float ndl = max(dot(N, uSunDir), 0.0);
  vec3 H = normalize(uSunDir + V);
  float ndh = max(dot(N, H), 0.0);
  float spec = pow(ndh, mix(96.0, 18.0, rough)) * mix(0.65, 2.4, metal);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.2);

  // Earthshine blue bounce from planet below
  vec3 earthBounce = vec3(0.16, 0.35, 0.72) * clamp(-N.y * 0.5 + 0.5, 0.0, 1.0) * 0.78;
  vec3 col = alb * (ndl * 2.45 + 0.06) + mix(vec3(1.0), alb, metal) * spec * 1.4 + alb * earthBounce;

  // Emissive operational beacons, lit portholes, telescope optics & ion ring
  if (vMat > 4.5 && vMat < 5.5) {
    float blink = 0.55 + 0.45 * sin(uTime * 4.2 + uSeed * 9.0);
    float pulse = mix(0.25, 1.0, max(uAlive, uRepair));
    col += vec3(0.32, 1.45, 2.4) * (0.6 + 1.8 * blink) * pulse;
  } else if (vMat > 5.5) {
    float blink = 0.6 + 0.4 * cos(uTime * 3.1 + uSeed * 6.0);
    float pulse = mix(0.3, 1.0, max(uAlive, uRepair));
    col += vec3(2.4, 1.35, 0.38) * (0.7 + 1.5 * blink) * pulse;
  }

  // Hover / grab highlight rim
  col += vec3(0.35, 0.85, 1.25) * fres * uHighlight * 1.15;

  // Nanite holographic repair scan sweep (moves along spacecraft during long-press)
  if (uRepair > 0.01 && uRepair < 0.995) {
    float scanCoord = vLocal.y + vLocal.x * 0.45;
    float wavePos = mix(-1.2, 1.2, fract(uRepair * 2.2));
    float band = exp(-pow((scanCoord - wavePos) * 4.5, 2.0));
    vec3 scanCol = mix(vec3(0.28, 1.65, 2.4), vec3(2.2, 1.7, 0.55), uRepair);
    col += scanCol * (band * 1.9 + fres * 0.85) * sin(min(1.0, uRepair * 4.0) * 1.57);
  }

  // Re-entry blackbody thermal plasma heating on leading face
  if (uHeat > 0.01) {
    float lead = clamp(dot(N, uVelDir) * 0.55 + 0.45, 0.0, 1.0);
    float h = uHeat * (0.35 + 0.65 * lead);
    vec3 glow = mix(vec3(1.4, 0.28, 0.04), vec3(3.4, 1.65, 0.65), smoothstep(0.25, 0.9, h));
    glow = mix(glow, vec3(4.5, 4.0, 3.4), smoothstep(0.75, 1.0, h));
    col += glow * pow(h, 1.3) * 1.4;
  }

  outColor = vec4(col, (vMat > 3.5 && vMat < 4.5) ? 0.90 : 1.0);
}
`;

// ---- Half-Res Volumetric Tether & Re-entry Plasma Trail Raymarch -----------
// uFxData (128 x 4 RGBA32F):
//   Row 0 (Trail/Plume objects, up to 32): pos.xyz, radius
//   Row 1: velDir.xyz, heat (0..1)
//   Row 2: tetherA.xyz, active (0/1) in col 0; tetherB.xyz, tension in col 1
const FX_FS = /*glsl*/`#version 300 es
precision highp float;
precision highp sampler3D;

uniform sampler3D uNoise;
uniform sampler2D uDepth;
uniform sampler2D uFxData;
uniform mat4 uProjInv;
uniform mat4 uViewInv;
uniform vec3 uCamPos;
uniform float uNear;
uniform float uFar;
uniform int uCount;
uniform float uTime;

in vec2 vUv;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outDepth;

float sdCapsule(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

bool sphereHit(vec3 ro, vec3 rd, vec4 s, out float t0, out float t1) {
  vec3 oc = ro - s.xyz;
  float b = dot(oc, rd), c = dot(oc, oc) - s.w * s.w;
  float h = b * b - c;
  if (h < 0.0) return false;
  h = sqrt(h); t0 = -b - h; t1 = -b + h;
  return t1 > 0.0;
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec4 v = uProjInv * vec4(ndc, 1.0, 1.0);
  vec3 rd = normalize((uViewInv * vec4(v.xyz / v.w, 0.0)).xyz);
  vec3 ro = uCamPos;
  vec3 fwd = -normalize(uViewInv[2].xyz);
  float cosF = max(dot(rd, fwd), 0.01);

  float zb = texture(uDepth, vUv).r;
  float sceneT = 1e9;
  if (zb < 0.99998) {
    float zn = zb * 2.0 - 1.0;
    sceneT = (2.0 * uNear * uFar / (uFar + uNear - zn * (uFar - uNear))) / cosF;
  }

  vec3 col = vec3(0.0);
  float alpha = 0.0;
  float depthAcc = 0.0;

  // 1. Glowing Magnetic Tether Filament
  vec4 tA = texelFetch(uFxData, ivec2(0, 2), 0);
  vec4 tB = texelFetch(uFxData, ivec2(1, 2), 0);
  if (tA.w > 0.5) {
    vec3 mid = mix(tA.xyz, tB.xyz, 0.5) + vec3(0.0, -0.45 * (1.0 - tB.w), 0.0);
    vec3 pMin = min(min(tA.xyz, tB.xyz), mid) - 0.8;
    vec3 pMax = max(max(tA.xyz, tB.xyz), mid) + 0.8;
    vec3 c = (pMin + pMax) * 0.5;
    float br = length(pMax - pMin) * 0.5;
    float t0, t1;
    if (sphereHit(ro, rd, vec4(c, br), t0, t1)) {
      t0 = max(t0, 0.0); t1 = min(t1, sceneT);
      if (t1 > t0) {
        int steps = 22;
        float ds = (t1 - t0) / float(steps);
        float t = t0 + ds * 0.5;
        for (int i = 0; i < 22; i++) {
          vec3 p = ro + rd * t;
          float d1 = sdCapsule(p, tA.xyz, mid, 0.04);
          float d2 = sdCapsule(p, mid, tB.xyz, 0.04);
          float d = min(d1, d2);
          float glow = exp(-max(d, 0.0) * 14.0);
          float pulse = 0.75 + 0.25 * sin(length(p - tA.xyz) * 5.0 - uTime * 9.0);
          vec3 tc = mix(vec3(0.28, 0.92, 1.55), vec3(1.8, 1.1, 0.45), tB.w);
          float add = glow * ds * 1.45 * pulse;
          col += (1.0 - alpha) * tc * add;
          depthAcc += (1.0 - alpha) * t * clamp(add, 0.0, 1.0);
          alpha = clamp(alpha + add * 0.65, 0.0, 1.0);
          t += ds;
        }
      }
    }
  }

  // 2. Volumetric Ionized Re-entry Plasma Plumes & Active Ion Thruster Wakes
  for (int o = 0; o < 24; o++) {
    if (o >= uCount || alpha > 0.96) break;
    vec4 P = texelFetch(uFxData, ivec2(o, 0), 0);
    vec4 V = texelFetch(uFxData, ivec2(o, 1), 0);
    float rawHeat = V.w;
    float isIon = rawHeat < 0.0 ? 1.0 : 0.0;
    float heat = abs(rawHeat);
    if (heat < 0.02) continue;
    vec3 trailEnd = P.xyz - V.xyz * (P.w * (isIon > 0.5 ? (1.4 + heat * 3.2) : (2.5 + heat * 9.5)));
    vec3 mid = mix(P.xyz, trailEnd, 0.5);
    float boundR = P.w * (3.2 + heat * 5.5);
    float t0, t1;
    if (sphereHit(ro, rd, vec4(mid, boundR), t0, t1)) {
      t0 = max(t0, 0.0); t1 = min(t1, sceneT);
      if (t1 > t0) {
        int steps = 18;
        float ds = (t1 - t0) / float(steps);
        float t = t0 + ds * 0.5;
        for (int i = 0; i < 18; i++) {
          vec3 p = ro + rd * t;
          vec3 pa = p - P.xyz, ba = trailEnd - P.xyz;
          float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0.0, 1.0);
          float rad = mix(P.w * (isIon > 0.5 ? 0.24 : 0.55), P.w * 0.08, h);
          float d = length(pa - ba * h) - rad;
          if (d < P.w * 1.4) {
            float n = texture(uNoise, p * 0.28 + V.xyz * uTime * 1.4).r;
            float dens = exp(-max(d, 0.0) * (isIon > 0.5 ? 3.8 : 2.2)) * (1.0 - h * 0.85) * (0.45 + 0.9 * n) * heat;
            vec3 fireCol = mix(vec3(2.8, 1.15, 0.35), vec3(0.95, 0.55, 1.25), h * 0.65);
            fireCol = mix(fireCol, vec3(4.2, 3.6, 2.8), smoothstep(0.5, 1.0, heat) * (1.0 - h));
            vec3 ionCol = mix(vec3(0.35, 1.85, 3.2), vec3(0.22, 0.55, 1.8), h);
            vec3 pc = mix(fireCol, ionCol, isIon);
            float aStep = clamp(dens * ds * 0.9, 0.0, 0.6);
            col += (1.0 - alpha) * pc * aStep * (isIon > 0.5 ? 1.5 : 1.8);
            depthAcc += (1.0 - alpha) * t * aStep;
            alpha = clamp(alpha + aStep, 0.0, 1.0);
          }
          t += ds;
        }
      }
    }
  }

  outColor = vec4(col, alpha);
  outDepth = vec4(alpha > 0.001 ? (depthAcc / alpha) * cosF : 0.0, alpha, 0.0, 1.0);
}
`;

// ---- Hairline Orbital Trajectory Arcs --------------------------------------
const ORBIT_VS = /*glsl*/`#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in float aFade;
uniform mat4 uVP;
out float vFade;
void main() {
  vFade = aFade;
  gl_Position = uVP * vec4(aPos, 1.0);
}
`;

const ORBIT_FS = /*glsl*/`#version 300 es
precision highp float;
uniform vec4 uColorA;
in float vFade;
layout(location = 0) out vec4 outColor;
void main() {
  outColor = vec4(uColorA.rgb, uColorA.a * vFade);
}
`;

// ---- HDR Sparks (Shooting-Star Embers & Micro-Sweep Sparkles) --------------
const SPARK_VS = /*glsl*/`#version 300 es
layout(location=0) in vec4 aPosS; // xyz, size
layout(location=1) in vec4 aColA; // rgb, alpha
uniform mat4 uVP;
out vec4 vColA;
void main() {
  vColA = aColA;
  gl_Position = uVP * vec4(aPosS.xyz, 1.0);
  gl_PointSize = clamp(aPosS.w / max(gl_Position.w, 0.5), 1.5, 18.0);
}
`;

const SPARK_FS = /*glsl*/`#version 300 es
precision highp float;
in vec4 vColA;
layout(location = 0) out vec4 outColor;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float glow = exp(-d * d * 3.8);
  outColor = vec4(vColA.rgb * glow * 2.2, vColA.a * glow);
}
`;

// ---- Post-Processing: Composite + DoF Bokeh + 5-Level Bloom + ACES ---------
const COMP_FS = /*glsl*/`#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform sampler2D uSceneDepth;
uniform sampler2D uFx;
uniform sampler2D uFxDepth;
uniform float uNear;
uniform float uFar;
uniform float uFocus;
uniform float uAperture;
uniform float uMaxCoc;
in vec2 vUv;
out vec4 outColor;

float linearZ(float zb) {
  float zn = zb * 2.0 - 1.0;
  return 2.0 * uNear * uFar / (uFar + uNear - zn * (uFar - uNear));
}
void main() {
  vec3 sc = texture(uScene, vUv).rgb;
  float zb = texture(uSceneDepth, vUv).r;
  float zScene = zb > 0.9999 ? uFar : linearZ(zb);

  vec4 fx = texture(uFx, vUv);
  vec4 fd = texture(uFxDepth, vUv);
  vec3 col = sc + fx.rgb;

  float zEff = zScene;
  if (fx.a > 0.05) {
    float zFx = fd.r / max(fd.g, 1e-4);
    if (zFx > 0.1) zEff = mix(zScene, zFx, clamp(fx.a, 0.0, 1.0));
  }
  float coc = clamp(abs(zEff - uFocus) / max(zEff, 1.0) * uAperture * 1.4, 0.0, uMaxCoc);
  if (zEff > 180.0) coc = min(coc, 1.8); // Keep distant stars/Earth crisp with gentle optical softness
  outColor = vec4(col, coc / max(uMaxCoc, 1.0));
}
`;

const BOKEH_FS = /*glsl*/`#version 300 es
precision highp float;
uniform sampler2D uColor;
uniform vec2 uTexel;
uniform float uMaxRadius;
in vec2 vUv;
out vec4 outColor;
void main() {
  vec4 c0 = texture(uColor, vUv);
  float r = c0.a * uMaxRadius;
  if (r < 0.35) { outColor = vec4(c0.rgb, 0.0); return; }
  vec3 acc = c0.rgb;
  float wsum = 1.0;
  const float GA = 2.39996323;
  for (int i = 1; i <= 16; i++) {
    float fi = float(i);
    float rad = sqrt(fi / 16.0) * r;
    float ang = fi * GA;
    vec4 s = texture(uColor, vUv + vec2(cos(ang), sin(ang)) * rad * uTexel);
    float w = 0.4 + 0.6 * smoothstep(0.05, 0.45, s.a);
    acc += s.rgb * w; wsum += w;
  }
  outColor = vec4(acc / wsum, smoothstep(0.06, 0.45, c0.a));
}
`;

const BLOOM_DOWN_FS = /*glsl*/`#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uTexel;
uniform float uThreshold;
in vec2 vUv;
out vec4 outColor;
void main() {
  vec3 c = texture(uSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb
         + texture(uSrc, vUv + uTexel * vec2( 1.0, -1.0)).rgb
         + texture(uSrc, vUv + uTexel * vec2(-1.0,  1.0)).rgb
         + texture(uSrc, vUv + uTexel * vec2( 1.0,  1.0)).rgb;
  c = max(c * 0.25, vec3(0.0));
  if (uThreshold > 0.0) {
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c *= smoothstep(uThreshold, uThreshold * 2.2, l);
  }
  outColor = vec4(c, 1.0);
}
`;

const BLOOM_UP_FS = /*glsl*/`#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform sampler2D uBase;
uniform vec2 uTexel;
in vec2 vUv;
out vec4 outColor;
void main() {
  vec3 c = texture(uSrc, vUv + uTexel * vec2(-1.0, 0.0)).rgb
         + texture(uSrc, vUv + uTexel * vec2( 1.0, 0.0)).rgb
         + texture(uSrc, vUv + uTexel * vec2( 0.0,-1.0)).rgb
         + texture(uSrc, vUv + uTexel * vec2( 0.0, 1.0)).rgb;
  outColor = vec4(c * 0.25 + texture(uBase, vUv).rgb, 1.0);
}
`;

const FINAL_FS = /*glsl*/`#version 300 es
precision highp float;
uniform sampler2D uSharp;
uniform sampler2D uBlur;
uniform sampler2D uBloom;
uniform float uTime;
uniform vec2 uAspect;
in vec2 vUv;
out vec4 outColor;

vec3 RRTAndODTFit(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}
vec3 aces(vec3 c) {
  const mat3 inM = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 outM = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  return clamp(outM * RRTAndODTFit(inM * c), 0.0, 1.0);
}
vec3 toSRGB(vec3 c) {
  vec3 sc = max(c, vec3(0.0));
  return mix(sc * 12.92, 1.055 * pow(max(sc, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, sc));
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec4 s = texture(uSharp, vUv);
  vec4 b = texture(uBlur, vUv);
  vec3 col = mix(s.rgb, b.rgb, b.a);
  col += texture(uBloom, vUv).rgb * 0.14;
  col = aces(col);
  col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, 1.08);
  vec2 q = (vUv - 0.5) * uAspect;
  col *= 1.0 - 0.24 * smoothstep(0.42, 1.12, length(q));
  col = toSRGB(clamp(col, 0.0, 1.0));
  col += (hash(vUv * 1000.0 + fract(uTime) * 61.0) - 0.5) / 255.0 * 1.4;
  outColor = vec4(col, 1.0);
}
`;
