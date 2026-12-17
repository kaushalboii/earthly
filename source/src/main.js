// ============================================================================
// Woolgathering — WebGL2 Renderer, Camera, Picking, Controls & Render Loop
// ============================================================================
const canvas = document.getElementById('scene');
const fallback = document.getElementById('fallback');
const hintEl = document.getElementById('hint');
const controlsEl = document.getElementById('controls');

const gl = canvas.getContext('webgl2', {
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
});
if (!gl) {
  fallback.hidden = false;
  throw new Error('WebGL2 not available');
}

const isCoarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const MAX_DPR = isCoarse ? 1.5 : 2.0;
const GRASS_COUNT = isCoarse ? 80000 : 135000;

// ---- Shader & VAO Helpers --------------------------------------------------
function compileShader(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error('Shader error: ' + gl.getShaderInfoLog(s) + '\n' + src.slice(0, 300));
  }
  return s;
}
function makeProgram(vsSrc, fsSrc) {
  const p = gl.createProgram();
  const vs = compileShader(gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl.FRAGMENT_SHADER, fsSrc);
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error('Program link error: ' + gl.getProgramInfoLog(p));
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    u[info.name] = gl.getUniformLocation(p, info.name);
  }
  return { p, u };
}
function makeBuffer(data, usage = gl.STATIC_DRAW, target = gl.ARRAY_BUFFER) {
  const b = gl.createBuffer();
  gl.bindBuffer(target, b);
  gl.bufferData(target, data, usage);
  return b;
}

// ---- Programs --------------------------------------------------------------
const progSky = makeProgram(SKY_VS, SKY_FS);
const progField = makeProgram(FIELD_VS, FIELD_FS);
const progTerrain = makeProgram(TERRAIN_VS, TERRAIN_FS);
const progGrass = makeProgram(GRASS_VS, GRASS_FS);
const progPuff = makeProgram(PUFF_VS, PUFF_FS);
const progBody = makeProgram(BODY_VS, BODY_FS);

// ---- Dynamic Shadow/Grass-Push Field FBO -----------------------------------
const FIELD_RES = 128;
const fieldTex = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, fieldTex);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, FIELD_RES, FIELD_RES, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

const fieldFbo = gl.createFramebuffer();
gl.bindFramebuffer(gl.FRAMEBUFFER, fieldFbo);
gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fieldTex, 0);
gl.bindFramebuffer(gl.FRAMEBUFFER, null);

const MAX_SPLATS = 128;
const splatData = new Float32Array(MAX_SPLATS * 4);
const pushData = new Float32Array(MAX_SPLATS * 2);
const vaoField = gl.createVertexArray();
gl.bindVertexArray(vaoField);
const vbFieldQuad = makeBuffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
const vbSplat = makeBuffer(splatData.byteLength, gl.DYNAMIC_DRAW);
gl.enableVertexAttribArray(1);
gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
gl.vertexAttribDivisor(1, 1);
const vbPush = makeBuffer(pushData.byteLength, gl.DYNAMIC_DRAW);
gl.enableVertexAttribArray(2);
gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);
gl.vertexAttribDivisor(2, 1);

// ---- Static World Geometry VAOs --------------------------------------------
const vaoSky = gl.createVertexArray();

const terrainGeo = buildTerrainGeometry();
const vaoTerrain = gl.createVertexArray();
gl.bindVertexArray(vaoTerrain);
makeBuffer(terrainGeo.verts);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
gl.enableVertexAttribArray(1);
gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
makeBuffer(terrainGeo.indices, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER);

const bladeGeo = buildGrassBladeGeometry();
const grassInst = buildGrassInstances(GRASS_COUNT);
const vaoGrass = gl.createVertexArray();
gl.bindVertexArray(vaoGrass);
makeBuffer(bladeGeo.verts);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
makeBuffer(bladeGeo.indices, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER);
makeBuffer(grassInst.posArr);
gl.enableVertexAttribArray(1);
gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
gl.vertexAttribDivisor(1, 1);
makeBuffer(grassInst.miscArr);
gl.enableVertexAttribArray(2);
gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0);
gl.vertexAttribDivisor(2, 1);

const sphereGeo = buildSphereGeometry(12, 18);
const MAX_PUFFS = 2600;
const puffCenterData = new Float32Array(MAX_PUFFS * 4);
const puffParamData = new Float32Array(MAX_PUFFS * 4);

