// ============================================================================
// GLSL 300 es Shaders: 3D Perlin-Worley, Sky, Terrain, Grass, Daisies,
// Volumetric Raymarched Clouds, Shell-Fur Sheep, Particles, DoF, Bloom, ACES
// ============================================================================
const QUAD_VS = /*glsl*/`#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID & 1) * 4 - 1, (gl_VertexID & 2) * 2 - 1);
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

// ---- 3D Perlin-Worley Noise Texture Slice Baker ----------------------------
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
  vec3 ga = hash33(mod(p + vec3(0,0,0), freq));
  vec3 gb = hash33(mod(p + vec3(1,0,0), freq));
  vec3 gc = hash33(mod(p + vec3(0,1,0), freq));
  vec3 gd = hash33(mod(p + vec3(1,1,0), freq));
  vec3 ge = hash33(mod(p + vec3(0,0,1), freq));
  vec3 gf = hash33(mod(p + vec3(1,0,1), freq));
  vec3 gg = hash33(mod(p + vec3(0,1,1), freq));
  vec3 gh = hash33(mod(p + vec3(1,1,1), freq));
  float va = dot(ga, w - vec3(0,0,0));
  float vb = dot(gb, w - vec3(1,0,0));
  float vc = dot(gc, w - vec3(0,1,0));
  float vd = dot(gd, w - vec3(1,1,0));
  float ve = dot(ge, w - vec3(0,0,1));
  float vf = dot(gf, w - vec3(1,0,1));
  float vg = dot(gg, w - vec3(0,1,1));
  float vh = dot(gh, w - vec3(1,1,1));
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
  for (int i = 0; i < 6; i++) { s += amp * gradNoise(p * freq, freq); freq *= 2.0; amp *= G; }
  return s;
}

float worleyFbm(vec3 p, float freq) {
  return worley(p * freq, freq) * 0.625 + worley(p * freq * 2.0, freq * 2.0) * 0.25 + worley(p * freq * 4.0, freq * 4.0) * 0.125;
}

void main() {
  vec3 p = vec3(vUv, (uLayer + 0.5) / uSize);
  float pf = mix(1.0, perlinFbm(p, 4.0), 0.5);
  pf = abs(pf * 2.0 - 1.0);
  float w1 = worleyFbm(p, 4.0);
  float w2 = worleyFbm(p, 8.0);
  float w3 = worleyFbm(p, 16.0);
  float pw = ((pf - 0.0) / 1.0) * (1.0 - w1) + w1;
  outColor = vec4(clamp(pw, 0.0, 1.0), clamp(w1, 0.0, 1.0), clamp(w2, 0.0, 1.0), clamp(w3, 0.0, 1.0));
}
`;

// ---- Prebaked Terrain Shadow & Horizon AO Map ------------------------------
const LIGHTMAP_FS = /*glsl*/`#version 300 es
precision highp float;
uniform sampler2D uHeight;
uniform vec4 uBounds;
uniform vec3 uSun;
in vec2 vUv;
out vec4 outColor;

float H(vec2 xz) { return texture(uHeight, (xz - uBounds.xy) / uBounds.zw).r; }

void main() {
  vec2 xz = uBounds.xy + vUv * uBounds.zw;
  float h0 = H(xz) + 0.25;
  vec2 sd = normalize(uSun.xz);
  float slope = uSun.y / length(uSun.xz);
  float vis = 1.0, t = 1.0;
  for (int i = 0; i < 90; i++) {
    vec2 p = xz + sd * t;
    float ray = h0 + slope * t;
    float pen = 0.45 + 0.032 * t;
    float s = smoothstep(-pen, pen, ray - H(p));
    float localFloor = mix(0.55, 0.0, smoothstep(8.0, 28.0, t));
    vis = min(vis, max(s, localFloor));
    t += 0.9 + t * 0.05;
    if (t > 1100.0 || vis < 0.01) break;
  }
  float open = 0.0;
  for (int k = 0; k < 8; k++) {
    float a = float(k) * 0.785398 + 0.31;
    vec2 dir = vec2(cos(a), sin(a));
    float m = 0.0;
    for (int j = 1; j <= 7; j++) {
      float r = float(j * j) * 1.6;
      m = max(m, (H(xz + dir * r) - h0) / r);
    }
    open += 1.0 - atan(m) / 1.5708;
  }
  outColor = vec4(vis, open / 8.0, 0.0, 1.0);
}
`;

// ---- Dynamic Sheep & Falling Wool Cast Shadows -----------------------------
const DYNSHADOW_FS = /*glsl*/`#version 300 es
precision highp float;
#define MAX_CAST 64
uniform vec4 uCastA[MAX_CAST]; // x, z, width, strength
uniform vec4 uCastB[MAX_CAST]; // len, heading
uniform int uCount;
uniform vec4 uBounds;
uniform vec2 uSunXZ;
in vec2 vUv;
out vec4 outColor;

void main() {
  vec2 xz = uBounds.xy + vUv * uBounds.zw;
  float lit = 1.0, ao = 1.0;
  vec2 sd = -uSunXZ;
  vec2 sp = vec2(-sd.y, sd.x);
  for (int i = 0; i < MAX_CAST; i++) {
    if (i >= uCount) break;
    vec4 A = uCastA[i];
    vec4 B = uCastB[i];
    vec2 d = xz - A.xy;
    float along = dot(d, sd);
    float len = B.x;
    if (along < -1.5 || along > len + 2.0 || abs(dot(d, sp)) > A.z * 2.0) continue;
    float across = dot(d, sp);
    vec2 bodyDir = vec2(sin(B.y), cos(B.y));
    float wfac = abs(dot(bodyDir, sp));
    float halfW = mix(A.z * 0.5, A.z * 0.95, wfac);
    float s0 = len * 0.22;
    float t = clamp((along - s0) / max(len - s0, 0.01), 0.0, 1.0);
    float prof = sqrt(max(0.0, 1.0 - pow(2.0 * t - 1.0, 2.0)));
    float w = halfW * (0.3 + 0.7 * prof);
    float pen = 0.06 + 0.22 * t;
    float body = smoothstep(w + pen, w - pen, abs(across))
      * smoothstep(s0 - 0.5, s0 + 0.2, along) * smoothstep(len + 0.4, len - 0.5, along);
    float legs = smoothstep(halfW * 0.7, halfW * 0.4, abs(across)) * smoothstep(-0.1, 0.05, along) * smoothstep(s0 + 0.1, s0 - 0.2, along) * 0.5;
    lit *= 1.0 - A.w * max(body, legs);
    float r = length(d) / max(A.z, 0.01);
    ao *= 1.0 - 0.4 * A.w * smoothstep(1.1, 0.15, r);
  }
  outColor = vec4(lit, ao, 0.0, 1.0);
}
`;

