// ============================================================================
// Three.js WebGL2 HDR Renderer + Woolgathering Meadow + Rigged Skinned Samurai
// ============================================================================
import * as THREE from 'three';
import {
  sin, cos, sqrt, abs, min, max, pow, exp, PI, TAU, atan2, hypot,
  clamp, lerp, smoothstep, terrainY,
} from './math.js';
import { mob, LV, GRASS_MUL, MAX_DPR, keep } from './quality.js';
import {
  WIND_DIR, DYN_BOUNDS,
  buildTerrainGeometry, buildBladeGeometry, buildGrassLayers,
  buildDaisyGeometry, buildDaisyInstances, buildBirdInstances,
} from './world.js';
import {
  DYN_SHADOW_VS, DYN_SHADOW_FS,
  SKY_VS, SKY_FS,
  TERRAIN_VS, TERRAIN_FS,
  GRASS_VS, GRASS_FS,
  DAISY_VS, DAISY_FS,
  SAMURAI_VS, SAMURAI_FS,
  BIRD_VS, BIRD_FS,
  FULLSCREEN_VS, COC_FS, BOKEH_FS, BLOOM_DOWN_FS, BLOOM_UP_FS, FINAL_FS,
} from './shaders.js';
import { createRiggedSamurai, updateSamuraiRig } from './samurai.js';
import { sound, mute, updateAudio, onAudioState } from './audio.js';

const $ = (id) => document.getElementById(id);
const canvas = $('c'), info = $('i'), body = document.body, hintEl = $('hint'), controlsEl = $('controls');
const qs = new URLSearchParams(location.search);

let dead = false;
const fail = (m) => {
  dead = true;
  body.className = 'l e';
  $('s').textContent = m;
  throw new Error(m);
};

// ---- WebGL2 / Three.js Renderer --------------------------------------------
let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    depth: true,
    stencil: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: qs.has('shot'),
  });
} catch {
  fail('This scene needs WebGL2. Open it in Chrome, Edge, Safari, or Firefox with hardware acceleration on.');
}
if (!renderer.capabilities.isWebGL2) {
  fail('This scene needs WebGL2. Please update your browser.');
}
renderer.autoClear = false;

canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  dead = true;
  body.className = 'l e';
  $('s').textContent = 'Graphics context paused — reload the page to resume.';
});

// ---- Shared Diurnal Uniforms (Woolgathering golden-emerald defaults + 24h) ---
const U = {
  uTime: { value: 0 },
  uHours: { value: 17.5 },
  uSunVis: { value: 1.0 },
  uMoonVis: { value: 0.0 },
  uSunDir: { value: new THREE.Vector3(-0.50, 0.22, -0.84).normalize() },
  uMoonDir: { value: new THREE.Vector3(0.25, 0.35, -0.90).normalize() },
  uSunColor: { value: new THREE.Vector3(3.4, 2.448, 1.564) },
  uSkyAmbient: { value: new THREE.Vector3(0.223, 0.273, 0.446) },
  uGroundBounce: { value: new THREE.Vector3(0.126, 0.147, 0.056) },
  uSkyTop: { value: new THREE.Vector3(0.17, 0.36, 0.82) },
  uSkyMid: { value: new THREE.Vector3(0.42, 0.62, 0.98) },
  uSkyHorSun: { value: new THREE.Vector3(1.25, 0.86, 0.62) },
  uSkyHorAway: { value: new THREE.Vector3(0.86, 0.80, 0.98) },
  uCloudCol: { value: new THREE.Vector3(1.25, 1.05, 0.92) },
  uCloudCov: { value: 0.36 },
  uStarVis: { value: 0.0 },
  uWindDir: { value: new THREE.Vector2(WIND_DIR[0], WIND_DIR[1]) },
  uFocusXZ: { value: new THREE.Vector2(0, 0) },
  uPoke: { value: new THREE.Vector3(0, 0, 0) },
  uDynShadow: { value: null },
  uDynBounds: { value: new THREE.Vector4(DYN_BOUNDS[0], DYN_BOUNDS[1], DYN_BOUNDS[2], DYN_BOUNDS[3]) },
};

const mkMat = (vs, fs, extra = {}) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: vs,
    fragmentShader: fs,
    uniforms: { ...U, ...(extra.uniforms || {}) },
    side: extra.side ?? THREE.FrontSide,
    depthTest: extra.depthTest ?? true,
    depthWrite: extra.depthWrite ?? true,
    vertexColors: extra.vertexColors ?? false,
  });

// ---- Scene Objects ---------------------------------------------------------
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(46, 1, 0.15, 1600);
const invVP = new THREE.Matrix4();

// 1. Terrain Mesh (Woolgathering tussock meadow + alpine ridge)
const tData = buildTerrainGeometry();
const tGeo = new THREE.BufferGeometry();
tGeo.setAttribute('position', new THREE.BufferAttribute(tData.verts, 3));
tGeo.setIndex(new THREE.BufferAttribute(tData.indices, 1));
const terrainMesh = new THREE.Mesh(tGeo, mkMat(TERRAIN_VS, TERRAIN_FS));
terrainMesh.frustumCulled = false;
scene.add(terrainMesh);

// 2. Hierarchically 21-Bone Rigged SkinnedMesh Samurai
const samuraiMat = mkMat(SAMURAI_VS, SAMURAI_FS, {
  side: THREE.DoubleSide,
  vertexColors: true,
});
const samurai = createRiggedSamurai(samuraiMat);
scene.add(samurai.mesh);