const vaoPuff = gl.createVertexArray();
gl.bindVertexArray(vaoPuff);
makeBuffer(sphereGeo.verts);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
gl.enableVertexAttribArray(1);
gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
makeBuffer(sphereGeo.indices, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER);
const vbPuffCenter = makeBuffer(puffCenterData.byteLength, gl.DYNAMIC_DRAW);
gl.enableVertexAttribArray(2);
gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0);
gl.vertexAttribDivisor(2, 1);
const vbPuffParam = makeBuffer(puffParamData.byteLength, gl.DYNAMIC_DRAW);
gl.enableVertexAttribArray(3);
gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, 0);
gl.vertexAttribDivisor(3, 1);

// Body parts VAO (sheep faces/ears/legs/eyes, tree trunks) & Heart VAO
const MAX_BODIES = 1200;
const bodyMatData = new Float32Array(MAX_BODIES * 16);

function makeInstancedBodyVAO(geo) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  makeBuffer(geo.verts);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  makeBuffer(geo.indices, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbBodyInst);
  for (let i = 0; i < 4; i++) {
    gl.enableVertexAttribArray(2 + i);
    gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, 64, i * 16);
    gl.vertexAttribDivisor(2 + i, 1);
  }
  return vao;
}
const vbBodyInst = makeBuffer(bodyMatData.byteLength, gl.DYNAMIC_DRAW);
const vaoBodySphere = makeInstancedBodyVAO(sphereGeo);
const heartGeo = buildHeartGeometry();
const vaoHeart = makeInstancedBodyVAO(heartGeo);
gl.bindVertexArray(null);

// ---- Scene State & Distant Trees -------------------------------------------
const world = new WoolWorld();
const trees = buildDistantTrees();

// ---- Floating Controls (Sound & Gyro) --------------------------------------
const SVG_NS = 'http://www.w3.org/2000/svg';
function mkIcon(paths) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '18');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}

const iconSoundOn = mkIcon([
  'M11 5L6 9H2v6h4l5 4V5z',
  'M15.54 8.46a5 5 0 0 1 0 7.07',
  'M19.07 4.93a10 10 0 0 1 0 14.14',
]);
const iconSoundOff = mkIcon([
  'M11 5L6 9H2v6h4l5 4V5z',
  'M22 9l-6 6',
  'M16 9l6 6',
]);
const iconGyro = mkIcon([
  'M12 2a10 10 0 1 0 10 10',
  'M12 6a6 6 0 1 0 6 6',
  'M12 12h8',
]);

const soundBtn = document.createElement('button');
soundBtn.type = 'button';
soundBtn.className = 'floating-icon-btn sound-toggle';
soundBtn.title = 'Toggle sound (M)';
const soundSpan = document.createElement('span');
soundSpan.className = 'sound-toggle-icon';
soundBtn.append(soundSpan);
soundBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
soundBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  AudioEngine.toggleMute();
});
AudioEngine.onStateChange(({ ready, active }) => {
  const on = ready && active;
  soundSpan.replaceChildren(on ? iconSoundOn : iconSoundOff);
  soundBtn.setAttribute('aria-pressed', String(on));
  soundBtn.setAttribute('aria-label', on ? 'Mute sound' : 'Enable sound');
});

let gyroEnabled = false, gyroBaseBeta = null, gyroBaseGamma = null;
let gyroX = 0, gyroY = 0;
const gyroBtn = document.createElement('button');
gyroBtn.type = 'button';
gyroBtn.className = 'floating-icon-btn gyro-toggle is-hidden';
gyroBtn.title = 'Toggle motion parallax';
gyroBtn.setAttribute('aria-label', 'Toggle motion parallax');
gyroBtn.append(iconGyro);
if (isCoarse && typeof DeviceOrientationEvent !== 'undefined') {
  gyroBtn.classList.remove('is-hidden');
}
function onDeviceOrient(e) {
  if (!gyroEnabled || e.beta == null || e.gamma == null) return;
  if (gyroBaseBeta === null) { gyroBaseBeta = e.beta; gyroBaseGamma = e.gamma; }
  gyroX = clamp((e.gamma - gyroBaseGamma) / 28, -1, 1);
  gyroY = clamp((e.beta - gyroBaseBeta) / 24, -1, 1);
}
gyroBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
gyroBtn.addEventListener('click', async (e) => {
  e.stopPropagation();
  if (!gyroEnabled && typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    try {
      const res = await DeviceOrientationEvent.requestPermission();
      if (res !== 'granted') return;
    } catch { return; }
  }
  gyroEnabled = !gyroEnabled;
  gyroBaseBeta = null;
  gyroBaseGamma = null;
  if (gyroEnabled) window.addEventListener('deviceorientation', onDeviceOrient);
  else { window.removeEventListener('deviceorientation', onDeviceOrient); gyroX = 0; gyroY = 0; }
  gyroBtn.classList.toggle('is-on', gyroEnabled);
});