// ---- Shared Golden-Hour Sky, Gusts, Ground Light & Haze --------------------
const GLSL_SHARED = /*glsl*/`
precision highp float;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyAmbient;
uniform vec3 uGroundBounce;
uniform vec2 uWindDir;
uniform sampler2D uTerrainLight;
uniform sampler2D uDynShadow;
uniform vec4 uTerrainBounds;
uniform vec4 uDynBounds;

#define PI 3.14159265

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float fbm2(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; }
  return s;
}

vec2 terrainUV(vec2 xz) { return (xz - uTerrainBounds.xy) / uTerrainBounds.zw; }
vec2 groundLight(vec2 xz) {
  vec2 l = texture(uTerrainLight, terrainUV(xz)).rg;
  vec2 duv = (xz - uDynBounds.xy) / uDynBounds.zw;
  if (all(greaterThan(duv, vec2(0.0))) && all(lessThan(duv, vec2(1.0)))) {
    vec2 dyn = texture(uDynShadow, duv).rg;
    l.x *= dyn.r;
    l.y *= dyn.g;
  }
  return l;
}

float gustAt(vec2 p, float t) {
  vec2 w = uWindDir;
  vec2 s = vec2(-w.y, w.x);
  float along = dot(p, w);
  float across = dot(p, s);
  float warp = vnoise(vec2(across * 0.035, t * 0.04)) * 9.0;
  float ph = (along - t * 3.6 + warp) / 21.0;
  float f = fract(ph);
  float dist = min(f, 1.0 - f) * 21.0;
  float front = 1.0 - smoothstep(0.6, 5.5, dist);
  float region = 0.3 + 0.7 * smoothstep(0.2, 0.75, vnoise(vec2(across * 0.03 + 7.0, along * 0.012 - t * 0.07)));
  float ph2 = (dot(p, normalize(w + s * 0.45)) - t * 2.7) / 13.0;
  float f2 = fract(ph2 + 0.37);
  float front2 = (1.0 - smoothstep(0.4, 3.5, min(f2, 1.0 - f2) * 13.0)) * 0.45;
  float ripple = vnoise(vec2(along * 0.22 - t * 2.4, across * 0.09));
  return clamp(front * region + front2 * region + ripple * 0.18, 0.0, 1.0);
}

vec3 skyColor(vec3 d) {
  float y = d.y;
  float mu = dot(d, uSunDir);
  float sunSide = smoothstep(-0.4, 1.0, dot(normalize(d.xz + vec2(1e-4, 0.0)), normalize(uSunDir.xz)));
  vec3 zenith = vec3(0.17, 0.36, 0.82);
  vec3 mid = vec3(0.42, 0.62, 0.98);
  vec3 horizonSun = vec3(1.25, 0.86, 0.62);
  vec3 horizonAway = vec3(0.86, 0.80, 0.98);
  vec3 hz = mix(horizonAway, horizonSun, sunSide);
  float yy = max(y, 1e-4);
  vec3 c = mix(hz, mid, smoothstep(0.0, 0.28, pow(yy, 0.8)));
  c = mix(c, zenith, smoothstep(0.18, 0.9, yy));
  float m = max(mu, 0.0);
  c += vec3(1.0, 0.62, 0.32) * pow(m, 6.0) * 0.55;
  c += vec3(1.0, 0.82, 0.55) * pow(m, 40.0) * 1.1;
  c = mix(c, hz * 0.92, smoothstep(0.0, -0.2, y));
  return c;
}

vec3 gradeMeadow(vec3 alb) {
  float luma = dot(alb, vec3(0.2126, 0.7152, 0.0722));
  vec3 c = mix(vec3(luma), alb, 1.01);
  vec3 warmTint = vec3(1.168, 1.032, 0.82);
  c *= warmTint * 0.71;
  return max(c, vec3(0.0));
}

vec3 applyHaze(vec3 col, vec3 worldPos, vec3 camPos) {
  vec3 v = worldPos - camPos;
  float dist = length(v);
  vec3 dir = v / max(dist, 1e-3);
  float h = max(worldPos.y + 6.0, 0.0);
  float dens = 0.0015 * exp(-h * 0.012);
  float amt = 1.0 - exp(-dist * dens);
  vec3 hz = skyColor(normalize(vec3(dir.x, 0.09, dir.z))) * 0.92;
  hz += vec3(1.0, 0.7, 0.45) * pow(max(dot(dir, uSunDir), 0.0), 8.0) * 0.4;
  return mix(col, hz, amt);
}
`;

// ---- Sky Dome --------------------------------------------------------------
const SKY_VS = /*glsl*/`#version 300 es
out vec2 vNdc;
void main() {
  vec2 p = vec2((gl_VertexID & 1) * 4 - 1, (gl_VertexID & 2) * 2 - 1);
  vNdc = p;
  gl_Position = vec4(p, 0.99999, 1.0);
}
`;

const SKY_FS = /*glsl*/`#version 300 es
${GLSL_SHARED}
uniform mat4 uInvVP;
uniform vec3 uCamPos;
in vec2 vNdc;
layout(location = 0) out vec4 outColor;
void main() {
  vec4 farW = uInvVP * vec4(vNdc, 1.0, 1.0);
  vec3 d = normalize(farW.xyz / farW.w - uCamPos);
  vec3 c = skyColor(d);
  float mu = dot(d, uSunDir);
  c += vec3(1.0, 0.86, 0.62) * smoothstep(0.99955, 0.99985, mu) * 24.0;
  float y = max(d.y, 0.0);
  vec2 uv = d.xz / (y + 0.1);
  float w = fbm2(uv * vec2(0.5, 1.6) + vec2(uTime * 0.003, 0.0));
  w = smoothstep(0.56, 0.86, w) * smoothstep(0.04, 0.22, y) * (1.0 - smoothstep(0.45, 0.9, y));
  vec3 wc = mix(vec3(1.35, 0.92, 0.8), vec3(1.05, 1.0, 1.05), smoothstep(0.05, 0.4, y));
  c = mix(c, wc, w * 0.28);
  outColor = vec4(c, 1.0);
}
`;

// ---- Terrain ---------------------------------------------------------------
const TERRAIN_VS = /*glsl*/`#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
uniform mat4 uVP;
out vec3 vW;
out vec3 vN;
void main() {
  vW = aPos;
  vN = aNor;
  gl_Position = uVP * vec4(aPos, 1.0);
}
`;

