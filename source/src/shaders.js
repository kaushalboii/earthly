// ============================================================================
// GLSL 300 es Shaders for Three.js WebGL2 HDR Pipeline:
// - Woolgathering Exact Meadow Grass, Terrain, Daisies, GradeMeadow & Gusts
// - 24h Sky + Cratered Moon + Stars + 3D Perlin-Worley Volumetric Clouds
// - Skeletal-Skinned Samurai Material (USE_SKINNING)
// - Dynamic Shadow Map, Depth-of-Field Bokeh, 5-Level HDR Bloom & ACES
// ============================================================================

const GLSL_NOISE = /*glsl*/`
uniform float uTime;
uniform float uHours;
uniform float uSunVis;
uniform float uMoonVis;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec3 uSunColor;
uniform vec3 uSkyAmbient;
uniform vec3 uGroundBounce;
uniform vec3 uSkyTop;
uniform vec3 uSkyMid;
uniform vec3 uSkyHorSun;
uniform vec3 uSkyHorAway;
uniform vec3 uCloudCol;
uniform float uCloudCov;
uniform float uStarVis;
uniform vec2 uWindDir;
uniform vec2 uFocusXZ;
uniform vec3 uPoke;
uniform sampler2D uDynShadow;
uniform vec4 uDynBounds;

#ifndef PI
#define PI 3.14159265
#endif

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
float fbm3(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; }
  return s;
}

float moundG(vec2 p, vec2 c, vec2 r, float ang, float amp) {
  float ca = cos(ang), sa = sin(ang);
  vec2 d = p - c;
  vec2 uv = vec2((d.x * ca - d.y * sa) / r.x, (d.x * sa + d.y * ca) / r.y);
  return amp * exp(-dot(uv, uv));
}

float terrainYG(vec2 p) {
  float x = p.x, z = p.y;
  float y = 0.0;
  float rl = -5.8 - 0.1 * x + 0.55 * sin(x * 0.28 + 0.8);
  float fg = smoothstep(rl - 8.0, rl + 2.0, z);
  y += fg * (1.85 + 0.05 * x + 0.22 * sin(x * 0.35));

  float mid = smoothstep(-12.0, -56.0, z) * (1.0 - smoothstep(-58.0, -92.0, z));
  float bias = smoothstep(24.0, -34.0, x);
  y += mid * (1.1 + 3.0 * bias);

  y += moundG(p, vec2(-30.0, -52.0), vec2(22.0, 16.0), 0.3, 3.2);
  y += moundG(p, vec2(-12.0, -46.0), vec2(13.0, 11.0), -0.2, 1.35);
  y += moundG(p, vec2(-19.0, -30.0), vec2(11.0, 9.0), 0.4, 0.95);
  y += moundG(p, vec2(-4.0,  -31.0), vec2(10.0, 8.0), 0.1, -0.85);
  y += moundG(p, vec2(6.0,   -49.0), vec2(14.0, 11.0), -0.3, 1.65);
  y += moundG(p, vec2(17.0,  -36.0), vec2(12.0, 9.0), 0.2, 0.85);
  y += moundG(p, vec2(25.0,  -50.0), vec2(15.0, 11.0), -0.15, -0.75);

  float tussock = smoothstep(-6.0, -15.0, z) * (1.0 - smoothstep(-56.0, -78.0, z));
  y += tussock * (fbm3(p * 0.075 + vec2(4.2, -2.1)) - 0.48) * 2.1;
  y += tussock * (vnoise(p * 0.18 + vec2(-3.7, 6.4)) * 0.5 + vnoise(p * 0.365 - vec2(1.1, 2.7)) * 0.25 - 0.375) * 0.62;
  y -= 9.2 * smoothstep(-58.0, -96.0, z);

  y += moundG(p, vec2(-110.0, -148.0), vec2(86.0, 44.0), 0.36, 28.0);
  y += moundG(p, vec2(112.0,  -168.0), vec2(98.0, 52.0), -0.4, 28.0);
  y += moundG(p, vec2(-14.0,  -238.0), vec2(155.0, 58.0), 0.06, 29.0);
  y += moundG(p, vec2(200.0,  -300.0), vec2(128.0, 70.0), -0.2, 38.0);
  y += moundG(p, vec2(-220.0, -290.0), vec2(122.0, 64.0), 0.3, 36.0);

  float farRange = smoothstep(-330.0, -580.0, z);
  y += farRange * (68.0 + 20.0 * sin(x * 0.007 + 1.1) + 10.0 * sin(x * 0.019 + 0.3) + 5.0 * sin(x * 0.043 + 2.0));
  float crag = smoothstep(-75.0, -200.0, z);
  y += (fbm3(p * 0.045) - 0.5) * (0.55 + 3.0 * crag);
  float ridged = 1.0 - abs(fbm2(vec2(x * 0.018 + 5.0, z * 0.03 - 3.0)) * 2.0 - 1.0);
  y += crag * ridged * ridged * 4.5;
  return y;
}

vec3 terrainNG(vec2 p) {
  float e = 0.35;
  float hx = terrainYG(p - vec2(e, 0.0)) - terrainYG(p + vec2(e, 0.0));
  float hz = terrainYG(p - vec2(0.0, e)) - terrainYG(p + vec2(0.0, e));
  return normalize(vec3(hx, 2.0 * e, hz));
}

// Dynamic shadow + cloud patch light
vec2 groundLight(vec2 xz) {
  float cl = fbm3(xz * 0.0065 + vec2(-uTime * 0.004, uTime * 0.002));
  float sunVis = mix(0.62, 1.0, smoothstep(0.32, 0.64, cl));
  float ao = 1.0;
  vec2 duv = (xz - uDynBounds.xy) / uDynBounds.zw;
  if (all(greaterThan(duv, vec2(0.0))) && all(lessThan(duv, vec2(1.0)))) {
    vec2 dyn = texture(uDynShadow, duv).rg;
    sunVis *= dyn.r;
    ao *= dyn.g;
  }
  return vec2(sunVis, ao);
}

// Exact Woolgathering travelling wind front wave function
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
  vec3 hz = mix(uSkyHorAway, uSkyHorSun, sunSide);
  float yy = max(y, 1e-4);
  vec3 c = mix(hz, uSkyMid, smoothstep(0.0, 0.28, pow(yy, 0.8)));
  c = mix(c, uSkyTop, smoothstep(0.18, 0.9, yy));
  float m = max(mu, 0.0);
  c += uSunColor * 0.22 * pow(m, 6.0) * 0.55 * uSunVis;
  c += uSunColor * 0.32 * pow(m, 40.0) * 1.1 * uSunVis;
  c = mix(c, hz * 0.92, smoothstep(0.0, -0.2, y));
  return c;
}

// Exact Woolgathering meadow warm-emerald color grading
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
  hz += uSunColor * 0.14 * pow(max(dot(dir, uSunDir), 0.0), 8.0) * uSunVis;
  return mix(col, hz, amt);
}
`;

