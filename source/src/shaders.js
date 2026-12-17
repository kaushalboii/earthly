// ============================================================================
// GLSL 300 es Shaders: Golden-Hour Sky, Meadow Terrain, Grass, Clouds & Sheep
// ============================================================================
const GLSL_COMMON = /*glsl*/`
precision highp float;

vec3 tonemap(vec3 c) {
  // Warm filmic curve preserving golden-hour highlights
  c *= 1.02;
  vec3 a = c * (c + 0.0245786) - 0.000090537;
  vec3 b = c * (0.983729 * c + 0.4329510) + 0.238081;
  c = clamp(a / b, 0.0, 1.0);
  return pow(c, vec3(1.0 / 2.2));
}

vec3 evalSky(vec3 rd, vec3 sunDir) {
  float y = clamp(rd.y, -0.15, 1.0);
  float horizon = pow(1.0 - clamp(abs(y), 0.0, 1.0), 4.2);
  float lowBand = pow(1.0 - clamp(max(y, 0.0), 0.0, 1.0), 2.1);

  vec3 zenith = vec3(0.18, 0.30, 0.62);
  vec3 midSky = vec3(0.42, 0.53, 0.78);
  vec3 horizCol = vec3(0.96, 0.74, 0.56);
  vec3 peachGlow = vec3(1.08, 0.66, 0.40);

  vec3 col = mix(midSky, zenith, smoothstep(0.06, 0.72, max(y, 0.0)));
  col = mix(col, horizCol, lowBand * 0.85);

  float sunCos = max(dot(rd, sunDir), 0.0);
  float sunAzimuth = max(dot(normalize(vec3(rd.x, 0.0, rd.z)), normalize(vec3(sunDir.x, 0.0, sunDir.z))), 0.0);
  col += peachGlow * (pow(sunCos, 4.0) * 0.48 + pow(sunAzimuth, 3.0) * horizon * 0.42);
  col += vec3(1.25, 0.88, 0.55) * pow(sunCos, 24.0) * 0.55;
  // Soft golden sun disc
  float disc = smoothstep(0.99925, 0.99968, sunCos);
  col += vec3(2.8, 2.2, 1.55) * disc;
  return col;
}

vec3 applyHaze(vec3 col, vec3 rd, vec3 sunDir, float dist) {
  float fog = 1.0 - exp(-max(dist - 16.0, 0.0) * 0.0085);
  vec3 skyCol = evalSky(normalize(vec3(rd.x, max(rd.y, 0.015), rd.z)), sunDir);
  return mix(col, skyCol, clamp(fog, 0.0, 0.96));
}
`;

const SKY_VS = /*glsl*/`#version 300 es
out vec2 vNdc;
void main() {
  vec2 p = vec2((gl_VertexID & 1) * 4 - 1, (gl_VertexID & 2) * 2 - 1);
  vNdc = p;
  gl_Position = vec4(p, 0.99999, 1.0);
}
`;

const SKY_FS = /*glsl*/`#version 300 es
${GLSL_COMMON}
in vec2 vNdc;
uniform mat4 uInvVP;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform float uTime;
out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i), b = hash21(i + vec2(1, 0));
  float c = hash21(i + vec2(0, 1)), d = hash21(i + vec2(1, 1));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  vec4 farW = uInvVP * vec4(vNdc, 1.0, 1.0);
  vec3 rd = normalize(farW.xyz / farW.w - uCamPos);
  vec3 col = evalSky(rd, uSunDir);

  // Subtle high-altitude wispy cirrus streaks
  if (rd.y > 0.04) {
    vec2 uv = rd.xz / (rd.y + 0.18) * 1.4 + vec2(uTime * 0.008, -uTime * 0.003);
    float w = vnoise(uv * 1.8) * 0.6 + vnoise(uv * 4.2 + 3.1) * 0.4;
    float streak = smoothstep(0.56, 0.86, w) * smoothstep(0.04, 0.25, rd.y) * smoothstep(0.85, 0.22, rd.y);
    float sunWarm = pow(max(dot(rd, uSunDir), 0.0), 3.0);
    vec3 cirrus = mix(vec3(0.95, 0.84, 0.82), vec3(1.18, 0.86, 0.64), sunWarm);
    col = mix(col, cirrus, streak * 0.22);
  }

  fragColor = vec4(tonemap(col), 1.0);
}
`;