const TERRAIN_FS = /*glsl*/`#version 300 es
${GLSL_SHARED}
uniform vec3 uCamPos;
in vec3 vW;
in vec3 vN;
layout(location = 0) out vec4 outColor;

float microRelief(vec2 p) {
  float a = vnoise(p * 0.14);
  float b = vnoise(p * 0.38 + vec2(11.3, 4.7));
  float c = vnoise(p * 1.15 + vec2(3.1, 19.4));
  return a * 0.5 + b * 0.32 + c * 0.18;
}

void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(uCamPos - vW);
  float d = distance(vW, uCamPos);
  vec2 gl = groundLight(vW.xz);
  float sunVis = gl.x;
  float ao = gl.y;

  float hillMask = smoothstep(35.0, 95.0, d);
  if (hillMask > 0.01) {
    float eps = mix(0.25, 0.9, smoothstep(80.0, 420.0, d));
    float h0 = microRelief(vW.xz);
    float hx = microRelief(vW.xz + vec2(eps, 0.0));
    float hz = microRelief(vW.xz + vec2(0.0, eps));
    vec2 grad = vec2(hx - h0, hz - h0) / eps;
    float bump = hillMask * mix(0.55, 0.32, smoothstep(140.0, 500.0, d));
    N = normalize(vec3(N.x - grad.x * bump, N.y, N.z - grad.y * bump));
  }

  float clumps = vnoise(vW.xz * 0.12) * 0.55 + vnoise(vW.xz * 0.27 + 4.0) * 0.45;
  float fine = 0.0;
  float under = 1.0 - smoothstep(42.0, 86.0, d);
  vec3 lushFloor = vec3(0.055, 0.145, 0.026) * mix(0.85, 1.15, clumps);
  vec3 ground = lushFloor;
  if (under < 1.0) {
    float lush = fbm2(vW.xz * 0.03);
    fine = vnoise(vW.xz * 0.45) * 0.55 + vnoise(vW.xz * 1.85) * 0.45;
    float streak = vnoise(vec2(dot(vW.xz, uWindDir) * 0.16, dot(vW.xz, vec2(-uWindDir.y, uWindDir.x)) * 0.65));
    float dry = smoothstep(0.48, 0.78, fbm2(vW.xz * 0.012 + 40.0));
    vec3 green = mix(vec3(0.03, 0.075, 0.018), vec3(0.075, 0.15, 0.032), lush);
    green = mix(green, vec3(0.19, 0.17, 0.065), dry * 0.55);
    green *= mix(0.76, 1.18, fine) * mix(0.72, 1.22, clumps) * mix(0.88, 1.12, streak);
    ground = mix(green, lushFloor, under);
  }
  vec3 alb = gradeMeadow(ground);

  float steep = 0.0;
  if (d > 75.0) {
    float rockNoise = fbm2(vW.xz * 0.045 + vec2(3.0, 11.0));
    steep = smoothstep(0.88, 0.72, vN.y) * smoothstep(0.52, 0.74, rockNoise) * smoothstep(75.0, 140.0, d);
    vec3 rockCol = mix(vec3(0.24, 0.2, 0.16), vec3(0.46, 0.36, 0.27), fine) * mix(0.75, 1.15, clumps);
    alb = mix(alb, rockCol, steep);
  }

  float ndl = dot(N, uSunDir);
  float wrap = clamp((ndl + 0.26) / 1.26, 0.0, 1.0);
  float facing = clamp(dot(N, V), 0.0, 1.0);
  float velvet = pow(max(1.0 - facing, 1e-4), 2.2) * (1.0 - steep);
  float toward = pow(clamp(dot(-V, uSunDir), 0.0, 1.0), 2.0);

  if (d > 18.0) {
    float g = gustAt(vW.xz, uTime);
    float sheenFade = smoothstep(18.0, 70.0, d) * (1.0 - steep);
    alb *= 1.0 + g * 0.42 * sheenFade;
    alb = mix(alb, vec3(0.28, 0.34, 0.11), g * 0.16 * sheenFade);
  }

  float meadowVis = mix(0.52 + 0.48 * sunVis, sunVis, smoothstep(52.0, 85.0, d));
  vec3 sun = uSunColor * meadowVis * (wrap * 0.92 + velvet * wrap * 0.42 + toward * 0.3 * wrap);
  vec3 amb = mix(uGroundBounce, uSkyAmbient, N.y * 0.5 + 0.5) * (0.45 + 0.55 * ao);
  vec3 col = alb * (sun + amb);
  col = applyHaze(col, vW, uCamPos);
  outColor = vec4(col, 1.0);
}
`;