// ---- Dynamic Samurai Footprint Shadow/AO RT --------------------------------
const DYN_SHADOW_VS = /*glsl*/`
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID & 1) * 4 - 1, (gl_VertexID & 2) * 2 - 1);
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const DYN_SHADOW_FS = /*glsl*/`
precision highp float;
uniform vec4 uBounds;
uniform vec3 uSunDir;
uniform vec3 uSamurai; // x, z, yaw
in vec2 vUv;
out vec4 outColor;
void main() {
  vec2 xz = uBounds.xy + vUv * uBounds.zw;
  vec2 d = xz - uSamurai.xy;
  vec2 sd = normalize(max(abs(uSunDir.xz), vec2(1e-4)) * sign(uSunDir.xz + 1e-5));
  float sunEl = max(uSunDir.y, 0.18);
  float len = 1.65 / sunEl * 0.45;
  float along = dot(d, -sd);
  float across = dot(d, vec2(-sd.y, sd.x));
  float t = clamp(along / max(len, 0.4), 0.0, 1.0);
  float w = 0.34 * (1.0 - 0.55 * t);
  float body = smoothstep(w + 0.18, w - 0.12, abs(across)) * smoothstep(-0.25, 0.25, along) * smoothstep(len + 0.35, len - 0.35, along);
  float lit = 1.0 - 0.62 * body;
  float r = length(d) / 0.85;
  float ao = 1.0 - 0.52 * smoothstep(1.1, 0.15, r);
  outColor = vec4(lit, ao, 0.0, 1.0);
}
`;

// ---- Sky + Stars + Cratered Moon + Volumetric 3D Cloud Pass ----------------
const SKY_VS = /*glsl*/`
out vec2 vNdc;
void main() {
  vec2 p = vec2((gl_VertexID & 1) * 4 - 1, (gl_VertexID & 2) * 2 - 1);
  vNdc = p;
  gl_Position = vec4(p, 0.99999, 1.0);
}
`;

const SKY_FS = /*glsl*/`
${GLSL_NOISE}
uniform mat4 uInvVP;
uniform vec3 uCamPos;
in vec2 vNdc;
out vec4 outColor;