// Dynamic ground field (shadow + grass push) splat shader
const FIELD_VS = /*glsl*/`#version 300 es
layout(location=0) in vec2 aQuad;
layout(location=1) in vec4 aSplat; // xz, radius, strength
layout(location=2) in vec2 aPush;  // pushXZ
uniform vec4 uFieldBounds; // minX, minZ, invSizeX, invSizeZ
out vec2 vUv;
out float vStrength;
out vec2 vPush;
void main() {
  vec2 worldXZ = aSplat.xy + aQuad * aSplat.z;
  vec2 uv = (worldXZ - uFieldBounds.xy) * uFieldBounds.zw;
  vUv = aQuad;
  vStrength = aSplat.w;
  vPush = aPush;
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}
`;

const FIELD_FS = /*glsl*/`#version 300 es
precision highp float;
in vec2 vUv;
in float vStrength;
in vec2 vPush;
out vec4 fragColor;
void main() {
  float d = length(vUv);
  if (d > 1.0) discard;
  float fall = pow(1.0 - d * d, 1.8);
  // R = shadow darkness, GB = radial push encoded around 0.5
  vec2 dir = d > 0.01 ? normalize(vUv) * 0.65 + vPush * 0.35 : vPush;
  vec2 pushEnc = dir * fall * vStrength * 0.5 + 0.5;
  fragColor = vec4(fall * vStrength, pushEnc.x, pushEnc.y, 1.0);
}
`;

const TERRAIN_VS = /*glsl*/`#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
uniform mat4 uVP;
out vec3 vPos;
out vec3 vNor;
void main() {
  vPos = aPos;
  vNor = aNor;
  gl_Position = uVP * vec4(aPos, 1.0);
}
`;

const TERRAIN_FS = /*glsl*/`#version 300 es
${GLSL_COMMON}
in vec3 vPos;
in vec3 vNor;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyAmbient;
uniform vec3 uGroundBounce;
uniform sampler2D uFieldTex;
uniform vec4 uFieldBounds;
out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(234.12, 567.89));
  p += dot(p, p + 31.7);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1, 0)), f.x),
    mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x),
    f.y
  );
}

void main() {
  vec3 N = normalize(vNor);
  vec3 V = normalize(uCamPos - vPos);
  float dist = length(uCamPos - vPos);

  float patch1 = vnoise(vPos.xz * 0.085);
  float patch2 = vnoise(vPos.xz * 0.34);
  vec3 baseGrass = vec3(0.125, 0.285, 0.042);
  vec3 warmMeadow = vec3(0.24, 0.36, 0.058);
  vec3 albedo = mix(baseGrass, warmMeadow, patch1 * 0.7 + patch2 * 0.3);

  // Subtle darker olive on distant slopes
  float farFade = smoothstep(32.0, 110.0, dist);
  albedo = mix(albedo, vec3(0.11, 0.20, 0.075), farFade * 0.48);

  // Dynamic soft shadow under sheep & falling wool
  vec2 fuv = (vPos.xz - uFieldBounds.xy) * uFieldBounds.zw;
  float sh = 0.0;
  if (all(greaterThan(fuv, vec2(0.0))) && all(lessThan(fuv, vec2(1.0)))) {
    sh = clamp(texture(uFieldTex, fuv).r, 0.0, 1.0);
  }

  float ndl = max(dot(N, uSunDir), 0.0);
  float wrap = clamp((dot(N, uSunDir) + 0.35) / 1.35, 0.0, 1.0);
  vec3 skyAmb = mix(uGroundBounce, uSkyAmbient, N.y * 0.5 + 0.5);
  float sunVis = 1.0 - sh * 0.62;

  vec3 col = albedo * (skyAmb * (1.0 - sh * 0.28) + uSunColor * (ndl * 0.55 + wrap * 0.25) * sunVis);
  // Subtle sunlit sheen on hilltops
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * max(dot(-V, uSunDir), 0.0);
  col += vec3(0.32, 0.26, 0.08) * rim * 0.35;

  col = applyHaze(col, normalize(vPos - uCamPos), uSunDir, dist);
  fragColor = vec4(tonemap(col), 1.0);
}
`;