// ---- Instanced Meadow Grass ------------------------------------------------
const GRASS_VS = /*glsl*/`#version 300 es
${GLSL_SHARED}
layout(location=0) in vec2 aBlade;
layout(location=1) in vec3 iRoot;
layout(location=2) in vec4 iShape;  // height, width, facing, lean
layout(location=3) in vec4 iMotion; // outward angle, seed, shadePacked, clumpPhase

uniform mat4 uVP;
uniform vec3 uPoke; // x, z, strength

out vec3 vN;
out vec3 vW;
out float vT;
out float vShade;
out float vGust;
out vec2 vLight;

void main() {
  float side = aBlade.x;
  float t = clamp(aBlade.y, 0.0, 1.0);
  vec3 root = iRoot;
  float H = iShape.x;

  {
    float pad = 3.0 * H + 0.5;
    vec4 c = uVP * vec4(root, 1.0);
    float cw = c.w + pad * 2.0;
    if (c.x > cw || c.x < -cw || c.y > cw || c.y < -cw || c.w < -pad) {
      gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      return;
    }
  }

  float W = iShape.y;
  vec2 bladeSide = vec2(cos(iShape.z), sin(iShape.z));
  float lean = clamp(iShape.w, 0.1, 1.05);
  vec2 radial = vec2(cos(iMotion.x), sin(iMotion.x));
  float seed = iMotion.y;
  float clumpPhase = iMotion.w;

  float clumpLag = sin(clumpPhase * 1.37) * 0.55;
  float g = gustAt(root.xz + uWindDir * clumpLag, uTime);
  float peak = pow(max(g, 1e-4), 2.1);
  float breath = sin(uTime * (0.86 + sin(clumpPhase) * 0.14) + clumpPhase) * 0.5 + 0.5;
  float wind = clamp(0.10 + g * 0.64 + breath * 0.10, 0.03, 2.2);

  float ts = max(t, 1e-4);
  float arch = pow(ts, 1.38);
  float curve = t * t;
  float tipw = pow(ts, 2.15);
  float taper = pow(max(1.0 - t, 1e-4), 0.68);
  vec2 crossW = vec2(-uWindDir.y, uWindDir.x);

  float curlAngle = sin(seed * 27.3) * 0.34 * arch + sin(seed * 13.7) * 0.12 * tipw;
  float cc = cos(curlAngle), cs = sin(curlAngle);
  vec2 rawBend = radial * (1.28 * lean + 0.08 - wind * 0.22) + uWindDir * (0.06 + wind * 0.72);
  vec2 toPoke = root.xz - uPoke.xy;
  float pokeD = length(toPoke);
  if (pokeD < 2.2 && pokeD > 0.001 && uPoke.z > 0.01) {
    rawBend += normalize(toPoke) * (1.0 - pokeD / 2.2) * uPoke.z * 0.9;
  }
  vec2 bendBase = length(rawBend) > 1e-4 ? normalize(rawBend) : uWindDir;
  vec2 bendDir = vec2(bendBase.x * cc - bendBase.y * cs, bendBase.x * cs + bendBase.y * cc);

  float flutter = sin(seed * 41.0 + uTime * (4.8 + seed * 2.4) + t * 3.1)
                + 0.48 * sin(seed * 17.0 - uTime * (7.1 + seed) + t * 5.0);
  float reachLean = lean * 0.72;
  float reachWind = wind * (0.18 + 0.26 * peak);
  float reach = H * (0.04 * t + reachLean * arch + reachWind * curve);

  vec3 p = root;
  p.xz += bendDir * reach;
  p.xz += crossW * flutter * H * (0.014 + g * 0.042) * tipw;
  float lift = max(0.08, 1.0 - lean * 0.56 * arch - wind * 0.20 * tipw - peak * 0.38 * tipw);
  p.y += H * t * lift;
  p.xz += bladeSide * side * W * taper;

  float dReach = H * (0.04 + reachLean * 1.38 * pow(ts, 0.38) + reachWind * 2.0 * t);
  vec3 rawTan = vec3(bendDir.x * dReach, max(H * lift, 1e-3), bendDir.y * dReach);
  vec3 tangent = normalize(rawTan);
  vec3 sideV = vec3(bladeSide.x, 0.0, bladeSide.y);
  vec3 rawN = cross(sideV, tangent);
  vec3 n = dot(rawN, rawN) > 1e-6 ? normalize(rawN) : vec3(0.0, 1.0, 0.0);
  vec3 bentN = n + sideV * side * 0.38;
  vN = dot(bentN, bentN) > 1e-6 ? normalize(bentN) : vec3(0.0, 1.0, 0.0);

  vW = p;
  vT = t;
  vShade = iMotion.z;
  vGust = g * 0.78 + wind * 0.15;
  vLight = groundLight(root.xz);
  gl_Position = uVP * vec4(p, 1.0);
}
`;

const GRASS_FS = /*glsl*/`#version 300 es
${GLSL_SHARED}
uniform vec3 uCamPos;
in vec3 vN;
in vec3 vW;
in float vT;
in float vShade;
in float vGust;
in vec2 vLight;
layout(location = 0) out vec4 outColor;

vec3 bladePalette(float s) {
  vec3 deep  = vec3(0.032, 0.100, 0.022);
  vec3 lush  = vec3(0.068, 0.185, 0.032);
  vec3 fresh = vec3(0.145, 0.275, 0.045);
  vec3 straw = vec3(0.285, 0.255, 0.095);
  if (s < 0.32) return mix(deep, lush, s / 0.32);
  if (s < 0.84) return mix(lush, fresh, (s - 0.32) / 0.52);
  return mix(fresh, straw, (s - 0.84) / 0.16 * 0.28);
}

void main() {
  vec3 N = dot(vN, vN) > 1e-6 ? normalize(vN) : vec3(0.0, 1.0, 0.0);
  vec3 toCam = uCamPos - vW;
  vec3 V = dot(toCam, toCam) > 1e-6 ? normalize(toCam) : vec3(0.0, 0.0, 1.0);
  if (dot(N, V) < 0.0) N = -N;
  vec3 L = uSunDir;
  float sunVis = vLight.x;
  float ao = vLight.y;

  float strayStem = step(2.0, vShade);
  float flattened = step(1.0, vShade) * (1.0 - strayStem);
  float shade = fract(vShade);

  vec3 alb = bladePalette(shade);
  alb = mix(alb, alb * vec3(0.84, 0.90, 0.88), flattened * 0.32);
  alb = mix(alb, vec3(0.26, 0.27, 0.09), strayStem * smoothstep(0.55, 1.0, vT) * 0.12);
  alb *= mix(0.88, 1.12, fract(shade * 7.31));
  alb = gradeMeadow(alb);

  float selfShadow = mix(0.18, 1.0, smoothstep(0.0, 0.78, vT));
  alb = mix(alb * vec3(0.76, 0.86, 0.68), alb, smoothstep(0.0, 0.48, vT));

  float ndl = dot(N, L);
  float direct = max(ndl, 0.0) * 0.82 + 0.18;
  float toward = pow(clamp(dot(-V, L), 0.0, 1.0), 3.0);
  float through = max(-ndl, 0.0);
  vec3 hv = L + V;
  vec3 H = dot(hv, hv) > 1e-6 ? normalize(hv) : N;
  float spec = pow(max(dot(N, H), 0.0), 34.0);
  float rim = pow(clamp(1.0 - abs(dot(N, V)), 0.0, 1.0), 5.0);

  vec3 glow = alb * vec3(1.45, 1.50, 0.58);
  vec3 sunLit = uSunColor * sunVis * selfShadow;
  vec3 skyFill = (uSkyAmbient * 1.05 + uGroundBounce * 0.38) * (0.28 + 0.72 * ao) * mix(0.52, 1.0, vT);
  vec3 col = alb * (skyFill + sunLit * direct);
  col += glow * sunLit * (toward * 0.92 + through * 0.40) * (0.35 + 0.65 * vT);
  col += sunLit * spec * 0.15 * vT;
  col += vec3(0.75, 0.85, 0.62) * uSkyAmbient * rim * 0.35 * vT;
  col *= 1.0 + vGust * 0.25 * vT;
  col = applyHaze(col, vW, uCamPos);
  outColor = vec4(col, 1.0);
}
`;