controlsEl.append(gyroBtn, soundBtn);

// Subtle whisper prompt until first cloud pull
const hintShowTimer = setTimeout(() => {
  if (!world.hasPulledOnce) hintEl.classList.add('show');
}, 1500);
function dismissHint() {
  clearTimeout(hintShowTimer);
  hintEl.classList.remove('show');
}

// ---- Camera & Pointer Picking ----------------------------------------------
const camBasePos = [0, terrainY(0, 4.6) + 1.48, 4.6];
const camBaseTarget = [0, terrainY(0, -18) + 2.75, -18];
const camPos = [...camBasePos];
const camTarget = [...camBaseTarget];
const V = new Float32Array(16), P = new Float32Array(16);
const VP = new Float32Array(16), INV_VP = new Float32Array(16);

let ndcX = 0, ndcY = 0, lastPtrX = 0, lastPtrY = 0;
let parX = 0, parY = 0;
let pokeX = 0, pokeZ = -12, pokeStrength = 0;

function pointerRay(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  ndcX = ((clientX - r.left) / r.width) * 2 - 1;
  ndcY = 1 - ((clientY - r.top) / r.height) * 2;
  const nearW = unprojectPoint(ndcX, ndcY, -1, INV_VP);
  const farW = unprojectPoint(ndcX, ndcY, 1, INV_VP);
  const dx = farW[0] - nearW[0], dy = farW[1] - nearW[1], dz = farW[2] - nearW[2];
  const inv = 1 / (hypot(dx, dy, dz) || 1);
  return { o: nearW, d: [dx * inv, dy * inv, dz * inv] };
}

function updateCursorClass() {
  canvas.classList.toggle('grabbing', Boolean(world.drag));
  canvas.classList.toggle('can-grab', !world.drag && Boolean(world.hoverCloud));
  canvas.classList.toggle('can-pet', !world.drag && !world.hoverCloud && Boolean(world.hoverSheep));
}

canvas.addEventListener('pointerdown', (e) => {
  AudioEngine.unlock();
  lastPtrX = e.clientX; lastPtrY = e.clientY;
  const { o, d } = pointerRay(e.clientX, e.clientY);
  const cloudHit = world.hitTestCloud(o, d);
  if (cloudHit) {
    world.startCloudDrag(cloudHit, o, d);
    dismissHint();
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    updateCursorClass();
    return;
  }
  const sheepHit = world.hitTestSheep(o, d);
  if (sheepHit) {
    world.pressedSheep = sheepHit;
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  }
});

canvas.addEventListener('pointermove', (e) => {
  const { o, d } = pointerRay(e.clientX, e.clientY);
  const movePx = hypot(e.clientX - lastPtrX, e.clientY - lastPtrY);
  lastPtrX = e.clientX; lastPtrY = e.clientY;

  // Approximate intersection with meadow grass for subtle cursor breeze
  if (d[1] < -0.02) {
    const tGround = (terrainY(0, -14) - o[1]) / d[1];
    if (tGround > 2 && tGround < 45) {
      pokeX = o[0] + d[0] * tGround;
      pokeZ = o[2] + d[2] * tGround;
      pokeStrength = min(1, pokeStrength + movePx * 0.035);
    }
  }

  if (world.drag) {
    world.updateCloudDrag(o, d);
    updateCursorClass();
    return;
  }

  if (world.pressedSheep) return;

  const ch = world.hitTestCloud(o, d);
  world.hoverCloud = ch ? ch.cloud : null;
  if (!ch) {
    const sh = world.hitTestSheep(o, d);
    world.hoverSheep = sh;
    if (sh && movePx > 1.5) {
      AudioEngine.unlock();
      world.petSheep(sh, clamp(movePx / 28, 0.1, 1.4));
    }
  } else {
    world.hoverSheep = null;
  }
  updateCursorClass();
});

function releasePointer(e) {
  if (world.drag) world.endCloudDrag();
  world.pressedSheep = null;
  try { if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId); } catch {}
  updateCursorClass();
}
canvas.addEventListener('pointerup', releasePointer);
canvas.addEventListener('pointercancel', releasePointer);

window.addEventListener('keydown', (e) => {
  if (e.key === 'm' || e.key === 'M') AudioEngine.toggleMute();
});