const GRASS_VS = /*glsl*/`#version 300 es
layout(location=0) in vec2 aBlade;    // x (-1..1 width), y (0..1 height)
layout(location=1) in vec4 aInstPos;  // x, y, z, seed
layout(location=2) in vec4 aInstMisc; // height, yaw, stiffness, flowerType

uniform mat4 uVP;
uniform vec3 uCamPos;
uniform vec2 uWindDir;
uniform float uTime;
uniform sampler2D uFieldTex;
uniform vec4 uFieldBounds;
uniform vec3 uPoke; // x, z, activeStrength

out float vH;
out float vSeed;
out float vFlower;
out float vShadow;
out vec3 vWorldPos;
out vec3 vNormal;

void main() {
  float h = aBlade.y;
  vH = h;
  vSeed = aInstPos.w;
  vFlower = aInstMisc.w;

  vec3 root = aInstPos.xyz;
  float bladeH = aInstMisc.x;
  float yaw = aInstMisc.y;
  float stiff = aInstMisc.z;

  // Tapered ribbon width
  float w = (1.0 - pow(h, 1.35)) * (vFlower > 0.5 ? 0.042 : 0.026);
  if (vFlower > 0.5 && h > 0.72) {
    w = sin((h - 0.72) / 0.28 * 3.14159) * 0.065;
  }

  // Rolling golden-hour meadow wind gusts
  float gustPhase = dot(root.xz, uWindDir) * 0.22 - uTime * 1.65;
  float gust = sin(gustPhase) * 0.5 + 0.5;
  float gust2 = sin(dot(root.xz, vec2(-uWindDir.y, uWindDir.x)) * 0.35 - uTime * 1.15 + aInstPos.w * 2.0);
  float flutter = sin(uTime * 4.4 + aInstPos.w * 17.3 + h * 2.1) * 0.14;
  float bendAmt = (0.18 + gust * 0.48 + gust2 * 0.16 + flutter) * stiff;

  // Sheep shadow & parting field
  vec2 fuv = (root.xz - uFieldBounds.xy) * uFieldBounds.zw;
  vec2 push = vec2(0.0);
  float sh = 0.0;
  if (all(greaterThan(fuv, vec2(0.0))) && all(lessThan(fuv, vec2(1.0)))) {
    vec4 fld = texture(uFieldTex, fuv);
    sh = clamp(fld.r, 0.0, 1.0);
    push = (fld.gb - 0.5) * 2.0;
  }
  vShadow = sh;

  // Gentle cursor breeze poke
  vec2 toPoke = root.xz - uPoke.xy;
  float pokeD = length(toPoke);
  if (pokeD < 2.6 && pokeD > 0.001 && uPoke.z > 0.01) {
    push += normalize(toPoke) * (1.0 - pokeD / 2.6) * uPoke.z * 0.85;
  }

  vec2 bendXZ = uWindDir * bendAmt + push * 0.58;
  float bendPow = h * h;
  float lift = sqrt(max(0.15, 1.0 - min(0.82, dot(bendXZ, bendXZ) * 0.35)));

  vec3 side = vec3(cos(yaw), 0.0, sin(yaw));
  vec3 pos = root;
  pos.x += side.x * aBlade.x * w + bendXZ.x * bladeH * bendPow;
  pos.z += side.z * aBlade.x * w + bendXZ.y * bladeH * bendPow;
  pos.y += h * bladeH * lift - sh * 0.08 * h;

  vWorldPos = pos;
  vec3 tangent = normalize(vec3(bendXZ.x * 0.65, 1.0, bendXZ.y * 0.65));
  vNormal = normalize(cross(side, tangent));
  if (dot(vNormal, uCamPos - pos) < 0.0) vNormal = -vNormal;

  gl_Position = uVP * vec4(pos, 1.0);
}
`;