// ---- Meadow Daisies --------------------------------------------------------
const DAISY_VS = /*glsl*/`#version 300 es
${GLSL_SHARED}
layout(location=0) in vec2 aPos;
layout(location=1) in float aPart;
layout(location=2) in vec3 iRoot;
layout(location=3) in vec4 iParams; // stem height, head radius, seed, pink tint

uniform mat4 uVP;
uniform vec3 uCamPos;

out vec2 vQ;
out float vPart;
out vec3 vW;
out vec3 vN;
out vec2 vLight;
out float vT;
out vec2 vSeed;

void main() {
  float H = iParams.x;
  float S = iParams.y;
  float seed = iParams.z;
  float g = gustAt(iRoot.xz, uTime);
  float wind = 0.1 + g * 0.85;
  vec2 own = vec2(sin(seed * 31.0), cos(seed * 31.0)) * 0.14;
  vec2 bend = uWindDir * (0.04 + wind * 0.32) + own;
  bend += vec2(-uWindDir.y, uWindDir.x) * sin(uTime * (3.0 + seed * 2.0) + seed * 40.0) * 0.04 * (0.3 + g);
  float bl = length(bend);

  float t = aPart < 0.5 ? aPos.y : 1.0;
  vec3 p = iRoot + vec3(bend.x, 0.0, bend.y) * H * t * t;
  p.y += H * t * (1.0 - 0.3 * bl * t);
  vec3 toCam = normalize(uCamPos - p);
  float camDist = length(uCamPos - iRoot);

  if (aPart < 0.5) {
    vec3 sideV = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
    p += sideV * aPos.x * 0.0022 * (1.0 + camDist * 0.04);
    vN = toCam;
    vQ = vec2(aPos.x, t);
  } else {
    vec3 n = normalize(vec3(bend.x * 1.6, 1.0, bend.y * 1.6) + toCam * 0.5 + uSunDir * 0.25);
    vec3 a = normalize(cross(n, vec3(0.0, 0.0, 1.0)));
    vec3 b = cross(n, a);
    p += (a * aPos.x + b * aPos.y) * S;
    vN = n;
    vQ = aPos.xy;
  }
  vPart = aPart;
  vT = t;
  vW = p;
  vSeed = vec2(seed, iParams.w);
  vLight = groundLight(iRoot.xz);
  gl_Position = uVP * vec4(p, 1.0);
}
`;

const DAISY_FS = /*glsl*/`#version 300 es
${GLSL_SHARED}
uniform vec3 uCamPos;
in vec2 vQ;
in float vPart;
in vec3 vW;
in vec3 vN;
in vec2 vLight;
in float vT;
in vec2 vSeed;
layout(location = 0) out vec4 outColor;

void main() {
  vec3 V = normalize(uCamPos - vW);
  vec3 N = normalize(vN);
  if (dot(N, V) < 0.0) N = -N;
  float sunVis = vLight.x;
  float ao = vLight.y;
  vec3 col;
  if (vPart < 0.5) {
    vec3 alb = vec3(0.06, 0.16, 0.03);
    float lit = mix(0.25, 1.0, smoothstep(0.0, 0.8, vT));
    col = alb * (uSkyAmbient * ao + uSunColor * sunVis * 0.6) * lit;
  } else {
    float r = length(vQ);
    float a = atan(vQ.y, vQ.x);
    float petals = 13.0 + floor(vSeed.x * 6.0);
    float petal = 0.72 + 0.28 * pow(max(abs(cos(a * petals * 0.5 + vSeed.x * 6.28)), 1e-4), 0.6);
    if (r > petal) discard;
    vec3 white = mix(vec3(0.82, 0.8, 0.76), vec3(0.85, 0.62, 0.7), vSeed.y * smoothstep(0.4, 0.9, r));
    vec3 centre = vec3(0.85, 0.52, 0.04);
    vec3 alb = mix(centre, white, smoothstep(0.22, 0.3, r));
    alb *= 0.85 + 0.15 * smoothstep(0.3, 0.7, r);
    float ndl = dot(N, uSunDir);
    float through = pow(clamp(dot(-V, uSunDir), 0.0, 1.0), 2.0);
    col = alb * (uSkyAmbient * (0.5 + 0.5 * ao) * 1.2 + uSunColor * sunVis * (max(ndl, 0.0) * 0.8 + 0.2 + through * 0.6));
  }
  col = applyHaze(col, vW, uCamPos);
  outColor = vec4(col, 1.0);
}
`;

// ---- Articulated Shell-Fur Sheep Shader ------------------------------------
const SHEEP_VS = /*glsl*/`#version 300 es
${GLSL_SHARED}
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in vec3 aColor;
layout(location=3) in float aWool;
layout(location=4) in float aShell;

uniform mat4 uVP;
uniform mat4 uModel;
uniform float uFurLen;
uniform float uInflate;
uniform vec3 uRoot;

out vec3 vN;
out vec3 vW;
out vec3 vCol;
out vec3 vLocal;
out float vWool;
out float vShell;
out vec2 vLight;

void main() {
  float furScale = aWool > 0.5 ? (1.0 - 0.65 * smoothstep(0.35, 1.0, uInflate)) : 1.0;
  vec3 p = aPos + aNor * aShell * uFurLen * furScale;
  vec4 w = uModel * vec4(p, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(uModel) * aNor);
  vCol = aColor;
  vLocal = aPos;
  vWool = aWool;
  vShell = aShell;
  vLight = texture(uTerrainLight, terrainUV(uRoot.xz)).rg;
  gl_Position = uVP * w;
}
`;

const SHEEP_FS = /*glsl*/`#version 300 es
${GLSL_SHARED}
precision highp sampler3D;
uniform sampler3D uNoise;
uniform vec3 uCamPos;
uniform float uFade;
uniform float uNoiseSeed;
uniform float uPetGlow;

in vec3 vN;
in vec3 vW;
in vec3 vCol;
in vec3 vLocal;
in float vWool;
in float vShell;
in vec2 vLight;
layout(location = 0) out vec4 outColor;

float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

void main() {
  if (ign(gl_FragCoord.xy) > uFade) discard;
  float strand = 1.0;
  float curl = 1.0;
  if (vShell > 0.0) {
    vec4 n = texture(uNoise, vLocal * 3.2 + uNoiseSeed);
    vec4 n2 = texture(uNoise, vLocal * 9.0 + uNoiseSeed * 1.7);
    strand = n.b * 0.55 + n2.b * 0.45;
    float thresh = mix(0.28, 0.72, vShell);
    if (strand < thresh) discard;
    curl = 0.72 + 0.35 * n.g;
  }

  vec3 N = normalize(vN);
  vec3 V = normalize(uCamPos - vW);
  float ndl = dot(N, uSunDir);
  float wrap = vWool > 0.5 ? clamp((ndl + 0.65) / 1.65, 0.0, 1.0) : clamp((ndl + 0.25) / 1.25, 0.0, 1.0);
  float rim = pow(clamp(1.0 - max(dot(N, V), 0.0), 0.0, 1.0), 3.0);
  float back = pow(clamp(dot(-V, uSunDir), 0.0, 1.0), 3.0);

  vec3 sun = uSunColor * vLight.x * mix(0.32, 0.48, 1.0 - vWool);
  vec3 amb = mix(uGroundBounce * 0.9, uSkyAmbient * 1.15, N.y * 0.5 + 0.5) * (0.48 + 0.52 * vLight.y);
  float shellAo = mix(0.62, 1.0, vShell);
  vec3 alb = vCol * curl * (vWool > 0.5 ? shellAo : 1.0);
  vec3 col = alb * (sun * wrap + amb);
  if (vWool > 0.5) {
    col += uSunColor * vLight.x * (rim * 0.22 + back * rim * 0.28);
    col += vec3(0.14, 0.10, 0.07) * uPetGlow;
  } else {
    // Subtle glossy eyes & dark face highlight
    vec3 H = normalize(uSunDir + V);
    float spec = pow(max(dot(N, H), 0.0), 48.0);
    float isEye = 1.0 - smoothstep(0.015, 0.04, length(vCol));
    col += vec3(1.1, 0.92, 0.72) * spec * mix(0.05, 0.85, isEye);
  }
  col = applyHaze(col, vW, uCamPos);
  outColor = vec4(col, 1.0);
}
`;