// ---- Instance Buffer Packing Helpers ---------------------------------------
let puffCount = 0;
function pushPuff(x, y, z, r, seed, type, condense, highlight) {
  if (puffCount >= MAX_PUFFS) return;
  const i = puffCount * 4;
  puffCenterData[i] = x; puffCenterData[i + 1] = y; puffCenterData[i + 2] = z; puffCenterData[i + 3] = r;
  puffParamData[i] = seed; puffParamData[i + 1] = type; puffParamData[i + 2] = condense; puffParamData[i + 3] = highlight;
  puffCount++;
}

let bodyCount = 0;
function pushBody(px, py, pz, yaw, pitch, roll, sx, sy, sz, cr, cg, cb, alpha = 1.0) {
  if (bodyCount >= MAX_BODIES) return;
  const cy = cos(yaw), syaw = sin(yaw);
  const cp = cos(pitch), sp = sin(pitch);
  const crl = cos(roll), srl = sin(roll);

  // R = Ry(yaw) * Rx(pitch) * Rz(roll)
  const r00 = cy * crl + syaw * sp * srl;
  const r10 = cp * srl;
  const r20 = -syaw * crl + cy * sp * srl;

  const r01 = -cy * srl + syaw * sp * crl;
  const r11 = cp * crl;
  const r21 = syaw * srl + cy * sp * crl;

  const r02 = syaw * cp;
  const r12 = -sp;
  const r22 = cy * cp;

  const i = bodyCount * 16;
  bodyMatData[i] = r00 * sx; bodyMatData[i + 1] = r10 * sx; bodyMatData[i + 2] = r20 * sx; bodyMatData[i + 3] = cr;
  bodyMatData[i + 4] = r01 * sy; bodyMatData[i + 5] = r11 * sy; bodyMatData[i + 6] = r21 * sy; bodyMatData[i + 7] = cg;
  bodyMatData[i + 8] = r02 * sz; bodyMatData[i + 9] = r12 * sz; bodyMatData[i + 10] = r22 * sz; bodyMatData[i + 11] = cb;
  bodyMatData[i + 12] = px; bodyMatData[i + 13] = py; bodyMatData[i + 14] = pz; bodyMatData[i + 15] = alpha;
  bodyCount++;
}

function appendSheepAnatomy(x, y, z, yaw, sc, walkPhase, grazeDip, lookYaw, appear, inflate, squashY) {
  if (appear <= 0.02) return;
  const aScale = appear;
  const swell = 1.0 + inflate * 0.65;
  const syBody = squashY * swell * aScale;
  const sxzBody = (1.0 / sqrt(squashY)) * swell * aScale;
  const lift = inflate * 1.15 * sc;
  const cy = cos(yaw), sy = sin(yaw);
  const bx = x, by = y + lift, bz = z;

  const localToWorld = (lx, ly, lz) => [
    bx + (cy * lx + sy * lz) * sxzBody * sc,
    by + ly * syBody * sc,
    bz + (-sy * lx + cy * lz) * sxzBody * sc,
  ];

  const darkR = 0.16, darkG = 0.12, darkB = 0.10;
  const eyeR = 0.02, eyeG = 0.02, eyeB = 0.025;

  // 4 stubby legs with cute trot cycle
  const legOffsets = [
    [-0.14, 0.12, 0.18, 0],
    [0.14, 0.12, 0.18, PI],
    [-0.14, 0.12, -0.18, PI],
    [0.14, 0.12, -0.18, 0],
  ];
  for (const [lx, ly, lz, ph] of legOffsets) {
    const swing = (sin(walkPhase + ph) * 0.45 + sin(inflate * 8 + ph) * inflate * 0.55) * aScale;
    const [wx, wy, wz] = localToWorld(lx, ly * (1 - inflate * 0.25), lz);
    pushBody(wx, wy, wz, yaw, swing, 0, 0.052 * sc * aScale, 0.13 * sc * aScale, 0.052 * sc * aScale, darkR, darkG, darkB, 1.0);
  }

  // Head + Snout + Floppy Ears + Glossy Eyes (dip down while grazing)
  const headPitch = grazeDip * 0.62 - inflate * 0.2;
  const headYaw = yaw + lookYaw * (1 - grazeDip * 0.7);
  const hcy = cos(headYaw), hsy = sin(headYaw);
  const headY = lerp(0.45, 0.27, grazeDip) + inflate * 0.12;
  const headZ = lerp(0.39, 0.47, grazeDip);
  const [hx, hy, hz] = localToWorld(0, headY, headZ);

  pushBody(hx, hy, hz, headYaw, headPitch, 0, 0.135 * sc * aScale, 0.125 * sc * aScale, 0.16 * sc * aScale, darkR, darkG, darkB, 1.0);
  // Forehead wool cap
  pushPuff(hx, hy + 0.095 * sc * aScale, hz - hcy * 0.02 * sc, 0.11 * sc * aScale, 4.2, 1.0, appear, 0);

  // Two floppy ears
  for (const side of [-1, 1]) {
    const ex = hx + hcy * side * 0.14 * sc * aScale;
    const ey = hy + 0.02 * sc * aScale;
    const ez = hz - hsy * side * 0.14 * sc * aScale;
    pushBody(ex, ey, ez, headYaw, headPitch * 0.5, side * 0.65, 0.085 * sc * aScale, 0.036 * sc * aScale, 0.048 * sc * aScale, darkR * 1.1, darkG * 1.1, darkB * 1.1, 1.0);
  }

  // Two glossy dark eyes
  for (const side of [-1, 1]) {
    const fwd = 0.115 * sc * aScale;
    const out = side * 0.078 * sc * aScale;
    const ex = hx + hsy * fwd + hcy * out;
    const ey = hy + (0.032 - grazeDip * 0.03) * sc * aScale;
    const ez = hz + hcy * fwd - hsy * out;
    pushBody(ex, ey, ez, headYaw, headPitch, 0, 0.022 * sc * aScale, 0.024 * sc * aScale, 0.022 * sc * aScale, eyeR, eyeG, eyeB, 1.0);
  }
}