// 3. Exact Woolgathering Near (5-seg) & Far (2-seg) Grass Layers
const grassLayers = buildGrassLayers(GRASS_MUL);
const mkGrassMesh = (layer, segs) => {
  const b = buildBladeGeometry(segs);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.verts.length / 2 * 3).map((_, k) => {
    const vi = (k / 3) | 0, c = k % 3;
    return c === 2 ? 0 : b.verts[vi * 2 + c];
  }), 3));
  g.setIndex(new THREE.BufferAttribute(b.indices, 1));
  g.setAttribute('aRoot', new THREE.InstancedBufferAttribute(layer.pos, 3));
  g.setAttribute('aShape', new THREE.InstancedBufferAttribute(layer.shape, 4));
  g.setAttribute('aMotion', new THREE.InstancedBufferAttribute(layer.motion, 4));
  g.instanceCount = layer.count;
  const mesh = new THREE.Mesh(g, mkMat(GRASS_VS, GRASS_FS, { side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  return mesh;
};
scene.add(mkGrassMesh(grassLayers.near, 5));
scene.add(mkGrassMesh(grassLayers.far, 2));

// 4. Woolgathering Daisies (Stem + Multi-Petal Blossom)
const dBase = buildDaisyGeometry();
const dInst = buildDaisyInstances(GRASS_MUL);
const dGeo = new THREE.InstancedBufferGeometry();
dGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(dBase.pos.length / 2 * 3).map((_, k) => {
  const vi = (k / 3) | 0, c = k % 3;
  return c === 2 ? 0 : dBase.pos[vi * 2 + c];
}), 3));
dGeo.setAttribute('aPart', new THREE.BufferAttribute(dBase.part, 1));
dGeo.setIndex(new THREE.BufferAttribute(dBase.idx, 1));
dGeo.setAttribute('aRoot', new THREE.InstancedBufferAttribute(dInst.root, 3));
dGeo.setAttribute('aParams', new THREE.InstancedBufferAttribute(dInst.params, 4));
dGeo.instanceCount = dInst.count;
const daisyMesh = new THREE.Mesh(dGeo, mkMat(DAISY_VS, DAISY_FS, { side: THREE.DoubleSide }));
daisyMesh.frustumCulled = false;
scene.add(daisyMesh);

// 5. Circling Horizon Birds
const bData = buildBirdInstances();
const bGeo = new THREE.InstancedBufferGeometry();
bGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
  0, 0, 0.35,  0, 0, -0.35, -1, 0, -0.15,
  0, 0, 0.35,  0, 0, -0.35,  1, 0, -0.15,
]), 3));
bGeo.setAttribute('aCenterR', new THREE.InstancedBufferAttribute(bData.centerR, 4));
bGeo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(bData.info, 4));
bGeo.instanceCount = bData.count;
const birdMesh = new THREE.Mesh(bGeo, mkMat(BIRD_VS, BIRD_FS, { side: THREE.DoubleSide }));
birdMesh.frustumCulled = false;
scene.add(birdMesh);

// 6. Sky Dome + Volumetric 3D Clouds + Stars + Moon
const quadGeo = new THREE.BufferGeometry();
quadGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
const quadCam = new THREE.Camera();

const skyUniforms = {
  ...U,
  uInvVP: { value: invVP },
  uCamPos: { value: camera.position },
};
const skyMesh = new THREE.Mesh(quadGeo, new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3,
  vertexShader: SKY_VS,
  fragmentShader: SKY_FS,
  uniforms: skyUniforms,
  depthWrite: false,
  depthFunc: THREE.LessEqualDepth,
}));
skyMesh.frustumCulled = false;
scene.add(skyMesh);

// ---- HDR WebGLRenderTargets & Post-Processing Graph ------------------------
const mkRT = (w, h, depth = false) =>
  new THREE.WebGLRenderTarget(max(1, w), max(1, h), {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: depth,
    stencilBuffer: false,
  });

const dynShadowRT = mkRT(192, 192, false);
U.uDynShadow.value = dynShadowRT.texture;

const dynShadowMat = new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3,
  vertexShader: DYN_SHADOW_VS,
  fragmentShader: DYN_SHADOW_FS,
  uniforms: {
    uBounds: U.uDynBounds,
    uSunDir: U.uSunDir,
    uSamurai: { value: new THREE.Vector3(0, 0, 0) },
  },
  depthTest: false, depthWrite: false,
});
const dynShadowMesh = new THREE.Mesh(quadGeo, dynShadowMat);

const sceneRT = mkRT(4, 4, true);
const cocRT = mkRT(4, 4, false);
const dofRT = mkRT(4, 4, false);
const bloomDownRTs = [0, 1, 2, 3, 4].map(() => mkRT(4, 4, false));
const bloomUpRTs = [0, 1, 2, 3].map(() => mkRT(4, 4, false));

const mkPostMesh = (fs, uniforms) =>
  new THREE.Mesh(quadGeo, new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: FULLSCREEN_VS,
    fragmentShader: fs,
    uniforms,
    depthTest: false, depthWrite: false,
  }));

const cocMesh = mkPostMesh(COC_FS, {
  uScene: { value: sceneRT.texture },
  uFocusDist: { value: 6.2 },
  uAperture: { value: 0.75 },
  uMaxCoc: { value: 6.0 },
});
const bokehMesh = mkPostMesh(BOKEH_FS, {
  uColor: { value: cocRT.texture },
  uTexel: { value: new THREE.Vector2(0.001, 0.001) },
  uMaxRadius: { value: 5.5 },
});
const bloomDownMesh = mkPostMesh(BLOOM_DOWN_FS, {
  uSrc: { value: null },
  uTexel: { value: new THREE.Vector2(0.001, 0.001) },
  uThreshold: { value: 0 },
});
const bloomUpMesh = mkPostMesh(BLOOM_UP_FS, {
  uSrc: { value: null },
  uBase: { value: null },
  uTexel: { value: new THREE.Vector2(0.001, 0.001) },
});
const finalMesh = mkPostMesh(FINAL_FS, {
  uSharp: { value: cocRT.texture },
  uBlur: { value: dofRT.texture },
  uBloom: { value: bloomUpRTs[3].texture },
  uExposure: { value: 1.04 },
  uTime: U.uTime,
  uAspect: { value: new THREE.Vector2(1.77, 1) },
});