// ---- Volumetric Raymarched Clouds + Torn Pieces + Inflating Sheep ----------
// Data texture layout (256 x 8 RGBA32F):
//   Row 0..5: uObjA..F (up to 32 objects per row, x = objIdx)
//     Row 0 (A): center.xyz, boundRadius
//     Row 1 (B): startBlob, blobCount, 0, firm (0=cloud..1=wool)
//     Row 2 (C): size, sminK, noiseFreq, seed
//     Row 3 (D): baseY, isFlat (0/1), cosH, sinH
//     Row 4 (E): looseness, density, stretchX, alpha
//     Row 5 (F): noiseOrigin.xyz, noiseUnit
//   Row 6: uBlobs[0..255] (xyz, r)
const CLOUD_FS = /*glsl*/`#version 300 es
${GLSL_SHARED}
precision highp sampler3D;

uniform sampler3D uNoise;
uniform sampler2D uDepth;
uniform sampler2D uCloudData;
uniform mat4 uProjInv;
uniform mat4 uViewInv;
uniform vec3 uCamPos;
uniform float uNear;
uniform float uFar;
uniform int uObjCount;
uniform vec4 uNeckA;
uniform vec4 uNeckB;
uniform vec4 uNeckInfo; // objIdx, midR, active (>0.5), 0
uniform int uSteps;
uniform int uLightSteps;
uniform float uFrame;

in vec2 vUv;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outDepth;

vec4 objRow(int o, int row) { return texelFetch(uCloudData, ivec2(o, row), 0); }
vec4 getBlob(int idx) { return texelFetch(uCloudData, ivec2(idx, 6), 0); }

float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / max(k, 1e-4);
  return min(a, b) - h * h * k * 0.25;
}

float sdRoundCone(vec3 p, vec3 a, vec3 b, float r1, float r2) {
  vec3 ba = b - a;
  float l2 = dot(ba, ba);
  float rr = r1 - r2;
  float a2 = l2 - rr * rr;
  float il2 = 1.0 / max(l2, 1e-5);
  vec3 pa = p - a;
  float y = dot(pa, ba);
  float z = y - l2;
  vec3 xp = pa * l2 - ba * y;
  float x2 = dot(xp, xp);
  float y2 = y * y * l2;
  float z2 = z * z * l2;
  float k = sign(rr) * rr * rr * x2;
  if (sign(z) * a2 * z2 > k) return sqrt(max(x2 + z2, 0.0)) * il2 - r2;
  if (sign(y) * a2 * y2 < k) return sqrt(max(x2 + y2, 0.0)) * il2 - r1;
  return (sqrt(max(x2 * a2 * il2, 0.0)) + y * rr) * il2 - r1;
}

float objSdf(int o, vec3 p) {
  vec4 B = objRow(o, 1);
  vec4 C = objRow(o, 2);
  int s = int(B.x + 0.5);
  int n = int(B.y + 0.5);
  float k = C.y;
  float d = 1e5;
  for (int i = 0; i < 16; i++) {
    if (i >= n) break;
    vec4 b = getBlob(s + i);
    d = smin(d, length(p - b.xyz) - b.w, k);
  }
  if (uNeckInfo.z > 0.5 && int(uNeckInfo.x + 0.5) == o) {
    vec3 m = mix(uNeckA.xyz, uNeckB.xyz, 0.55);
    float neck = min(sdRoundCone(p, uNeckA.xyz, m, uNeckA.w, uNeckInfo.y),
                     sdRoundCone(p, m, uNeckB.xyz, uNeckInfo.y, uNeckB.w));
    d = smin(d, neck, k * 0.65);
  }
  return d;
}

float density(int o, vec3 p, bool detail) {
  vec4 A = objRow(o, 0);
  vec4 B = objRow(o, 1);
  vec4 C = objRow(o, 2);
  vec4 D = objRow(o, 3);
  vec4 E = objRow(o, 4);
  vec4 F = objRow(o, 5);

  float size = C.x;
  float firm = B.w;
  float loose = E.x;
  float sdf = objSdf(o, p);
  float margin = mix(mix(0.78, 1.45, loose), 0.12, firm) * size;
  if (sdf > margin) return 0.0;

  vec3 local = (p - F.xyz) / max(F.w, 0.05);
  vec3 drift = vec3(uTime * mix(0.008, 0.018, loose), 0.0, uTime * 0.003);
  vec3 stretched = vec3(local.x * E.z, local.y * mix(1.0, 1.45, loose), local.z);
  vec3 q = stretched * C.z + C.w * 7.31 + drift;
  vec4 n = texture(uNoise, q);
  float base = -sdf / size;
  float wf = n.g * 0.625 + n.b * 0.25 + n.a * 0.125;

  float turb = mix(0.94, 1.45, loose);
  float cloud = base * mix(1.0, 0.62, loose) + (n.r - mix(0.5, 0.54, loose)) * turb + (wf - 0.5) * mix(0.3, 0.48, loose);
  if (detail) {
    vec4 n2 = texture(uNoise, q * mix(3.8, 2.8, loose) + vec3(0.0, uTime * 0.012, 0.0));
    float det = n2.g * 0.6 + n2.b * 0.4;
    cloud -= (1.0 - det) * mix(0.32, 0.45, loose) * (1.0 - smoothstep(0.0, mix(0.46, 0.72, loose), cloud));
  }
  if (loose > 0.35) {
    float wisp = smoothstep(0.16, 0.92, cloud);
    cloud = mix(cloud, pow(max(wisp, 1e-4), 1.75) * 0.65, smoothstep(0.35, 0.9, loose));
  }
  if (D.y > 0.5) {
    float flatMask = 1.0;
    if (uNeckInfo.z > 0.5 && int(uNeckInfo.x + 0.5) == o) {
      vec3 midN = mix(uNeckA.xyz, uNeckB.xyz, 0.55);
      float dPull = min(length(p - uNeckB.xyz), length(p - midN));
      float rPull = max(uNeckA.w, uNeckB.w) * 1.45;
      flatMask = smoothstep(rPull * 0.7, rPull * 1.9, dPull);
    }
    float hRel = (p.y - D.x) / size;
    cloud -= smoothstep(0.35, -0.15, hRel) * 0.8 * D.y * flatMask;
    cloud += smoothstep(0.6, 2.5, hRel) * 0.05;
  }
  if (firm > 0.001) {
    vec3 woolLocal = (p - A.xyz) / size;
    vec2 cs = D.zw;
    vec3 sp = vec3(woolLocal.x * cs.x - woolLocal.z * cs.y, woolLocal.y, woolLocal.x * cs.y + woolLocal.z * cs.x);
    vec4 nw = texture(uNoise, sp * 1.1 + C.w);
    vec4 nw2 = texture(uNoise, sp * 2.9 + C.w * 1.3);
    float curls = nw.b * 0.45 + nw2.b * 0.35 + nw2.a * 0.2;
    float wool = base * 1.6 + (curls - 0.55) * 0.2;
    cloud = mix(cloud, wool, smoothstep(0.0, 0.85, firm));
  }
  float scale = mix(1.0, 26.0, firm * firm * firm) * mix(E.y, 1.0, firm);
  return clamp(cloud, 0.0, 1.0) * scale;
}

float hg(float mu, float g) {
  float gg = g * g;
  return (1.0 - gg) / pow(max(1.0 + gg - 2.0 * g * mu, 1e-4), 1.5);
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
bool sphereHit(vec3 ro, vec3 rd, vec4 s, out float t0, out float t1) {
  vec3 oc = ro - s.xyz;
  float b = dot(oc, rd);
  float c = dot(oc, oc) - s.w * s.w;
  float h = b * b - c;
  if (h < 0.0) return false;
  h = sqrt(h);
  t0 = -b - h; t1 = -b + h;
  return t1 > 0.0;
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec4 v = uProjInv * vec4(ndc, 1.0, 1.0);
  vec3 rd = normalize((uViewInv * vec4(v.xyz / v.w, 0.0)).xyz);
  vec3 ro = uCamPos;
  vec3 fwd = -normalize(uViewInv[2].xyz);
  float cosF = dot(rd, fwd);

  float zb = texture(uDepth, vUv).r;
  float sceneT = 1e9;
  if (zb < 0.99999) {
    float zn = zb * 2.0 - 1.0;
    float viewZ = 2.0 * uNear * uFar / (uFar + uNear - zn * (uFar - uNear));
    sceneT = viewZ / max(cosF, 0.01);
  }

  float tn[32], tf[32];
  int ord[32], hitN = 0;
  for (int i = 0; i < 32; i++) {
    if (i >= uObjCount) break;
    float t0, t1;
    vec4 A = objRow(i, 0);
    if (sphereHit(ro, rd, A, t0, t1)) {
      t0 = max(t0, 0.0);
      t1 = min(t1, sceneT);
      if (t1 > t0) {
        tn[hitN] = t0; tf[hitN] = t1; ord[hitN] = i; hitN++;
      }
    }
  }
  if (hitN == 0) {
    outColor = vec4(0.0);
    outDepth = vec4(0.0);
    return;
  }
  // Sort front-to-back
  for (int i = 0; i < 32; i++) {
    if (i >= hitN) break;
    for (int j = i + 1; j < 32; j++) {
      if (j >= hitN) break;
      if (tn[j] < tn[i]) {
        float tmp = tn[i]; tn[i] = tn[j]; tn[j] = tmp;
        tmp = tf[i]; tf[i] = tf[j]; tf[j] = tmp;
        int ti = ord[i]; ord[i] = ord[j]; ord[j] = ti;
      }
    }
  }

  float mu = dot(rd, uSunDir);
  float jitter = ign(gl_FragCoord.xy + fract(uFrame * 0.618) * 100.0);
  vec3 col = vec3(0.0);
  float T = 1.0, depthAcc = 0.0;

  for (int h = 0; h < 32; h++) {
    if (h >= hitN || T < 0.02) break;
    int o = ord[h];
    float t0 = tn[h], t1 = tf[h];
    vec4 A = objRow(o, 0);
    vec4 B = objRow(o, 1);
    vec4 C = objRow(o, 2);
    vec4 D = objRow(o, 3);
    vec4 E = objRow(o, 4);

    float size = C.x;
    float firm = B.w;
    float isFlat = D.y;
    float baseY = D.x;
    float loose = E.x;
    float alpha = B.z > 0.5 ? 1.0 : E.w;
    float objBlend = E.w;
    if (objBlend < 0.01) continue;

    float ext = mix(0.24, 0.45, firm) / max(size, 0.1) * mix(1.0, 0.72, loose);
    int objSteps = int(clamp(float(uSteps) * mix(1.0, 0.5, firm), 14.0, 64.0));
    float ds = (t1 - t0) / float(objSteps);
    float t = t0 + jitter * ds;
    float lightStep0 = size * mix(0.4, 0.25, firm);

    float tSunVis = 1.0, tAo = 1.0;
    if (firm > 0.01) {
      vec2 tl = groundLight(A.xz);
      tSunVis = mix(1.0, tl.x, firm);
      tAo = mix(1.0, 0.45 + 0.55 * tl.y, firm);
    }

    vec3 objCol = vec3(0.0);
    float objT = 1.0, objDepthAcc = 0.0;

    for (int i = 0; i < 64; i++) {
      if (i >= objSteps || objT < 0.02) break;
      vec3 p = ro + rd * t;
      float dens = density(o, p, true);
      if (dens > 0.001) {
        float od = 0.0, ls = lightStep0;
        vec3 lp = p;
        for (int j = 0; j < 6; j++) {
          if (j >= uLightSteps) break;
          lp += uSunDir * ls;
          od += density(o, lp, false) * ls;
          ls *= 1.6;
        }
        od *= ext;
        float sun = 0.0, a = 1.0, b = 1.0, c = 1.0;
        for (int m = 0; m < 3; m++) {
          float gFwd = mix(mix(0.6, 0.72, loose), 0.15, firm);
          float ph = mix(hg(mu, gFwd * c), hg(mu, -0.25 * c), 0.35);
          sun += a * exp(-od * b) * ph;
          a *= 0.55; b *= 0.4; c *= 0.6;
        }
        float powder = 1.0 - exp(-dens * ext * size * 0.6);
        sun *= mix(1.0, mix(0.55, 1.0, powder), 0.7 * (1.0 - loose * 0.7)) * mix(1.0, 0.36, firm) * tSunVis;
        float hRel = isFlat > 0.5 ? clamp((p.y - baseY) / (size * 3.0), 0.0, 1.0) : clamp((p.y - A.y) / (size * 2.0) + 0.5, 0.0, 1.0);
        vec3 woolAlb = vec3(0.75, 0.68, 0.58) * mix(0.78, 1.0, hRel);
        vec3 albedo = mix(vec3(1.0), woolAlb, firm);
        vec3 cloudAmb = mix(uGroundBounce * 1.15 + vec3(0.14, 0.09, 0.19), uSkyAmbient * 1.25, hRel);
        vec3 woolAmb = mix(uGroundBounce * 1.1, uSkyAmbient * 1.1, hRel) * tAo * 0.78;
        vec3 amb = mix(cloudAmb, woolAmb, firm);
        vec3 S = albedo * (uSunColor * sun * mix(1.3, 0.62, loose) + amb);
        float sig = dens * ext;
        float Ts = exp(-sig * ds);
        float Tprev = objT;
        objCol += objT * S * (1.0 - Ts);
        objT *= Ts;
        objDepthAcc += t * (Tprev - objT);
      }
      t += ds;
    }

    float objA = (1.0 - objT) * objBlend;
    col += T * objCol * objBlend;
    depthAcc += T * objDepthAcc * objBlend;
    T *= (1.0 - objA);
  }

  float a = 1.0 - T;
  float tAvg = a > 1e-4 ? depthAcc / a : 0.0;
  if (a > 1e-4) {
    vec3 hp = ro + rd * tAvg;
    vec3 hazed = applyHaze(col / a, hp, ro);
    col = hazed * a;
  }
  outColor = vec4(col, a);
  outDepth = vec4(tAvg * cosF, a, 0.0, 1.0);
}
`;