// ---- Resize Handler --------------------------------------------------------
let viewW = 1, viewH = 1;
function resize() {
  const dpr = min(window.devicePixelRatio || 1, MAX_DPR);
  const w = max(1, floor(window.innerWidth * dpr));
  const h = max(1, floor(window.innerHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    viewW = w;
    viewH = h;
  }
}
window.addEventListener('resize', resize);
resize();

// ---- Main Loop -------------------------------------------------------------
let prevTime = performance.now();
function frame(now) {
  const dt = min(0.05, (now - prevTime) * 0.001);
  prevTime = now;
  const time = now * 0.001;

  resize();
  pokeStrength = max(0, pokeStrength - dt * 2.2);

  // Smooth pointer + gyro camera parallax
  const targetParX = clamp(ndcX * 0.55 + gyroX * 0.85, -1, 1);
  const targetParY = clamp(ndcY * 0.28 + gyroY * 0.55, -1, 1);
  parX = lerp(parX, targetParX, clamp(dt * 4.5, 0, 1));
  parY = lerp(parY, targetParY, clamp(dt * 4.5, 0, 1));

  camPos[0] = camBasePos[0] + parX * 0.32;
  camPos[1] = camBasePos[1] + parY * 0.14;
  camTarget[0] = camBaseTarget[0] + parX * 1.45;
  camTarget[1] = camBaseTarget[1] + parY * 0.72;

  mat4Perspective((34 * PI) / 180, viewW / viewH, 0.1, 450, P);
  mat4LookAt(camPos, camTarget, [0, 1, 0], V);
  mat4Mul(P, V, VP);
  mat4Invert(VP, INV_VP);

  world.update(dt, time);
  const gust = 0.5 + 0.5 * sin(time * 0.7);
  AudioEngine.update(dt, gust);

  // 1. Render dynamic ground shadow + grass-push field
  let splatCount = 0;
  const pushSplat = (x, z, r, str, px = 0, pz = 0) => {
    if (splatCount >= MAX_SPLATS) return;
    splatData[splatCount * 4] = x;
    splatData[splatCount * 4 + 1] = z;
    splatData[splatCount * 4 + 2] = r;
    splatData[splatCount * 4 + 3] = str;
    pushData[splatCount * 2] = px;
    pushData[splatCount * 2 + 1] = pz;
    splatCount++;
  };
  for (const s of world.sheep) {
    const str = clamp(0.75 - s.inflate * 0.35, 0.25, 0.85);
    pushSplat(s.x, s.z, (0.72 + s.inflate * 0.35) * s.scale, str, sin(s.yaw) * s.speed, cos(s.yaw) * s.speed);
  }
  for (const p of world.pieces) {
    if (!p.snapBack) {
      const u = clamp(p.t / p.dur, 0, 1);
      pushSplat(p.x, p.z, 0.85 * p.scale, u * 0.55);
    }
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, fieldFbo);
  gl.viewport(0, 0, FIELD_RES, FIELD_RES);
  gl.clearColor(0, 0.5, 0.5, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  if (splatCount > 0) {
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(progField.p);
    gl.uniform4fv(progField.u.uFieldBounds, FIELD_BOUNDS);
    gl.bindVertexArray(vaoField);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbSplat);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, splatData.subarray(0, splatCount * 4));
    gl.bindBuffer(gl.ARRAY_BUFFER, vbPush);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, pushData.subarray(0, splatCount * 2));
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, splatCount);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  // 2. Pack opaque puffs (tree canopies + landed sheep wool) & bodies
  puffCount = 0;
  bodyCount = 0;

  // Distant tree trunks & canopies
  for (const tr of trees.trunks) {
    pushBody(tr.x, tr.y, tr.z, tr.yaw, 0, 0, tr.sx, tr.sy, tr.sz, 0.14, 0.10, 0.07, 1.0);
  }
  for (const tp of trees.puffs) {
    pushPuff(tp.x, tp.y, tp.z, tp.r, tp.seed, 2.0, 1.0, 0.0);
  }

  // Landed Sheep
  for (const s of world.sheep) {
    const sc = s.scale;
    const swell = 1.0 + s.inflate * 0.85;
    const syB = s.squashY * swell;
    const sxzB = (1.0 / sqrt(s.squashY)) * swell;
    const lift = s.inflate * 1.15 * sc;
    const cy = cos(s.yaw), sy = sin(s.yaw);
    const hl = max(s.petGlow * 0.6, world.hoverSheep === s ? 0.35 : 0);

    for (let i = 0; i < WOOL_TEMPLATE.length; i++) {
      const [ox, oy, oz, r] = WOOL_TEMPLATE[i];
      const wx = s.x + (cy * ox + sy * oz) * sxzB * sc;
      const wy = s.y + lift + oy * syB * sc;
      const wz = s.z + (-sy * ox + cy * oz) * sxzB * sc;
      pushPuff(wx, wy, wz, r * swell * sc, s.seed + i * 1.7, 1.0, 1.0, hl);
    }
    appendSheepAnatomy(s.x, s.y, s.z, s.yaw, sc, s.walkPhase, s.grazeDip, s.lookYaw, 1.0, s.inflate, s.squashY);
  }

  // Condensing falling pieces (appear progressively as wool/legs emerge)
  for (const p of world.pieces) {
    if (p.snapBack) continue;
    const u = clamp(p.t / p.dur, 0, 1);
    const cond = smoothstep(0.18, 0.92, u);
    const appear = smoothstep(0.38, 0.92, u);
    if (cond > 0.45) {
      const cy = cos(p.yaw), sy = sin(p.yaw);
      for (let i = 0; i < p.blobs.length; i++) {
        const b = p.blobs[i];
        const wx = p.x + lerp(b.cloudOx, cy * b.woolOx + sy * b.woolOz, cond);
        const wy = p.y + lerp(b.cloudOy, b.woolOy, cond);
        const wz = p.z + lerp(b.cloudOz, -sy * b.woolOx + cy * b.woolOz, cond);
        const wr = lerp(b.cloudR, b.woolR, cond);
        pushPuff(wx, wy, wz, wr, b.seed, 1.0, cond, 0.0);
      }
      appendSheepAnatomy(p.x, p.y, p.z, p.yaw, p.scale, u * 16, 0, 0, appear, 0, 1.0);
    }
  }
  const opaquePuffCount = puffCount;

  // Translucent puffs: sky clouds + active drag + early falling cloud pieces + pop puffs
  const softPuffs = [];
  const pushSoft = (x, y, z, r, seed, type, cond, hl) => {
    const dx = x - camPos[0], dy = y - camPos[1], dz = z - camPos[2];
    softPuffs.push({ x, y, z, r, seed, type, cond, hl, d2: dx * dx + dy * dy + dz * dz });
  };

  for (const cl of world.clouds) {
    for (const pf of cl.puffs) {
      pushSoft(cl.x + pf.ox + pf.pullX, cl.y + pf.oy + pf.pullY, cl.z + pf.oz + pf.pullZ, pf.r, pf.seed, 0.0, 0.0, cl.highlight);
    }
  }
  if (world.drag) {
    const d = world.drag;
    const ax = d.cloud.x + d.anchorOffX, ay = d.cloud.y + d.anchorOffY, az = d.cloud.z + d.anchorOffZ;
    // Elastic cloud tether stubs connecting cloud to pulled wool
    for (let s = 1; s <= 4; s++) {
      const f = s / 5;
      pushSoft(lerp(ax, d.x, f), lerp(ay, d.y, f), lerp(az, d.z, f), lerp(0.82, 0.42, f) * (1 - d.pullNorm * 0.25), s * 3.1, 0.0, 0.0, 0.65);
    }
    for (const b of d.blobs) {
      pushSoft(d.x + b.ox, d.y + b.oy, d.z + b.oz, b.r, b.seed, 1.0, 0.22, 0.6);
    }
  }
  for (const p of world.pieces) {
    const u = clamp(p.t / p.dur, 0, 1);
    if (p.snapBack) {
      for (const b of p.blobs) {
        pushSoft(p.x + b.cloudOx * (1 - u), p.y + b.cloudOy * (1 - u), p.z + b.cloudOz * (1 - u), b.cloudR * (1 - u * 0.5), b.seed, 0.0, 0.0, 0.4);
      }
    } else {
      const cond = smoothstep(0.18, 0.92, u);
      if (cond <= 0.45) {
        const cy = cos(p.yaw), sy = sin(p.yaw);
        for (const b of p.blobs) {
          const wx = p.x + lerp(b.cloudOx, cy * b.woolOx + sy * b.woolOz, cond);
          const wy = p.y + lerp(b.cloudOy, b.woolOy, cond);
          const wz = p.z + lerp(b.cloudOz, -sy * b.woolOx + cy * b.woolOz, cond);
          const wr = lerp(b.cloudR, b.woolR, cond);
          pushSoft(wx, wy, wz, wr, b.seed, 1.0, cond, 0.3);
        }
      }
    }
  }
  for (const pt of world.particles) {
    if (pt.kind === 'puff') {
      const u = pt.age / pt.life;
      pushSoft(pt.x, pt.y, pt.z, pt.scale * (1 + u * 0.7), pt.age * 5, 0.0, 0.0, (1 - u) * 0.35);
    }
  }

  softPuffs.sort((a, b) => b.d2 - a.d2);
  for (const sp of softPuffs) {
    pushPuff(sp.x, sp.y, sp.z, sp.r, sp.seed, sp.type, sp.cond, sp.hl);
  }

  // Hearts packed at the end of bodyMatData
  const opaqueBodyCount = bodyCount;
  for (const pt of world.particles) {
    if (pt.kind === 'heart') {
      const u = pt.age / pt.life;
      const sc = pt.scale * sin(min(1, u * 4) * PI * 0.5) * (1 - pow(u, 2.5) * 0.4);
      const alpha = 1 - smoothstep(0.55, 1.0, u);
      pushBody(pt.x, pt.y, pt.z, sin(pt.age * 3) * 0.25, 0, 0, sc, sc, sc, 0.98, 0.52, 0.48, alpha);
    }
  }
  const heartCount = bodyCount - opaqueBodyCount;

  // 3. Main Scene Pass
  gl.viewport(0, 0, viewW, viewH);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LESS);
  gl.depthMask(true);
  gl.disable(gl.BLEND);
  gl.clearColor(0.72, 0.78, 0.91, 1.0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  // 3a. Sky dome
  gl.depthFunc(gl.LEQUAL);
  gl.depthMask(false);
  gl.useProgram(progSky.p);
  gl.uniformMatrix4fv(progSky.u.uInvVP, false, INV_VP);
  gl.uniform3fv(progSky.u.uCamPos, camPos);
  gl.uniform3fv(progSky.u.uSunDir, SUN_DIR);
  gl.uniform1f(progSky.u.uTime, time);
  gl.bindVertexArray(vaoSky);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.depthMask(true);
  gl.depthFunc(gl.LESS);

  // 3b. Rolling Meadow Terrain
  gl.enable(gl.CULL_FACE);
  gl.useProgram(progTerrain.p);
  gl.uniformMatrix4fv(progTerrain.u.uVP, false, VP);
  gl.uniform3fv(progTerrain.u.uCamPos, camPos);
  gl.uniform3fv(progTerrain.u.uSunDir, SUN_DIR);
  gl.uniform3fv(progTerrain.u.uSunColor, SUN_COLOR);
  gl.uniform3fv(progTerrain.u.uSkyAmbient, SKY_AMBIENT);
  gl.uniform3fv(progTerrain.u.uGroundBounce, GROUND_BOUNCE);
  gl.uniform4fv(progTerrain.u.uFieldBounds, FIELD_BOUNDS);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, fieldTex);
  gl.uniform1i(progTerrain.u.uFieldTex, 0);
  gl.bindVertexArray(vaoTerrain);
  gl.drawElements(gl.TRIANGLES, terrainGeo.indices.length, gl.UNSIGNED_INT, 0);

  // 3c. Wind-Rippled Instanced Grass & Wildflowers
  gl.disable(gl.CULL_FACE);
  gl.useProgram(progGrass.p);
  gl.uniformMatrix4fv(progGrass.u.uVP, false, VP);
  gl.uniform3fv(progGrass.u.uCamPos, camPos);
  gl.uniform2fv(progGrass.u.uWindDir, WIND_DIR);
  gl.uniform1f(progGrass.u.uTime, time);
  gl.uniform3f(progGrass.u.uPoke, pokeX, pokeZ, pokeStrength);
  gl.uniform3fv(progGrass.u.uSunDir, SUN_DIR);
  gl.uniform3fv(progGrass.u.uSunColor, SUN_COLOR);
  gl.uniform3fv(progGrass.u.uSkyAmbient, SKY_AMBIENT);
  gl.uniform3fv(progGrass.u.uGroundBounce, GROUND_BOUNCE);
  gl.uniform4fv(progGrass.u.uFieldBounds, FIELD_BOUNDS);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, fieldTex);
  gl.uniform1i(progGrass.u.uFieldTex, 0);
  gl.bindVertexArray(vaoGrass);
  gl.drawElementsInstanced(gl.TRIANGLES, bladeGeo.indices.length, gl.UNSIGNED_SHORT, 0, grassInst.count);

  // 3d. Opaque Bodies (tree trunks, sheep heads/ears/legs/eyes)
  gl.enable(gl.CULL_FACE);
  if (bodyCount > 0) {
    gl.bindBuffer(gl.ARRAY_BUFFER, vbBodyInst);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, bodyMatData.subarray(0, bodyCount * 16));
  }
  if (opaqueBodyCount > 0) {
    gl.useProgram(progBody.p);
    gl.uniformMatrix4fv(progBody.u.uVP, false, VP);
    gl.uniform3fv(progBody.u.uCamPos, camPos);
    gl.uniform3fv(progBody.u.uSunDir, SUN_DIR);
    gl.uniform3fv(progBody.u.uSunColor, SUN_COLOR);
    gl.uniform3fv(progBody.u.uSkyAmbient, SKY_AMBIENT);
    gl.bindVertexArray(vaoBodySphere);
    gl.drawElementsInstanced(gl.TRIANGLES, sphereGeo.indices.length, gl.UNSIGNED_SHORT, 0, opaqueBodyCount);
  }

  // 3e. Opaque Wool & Distant Tree Canopies
  if (puffCount > 0) {
    gl.bindBuffer(gl.ARRAY_BUFFER, vbPuffCenter);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, puffCenterData.subarray(0, puffCount * 4));
    gl.bindBuffer(gl.ARRAY_BUFFER, vbPuffParam);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, puffParamData.subarray(0, puffCount * 4));
  }
  gl.useProgram(progPuff.p);
  gl.uniformMatrix4fv(progPuff.u.uVP, false, VP);
  gl.uniform3fv(progPuff.u.uCamPos, camPos);
  gl.uniform3fv(progPuff.u.uSunDir, SUN_DIR);
  gl.uniform3fv(progPuff.u.uSunColor, SUN_COLOR);
  gl.uniform3fv(progPuff.u.uSkyAmbient, SKY_AMBIENT);
  gl.uniform1f(progPuff.u.uTime, time);
  gl.bindVertexArray(vaoPuff);
  if (opaquePuffCount > 0) {
    gl.drawElementsInstanced(gl.TRIANGLES, sphereGeo.indices.length, gl.UNSIGNED_SHORT, 0, opaquePuffCount);
  }

  // 3f. Soft Translucent Clouds & Condensing Wool
  const softCount = puffCount - opaquePuffCount;
  if (softCount > 0) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    // Offset instance attributes cleanly via base-instance rebind
    gl.bindBuffer(gl.ARRAY_BUFFER, vbPuffCenter);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, opaquePuffCount * 16);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbPuffParam);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, opaquePuffCount * 16);
    gl.drawElementsInstanced(gl.TRIANGLES, sphereGeo.indices.length, gl.UNSIGNED_SHORT, 0, softCount);
    // Restore attribute pointers to 0 for next frame
    gl.bindBuffer(gl.ARRAY_BUFFER, vbPuffCenter);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbPuffParam);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, 0);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  // 3g. Floating Petting Hearts
  if (heartCount > 0) {
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.useProgram(progBody.p);
    gl.bindVertexArray(vaoHeart);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbBodyInst);
    for (let i = 0; i < 4; i++) {
      gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, 64, opaqueBodyCount * 64 + i * 16);
    }
    gl.drawElementsInstanced(gl.TRIANGLES, heartGeo.indices.length, gl.UNSIGNED_SHORT, 0, heartCount);
    for (let i = 0; i < 4; i++) {
      gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, 64, i * 16);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