const GRASS_FS = /*glsl*/`#version 300 es
${GLSL_COMMON}
in float vH;
in float vSeed;
in float vFlower;
in float vShadow;
in vec3 vWorldPos;
in vec3 vNormal;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyAmbient;
uniform vec3 uGroundBounce;
out vec4 fragColor;

void main() {
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 N = normalize(vNormal);
  float dist = length(uCamPos - vWorldPos);

  vec3 rootCol = vec3(0.065, 0.165, 0.024);
  vec3 tipCol = mix(vec3(0.24, 0.44, 0.062), vec3(0.38, 0.48, 0.08), fract(vSeed * 7.13));
  vec3 col = mix(rootCol, tipCol, smoothstep(0.05, 0.95, vH));

  // Tiny meadow wildflowers on occasional tall tips
  if (vFlower > 0.5 && vH > 0.72) {
    vec3 f1 = vec3(0.98, 0.93, 0.72); // cream daisy
    vec3 f2 = vec3(0.98, 0.78, 0.25); // buttercup
    vec3 f3 = vec3(0.90, 0.86, 0.99); // pale clover
    vec3 fl = vFlower < 1.5 ? f1 : (vFlower < 2.5 ? f2 : f3);
    col = mix(col, fl, smoothstep(0.72, 0.84, vH));
  }

  float ao = mix(0.34, 1.0, pow(vH, 0.65));
  float sunVis = 1.0 - vShadow * 0.64;
  float ndl = clamp(dot(N, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
  // Warm golden-hour subsurface translucency through grass blades
  float sss = pow(max(dot(-V, uSunDir), 0.0), 3.0) * vH;
  vec3 amb = mix(uGroundBounce, uSkyAmbient, 0.4 + 0.6 * vH);

  vec3 lit = col * ao * (amb * (1.0 - vShadow * 0.25) + uSunColor * (ndl * 0.42 + 0.16) * sunVis);
  lit += col * uSunColor * sss * 0.68 * sunVis;

  lit = applyHaze(lit, normalize(vWorldPos - uCamPos), uSunDir, dist);
  fragColor = vec4(tonemap(lit), 1.0);
}
`;

// Unified volumetric-feeling puff shader:
// type 0 = cloud puff (soft feathered alpha + golden rim)
// type 1 = wool puff (firms up from cloud -> curly opaque wool as condense 0..1)
// type 2 = distant tree foliage puff
const PUFF_VS = /*glsl*/`#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;

// Instanced puff attributes
layout(location=2) in vec4 aCenterR;   // world xyz, radius
layout(location=3) in vec4 aParams;    // seed, type (0=cloud,1=wool,2=tree), condense (0..1), highlight

uniform mat4 uVP;
uniform float uTime;

out vec3 vWorldPos;
out vec3 vNor;
out vec3 vLocal;
out float vSeed;
out float vType;
out float vCondense;
out float vHighlight;

void main() {
  float r = aCenterR.w;
  float seed = aParams.x;
  float typ = aParams.y;
  float cond = aParams.z;

  // Organic pillowy lumpiness (stronger when loose cloud, finer curls when wool)
  float lumpFreq = mix(2.2, 4.6, cond);
  float lumpAmp = mix(0.16, 0.11, cond);
  float w1 = sin(aPos.x * lumpFreq + seed * 3.1 + uTime * (1.0 - cond) * 0.35)
           * cos(aPos.y * lumpFreq * 1.1 - seed * 2.3)
           * sin(aPos.z * lumpFreq + seed * 1.7);
  float w2 = sin((aPos.x + aPos.z) * 5.2 + seed * 7.7) * 0.045 * cond;
  float disp = 1.0 + w1 * lumpAmp + w2;

  vec3 localP = aPos * disp;
  vec3 worldP = aCenterR.xyz + localP * r;

  vWorldPos = worldP;
  vNor = normalize(aNor + localP * 0.25);
  vLocal = aPos;
  vSeed = seed;
  vType = typ;
  vCondense = cond;
  vHighlight = aParams.w;

  gl_Position = uVP * vec4(worldP, 1.0);
}
`;