let viewW = 1, viewH = 1, cssW = 1, cssH = 1;
function resize() {
  const dpr = min(devicePixelRatio || 1, MAX_DPR);
  cssW = max(1, innerWidth);
  cssH = max(1, innerHeight);
  const w = max(1, Math.round(cssW * dpr));
  const h = max(1, Math.round(cssH * dpr));
  if (w === viewW && h === viewH) return;
  viewW = w; viewH = h;
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();

  sceneRT.setSize(w, h);
  cocRT.setSize(w, h);
  const dofScale = min(0.5, 720 / h);
  let bw = max(1, Math.round(w * dofScale)), bh = max(1, Math.round(h * dofScale));
  dofRT.setSize(bw, bh);
  for (let i = 0; i < 5; i++) {
    bw = max(2, bw >> 1); bh = max(2, bh >> 1);
    bloomDownRTs[i].setSize(bw, bh);
  }
  for (let i = 0; i < 4; i++) {
    const s = bloomDownRTs[3 - i];
    bloomUpRTs[i].setSize(s.width, s.height);
  }
}
resize();
addEventListener('resize', resize);

// ---- 24-Hour Climate Cycle (Default synced to real clock, Golden-Emerald core) ---
const nowRealHours = () => {
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600 + d.getMilliseconds() / 3600000;
};
let realTimeClock = !qs.has('hour') && qs.get('pause') !== '1';
let hours = qs.has('hour') ? ((Number(qs.get('hour')) % 24) + 24) % 24 : nowRealHours();
let timePaused = qs.get('pause') === '1';
const DAY_SPEED = 0.28;

const phaseName = (h) => {
  if (h >= 21.5 || h < 4.5) return 'Night';
  if (h < 7.2) return 'Dawn';
  if (h < 11.2) return 'Morning';
  if (h < 14.5) return 'Midday';
  if (h < 17.0) return 'Afternoon';
  if (h < 19.3) return 'Golden Hour';
  return 'Twilight Moonrise';
};

// 7 keyframes tuned around Woolgathering's luminous golden-emerald atmosphere
const KEYS = [
  { h: 0.0,  skyTop: [0.008, 0.02, 0.055], skyMid: [0.022, 0.048, 0.095], horS: [0.05, 0.08, 0.14], horA: [0.03, 0.05, 0.09], sun: [0.45, 0.55, 0.72], amb: [0.035, 0.055, 0.095], bnc: [0.015, 0.025, 0.02], cld: [0.06, 0.09, 0.15], cov: 0.18, star: 1.0, exp: 0.96 },
  { h: 5.75, skyTop: [0.07, 0.16, 0.36],  skyMid: [0.30, 0.42, 0.68],  horS: [1.35, 0.68, 0.36], horA: [0.58, 0.48, 0.72], sun: [2.90, 1.55, 0.72], amb: [0.16, 0.20, 0.34],   bnc: [0.08, 0.09, 0.04],   cld: [1.15, 0.72, 0.55], cov: 0.28, star: 0.12, exp: 1.02 },
  { h: 8.5,  skyTop: [0.16, 0.42, 0.88],  skyMid: [0.45, 0.68, 0.98],  horS: [1.22, 0.92, 0.72], horA: [0.82, 0.86, 0.98], sun: [3.35, 2.75, 2.05], amb: [0.24, 0.31, 0.46],   bnc: [0.125, 0.148, 0.058], cld: [1.35, 1.32, 1.28], cov: 0.24, star: 0.0, exp: 1.00 },
  { h: 12.5, skyTop: [0.12, 0.44, 0.96],  skyMid: [0.44, 0.74, 1.04],  horS: [0.95, 0.98, 1.06], horA: [0.80, 0.92, 1.05], sun: [3.65, 3.45, 3.05], amb: [0.28, 0.36, 0.52],   bnc: [0.14, 0.165, 0.065], cld: [1.55, 1.58, 1.62], cov: 0.26, star: 0.0, exp: 0.96 },
  { h: 16.5, skyTop: [0.17, 0.36, 0.82],  skyMid: [0.42, 0.62, 0.98],  horS: [1.25, 0.86, 0.62], horA: [0.86, 0.80, 0.98], sun: [3.40, 2.448, 1.564], amb: [0.223, 0.273, 0.446], bnc: [0.126, 0.147, 0.056], cld: [1.25, 1.06, 0.92], cov: 0.36, star: 0.0, exp: 1.04 },
  { h: 18.25,skyTop: [0.10, 0.18, 0.46],  skyMid: [0.44, 0.36, 0.58],  horS: [1.45, 0.52, 0.22], horA: [0.58, 0.38, 0.64], sun: [2.85, 1.15, 0.42], amb: [0.16, 0.16, 0.28],   bnc: [0.09, 0.065, 0.03],  cld: [1.28, 0.62, 0.42], cov: 0.42, star: 0.08, exp: 1.04 },
  { h: 20.0, skyTop: [0.025, 0.055, 0.14],skyMid: [0.075, 0.125, 0.24],horS: [0.22, 0.20, 0.32], horA: [0.10, 0.14, 0.24], sun: [0.65, 0.72, 0.88], amb: [0.06, 0.085, 0.15],  bnc: [0.025, 0.035, 0.025], cld: [0.16, 0.20, 0.30], cov: 0.22, star: 0.65, exp: 0.98 },
];