// ---- Particles (3D Petting Hearts & Cloud Pop Puff Spheres) ----------------
const PARTICLE_VS = /*glsl*/`#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in vec4 aCol0;
layout(location=3) in vec4 aCol1;
layout(location=4) in vec4 aCol2;
layout(location=5) in vec4 aPosA;
uniform mat4 uVP;
out vec3 vW;
out vec3 vN;
out vec3 vCol;
out float vAlpha;
void main() {
  mat3 M = mat3(aCol0.xyz, aCol1.xyz, aCol2.xyz);
  vec3 wp = aPosA.xyz + M * aPos;
  vW = wp;
  vN = normalize(M * aNor);
  vCol = vec3(aCol0.w, aCol1.w, aCol2.w);
  vAlpha = aPosA.w;
  gl_Position = uVP * vec4(wp, 1.0);
}
`;

const PARTICLE_FS = /*glsl*/`#version 300 es
${GLSL_SHARED}
uniform vec3 uCamPos;
in vec3 vW;
in vec3 vN;
in vec3 vCol;
in float vAlpha;
layout(location = 0) out vec4 outColor;
void main() {
  if (vAlpha < 0.02) discard;
  vec3 N = normalize(vN);
  vec3 V = normalize(uCamPos - vW);
  float ndl = clamp(dot(N, uSunDir) * 0.55 + 0.45, 0.0, 1.0);
  vec3 lit = vCol * (uSkyAmbient * 0.8 + uSunColor * ndl * 0.35 + 0.35);
  lit += vec3(0.9, 0.65, 0.55) * pow(1.0 - max(dot(N, V), 0.0), 2.5) * 0.25;
  outColor = vec4(lit, vAlpha);
}
`;