void main() {
  vec4 farW = uInvVP * vec4(vNdc, 1.0, 1.0);
  vec3 rd = normalize(farW.xyz / farW.w - uCamPos);
  vec3 col = skyColor(rd);

  // Twinkling nocturnal stars
  if (uStarVis > 0.01 && rd.y > 0.02) {
    vec2 sp = rd.xz / max(rd.y + 0.32, 0.32) * 130.0;
    vec2 id = floor(sp);
    vec2 f = fract(sp) - 0.5;
    float h = hash12(id);
    if (h > 0.985) {
      float twk = 0.55 + 0.45 * sin(uTime * 2.2 + h * 115.0);
      float st = exp(-dot(f, f) * 52.0) * smoothstep(0.02, 0.25, rd.y);
      col += mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.88, 0.72), fract(h * 37.0)) * st * twk * uStarVis * 1.45;
    }
  }

  // Sun disc + crisp glow
  if (uSunVis > 0.005) {
    float mu = dot(rd, uSunDir);
    col += uSunColor * smoothstep(0.9995, 0.99985, mu) * 16.0 * uSunVis;
  }

  // Cratered Full Moon
  if (uMoonVis > 0.005) {
    float angM = acos(clamp(dot(rd, uMoonDir), -1.0, 1.0));
    float rMoon = 0.044;
    float haloM = exp(-max(angM - rMoon, 0.0) * 18.0);
    col += vec3(0.32, 0.46, 0.62) * haloM * 0.35 * uMoonVis;
    float edgeM = 1.0 - smoothstep(rMoon * 0.96, rMoon * 1.05, angM);
    if (edgeM > 0.001) {
      vec3 mr = normalize(cross(vec3(0.0, 1.0, 0.0), uMoonDir));
      vec3 mu = cross(uMoonDir, mr);
      vec2 diskUV = vec2(dot(rd - uMoonDir, mr), dot(rd - uMoonDir, mu)) / rMoon;
      float sphereZ = sqrt(max(1.0 - dot(diskUV, diskUV), 0.01));
      float maria = fbm2(diskUV * 2.8 + vec2(1.4, -0.7));
      float fine = fbm3(diskUV * 8.5 + vec2(4.2, 2.1));
      vec3 surf = mix(vec3(0.62, 0.65, 0.68), vec3(1.45, 1.42, 1.32), smoothstep(0.32, 0.68, maria * 0.72 + fine * 0.28));
      col = mix(col, surf * (0.76 + 0.28 * pow(sphereZ, 0.28)), edgeM * uMoonVis);
    }
  }

  // Soft 3D raymarched cumulus & high cirrus veil matching Woolgathering atmosphere
  if (rd.y > 0.018) {
    float t0 = 210.0 / max(rd.y, 0.02);
    float t1 = 385.0 / max(rd.y, 0.02);
    float span = min(t1 - t0, 1200.0);
    const int STEPS = 10;
    float dt = span / float(STEPS);
    vec3 lightV = normalize(mix(uMoonDir, uSunDir, smoothstep(0.05, 0.25, uSunVis)));
    float cosTh = dot(rd, lightV);
    float g = 0.62;
    float hg = (1.0 - g * g) / (4.0 * PI * pow(max(1.0 + g * g - 2.0 * g * cosTh, 0.05), 1.5));
    float phase = mix(0.28, 0.92 * hg + 0.24, smoothstep(0.05, 0.25, uSunVis));
    float thresh = mix(0.60, 0.44, uCloudCov);
    vec2 drift = vec2(uTime * 8.0, uTime * 3.0);

    float trans = 1.0;
    vec3 accum = vec3(0.0);
    float jit = hash12(rd.xz * 417.3 + vec2(fract(uTime) * 19.7)) * dt * 0.5;
    vec3 baseAmb = mix(uSkyTop * 0.55 + uSkyMid * 0.45, uCloudCol * 0.62, 0.48);
    vec3 litCol = uCloudCol * 1.15 + uSunColor * (0.16 * pow(max(cosTh, 0.0), 4.0) * uSunVis);

    for (int i = 0; i < STEPS; i++) {
      if (trans < 0.03) break;
      float tm = t0 + (float(i) + 0.35) * dt + jit;
      vec3 p = rd * tm;
      float h = clamp((p.y - 210.0) / 175.0, 0.0, 1.0);
      float env = smoothstep(0.0, 0.22, h) * (1.0 - smoothstep(0.50, 1.0, h));
      if (env > 0.01) {
        vec2 q = p.xz * 0.0022 + drift * 0.0022 + vec2(h * 0.14, -h * 0.08);
        float shape = fbm2(q) * 0.76 + fbm3(q * 2.9 - vec2(h * 0.45, uTime * 0.015)) * 0.24;
        float dens = max(shape - thresh, 0.0) * 3.4 * env * (0.65 + 0.75 * uCloudCov);
        if (dens > 0.005) {
          vec3 pL = p + lightV * 36.0;
          float hL = clamp((pL.y - 210.0) / 175.0, 0.0, 1.0);
          vec2 qL = pL.xz * 0.0022 + drift * 0.0022 + vec2(hL * 0.14, -hL * 0.08);
          float dL = max(fbm3(qL) - thresh, 0.0) * 2.6 * smoothstep(0.0, 0.25, hL) * (1.0 - smoothstep(0.55, 1.0, hL));
          float sunTrans = exp(-dL * 1.8);
          float powder = 1.0 - exp(-dens * 1.9);
          vec3 stepScat = baseAmb * (0.72 + 0.28 * h) + litCol * sunTrans * phase * mix(0.65, 1.35, powder);
          float stepTrans = exp(-dens * dt * 0.010);
          accum += trans * stepScat * (1.0 - stepTrans);
          trans *= stepTrans;
        }
      }
    }
    float horFade = smoothstep(0.018, 0.16, rd.y);
    col = mix(col, accum / max(1.0 - trans, 0.001), (1.0 - trans) * horFade * 0.92);
  }

  outColor = vec4(col, 600.0);
}
`;

// ---- Terrain Shader (Woolgathering Velvet Meadow Floor & Hills) -------------
const TERRAIN_VS = /*glsl*/`
${GLSL_NOISE}
out vec3 vW;
out vec3 vN;
void main() {
  vec2 xz = position.xz + floor(uFocusXZ / 1.6) * 1.6;
  float y = terrainYG(xz);
  vW = vec3(xz.x, y, xz.y);
  vN = terrainNG(xz);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(vW, 1.0);
}
`;

const TERRAIN_FS = /*glsl*/`
${GLSL_NOISE}
in vec3 vW;
in vec3 vN;
out vec4 outColor;