const PUFF_FS = /*glsl*/`#version 300 es
${GLSL_COMMON}
in vec3 vWorldPos;
in vec3 vNor;
in vec3 vLocal;
in float vSeed;
in float vType;
in float vCondense;
in float vHighlight;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyAmbient;
uniform float uTime;

out vec4 fragColor;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i), hash31(i + vec3(1,0,0)), f.x),
        mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
        mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
    f.z
  );
}

void main() {
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 N = normalize(vNor);
  float dist = length(uCamPos - vWorldPos);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);

  // Distant tree foliage
  if (vType > 1.5) {
    float ndl = clamp(dot(N, uSunDir) * 0.55 + 0.45, 0.0, 1.0);
    float up = N.y * 0.5 + 0.5;
    vec3 leafDark = vec3(0.06, 0.13, 0.04);
    vec3 leafSun = vec3(0.24, 0.34, 0.07);
    vec3 col = mix(leafDark, leafSun, ndl * 0.7 + up * 0.3);
    col = col * (uSkyAmbient * 0.65 + uSunColor * ndl * 0.45);
    col = applyHaze(col, normalize(vWorldPos - uCamPos), uSunDir, dist);
    fragColor = vec4(tonemap(col), 1.0);
    return;
  }

  // Cloud (condense = 0) -> Fluffy Sheep Wool (condense = 1)
  float cond = vType < 0.5 ? 0.0 : clamp(vCondense, 0.0, 1.0);

  // Curly wool micro-texture as condensation increases
  float curl = noise3(vLocal * 7.5 + vec3(vSeed * 4.1));
  float curl2 = noise3(vLocal * 15.0 - vec3(vSeed * 2.7));
  float woolTex = mix(0.0, (curl * 0.65 + curl2 * 0.35 - 0.5) * 0.28, cond);

  float sunWrap = clamp((dot(N, uSunDir) + 0.55) / 1.55 + woolTex, 0.0, 1.0);
  float backLight = pow(max(dot(-V, uSunDir), 0.0), 3.0) * (1.0 - ndv * 0.7);
  float topLight = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);

  // Cloud palette: warm cream-peach sunlit tops + soft periwinkle undersides
  vec3 cloudBase = mix(vec3(0.54, 0.60, 0.80), vec3(1.04, 0.94, 0.86), sunWrap * 0.78 + topLight * 0.22);
  cloudBase += vec3(1.15, 0.74, 0.44) * backLight * 0.55;
  cloudBase += vec3(0.18, 0.14, 0.10) * vHighlight;

  // Wool palette: creamy warm white + soft golden rim + lavender bounce shadow
  vec3 woolShadow = vec3(0.56, 0.55, 0.66);
  vec3 woolLit = vec3(0.99, 0.96, 0.90);
  vec3 woolBase = mix(woolShadow, woolLit, sunWrap * 0.72 + topLight * 0.28);
  woolBase *= (0.72 + uSunColor * 0.22 + uSkyAmbient * 0.24);
  woolBase += vec3(1.05, 0.76, 0.46) * pow(1.0 - ndv, 2.4) * max(dot(N, uSunDir) * 0.5 + 0.5, 0.15) * 0.32;
  woolBase += vec3(0.14, 0.10, 0.08) * vHighlight;

  vec3 col = mix(cloudBase, woolBase, cond);

  // Cloud puffs have soft vaporous edges; sheep wool is solid and fuzzy
  float cloudNoise = noise3(vLocal * 3.2 + vec3(uTime * 0.06, vSeed, 0.0));
  float softEdge = smoothstep(0.08, 0.64, ndv + (cloudNoise - 0.5) * 0.22);
  float alpha = mix(softEdge * 0.76, 1.0, smoothstep(0.35, 0.88, cond));
  if (alpha < 0.02) discard;

  float hazeMix = vType < 0.5 ? 0.38 : 1.0;
  vec3 hazed = applyHaze(col, normalize(vWorldPos - uCamPos), uSunDir, dist);
  col = mix(col, hazed, hazeMix);

  fragColor = vec4(tonemap(col), alpha);
}
`;