const lerp3 = (dst, a, b, t) => dst.set(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
function applyClimate(hr) {
  const h = ((hr % 24) + 24) % 24;
  let k0 = KEYS[KEYS.length - 1], k1 = KEYS[0], span = 24 - k0.h + k1.h, prog = h >= k0.h ? h - k0.h : 24 - k0.h + h;
  for (let i = 0; i < KEYS.length - 1; i++) {
    if (h >= KEYS[i].h && h < KEYS[i + 1].h) {
      k0 = KEYS[i]; k1 = KEYS[i + 1]; span = k1.h - k0.h; prog = h - k0.h; break;
    }
  }
  const t = smoothstep(0, 1, prog / span);
  lerp3(U.uSkyTop.value, k0.skyTop, k1.skyTop, t);
  lerp3(U.uSkyMid.value, k0.skyMid, k1.skyMid, t);
  lerp3(U.uSkyHorSun.value, k0.horS, k1.horS, t);
  lerp3(U.uSkyHorAway.value, k0.horA, k1.horA, t);
  lerp3(U.uSunColor.value, k0.sun, k1.sun, t);
  lerp3(U.uSkyAmbient.value, k0.amb, k1.amb, t);
  lerp3(U.uGroundBounce.value, k0.bnc, k1.bnc, t);
  lerp3(U.uCloudCol.value, k0.cld, k1.cld, t);
  U.uCloudCov.value = lerp(k0.cov, k1.cov, t);
  U.uStarVis.value = lerp(k0.star, k1.star, t);
  finalMesh.material.uniforms.uExposure.value = lerp(k0.exp, k1.exp, t);

  const su = clamp((h - 5.2) / 13.6, 0, 1);
  const sunEl = 0.06 + sin(su * PI) * 0.68;
  const sunAz = lerp(-0.56, 0.24, su);
  U.uSunDir.value.set(sin(sunAz) * cos(sunEl), sin(sunEl), -cos(sunAz) * cos(sunEl)).normalize();

  const mHr = h < 12 ? h + 24 : h;
  const mu = clamp((mHr - 19.0) / 10.4, 0, 1);
  const mEl = 0.14 + sin(mu * PI) * 0.34;
  const mAz = lerp(0.08, 0.28, mu);
  U.uMoonDir.value.set(sin(mAz) * cos(mEl), sin(mEl), -cos(mAz) * cos(mEl)).normalize();

  U.uSunVis.value = smoothstep(4.9, 5.6, h) * (1 - smoothstep(18.5, 19.2, h));
  U.uMoonVis.value = smoothstep(18.8, 19.8, mHr) * (1 - smoothstep(28.5, 29.6, mHr));
  U.uHours.value = h;
}

// ---- Samurai Controller & 6 Camera Angles (C) ------------------------------
const ANGLES = [
  { name: 'Golden Meadow Horizon', dist: 6.4, relYaw:  0.22, pit: -0.02, targetY: 1.25, fov: 46, chase: false },
  { name: 'Samurai Follow',        dist: 4.2, relYaw:  0.18, pit: -0.08, targetY: 1.30, fov: 50, chase: true  },
  { name: 'Kasa & Katana Profile', dist: 3.1, relYaw:  0.34, pit:  0.02, targetY: 1.28, fov: 42, chase: false },
  { name: 'Meadow Grass Low',      dist: 4.4, relYaw: -0.44, pit:  0.12, targetY: 1.32, fov: 50, chase: false },
  { name: 'Front Warrior Stance',  dist: 3.6, relYaw:  3.00, pit: -0.02, targetY: 1.26, fov: 44, chase: false },
  { name: 'Valley Overlook',       dist: 18.0, relYaw: -0.48, pit: -0.24, targetY: 1.20, fov: 52, chase: false },
];

let camIdx = clamp((Number(qs.get('pose')) || 1) - 1, 0, ANGLES.length - 1);
let orbitYaw = 0, orbitPit = 0, zoomMul = 1.0, fovNow = 46;
let freeFly = false;
let camYaw = 0.22, camPit = -0.02;
const camVel = new THREE.Vector3();

const initRx = qs.has('rx') ? Number(qs.get('rx')) : 0.0;
const initRz = qs.has('rz') ? Number(qs.get('rz')) : -6.2;
const R = {
  x: initRx, z: initRz, y: terrainY(initRx, initRz),
  yaw: 2.85, vx: 0, vz: 0,
  walkPhase: qs.has('walk') ? Number(qs.get('walk')) : 0,
  walkBlend: qs.has('walk') ? 1 : 0,
};

function angleGoal(idx) {
  const a = ANGLES[idx];
  const baseYaw = (a.chase ? PI - R.yaw : 0) + a.relYaw + orbitYaw;
  const pit = clamp(a.pit + orbitPit, -1.25, 1.25);
  const d = a.dist * zoomMul;
  const tx = R.x, ty = R.y + a.targetY, tz = R.z;
  const cp = cos(pit), sp = sin(pit), sy = sin(baseYaw), cy = cos(baseYaw);
  const fx = sy * cp, fy = sp, fz = -cy * cp;
  const cx = tx - fx * d, cz = tz - fz * d;
  let cyPos = ty - fy * d;
  const pad = idx === 3 ? 0.36 : 0.95;
  const minY = max(terrainY(cx, cz), terrainY(mixVal(cx, tx, 0.5), mixVal(cz, tz, 0.5))) + pad;
  let outPit = pit;
  if (cyPos < minY) {
    cyPos = minY;
    outPit = clamp(atan2(ty - cyPos, hypot(tx - cx, tz - cz)), -1.25, 1.25);
  }
  return { cx, cy: cyPos, cz, yaw: baseYaw, pit: outPit, fov: a.fov, fDist: hypot(tx - cx, ty - cyPos, tz - cz) };
}
function mixVal(a, b, t) { return a + (b - a) * t; }

function selectAngle(idx, snap = false) {
  camIdx = ((idx % ANGLES.length) + ANGLES.length) % ANGLES.length;
  freeFly = false;
  orbitYaw = 0; orbitPit = 0; zoomMul = 1.0;
  if (snap) {
    const g = angleGoal(camIdx);
    camera.position.set(g.cx, g.cy, g.cz);
    camYaw = g.yaw; camPit = g.pit; fovNow = g.fov;
  }
}

// ---- Floating Frosted-Glass UI Pills & Telemetry (Woolgathering/SweepDebris) ---
let kf = 0, kb = 0, kl = 0, kr = 0, ku = 0, kd = 0, ks = 0, tBack = 0, tFwd = 0;
let mdx = 0, mdy = 0, lkx = 0, lky = 0, l2x = 0, l2y = 0;
let gyroEnabled = false, gyroBaseB = null, gyroBaseG = null, gyroTargetX = 0, gyroTargetY = 0, gyroX = 0, gyroY = 0;
let pokeX = 0, pokeZ = 0, pokeStr = 0;
let hud = qs.get('hud') === '1', hN = 0, hT = 0;
if (hud) info.className = 'on';

const SVG_NS = 'http://www.w3.org/2000/svg';
function mkIcon(paths, size = 16) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  for (const d of paths) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}
function mkBtn(title, cls, icon) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'floating-icon-btn ' + cls;
  b.title = title;
  b.setAttribute('aria-label', title);
  if (icon) b.append(icon);
  b.addEventListener('pointerdown', (e) => e.stopPropagation());
  return b;
}