float microRelief(vec2 p) {
  float a = vnoise(p * 0.14);
  float b = vnoise(p * 0.38 + vec2(11.3, 4.7));
  float c = vnoise(p * 1.15 + vec2(3.1, 19.4));
  return a * 0.5 + b * 0.32 + c * 0.18;
}

void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float d = distance(vW, cameraPosition);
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

  vec3 lightDir = normalize(mix(uMoonDir, uSunDir, smoothstep(0.05, 0.25, uSunVis)));
  float ndl = dot(N, lightDir);
  float wrap = clamp((ndl + 0.26) / 1.26, 0.0, 1.0);
  float facing = clamp(dot(N, V), 0.0, 1.0);
  float velvet = pow(max(1.0 - facing, 1e-4), 2.2) * (1.0 - steep);
  float toward = pow(clamp(dot(-V, lightDir), 0.0, 1.0), 3.0);
  float sheen = velvet * (0.28 + 0.48 * toward);
  vec3 sun = uSunColor * sunVis;
  float amb = 0.28 + 0.72 * ao;
  vec3 skyF = (uSkyAmbient * 1.12 + uGroundBounce * 0.42) * amb;
  vec3 col = alb * (skyF + sun * wrap * 0.85 + sun * sheen * 0.55);
  col = applyHaze(col, vW, cameraPosition);
  outColor = vec4(col, clamp(d, 0.0, 600.0));
}
`;

// ---- Exact Woolgathering Grass Shader (Instanced + Toroidal Wrap) ----------
const GRASS_VS = /*glsl*/`
${GLSL_NOISE}
in vec3 aRoot;   // x, span, z
in vec4 aShape;  // H, W, yaw, lean
in vec4 aMotion; // outAng, seed, shadePacked, clumpPhase