// Smooth anatomical/prop parts: sheep face/ears/legs/eyes, tree trunks, hearts
const BODY_VS = /*glsl*/`#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;

// Instance transform: row-free basis via pos+scale & quaternion-like yaw/pitch or 3 columns
layout(location=2) in vec4 aCol0; // basis X (xyz), colorR
layout(location=3) in vec4 aCol1; // basis Y (xyz), colorG
layout(location=4) in vec4 aCol2; // basis Z (xyz), colorB
layout(location=5) in vec4 aPosA; // world xyz, alpha

uniform mat4 uVP;

out vec3 vWorldPos;
out vec3 vNor;
out vec3 vColor;
out float vAlpha;

void main() {
  mat3 M = mat3(aCol0.xyz, aCol1.xyz, aCol2.xyz);
  vec3 wp = aPosA.xyz + M * aPos;
  vWorldPos = wp;
  // Normal matrix approx (safe for gentle scales)
  vNor = normalize(M * aNor);
  vColor = vec3(aCol0.w, aCol1.w, aCol2.w);
  vAlpha = aPosA.w;
  gl_Position = uVP * vec4(wp, 1.0);
}
`;

const BODY_FS = /*glsl*/`#version 300 es
${GLSL_COMMON}
in vec3 vWorldPos;
in vec3 vNor;
in vec3 vColor;
in float vAlpha;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyAmbient;
out vec4 fragColor;

void main() {
  if (vAlpha < 0.02) discard;
  vec3 N = normalize(vNor);
  vec3 V = normalize(uCamPos - vWorldPos);
  float dist = length(uCamPos - vWorldPos);

  float ndl = clamp(dot(N, uSunDir) * 0.55 + 0.45, 0.0, 1.0);
  vec3 lit = vColor * (uSkyAmbient * 0.58 + uSunColor * ndl * 0.46);

  // Glossy sky/sun highlight (gives sheep eyes and snout subtle life!)
  vec3 H = normalize(uSunDir + V);
  float spec = pow(max(dot(N, H), 0.0), 42.0);
  float isEye = step(length(vColor), 0.09);
  lit += vec3(1.1, 0.92, 0.72) * spec * mix(0.06, 0.85, isEye);
  // Warm golden rim
  lit += vec3(0.9, 0.65, 0.4) * pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.14;

  // Hearts glow gently without fading too heavily
  float isHeart = step(0.65, vColor.r) * step(vColor.g, 0.62);
  lit = mix(lit, vColor * 1.15, isHeart * 0.55);

  lit = applyHaze(lit, normalize(vWorldPos - uCamPos), uSunDir, dist * (1.0 - isHeart * 0.6));
  fragColor = vec4(tonemap(lit), vAlpha);
}
`;