const iconSoundOn = mkIcon([
  'M11 5L6 9H2v6h4l5 4V5z',
  'M15.54 8.46a5 5 0 0 1 0 7.07',
  'M19.07 4.93a10 10 0 0 1 0 14.14',
]);
const iconSoundOff = mkIcon(['M11 5L6 9H2v6h4l5 4V5z', 'M22 9l-6 6', 'M16 9l6 6']);
const iconGyro = mkIcon(['M12 2a10 10 0 1 0 10 10', 'M12 6a6 6 0 1 0 6 6', 'M12 12h8']);
const iconCam = mkIcon([
  'M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z',
  'M12 13m-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0',
]);
const iconClock = mkIcon(['M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20z', 'M12 6v6l4 2']);
const iconInfo = mkIcon([
  'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20z',
  'M12 16v-4',
  'M12 8h.01',
]);

const gyroBtn = mkBtn('Enable tilt parallax', 'gyro-toggle is-hidden', iconGyro);
if (mob && typeof DeviceOrientationEvent !== 'undefined') gyroBtn.classList.remove('is-hidden');
function onOrient(e) {
  if (!gyroEnabled || e.beta == null || e.gamma == null) return;
  if (gyroBaseB === null) { gyroBaseB = e.beta; gyroBaseG = e.gamma; }
  gyroTargetX = clamp((e.gamma - gyroBaseG) / 28, -0.55, 0.55);
  gyroTargetY = clamp((e.beta - gyroBaseB) / 24, -0.38, 0.38);
}
gyroBtn.addEventListener('click', async (e) => {
  e.stopPropagation();
  if (!gyroEnabled && typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    try { if ((await DeviceOrientationEvent.requestPermission()) !== 'granted') return; } catch { return; }
  }
  gyroEnabled = !gyroEnabled; gyroBaseB = null; gyroBaseG = null;
  if (gyroEnabled) window.addEventListener('deviceorientation', onOrient);
  else { window.removeEventListener('deviceorientation', onOrient); gyroTargetX = 0; gyroTargetY = 0; }
  gyroBtn.classList.toggle('is-on', gyroEnabled);
  gyroBtn.setAttribute('aria-pressed', String(gyroEnabled));
});

let hintDismissed = qs.has('shot');
const hintTimer = !hintDismissed ? setTimeout(() => { if (!hintDismissed && !dead) hintEl?.classList.add('show'); }, 1500) : 0;
const dismissHint = () => {
  if (hintDismissed) return;
  hintDismissed = true;
  clearTimeout(hintTimer);
  hintEl?.classList.remove('show');
};

const camBtn = mkBtn('Cycle camera angle (C)', 'cam-toggle', iconCam);
camBtn.addEventListener('click', (e) => { e.stopPropagation(); dismissHint(); sound(); selectAngle(camIdx + 1, false); });

const timeBtn = mkBtn('Toggle Real-Time / 24h Timelapse (T)', 'time-toggle', iconClock);
const syncTimeBtn = () => { timeBtn.classList.toggle('is-on', !realTimeClock); timeBtn.setAttribute('aria-pressed', String(!realTimeClock)); };
syncTimeBtn();
timeBtn.addEventListener('click', (e) => {
  e.stopPropagation(); dismissHint(); sound();
  realTimeClock = !realTimeClock;
  if (realTimeClock) { hours = nowRealHours(); timePaused = false; }
  syncTimeBtn();
  if (hud) hT = 1;
});

const hudBtn = mkBtn('Toggle HUD & shortcuts (H)', 'hud-toggle', iconInfo);
const syncHudBtn = () => { hudBtn.classList.toggle('is-on', hud); hudBtn.setAttribute('aria-pressed', String(hud)); };
syncHudBtn();
hudBtn.addEventListener('click', (e) => {
  e.stopPropagation(); dismissHint();
  hud = !hud; info.className = hud ? 'on' : '';
  if (hud) { hT = 1; hN = 0; }
  syncHudBtn();
});