out vec3 vN;
out vec3 vW;
out float vT;
out float vShade;
out float vGust;
out vec2 vLight;

void main() {
  float side = position.x;
  float t = clamp(position.y, 0.0, 1.0);
  float span = aRoot.y;

  // Seamless toroidal wrap around focus XZ + exact terrain elevation
  float wx = uFocusXZ.x + (fract((aRoot.x - uFocusXZ.x) / span + 0.5) * span - 0.5 * span);
  float wz = uFocusXZ.y + (fract((aRoot.z - uFocusXZ.y) / span + 0.5) * span - 0.5 * span);
  float wy = terrainYG(vec2(wx, wz)) - 0.02;
  vec3 root = vec3(wx, wy, wz);

  float camDist = length(root - cameraPosition);
  float fade = 1.0 - smoothstep(span * 0.36, span * 0.49, camDist);

  float H = aShape.x * fade;
  float W = aShape.y * fade;
  vec2 bladeSide = vec2(cos(aShape.z), sin(aShape.z));
  float lean = clamp(aShape.w, 0.1, 1.05);
  vec2 radial = vec2(cos(aMotion.x), sin(aMotion.x));
  float seed = aMotion.y;
  float clumpPhase = aMotion.w;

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
    rawBend += normalize(toPoke) * (1.0 - pokeD / 2.2) * uPoke.z * 0.95;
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
  vShade = aMotion.z;
  vGust = g * 0.78 + wind * 0.15;
  vLight = groundLight(root.xz);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const GRASS_FS = /*glsl*/`
${GLSL_NOISE}
in vec3 vN;
in vec3 vW;
in float vT;
in float vShade;
in float vGust;
in vec2 vLight;
out vec4 outColor;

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
  vec3 toCam = cameraPosition - vW;
  float dist = length(toCam);
  vec3 V = dist > 1e-4 ? toCam / dist : vec3(0.0, 0.0, 1.0);
  if (dot(N, V) < 0.0) N = -N;
  vec3 L = normalize(mix(uMoonDir, uSunDir, smoothstep(0.05, 0.25, uSunVis)));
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
  col = applyHaze(col, vW, cameraPosition);
  outColor = vec4(col, clamp(dist, 0.0, 600.0));
}
`;

// ---- Exact Woolgathering Meadow Daisies (Stem + Blossom Petals) -------------
const DAISY_VS = /*glsl*/`
${GLSL_NOISE}
in float aPart;
in vec3 aRoot;
in vec4 aParams; // stem height, head radius, seed, pink tint

out vec2 vQ;
out float vPart;
out vec3 vW;
out vec3 vN;
out vec2 vLight;
out float vT;
out vec2 vSeed;

void main() {
  float H = aParams.x;
  float S = aParams.y;
  float seed = aParams.z;
  float span = aRoot.y;

  float wx = uFocusXZ.x + (fract((aRoot.x - uFocusXZ.x) / span + 0.5) * span - 0.5 * span);
  float wz = uFocusXZ.y + (fract((aRoot.z - uFocusXZ.y) / span + 0.5) * span - 0.5 * span);
  float wy = terrainYG(vec2(wx, wz)) - 0.01;
  vec3 root = vec3(wx, wy, wz);
  float camDist = length(root - cameraPosition);
  float fade = 1.0 - smoothstep(span * 0.36, span * 0.49, camDist);

  float g = gustAt(root.xz, uTime);
  float wind = 0.1 + g * 0.85;
  vec2 own = vec2(sin(seed * 31.0), cos(seed * 31.0)) * 0.14;
  vec2 bend = uWindDir * (0.04 + wind * 0.32) + own;
  bend += vec2(-uWindDir.y, uWindDir.x) * sin(uTime * (3.0 + seed * 2.0) + seed * 40.0) * 0.04 * (0.3 + g);

  vec2 toPoke = root.xz - uPoke.xy;
  float pokeD = length(toPoke);
  if (pokeD < 2.2 && pokeD > 0.001 && uPoke.z > 0.01) {
    bend += normalize(toPoke) * (1.0 - pokeD / 2.2) * uPoke.z * 0.75;
  }
  float bl = length(bend);

  float t = aPart < 0.5 ? position.y : 1.0;
  vec3 p = root + vec3(bend.x, 0.0, bend.y) * (H * fade) * t * t;
  p.y += (H * fade) * t * (1.0 - 0.3 * bl * t);
  vec3 toCam = normalize(cameraPosition - p);

  if (aPart < 0.5) {
    vec3 sideV = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
    p += sideV * position.x * 0.0024 * (1.0 + camDist * 0.04) * fade;
    vN = toCam;
    vQ = vec2(position.x, t);
  } else {
    vec3 n = normalize(vec3(bend.x * 1.6, 1.0, bend.y * 1.6) + toCam * 0.5 + uSunDir * 0.25);
    vec3 a = normalize(cross(n, vec3(0.0, 0.0, 1.0)));
    vec3 b = cross(n, a);
    p += (a * position.x + b * position.y) * S * fade;
    vN = n;
    vQ = position.xy;
  }
  vPart = aPart;
  vT = t;
  vW = p;
  vSeed = vec2(seed, aParams.w);
  vLight = groundLight(root.xz);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const DAISY_FS = /*glsl*/`
${GLSL_NOISE}
in vec2 vQ;
in float vPart;
in vec3 vW;
in vec3 vN;
in vec2 vLight;
in float vT;
in vec2 vSeed;
out vec4 outColor;

void main() {
  float sunVis = vLight.x;
  float ao = vLight.y;
  float dist = distance(vW, cameraPosition);
  vec3 L = normalize(mix(uMoonDir, uSunDir, smoothstep(0.05, 0.25, uSunVis)));
  vec3 sun = uSunColor * sunVis * (0.25 + 0.75 * ao);
  vec3 skyF = (uSkyAmbient + uGroundBounce * 0.4) * (0.3 + 0.7 * ao);

  if (vPart < 0.5) {
    vec3 stem = gradeMeadow(vec3(0.06, 0.145, 0.024)) * mix(0.25, 1.0, vT);
    vec3 col = applyHaze(stem * (skyF + sun * 0.65), vW, cameraPosition);
    outColor = vec4(col, clamp(dist, 0.0, 600.0));
    return;
  }
  float r = length(vQ);
  float a = atan(vQ.y, vQ.x) + vSeed.x * 6.283;
  float nPet = 11.0 + floor(vSeed.x * 3.0);
  float pet = abs(cos(a * nPet * 0.5));
  float outerR = 0.56 + 0.40 * pow(pet, 0.55);
  if (r > outerR) discard;

  float disc = 1.0 - smoothstep(0.20, 0.30, r);
  float notch = smoothstep(0.30, 0.50, r) * (1.0 - smoothstep(0.18, 0.48, pet));
  if (r > 0.32 && notch > 0.55) discard;

  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float ndl = max(dot(N, L), 0.0);
  float back = pow(clamp(dot(-V, L), 0.0, 1.0), 2.5);
  vec3 white = vec3(0.96, 0.94, 0.88) * mix(0.84, 1.02, smoothstep(0.28, 0.75, r));
  white = mix(white, vec3(0.92, 0.46, 0.54), vSeed.y * smoothstep(0.45, 0.90, r) * 0.45);
  vec3 gold = vec3(0.98, 0.72, 0.12) * (0.78 + 0.28 * vnoise(vQ * 22.0));
  vec3 alb = mix(white, gold, disc);
  vec3 col = alb * (skyF * 0.95 + sun * (0.45 + 0.65 * ndl + back * 0.35 * (1.0 - disc)));
  col = applyHaze(col, vW, cameraPosition);
  outColor = vec4(col, clamp(dist, 0.0, 600.0));
}
`;

// ---- Skeletal-Rigged Samurai Shader (Hardware USE_SKINNING + HDR Lit) ------
const SAMURAI_VS = /*glsl*/`
${GLSL_NOISE}
in vec2 aMat;
out vec3 vW;
out vec3 vN;
out vec3 vCol;
out vec2 vMat;

#include <skinning_pars_vertex>

void main() {
  vec3 objectNormal = normal;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  vec3 transformed = position;
  #include <skinning_vertex>

  vec4 wPos = modelMatrix * vec4(transformed, 1.0);
  vW = wPos.xyz;
  vN = normalize(mat3(modelMatrix) * objectNormal);
  vCol = color;
  vMat = aMat;
  gl_Position = projectionMatrix * viewMatrix * wPos;
}
`;

const SAMURAI_FS = /*glsl*/`
${GLSL_NOISE}
in vec3 vW;
in vec3 vN;
in vec3 vCol;
in vec2 vMat;
out vec4 outColor;

void main() {
  vec3 N = normalize(vN);
  vec3 toCam = cameraPosition - vW;
  float dist = length(toCam);
  vec3 V = dist > 1e-4 ? toCam / dist : vec3(0.0, 0.0, 1.0);
  vec3 L = normalize(mix(uMoonDir, uSunDir, smoothstep(0.05, 0.25, uSunVis)));

  float ndl = max(dot(N, L), 0.0);
  float wrap = clamp((dot(N, L) + 0.22) / 1.22, 0.0, 1.0);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 32.0) * vMat.x;
  float rimUp = smoothstep(-0.2, 0.35, N.y);
  float rim = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 4.5) * vMat.y * (0.25 + 0.85 * pow(max(dot(-V, L), 0.0), 2.5)) * rimUp;

  vec3 skyF = (uSkyAmbient * 1.15 + uGroundBounce * 0.65) * (0.45 + 0.55 * (0.5 + 0.5 * N.y));
  vec3 lit = vCol * (skyF + uSunColor * wrap * 0.65) + uSunColor * spec * 0.35 + uSunColor * rim * 0.35;
  lit = applyHaze(lit, vW, cameraPosition);
  outColor = vec4(lit, clamp(dist, 0.0, 600.0));
}
`;

// ---- Circling Silhouette Birds ---------------------------------------------
const BIRD_VS = /*glsl*/`
${GLSL_NOISE}
in vec4 aCenterR;
in vec4 aInfo;
out vec3 vW;
void main() {
  float ang = aInfo.x + uTime * aInfo.y;
  vec3 pos = aCenterR.xyz + vec3(
    cos(ang) * aCenterR.w,
    sin(ang * 1.7 + aInfo.x) * 3.5,
    sin(ang) * aCenterR.w * 0.35
  );
  float flap = sin(uTime * aInfo.w + aInfo.x * 7.0) * 0.48;
  float sc = aInfo.z;
  vec3 loc = position * sc;
  if (abs(position.x) > 0.5) loc.y = flap * sc;
  vec3 tang = normalize(vec3(-sin(ang), 0.0, cos(ang) * 0.35));
  vec3 side = normalize(cross(tang, vec3(0.0, 1.0, 0.0)));
  vec3 wPos = pos + side * loc.x + vec3(0.0, loc.y, 0.0) + tang * loc.z;
  vW = wPos;
  gl_Position = projectionMatrix * viewMatrix * vec4(wPos, 1.0);
}
`;

const BIRD_FS = /*glsl*/`
${GLSL_NOISE}
in vec3 vW;
out vec4 outColor;
void main() {
  float dist = distance(vW, cameraPosition);
  vec3 col = applyHaze(vec3(0.03, 0.032, 0.04), vW, cameraPosition);
  outColor = vec4(col, clamp(dist, 0.0, 600.0));
}
`;

// ---- HDR Post-Processing: DoF CoC Bokeh, 5-Level Bloom, ACES & Grade -------
const FULLSCREEN_VS = /*glsl*/`
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID & 1) * 4 - 1, (gl_VertexID & 2) * 2 - 1);
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const COC_FS = /*glsl*/`
precision highp float;
uniform sampler2D uScene;
uniform float uFocusDist;
uniform float uAperture;
uniform float uMaxCoc;
in vec2 vUv;
out vec4 outColor;
void main() {
  vec4 sc = texture(uScene, vUv);
  float z = sc.a > 0.1 ? sc.a : 600.0;
  float coc = clamp(abs(z - uFocusDist) / max(z, 1.0) * uAperture * 2.2, 0.0, uMaxCoc);
  if (z > 120.0) coc = min(coc, 3.2);
  outColor = vec4(sc.rgb, coc / max(uMaxCoc, 1.0));
}
`;