// ---- Post-Processing: Composite Clouds + DoF CoC, Bokeh, Bloom, ACES -------
const COMP_FS = /*glsl*/`#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform sampler2D uSceneDepth;
uniform sampler2D uCloud;
uniform sampler2D uCloudDepth;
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

  vec4 cl = texture(uCloud, vUv);
  vec4 cd = texture(uCloudDepth, vUv);
  vec3 col = sc * (1.0 - cl.a) + cl.rgb;

  float zEff = zScene;
  if (cl.a > 0.05) {
    float zCloud = cd.r / max(cd.g, 1e-4);
    if (zCloud > 0.1) zEff = mix(zScene, zCloud, clamp(cl.a, 0.0, 1.0));
  }
  float coc = clamp(abs(zEff - uFocus) / max(zEff, 1.0) * uAperture * 2.4, 0.0, uMaxCoc);
  // Keep distant horizon clouds softly dreamy rather than smeared
  if (zEff > 110.0) coc = min(coc, 3.5);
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
  if (r < 0.35) {
    outColor = vec4(c0.rgb, 0.0);
    return;
  }
  vec3 acc = c0.rgb;
  float wsum = 1.0;
  const float GA = 2.39996323;
  for (int i = 1; i <= 16; i++) {
    float fi = float(i);
    float rad = sqrt(fi / 16.0) * r;
    float ang = fi * GA;
    vec2 off = vec2(cos(ang), sin(ang)) * rad * uTexel;
    vec4 s = texture(uColor, vUv + off);
    float w = 0.4 + 0.6 * smoothstep(0.05, 0.45, s.a);
    acc += s.rgb * w;
    wsum += w;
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
  vec3 c = vec3(0.0);
  c += texture(uSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  c += texture(uSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb;
  c += texture(uSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb;
  c += texture(uSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  c = max(c * 0.25, vec3(0.0));
  if (uThreshold > 0.0) {
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c *= smoothstep(uThreshold, uThreshold * 2.5, l);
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
  vec3 c = vec3(0.0);
  c += texture(uSrc, vUv + uTexel * vec2(-1.0, 0.0)).rgb;
  c += texture(uSrc, vUv + uTexel * vec2(1.0, 0.0)).rgb;
  c += texture(uSrc, vUv + uTexel * vec2(0.0, -1.0)).rgb;
  c += texture(uSrc, vUv + uTexel * vec2(0.0, 1.0)).rgb;
  outColor = vec4(c * 0.25 + texture(uBase, vUv).rgb, 1.0);
}
`;

const FINAL_FS = /*glsl*/`#version 300 es
precision highp float;
uniform sampler2D uSharp;
uniform sampler2D uBlur;
uniform sampler2D uBloom;
uniform float uExposure;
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
  col += texture(uBloom, vUv).rgb * 0.09;
  col *= uExposure;
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(col, col * vec3(0.92, 0.9, 1.12) + vec3(0.006, 0.004, 0.012), 1.0 - smoothstep(0.0, 0.35, l));
  col = aces(col);
  col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, 1.08);
  vec2 q = (vUv - 0.5) * uAspect;
  col *= 1.0 - 0.28 * smoothstep(0.35, 1.05, length(q));
  col = toSRGB(clamp(col, 0.0, 1.0));
  col += (hash(vUv * 1000.0 + fract(uTime) * 61.0) - 0.5) / 255.0 * 1.5;
  outColor = vec4(col, 1.0);
}
`;