const soundBtn = mkBtn('Toggle sound (M)', 'sound-toggle');
const soundSpan = document.createElement('span');
soundSpan.className = 'sound-toggle-icon';
soundBtn.append(soundSpan);
soundBtn.addEventListener('click', (e) => { e.stopPropagation(); dismissHint(); mute(); });
onAudioState(({ ready, active }) => {
  const on = ready && active;
  soundSpan.replaceChildren(on ? iconSoundOn : iconSoundOff);
  soundBtn.classList.toggle('is-on', on);
  soundBtn.setAttribute('aria-pressed', String(on));
  soundBtn.setAttribute('aria-label', on ? 'Mute sound (M)' : 'Enable sound (M)');
});

if (controlsEl && !qs.has('shot')) controlsEl.append(gyroBtn, camBtn, timeBtn, hudBtn, soundBtn);

// ---- Input Events (WASD, Drag, Sweep-Poke, Scroll, Keys) -------------------
const release = () => { kf = kb = kl = kr = ku = kd = ks = tBack = tFwd = 0; };
let dragId = null, lastPX = 0, lastPY = 0;

function stirGrassAt(clientX, clientY) {
  const ndc = new THREE.Vector3((clientX / max(cssW, 1)) * 2 - 1, 1 - (clientY / max(cssH, 1)) * 2, 0.5);
  ndc.unproject(camera);
  const dir = ndc.sub(camera.position).normalize();
  for (let d = 1.5; d <= 26; d += 0.9) {
    const px = camera.position.x + dir.x * d, py = camera.position.y + dir.y * d, pz = camera.position.z + dir.z * d;
    if (py <= terrainY(px, pz) + 0.42) {
      pokeX = px; pokeZ = pz; pokeStr = 1.0;
      return;
    }
  }
}

addEventListener('keydown', (e) => {
  dismissHint(); sound();
  switch (e.code) {
    case 'KeyW': case 'ArrowUp': kf = 1; break;
    case 'KeyS': case 'ArrowDown': kb = 1; break;
    case 'KeyA': case 'ArrowLeft': kl = 1; break;
    case 'KeyD': case 'ArrowRight': kr = 1; break;
    case 'KeyE': ku = 1; break;
    case 'KeyQ': kd = 1; break;
    case 'ShiftLeft': case 'ShiftRight': ks = 1; break;
    case 'BracketLeft': tBack = 1; syncTimeBtn(); break;
    case 'BracketRight': tFwd = 1; syncTimeBtn(); break;
    default:
      if (!e.repeat) {
        if (e.code === 'KeyC') selectAngle(camIdx + 1, false);
        else if (e.code >= 'Digit1' && e.code <= 'Digit6') selectAngle(e.code.charCodeAt(5) - 49, false);
        else if (e.code === 'Digit7') { realTimeClock = false; hours = 5.75; syncTimeBtn(); }
        else if (e.code === 'Digit8') { realTimeClock = false; hours = 12.5; syncTimeBtn(); }
        else if (e.code === 'Digit9') { realTimeClock = false; hours = 16.5; syncTimeBtn(); }
        else if (e.code === 'Digit0') { realTimeClock = false; hours = 23.0; syncTimeBtn(); }
        else if (e.code === 'KeyT') {
          realTimeClock = !realTimeClock;
          if (realTimeClock) { hours = nowRealHours(); timePaused = false; }
          syncTimeBtn();
        }
        else if (e.code === 'Space') { realTimeClock = false; timePaused = !timePaused; syncTimeBtn(); e.preventDefault(); }
        else if (e.code === 'KeyF') freeFly = !freeFly;
        else if (e.code === 'KeyM') mute();
        else if (e.code === 'KeyH') { hud = !hud; info.className = hud ? 'on' : ''; if (hud) { hT = 1; hN = 0; } syncHudBtn(); }
        else if (e.code === 'KeyP') { keep('earthly_lv', (LV + 2) % 3); location.reload(); }
        else if (e.code === 'KeyR') {
          R.x = initRx; R.z = initRz; R.y = terrainY(initRx, initRz); R.yaw = 2.85; R.vx = R.vz = 0;
          selectAngle(0, false);
        }
      }
  }
});
addEventListener('keyup', (e) => {
  switch (e.code) {
    case 'KeyW': case 'ArrowUp': kf = 0; break;
    case 'KeyS': case 'ArrowDown': kb = 0; break;
    case 'KeyA': case 'ArrowLeft': kl = 0; break;
    case 'KeyD': case 'ArrowRight': kr = 0; break;
    case 'KeyE': ku = 0; break;
    case 'KeyQ': kd = 0; break;
    case 'ShiftLeft': case 'ShiftRight': ks = 0; break;
    case 'BracketLeft': tBack = 0; break;
    case 'BracketRight': tFwd = 0; break;
  }
});

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  dismissHint(); sound(); stirGrassAt(e.clientX, e.clientY);
  dragId = e.pointerId; lastPX = e.clientX; lastPY = e.clientY;
  canvas.classList.add('grabbing');
  canvas.setPointerCapture?.(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  stirGrassAt(e.clientX, e.clientY);
  if (document.pointerLockElement === canvas) { mdx += e.movementX; mdy += e.movementY; }
  else if (dragId === e.pointerId) {
    mdx += e.clientX - lastPX; mdy += e.clientY - lastPY;
    lastPX = e.clientX; lastPY = e.clientY;
  }
});
const endDrag = (e) => { if (dragId === e.pointerId) { dragId = null; canvas.classList.remove('grabbing'); } };
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('dblclick', () => {
  const p = canvas.requestPointerLock?.({ unadjustedMovement: true });
  if (p && p.catch) p.catch(() => canvas.requestPointerLock?.()).catch(() => {});
});
canvas.addEventListener('wheel', (e) => { zoomMul = clamp(zoomMul * exp(e.deltaY * 0.001), 0.45, 2.2); }, { passive: true });
addEventListener('blur', release);
document.addEventListener('pointerlockchange', () => {
  if (!dead) body.className = document.pointerLockElement === canvas ? 'g p' : 'g';
});