const BOKEH_FS = /*glsl*/`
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
    vec4 s = texture(uColor, vUv + vec2(cos(ang), sin(ang)) * rad * uTexel);
    float w = 0.4 + 0.6 * smoothstep(0.05, 0.45, s.a);
    acc += s.rgb * w;
    wsum += w;
  }
  outColor = vec4(acc / wsum, smoothstep(0.06, 0.45, c0.a));
}
`;

const BLOOM_DOWN_FS = /*glsl*/`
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
    c *= smoothstep(uThreshold, uThreshold * 2.5, l);
  }
  outColor = vec4(c, 1.0);
}
`;

const BLOOM_UP_FS = /*glsl*/`
precision highp float;
uniform sampler2D uSrc;
uniform sampler2D uBase;
uniform vec2 uTexel;
in vec2 vUv;
out vec4 outColor;
void main() {
  vec3 c = texture(uSrc, vUv + uTexel * vec2(-1.0,  0.0)).rgb
         + texture(uSrc, vUv + uTexel * vec2( 1.0,  0.0)).rgb
         + texture(uSrc, vUv + uTexel * vec2( 0.0, -1.0)).rgb
         + texture(uSrc, vUv + uTexel * vec2( 0.0,  1.0)).rgb;
  outColor = vec4(c * 0.25 + texture(uBase, vUv).rgb, 1.0);
}
`;

const FINAL_FS = /*glsl*/`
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
  col *= 1.0 - 0.26 * smoothstep(0.35, 1.05, length(q));
  col = toSRGB(clamp(col, 0.0, 1.0));
  col += (hash(vUv * 1000.0 + fract(uTime) * 61.0) - 0.5) / 255.0 * 1.5;
  outColor = vec4(col, 1.0);
}
`;

export {
  DYN_SHADOW_VS, DYN_SHADOW_FS,
  SKY_VS, SKY_FS,
  TERRAIN_VS, TERRAIN_FS,
  GRASS_VS, GRASS_FS,
  DAISY_VS, DAISY_FS,
  SAMURAI_VS, SAMURAI_FS,
  BIRD_VS, BIRD_FS,
  FULLSCREEN_VS, COC_FS, BOKEH_FS, BLOOM_DOWN_FS, BLOOM_UP_FS, FINAL_FS,
};