// ---- Main Frame Loop & Rendering Pipeline ----------------------------------
const wrapAngle = (a) => ((a + PI) % TAU + TAU) % TAU - PI;
const fmtClock = (hr) => {
  const mTotal = Math.floor(((hr % 24 + 24) % 24) * 60);
  return `${String(Math.floor(mTotal / 60)).padStart(2, '0')}:${String(mTotal % 60).padStart(2, '0')}`;
};

let shotName = qs.get('shot') || '', shotTaken = false, frameIdx = 0;
let timeSec = 0, lastT = performance.now();

selectAngle(camIdx, true);

function frame(now) {
  if (dead) return;
  requestAnimationFrame(frame);
  const dtr = now - lastT;
  lastT = now;
  const dt = min(max(dtr / 1000, 0.001), 0.1);
  timeSec += dt;
  U.uTime.value = timeSec;

  if (tFwd - tBack !== 0) {
    realTimeClock = false;
    hours = ((hours + (tFwd - tBack) * 2.4 * dt) % 24 + 24) % 24;
  } else if (realTimeClock) {
    hours = nowRealHours();
  } else if (!timePaused) {
    hours = (hours + DAY_SPEED * dt) % 24;
  }
  applyClimate(hours);

  // Smooth mouse & mobile gyro camera look
  const kq = 1 - exp(-dt * 28);
  lkx += mdx * 0.0024; lky += mdy * 0.0024; mdx = 0; mdy = 0;
  const ax = lkx * kq, ay = lky * kq; lkx -= ax; lky -= ay; l2x += ax; l2y += ay;
  const dyw = l2x * kq, dpt = l2y * kq; l2x -= dyw; l2y -= dpt;

  const kg = 1 - exp(-dt * 8);
  const nxtGX = gyroX + (gyroTargetX - gyroX) * kg, nxtGY = gyroY + (gyroTargetY - gyroY) * kg;
  const dGyroX = nxtGX - gyroX, dGyroY = nxtGY - gyroY;
  gyroX = nxtGX; gyroY = nxtGY;

  const mf = kf - kb, mr = kr - kl, mu = ku - kd;
  pokeStr *= exp(-dt * 2.5);

  let focusDistNow = 6.2;
  if (freeFly) {
    camYaw += dyw + dGyroX * 0.45;
    camPit = clamp(camPit - dpt - dGyroY * 0.35, -1.5, 1.5);
    const sp = ks ? 16 : 6.0, k = 1 - exp(-dt * 6.0);
    const sy = sin(camYaw), cy = cos(camYaw), cp = cos(camPit), spt = sin(camPit);
    camVel.lerp(new THREE.Vector3((sy * cp * mf + cy * mr) * sp, (spt * mf + mu) * sp, (-cy * cp * mf + sy * mr) * sp), k);
    camera.position.addScaledVector(camVel, dt);
    camera.position.y = max(camera.position.y, terrainY(camera.position.x, camera.position.z) + 0.9);
    R.walkBlend *= exp(-dt * 8.0); R.vx *= exp(-dt * 8.0); R.vz *= exp(-dt * 8.0);
    focusDistNow = 12.0;
  } else {
    orbitYaw += dyw + dGyroX * 0.45;
    orbitPit = clamp(orbitPit - dpt - dGyroY * 0.35, -0.75, 0.75);

    const kR = 1 - exp(-dt * 9.0);
    let moveX = sin(camYaw) * mf + cos(camYaw) * mr;
    let moveZ = -cos(camYaw) * mf + sin(camYaw) * mr;
    const mag = hypot(moveX, moveZ), targetSp = ks ? 7.8 : 3.4;
    if (mag > 0.01) {
      moveX /= mag; moveZ /= mag;
      R.vx += (moveX * targetSp - R.vx) * kR;
      R.vz += (moveZ * targetSp - R.vz) * kR;
    } else {
      R.vx += -R.vx * kR; R.vz += -R.vz * kR;
    }
    const rSpeed = hypot(R.vx, R.vz);
    if (rSpeed > 0.06) {
      R.yaw += wrapAngle(atan2(R.vx, R.vz) - R.yaw) * (1 - exp(-dt * 9.5));
      R.walkPhase += rSpeed * dt * 1.65;
      pokeX = R.x; pokeZ = R.z; pokeStr = max(pokeStr, 0.95);
    }
    R.walkBlend += ((qs.has('walk') ? 1 : clamp(rSpeed / 2.8, 0, 1)) - R.walkBlend) * (1 - exp(-dt * 12.0));
    R.x += R.vx * dt; R.z += R.vz * dt;
    R.y = terrainY(R.x, R.z) - 0.02;

    const g = angleGoal(camIdx);
    const kc = 1 - exp(-dt * 7.5);
    camera.position.lerp(new THREE.Vector3(g.cx, g.cy, g.cz), kc);
    camYaw += wrapAngle(g.yaw - camYaw) * kc;
    camPit = mixVal(camPit, g.pit, kc);
    fovNow = mixVal(fovNow, g.fov, kc);
    focusDistNow = g.fDist;
  }

  // Apply Camera Matrix & Sky InvVP
  const cp = cos(camPit), sp = sin(camPit), sy = sin(camYaw), cy = cos(camYaw);
  const lookAt = new THREE.Vector3(camera.position.x + sy * cp, camera.position.y + sp, camera.position.z - cy * cp);
  camera.fov = fovNow;
  camera.lookAt(lookAt);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  invVP.copy(camera.projectionMatrix).multiply(camera.matrixWorldInverse).invert();

  // Update Rigged SkinnedMesh Samurai
  samurai.mesh.position.set(R.x, R.y, R.z);
  samurai.mesh.rotation.y = R.yaw;
  const slopeFwd = clamp(terrainY(R.x + sin(R.yaw) * 0.6, R.z + cos(R.yaw) * 0.6) - terrainY(R.x, R.z), -0.35, 0.35);
  const localGust = 0.35 + 0.65 * (0.5 + 0.5 * sin(timeSec * 1.1));
  updateSamuraiRig(samurai, dt, timeSec, R.walkPhase, R.walkBlend, slopeFwd, localGust);

  // Sync Shared Spatial Uniforms
  U.uFocusXZ.value.set(R.x, R.z);
  U.uDynBounds.value.set(R.x - 48, R.z - 48, 96, 96);
  U.uPoke.value.set(pokeX, pokeZ, pokeStr);
  dynShadowMat.uniforms.uSamurai.value.set(R.x, R.z, R.yaw);

  updateAudio(clamp(hypot(R.vx, R.vz) / 7 + (freeFly ? camVel.length() / 12 : 0), 0, 1));

  // Pass 1: Dynamic Samurai Shadow RT
  renderer.setRenderTarget(dynShadowRT);
  renderer.render(dynShadowMesh, quadCam);

  // Pass 2: Main HDR Scene RT (Terrain, Rigged Samurai, Grass, Daisies, Birds, Sky & Volumetric Clouds)
  renderer.setRenderTarget(sceneRT);
  renderer.clear(true, true, false);
  renderer.render(scene, camera);

  // Pass 3: CoC & 16-tap Bokeh DoF
  cocMesh.material.uniforms.uFocusDist.value = focusDistNow;
  renderer.setRenderTarget(cocRT);
  renderer.render(cocMesh, quadCam);

  bokehMesh.material.uniforms.uTexel.value.set(1 / cocRT.width, 1 / cocRT.height);
  renderer.setRenderTarget(dofRT);
  renderer.render(bokehMesh, quadCam);

  // Pass 4: 5-Level Bloom Downsample & Upsample
  let prev = cocRT;
  for (let i = 0; i < 5; i++) {
    bloomDownMesh.material.uniforms.uSrc.value = prev.texture;
    bloomDownMesh.material.uniforms.uTexel.value.set(1 / prev.width, 1 / prev.height);
    bloomDownMesh.material.uniforms.uThreshold.value = i === 0 ? 1.15 : 0.0;
    renderer.setRenderTarget(bloomDownRTs[i]);
    renderer.render(bloomDownMesh, quadCam);
    prev = bloomDownRTs[i];
  }
  let upSrc = bloomDownRTs[4];
  for (let i = 0; i < 4; i++) {
    const base = bloomDownRTs[3 - i];
    bloomUpMesh.material.uniforms.uSrc.value = upSrc.texture;
    bloomUpMesh.material.uniforms.uBase.value = base.texture;
    bloomUpMesh.material.uniforms.uTexel.value.set(1 / upSrc.width, 1 / upSrc.height);
    renderer.setRenderTarget(bloomUpRTs[i]);
    renderer.render(bloomUpMesh, quadCam);
    upSrc = bloomUpRTs[i];
  }

  // Pass 5: Final ACES + Cool Shadow Grade + Vignette -> Screen
  finalMesh.material.uniforms.uAspect.value.set(viewW / viewH, 1);
  renderer.setRenderTarget(null);
  renderer.render(finalMesh, quadCam);

  if (shotName && !shotTaken && frameIdx >= 8) {
    shotTaken = true;
    canvas.toBlob(async (blob) => {
      if (blob) await fetch('/__shot?name=' + encodeURIComponent(shotName), { method: 'POST', body: blob });
      document.title = 'SHOT DONE';
    }, 'image/png');
  }
  frameIdx++;

  if (hud) {
    hN++; hT += dtr / 1000;
    if (hT > 0.25) {
      const qName = ['Low', 'Med', 'High'][LV];
      const timeLabel = realTimeClock ? 'Real-Time Clock [T]' : timePaused ? 'Paused [Space]' : '24h Timelapse [T]';
      const fpsStr = hT > 0.01 && hN > 0 ? (hN / hT).toFixed(0) : '--';
      info.textContent =
        `${fmtClock(hours)} · ${phaseName(hours)} (${timeLabel})\n` +
        `Camera [C]: ${camIdx + 1}/${ANGLES.length} ${ANGLES[camIdx].name}${freeFly ? ' · Free-Fly [F]' : ''}\n` +
        `${fpsStr} fps · ${viewW}x${viewH} · WebGL2 HDR Three.js · ${qName} [P]\n` +
        `WASD Walk Rigged Samurai · Shift Sprint · Sweep/Drag Look · Scroll Zoom\n` +
        `C Angle (1-6) · T Real-Time / 24h · Space Pause · [ ] Scrub · 7-0 Presets · F Fly · M Audio · H HUD`;
      hN = 0; hT = 0;
    }
  }
}

// Dismiss preloader cleanly on first rendered frame
$('b').style.transform = 'scaleX(1)';
body.className = 'g';
requestAnimationFrame((t) => { lastT = t; requestAnimationFrame(frame); });
