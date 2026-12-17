// ============================================================================
// SweepDebris — WebGL2 Multi-Pass HDR Orbital Renderer & Controls
// ============================================================================
const canvas = document.getElementById('scene');
const fallback = document.getElementById('fallback');
const hintEl = document.getElementById('hint');
const controlsEl = document.getElementById('controls');

const gl = canvas.getContext('webgl2', {
  antialias: false,
  alpha: false,
  powerPreference: 'high-performance',
});
if (!gl) {
  fallback.hidden = false;
  throw new Error('WebGL2 required');
}

const extFloat = gl.getExtension('EXT_color_buffer_float');
const isCoarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const MAX_DPR = isCoarse ? 1.5 : 2.0;
const MICRO_COUNT = isCoarse ? 9000 : 16000;
const FX_SCALE = isCoarse ? 0.5 : 0.6;
const HDR_IFMT = extFloat ? gl.RGBA16F : gl.RGBA8;
const HDR_TYPE = extFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

// ---- Helpers ---------------------------------------------------------------
function compileShader(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error('Shader error:\n' + gl.getShaderInfoLog(s) + '\n' + src.slice(0, 350));
  }
  return s;
}
function makeProg(vsSrc, fsSrc) {
  const p = gl.createProgram();
  const vs = compileShader(gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl.FRAGMENT_SHADER, fsSrc);
  gl.attachShader(p, vs); gl.attachShader(p, fs);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error('Link error: ' + gl.getProgramInfoLog(p));
  }
  gl.deleteShader(vs); gl.deleteShader(fs);
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    u[info.name] = gl.getUniformLocation(p, info.name);
  }
  return { p, u };
}
function makeBuf(data, usage = gl.STATIC_DRAW, target = gl.ARRAY_BUFFER) {
  const b = gl.createBuffer();
  gl.bindBuffer(target, b);
  gl.bufferData(target, data, usage);
  return b;
}
function makeTex(w, h, ifmt, fmt, type, filter = gl.LINEAR) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
function makeFbo(w, h, { colorCount = 1, depth = false, ifmt = HDR_IFMT, fmt = gl.RGBA, type = HDR_TYPE } = {}) {
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  const colors = [], attachments = [];
  for (let i = 0; i < colorCount; i++) {
    const ct = makeTex(w, h, ifmt, fmt, type, gl.LINEAR);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, ct, 0);
    colors.push(ct);
    attachments.push(gl.COLOR_ATTACHMENT0 + i);
  }
  if (colorCount > 1) gl.drawBuffers(attachments);
  let depthTex = null;
  if (depth) {
    depthTex = makeTex(w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTex, 0);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, colors, depthTex, w, h };
}
function resizeFbo(rt, w, h) {
  w = max(1, w); h = max(1, h);
  if (rt.w === w && rt.h === h) return;
  rt.w = w; rt.h = h;
  for (const ct of rt.colors) {
    gl.bindTexture(gl.TEXTURE_2D, ct);
    gl.texImage2D(gl.TEXTURE_2D, 0, HDR_IFMT, w, h, 0, gl.RGBA, HDR_TYPE, null);
  }
  if (rt.depthTex) {
    gl.bindTexture(gl.TEXTURE_2D, rt.depthTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  }
}

// ---- Programs --------------------------------------------------------------
const progNoise3D = makeProg(QUAD_VS, NOISE3D_FS);
const progSpaceEarth = makeProg(QUAD_VS, SPACE_EARTH_FS);
const progMicro = makeProg(MICRO_VS, MICRO_FS);
const progDebris = makeProg(DEBRIS_VS, DEBRIS_FS);
const progFx = makeProg(QUAD_VS, FX_FS);
const progSpark = makeProg(SPARK_VS, SPARK_FS);
const progComp = makeProg(QUAD_VS, COMP_FS);
const progBokeh = makeProg(QUAD_VS, BOKEH_FS);
const progBloomDown = makeProg(QUAD_VS, BLOOM_DOWN_FS);
const progBloomUp = makeProg(QUAD_VS, BLOOM_UP_FS);
const progFinal = makeProg(QUAD_VS, FINAL_FS);

const vaoQuad = gl.createVertexArray();

// ---- Bake 3D Perlin-Worley Texture -----------------------------------------
const NOISE_SIZE = 64;
const noiseTex3D = gl.createTexture();
gl.bindTexture(gl.TEXTURE_3D, noiseTex3D);
gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.REPEAT);
gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.REPEAT);
gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.REPEAT);
{
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.viewport(0, 0, NOISE_SIZE, NOISE_SIZE);
  gl.useProgram(progNoise3D.p);
  gl.uniform1f(progNoise3D.u.uSize, NOISE_SIZE);
  gl.bindVertexArray(vaoQuad);
  for (let z = 0; z < NOISE_SIZE; z++) {
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, noiseTex3D, 0, z);
    gl.uniform1f(progNoise3D.u.uLayer, z);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(fbo);
}

// ---- Geometry VAOs ---------------------------------------------------------
function makeDebrisVAO(mesh) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  makeBuf(mesh.pos); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  makeBuf(mesh.nor); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
  makeBuf(mesh.col); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 0, 0);
  makeBuf(mesh.mat); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 0, 0);
  makeBuf(mesh.idx, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER);
  return { vao, count: mesh.idx.length };
}
const craftVAOs = buildSpacecraftParts().map((p) => ({
  core: makeDebrisVAO(p.core),
  stub: makeDebrisVAO(p.stub),
  wingL: makeDebrisVAO(p.wingL),
  wingR: makeDebrisVAO(p.wingR),
  head: makeDebrisVAO(p.head),
}));
const astroParts = buildAstronautParts();
const astroVAOs = {
  torso: makeDebrisVAO(astroParts.torso),
  head: makeDebrisVAO(astroParts.head),
  armL: makeDebrisVAO(astroParts.armL),
  armR: makeDebrisVAO(astroParts.armR),
  leg: makeDebrisVAO(astroParts.leg),
};

const microGeo = buildMicroShardMesh();
const microInst = buildMicroDebrisInstances(MICRO_COUNT);
const vaoMicro = gl.createVertexArray();
gl.bindVertexArray(vaoMicro);
makeBuf(microGeo.pos); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
makeBuf(microGeo.nor); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
makeBuf(microInst.orbit); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(2, 1);
makeBuf(microInst.misc); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(3, 1);

const MAX_SPARKS = 512;
const sparkPosData = new Float32Array(MAX_SPARKS * 4);
const sparkColData = new Float32Array(MAX_SPARKS * 4);
const vaoSpark = gl.createVertexArray();
gl.bindVertexArray(vaoSpark);
const vbSparkPos = makeBuf(sparkPosData.byteLength, gl.DYNAMIC_DRAW);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
const vbSparkCol = makeBuf(sparkColData.byteLength, gl.DYNAMIC_DRAW);
gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
gl.bindVertexArray(null);

// FX Data Texture (128 x 4 RGBA32F)
const fxDataArr = new Float32Array(128 * 4 * 4);
const fxDataTex = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, fxDataTex);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 128, 4, 0, gl.RGBA, gl.FLOAT, fxDataArr);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

// ---- Render Targets --------------------------------------------------------
const sceneRT = makeFbo(4, 4, { colorCount: 1, depth: true });
const fxRT = makeFbo(4, 4, { colorCount: 2, depth: false });
const compRT = makeFbo(4, 4, { colorCount: 1, depth: false });
const dofRT = makeFbo(4, 4, { colorCount: 1, depth: false });
const bloomDownRTs = [0, 1, 2, 3, 4].map(() => makeFbo(4, 4));
const bloomUpRTs = [0, 1, 2, 3].map(() => makeFbo(4, 4));

let viewW = 1, viewH = 1;
function resize() {
  const dpr = min(window.devicePixelRatio || 1, MAX_DPR);
  const w = max(1, floor(window.innerWidth * dpr));
  const h = max(1, floor(window.innerHeight * dpr));
  if (canvas.width === w && canvas.height === h) return;
  canvas.width = w; canvas.height = h; viewW = w; viewH = h;
  resizeFbo(sceneRT, w, h);
  resizeFbo(fxRT, max(1, Math.round(w * FX_SCALE)), max(1, Math.round(h * FX_SCALE)));
  resizeFbo(compRT, w, h);
  const dofScale = min(0.5, 720 / h);
  let bw = max(1, Math.round(w * dofScale)), bh = max(1, Math.round(h * dofScale));
  resizeFbo(dofRT, bw, bh);
  for (let i = 0; i < bloomDownRTs.length; i++) { bw = max(1, bw >> 1); bh = max(1, bh >> 1); resizeFbo(bloomDownRTs[i], bw, bh); }
  for (let i = 0; i < bloomUpRTs.length; i++) { const s = bloomDownRTs[bloomDownRTs.length - 2 - i]; resizeFbo(bloomUpRTs[i], s.w, s.h); }
}
window.addEventListener('resize', resize);
resize();

// ---- World & Floating Controls UI ------------------------------------------
const world = new SpaceWorld();

const SVG_NS = 'http://www.w3.org/2000/svg';
function mkIcon(paths) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '18'); svg.setAttribute('height', '18');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) { const p = document.createElementNS(SVG_NS, 'path'); p.setAttribute('d', d); svg.append(p); }
  return svg;
}
const iconSoundOn = mkIcon(['M11 5L6 9H2v6h4l5 4V5z', 'M15.54 8.46a5 5 0 0 1 0 7.07', 'M19.07 4.93a10 10 0 0 1 0 14.14']);
const iconSoundOff = mkIcon(['M11 5L6 9H2v6h4l5 4V5z', 'M22 9l-6 6', 'M16 9l6 6']);
const iconGyro = mkIcon(['M12 2a10 10 0 1 0 10 10', 'M12 6a6 6 0 1 0 6 6', 'M12 12h8']);

const soundBtn = document.createElement('button');
soundBtn.type = 'button'; soundBtn.className = 'floating-icon-btn sound-toggle'; soundBtn.title = 'Toggle sound (M)';
const soundSpan = document.createElement('span'); soundSpan.className = 'sound-toggle-icon';
soundBtn.append(soundSpan);
soundBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
soundBtn.addEventListener('click', (e) => { e.stopPropagation(); AudioEngine.toggleMute(); });
AudioEngine.onStateChange(({ ready, active }) => {
  const on = ready && active;
  soundSpan.replaceChildren(on ? iconSoundOn : iconSoundOff);
  soundBtn.classList.toggle('is-on', on);
  soundBtn.setAttribute('aria-pressed', String(on));
  soundBtn.setAttribute('aria-label', on ? 'Mute sound' : 'Enable sound');
});

let gyroEnabled = false, gyroBaseB = null, gyroBaseG = null, gyroX = 0, gyroY = 0;
const gyroBtn = document.createElement('button');
gyroBtn.type = 'button'; gyroBtn.className = 'floating-icon-btn gyro-toggle is-hidden';
gyroBtn.title = 'Enable tilt parallax'; gyroBtn.setAttribute('aria-label', 'Enable tilt parallax');
gyroBtn.append(iconGyro);
if (isCoarse && typeof DeviceOrientationEvent !== 'undefined') gyroBtn.classList.remove('is-hidden');
function onOrient(e) {
  if (!gyroEnabled || e.beta == null || e.gamma == null) return;
  if (gyroBaseB === null) { gyroBaseB = e.beta; gyroBaseG = e.gamma; }
  gyroX = clamp((e.gamma - gyroBaseG) / 28, -1, 1);
  gyroY = clamp((e.beta - gyroBaseB) / 24, -1, 1);
}
gyroBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
gyroBtn.addEventListener('click', async (e) => {
  e.stopPropagation();
  if (!gyroEnabled && typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    try { if ((await DeviceOrientationEvent.requestPermission()) !== 'granted') return; } catch { return; }
  }
  gyroEnabled = !gyroEnabled; gyroBaseB = null; gyroBaseG = null;
  if (gyroEnabled) window.addEventListener('deviceorientation', onOrient);
  else { window.removeEventListener('deviceorientation', onOrient); gyroX = 0; gyroY = 0; }
  gyroBtn.classList.toggle('is-on', gyroEnabled);
});
controlsEl.append(gyroBtn, soundBtn);

const hintTimer = setTimeout(() => { if (!world.hasInteracted) hintEl.classList.add('show'); }, 1500);
const dismissHint = () => { clearTimeout(hintTimer); hintEl.classList.remove('show'); };

// ---- Camera & Pointer Interaction ------------------------------------------
const BASE_PITCH = (-4.2 * PI) / 180;
const camPos = [0, 0, 0];
const camTarget = [0, sin(BASE_PITCH) * 24, -cos(BASE_PITCH) * 24];
const V = new Float32Array(16), P = new Float32Array(16), VP = new Float32Array(16);
const V_INV = new Float32Array(16), P_INV = new Float32Array(16), VP_INV = new Float32Array(16);

let ndcX = 0, ndcY = 0, lastPtrX = 0, lastPtrY = 0, parX = 0, parY = 0;
let sweepPos = [0, 0, -24], sweepStr = 0, sparkleCd = 0;

function pointerRay(cx, cy) {
  const r = canvas.getBoundingClientRect();
  ndcX = ((cx - r.left) / r.width) * 2 - 1;
  ndcY = 1 - ((cy - r.top) / r.height) * 2;
  const nearW = unprojectPoint(ndcX, ndcY, -1, VP_INV);
  const farW = unprojectPoint(ndcX, ndcY, 1, VP_INV);
  const dx = farW[0] - nearW[0], dy = farW[1] - nearW[1], dz = farW[2] - nearW[2];
  const inv = 1 / (hypot(dx, dy, dz) || 1);
  return { o: nearW, d: [dx * inv, dy * inv, dz * inv] };
}

function updateCursor() {
  canvas.classList.toggle('grabbing', Boolean(world.grab));
  canvas.classList.toggle('can-grab', !world.grab && Boolean(world.hoverDebris));
}

canvas.addEventListener('pointerdown', (e) => {
  AudioEngine.unlock();
  lastPtrX = e.clientX; lastPtrY = e.clientY;
  const { o, d } = pointerRay(e.clientX, e.clientY);
  if (world.beginPointer(o, d)) {
    dismissHint();
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    updateCursor();
  }
});

canvas.addEventListener('pointermove', (e) => {
  const { o, d } = pointerRay(e.clientX, e.clientY);
  const movePx = hypot(e.clientX - lastPtrX, e.clientY - lastPtrY);
  lastPtrX = e.clientX; lastPtrY = e.clientY;

  if (world.grab) {
    world.updatePointer(o, d);
    updateCursor();
    return;
  }

  const hit = world.pickDebris(o, d, 1.3);
  world.hoverDebris = hit ? hit.d : null;
  if (!hit && movePx > 3.5) {
    // Ion sweep across micro-debris field
    const dist = 24;
    sweepPos = [o[0] + d[0] * dist, o[1] + d[1] * dist, o[2] + d[2] * dist];
    sweepStr = min(1, sweepStr + movePx * 0.04);
    if (sparkleCd <= 0 && movePx > 8) {
      sparkleCd = 0.14;
      world.emitSparks(sweepPos[0], sweepPos[1], sweepPos[2], 3, 0, -1.2, 0, false);
      AudioEngine.playSweepSparkle(clamp(ndcX, -0.8, 0.8));
    }
  }
  updateCursor();
});

function releasePtr(e) {
  if (world.grab) world.endPointer();
  try { if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId); } catch {}
  updateCursor();
}
canvas.addEventListener('pointerup', releasePtr);
canvas.addEventListener('pointercancel', releasePtr);
const keys = new Set();
window.addEventListener('keydown', (e) => {
  if (e.key === 'm' || e.key === 'M') AudioEngine.toggleMute();
  else keys.add(e.key.toLowerCase());
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

// ---- Main Frame Loop -------------------------------------------------------
let prevNow = performance.now();
const MODEL_MAT = new Float32Array(16), SUB_MAT = new Float32Array(16), PART_MAT = new Float32Array(16);

function drawSubPart(vao, subMat) {
  mat4Mul(MODEL_MAT, subMat, PART_MAT);
  gl.uniformMatrix4fv(progDebris.u.uModel, false, PART_MAT);
  gl.bindVertexArray(vao.vao);
  gl.drawElements(gl.TRIANGLES, vao.count, gl.UNSIGNED_SHORT, 0);
}

function frame(now) {
  const dt = min(0.05, (now - prevNow) * 0.001);
  prevNow = now;
  const time = now * 0.001;
  resize();
  sweepStr = max(0, sweepStr - dt * 2.4);
  sparkleCd = max(0, sparkleCd - dt);

  const tx = clamp(ndcX * 0.55 + gyroX * 0.85, -1, 1);
  const ty = clamp(ndcY * 0.28 + gyroY * 0.55, -1, 1);
  parX = lerp(parX, tx, clamp(dt * 4.5, 0, 1));
  parY = lerp(parY, ty, clamp(dt * 4.5, 0, 1));

  const yawOff = -parX * ((7.0 * PI) / 180);
  const pitchOff = BASE_PITCH + parY * ((3.5 * PI) / 180);
  camTarget[0] = sin(yawOff) * 24;
  camTarget[1] = sin(pitchOff) * 24;
  camTarget[2] = -cos(yawOff) * 24;

  mat4Perspective((34 * PI) / 180, viewW / viewH, 0.1, 4000, P);
  mat4LookAt(camPos, camTarget, [0, 1, 0], V);
  mat4Mul(P, V, VP);
  mat4Invert(V, V_INV);
  mat4Invert(P, P_INV);
  mat4Invert(VP, VP_INV);

  const mx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
  const my = (keys.has('e') || keys.has(' ') ? 1 : 0) - (keys.has('q') ? 1 : 0);
  const mz = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
  world.astro.manualInput = [mx, my, mz];

  world.update(dt, time);
  AudioEngine.update(dt);

  // 1. Main HDR Scene Pass
  gl.bindFramebuffer(gl.FRAMEBUFFER, sceneRT.fbo);
  gl.viewport(0, 0, sceneRT.w, sceneRT.h);
  gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);

  // 1a. Ray-Traced Earth + Starfield + Atmospheric Limb + Aurora (writes gl_FragDepth)
  gl.depthFunc(gl.ALWAYS);
  gl.useProgram(progSpaceEarth.p);
  gl.uniformMatrix4fv(progSpaceEarth.u.uVP, false, VP);
  gl.uniformMatrix4fv(progSpaceEarth.u.uInvVP, false, VP_INV);
  gl.uniform3fv(progSpaceEarth.u.uCamPos, camPos);
  gl.uniform3fv(progSpaceEarth.u.uSunDir, SUN_DIR);
  gl.uniform3fv(progSpaceEarth.u.uEarthCenter, EARTH_CENTER);
  gl.uniform1f(progSpaceEarth.u.uEarthRadius, EARTH_RADIUS);
  gl.uniform1f(progSpaceEarth.u.uTime, time);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, noiseTex3D);
  gl.uniform1i(progSpaceEarth.u.uNoise, 0);
  gl.bindVertexArray(vaoQuad);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.depthFunc(gl.LESS);

  // 1b. Instanced Sun-Glinting Micro-Debris Ring
  gl.useProgram(progMicro.p);
  gl.uniformMatrix4fv(progMicro.u.uVP, false, VP);
  gl.uniform3fv(progMicro.u.uCamPos, camPos);
  gl.uniform3fv(progMicro.u.uSunDir, SUN_DIR);
  gl.uniform3fv(progMicro.u.uEarthCenter, EARTH_CENTER);
  gl.uniform1f(progMicro.u.uTime, time);
  gl.uniform3fv(progMicro.u.uSweepPos, sweepPos);
  gl.uniform1f(progMicro.u.uSweepStr, sweepStr);
  gl.bindVertexArray(vaoMicro);
  gl.drawArraysInstanced(gl.TRIANGLES, 0, microGeo.count, microInst.count);

  // 1c. Hero Orbital Spacecraft & Debris (+ Unfurling Gold Kapton Drag Sails)
  gl.enable(gl.CULL_FACE);
  gl.useProgram(progDebris.p);
  gl.uniformMatrix4fv(progDebris.u.uVP, false, VP);
  gl.uniform3fv(progDebris.u.uCamPos, camPos);
  gl.uniform3fv(progDebris.u.uSunDir, SUN_DIR);
  gl.uniform1f(progDebris.u.uTime, time);

  for (const d of world.debris) {
    gl.uniform1f(progDebris.u.uHeat, d.heat);
    const vl = hypot(d.vx, d.vy, d.vz) || 1;
    gl.uniform3f(progDebris.u.uVelDir, d.vx / vl, d.vy / vl, d.vz / vl);
    const hl = (world.hoverDebris === d || (world.grab && world.grab.d === d)) ? 1 : 0;
    gl.uniform1f(progDebris.u.uHighlight, hl);
    gl.uniform1f(progDebris.u.uRepair, d.repair);
    gl.uniform1f(progDebris.u.uAlive, d.alive);
    gl.uniform1f(progDebris.u.uSeed, d.seed);

    const parts = craftVAOs[d.type];
    const prog = max(d.repair, d.alive);
    mat4FromEulerPos(d.x, d.y, d.z, d.rx, d.ry, d.rz, d.scale, d.scale, d.scale, MODEL_MAT);

    // 1. Core bus/hull — always solid & visible
    mat4FromEulerPos(0, 0, 0, 0, 0, 0, 1, 1, 1, SUB_MAT);
    drawSubPart(parts.core, SUB_MAT);

    // 2. Broken scrap stub — unbolts & drifts off during repair (0.18 -> 0.55)
    if (prog < 0.55) {
      const det = smoothstep(0.18, 0.55, prog);
      const stScale = 1 - smoothstep(0.38, 0.55, prog);
      const sx = d.type === 0 ? -0.34 - det * 0.8 : -det * 0.7;
      const sy = det * 0.45;
      mat4FromEulerPos(sx, sy, det * 0.3, det * 1.4, det * 0.9, det * 1.2, stScale, stScale, stScale, SUB_MAT);
      drawSubPart(parts.stub, SUB_MAT);
    }

    // 3. Articulated Wings / Radiators / Sunshields / Lab Modules (hinge & slide open 0.20 -> 0.85)
    const wEase = smoothstep(0.20, 0.85, prog);
    if (wEase > 0.01) {
      if (d.type === 0) {
        // Sat wings: hinge open from folded-along-bus (90deg) and slide out
        const fold = (1 - wEase) * (PI * 0.48);
        mat4FromEulerPos(-0.34 * wEase, 0, 0, 0, fold, -fold * 0.4, wEase, 1, wEase, SUB_MAT);
        drawSubPart(parts.wingL, SUB_MAT);
        mat4FromEulerPos(0.34 * wEase, 0, 0, 0, -fold, fold * 0.4, wEase, 1, wEase, SUB_MAT);
        drawSubPart(parts.wingR, SUB_MAT);
      } else if (d.type === 1) {
        // Rocket Tug: radiator wings hinge open radially & porthole ring locks in
        mat4FromEulerPos(0, 0, 0, 0, (1 - wEase) * 1.2, 0, wEase, 1, wEase, SUB_MAT);
        drawSubPart(parts.wingL, SUB_MAT);
        drawSubPart(parts.wingR, SUB_MAT);
      } else if (d.type === 2) {
        // Webb Telescope: diamond sunshields & hex wings fan open symmetrically
        const fan = (1 - wEase) * 0.95;
        mat4FromEulerPos((1 - wEase) * 0.25, 0, 0, 0, fan, -fan * 0.5, wEase, 1, wEase, SUB_MAT);
        drawSubPart(parts.wingL, SUB_MAT);
        mat4FromEulerPos(-(1 - wEase) * 0.25, 0, 0, 0, -fan, fan * 0.5, wEase, 1, wEase, SUB_MAT);
        drawSubPart(parts.wingR, SUB_MAT);
      } else {
        // Research Station: crossing lab module slides in + copper arrays hinge flat
        mat4FromEulerPos(0, 0, (1 - wEase) * 0.75, 0, 0, 0, 1, 1, wEase, SUB_MAT);
        drawSubPart(parts.wingL, SUB_MAT);
        mat4FromEulerPos(0, 0, 0, (1 - wEase) * 1.3, 0, 0, wEase, 1, wEase, SUB_MAT);
        drawSubPart(parts.wingR, SUB_MAT);
      }
    }

    // 4. Dish / Ion Collar / Hex Mirror & Boom / Cupola (deploys & locks 0.48 -> 1.0)
    const hEase = smoothstep(0.48, 1.0, prog);
    if (hEase > 0.01) {
      if (d.type === 0) {
        mat4FromEulerPos(0, 0.36 + (1 - hEase) * -0.15, 0, 0.22 * hEase, 0, 0, hEase, hEase, hEase, SUB_MAT);
      } else if (d.type === 1) {
        mat4FromEulerPos(0, (1 - hEase) * -0.20, 0, 0, 0, 0, 1, hEase, 1, SUB_MAT);
      } else if (d.type === 2) {
        // Secondary tripod boom swings forward 80 deg & hex mirrors lift into place
        mat4FromEulerPos(0, 0, 0, (1 - hEase) * -1.35, 0, 0, hEase, hEase, hEase, SUB_MAT);
      } else {
        mat4FromEulerPos(0, (1 - hEase) * -0.16, 0, 0, 0, 0, hEase, hEase, hEase, SUB_MAT);
      }
      drawSubPart(parts.head, SUB_MAT);
    }
  }

  // 1c-2. Articulated 3D EVA Astronaut (patrolling, navigating & welding satellites live!)
  {
    const a = world.astro;
    gl.uniform1f(progDebris.u.uHeat, 0);
    gl.uniform3f(progDebris.u.uVelDir, 0, 1, 0);
    gl.uniform1f(progDebris.u.uHighlight, 0);
    gl.uniform1f(progDebris.u.uRepair, a.weldingNow ? 0.5 : 0);
    gl.uniform1f(progDebris.u.uAlive, 1);
    gl.uniform1f(progDebris.u.uSeed, 0.37);

    mat4FromEulerPos(a.x, a.y, a.z, a.pitch, a.yaw, a.roll, 1.15, 1.15, 1.15, MODEL_MAT);
    mat4FromEulerPos(0, 0, 0, 0, 0, 0, 1, 1, 1, SUB_MAT);
    drawSubPart(astroVAOs.torso, SUB_MAT);

    // Helmet & golden visor nodding attentively toward target
    mat4FromEulerPos(0, 0.40, 0.02, a.weldingNow ? 0.16 : 0.04 * sin(time * 1.4), a.weldSweep * 0.25, 0, 1, 1, 1, SUB_MAT);
    drawSubPart(astroVAOs.head, SUB_MAT);

    // Left arm & right arm with plasma welder sweeping over damaged joints
    const driftA = sin(time * 1.6) * 0.09;
    mat4FromEulerPos(-0.24, 0.24, 0.02, -0.18 - a.armReach * 1.15 + driftA, 0.15 * a.armReach, -0.14 + a.armReach * 0.12, 1, 1, 1, SUB_MAT);
    drawSubPart(astroVAOs.armL, SUB_MAT);

    mat4FromEulerPos(0.24, 0.24, 0.02, -0.22 - a.armReach * 1.32 + a.weldSweep * 0.45, -0.15 * a.armReach + a.weldSweep, 0.14 - a.armReach * 0.10, 1, 1, 1, SUB_MAT);
    drawSubPart(astroVAOs.armR, SUB_MAT);

    // Zero-G floating legs
    const legSw = sin(time * 1.7) * 0.14 + clamp(hypot(a.vx, a.vz) * 0.05, 0, 0.25);
    mat4FromEulerPos(-0.10, -0.22, 0, legSw, 0, -0.04, 1, 1, 1, SUB_MAT);
    drawSubPart(astroVAOs.leg, SUB_MAT);
    mat4FromEulerPos(0.10, -0.22, 0, -legSw * 0.85, 0, 0.04, 1, 1, 1, SUB_MAT);
    drawSubPart(astroVAOs.leg, SUB_MAT);
  }

  // 1d. HDR Sparks (Re-entry Embers & Sweep Sparkles)
  if (world.sparks.length > 0) {
    const sCount = min(MAX_SPARKS, world.sparks.length);
    for (let i = 0; i < sCount; i++) {
      const sp = world.sparks[i];
      const u = sp.age / sp.life;
      sparkPosData[i * 4] = sp.x; sparkPosData[i * 4 + 1] = sp.y; sparkPosData[i * 4 + 2] = sp.z;
      sparkPosData[i * 4 + 3] = sp.size * (1 - u * 0.5);
      sparkColData[i * 4] = sp.r; sparkColData[i * 4 + 1] = sp.g; sparkColData[i * 4 + 2] = sp.b;
      sparkColData[i * 4 + 3] = 1 - u;
    }
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.useProgram(progSpark.p);
    gl.uniformMatrix4fv(progSpark.u.uVP, false, VP);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbSparkPos); gl.bufferSubData(gl.ARRAY_BUFFER, 0, sparkPosData.subarray(0, sCount * 4));
    gl.bindBuffer(gl.ARRAY_BUFFER, vbSparkCol); gl.bufferSubData(gl.ARRAY_BUFFER, 0, sparkColData.subarray(0, sCount * 4));
    gl.bindVertexArray(vaoSpark);
    gl.drawArrays(gl.POINTS, 0, sCount);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }

  // 2. Half-Res Volumetric Magnetic Tether & Plasma/Ion Trails
  fxDataArr.fill(0);
  let fxCount = 0;
  for (const d of world.debris) {
    if (fxCount >= 24) break;
    if (d.heat > 0.02) {
      const i0 = fxCount * 4, i1 = (128 + fxCount) * 4;
      fxDataArr[i0] = d.x; fxDataArr[i0 + 1] = d.y; fxDataArr[i0 + 2] = d.z; fxDataArr[i0 + 3] = d.radius;
      const vl = hypot(d.vx, d.vy, d.vz) || 1;
      fxDataArr[i1] = d.vx / vl; fxDataArr[i1 + 1] = d.vy / vl; fxDataArr[i1 + 2] = d.vz / vl; fxDataArr[i1 + 3] = d.heat;
      fxCount++;
    } else if (d.state === 'alive' && d.type === 1) {
      const i0 = fxCount * 4, i1 = (128 + fxCount) * 4;
      fxDataArr[i0] = d.x - 1.0 * d.scale; fxDataArr[i0 + 1] = d.y; fxDataArr[i0 + 2] = d.z; fxDataArr[i0 + 3] = d.radius * 1.15;
      fxDataArr[i1] = 1.0; fxDataArr[i1 + 1] = 0.0; fxDataArr[i1 + 2] = 0.0; fxDataArr[i1 + 3] = -0.95;
      fxCount++;
    }
  }
  if (world.grab) {
    const g = world.grab;
    const r2 = 2 * 128 * 4;
    fxDataArr[r2] = g.anchor[0]; fxDataArr[r2 + 1] = g.anchor[1]; fxDataArr[r2 + 2] = g.anchor[2]; fxDataArr[r2 + 3] = 1;
    fxDataArr[r2 + 4] = g.d.x; fxDataArr[r2 + 5] = g.d.y; fxDataArr[r2 + 6] = g.d.z; fxDataArr[r2 + 7] = g.tension;
  } else if (world.astro.weldingNow && world.astro.target) {
    // Render crisp glowing cyan-gold welding arc between astronaut's welder & target satellite
    const a = world.astro;
    const handX = a.x + sin(a.yaw) * 0.55 + cos(a.yaw) * 0.24;
    const handY = a.y + 0.16;
    const handZ = a.z + cos(a.yaw) * 0.55 - sin(a.yaw) * 0.24;
    const r2 = 2 * 128 * 4;
    fxDataArr[r2] = handX; fxDataArr[r2 + 1] = handY; fxDataArr[r2 + 2] = handZ; fxDataArr[r2 + 3] = 1;
    fxDataArr[r2 + 4] = a.weldTip[0]; fxDataArr[r2 + 5] = a.weldTip[1]; fxDataArr[r2 + 6] = a.weldTip[2]; fxDataArr[r2 + 7] = 0.85;
  }
  gl.bindTexture(gl.TEXTURE_2D, fxDataTex);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 128, 4, gl.RGBA, gl.FLOAT, fxDataArr);

  gl.bindFramebuffer(gl.FRAMEBUFFER, fxRT.fbo);
  gl.viewport(0, 0, fxRT.w, fxRT.h);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
  gl.useProgram(progFx.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, noiseTex3D); gl.uniform1i(progFx.u.uNoise, 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, sceneRT.depthTex); gl.uniform1i(progFx.u.uDepth, 1);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, fxDataTex); gl.uniform1i(progFx.u.uFxData, 2);
  gl.uniformMatrix4fv(progFx.u.uProjInv, false, P_INV);
  gl.uniformMatrix4fv(progFx.u.uViewInv, false, V_INV);
  gl.uniform3fv(progFx.u.uCamPos, camPos);
  gl.uniform1f(progFx.u.uNear, 0.1); gl.uniform1f(progFx.u.uFar, 4000.0);
  gl.uniform1i(progFx.u.uCount, fxCount);
  gl.uniform1f(progFx.u.uTime, time);
  gl.bindVertexArray(vaoQuad);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  // 3. Composite -> DoF Bokeh -> 5-Level Bloom -> Final ACES
  gl.bindFramebuffer(gl.FRAMEBUFFER, compRT.fbo);
  gl.viewport(0, 0, compRT.w, compRT.h);
  gl.useProgram(progComp.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sceneRT.colors[0]); gl.uniform1i(progComp.u.uScene, 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, sceneRT.depthTex); gl.uniform1i(progComp.u.uSceneDepth, 1);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, fxRT.colors[0]); gl.uniform1i(progComp.u.uFx, 2);
  gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, fxRT.colors[1]); gl.uniform1i(progComp.u.uFxDepth, 3);
  gl.uniform1f(progComp.u.uNear, 0.1); gl.uniform1f(progComp.u.uFar, 4000.0);
  gl.uniform1f(progComp.u.uFocus, 25.0); gl.uniform1f(progComp.u.uAperture, 1.8); gl.uniform1f(progComp.u.uMaxCoc, 12.0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  gl.bindFramebuffer(gl.FRAMEBUFFER, dofRT.fbo);
  gl.viewport(0, 0, dofRT.w, dofRT.h);
  gl.useProgram(progBokeh.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, compRT.colors[0]); gl.uniform1i(progBokeh.u.uColor, 0);
  gl.uniform2f(progBokeh.u.uTexel, 1 / dofRT.w, 1 / dofRT.h);
  gl.uniform1f(progBokeh.u.uMaxRadius, 6.0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  gl.useProgram(progBloomDown.p);
  let srcTex = compRT.colors[0], srcW = compRT.w, srcH = compRT.h;
  for (let i = 0; i < bloomDownRTs.length; i++) {
    const rt = bloomDownRTs[i];
    gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fbo); gl.viewport(0, 0, rt.w, rt.h);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, srcTex); gl.uniform1i(progBloomDown.u.uSrc, 0);
    gl.uniform2f(progBloomDown.u.uTexel, 1 / srcW, 1 / srcH);
    gl.uniform1f(progBloomDown.u.uThreshold, i === 0 ? 1.05 : 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    srcTex = rt.colors[0]; srcW = rt.w; srcH = rt.h;
  }
  gl.useProgram(progBloomUp.p);
  for (let i = 0; i < bloomUpRTs.length; i++) {
    const rt = bloomUpRTs[i], base = bloomDownRTs[bloomDownRTs.length - 2 - i];
    gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fbo); gl.viewport(0, 0, rt.w, rt.h);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, srcTex); gl.uniform1i(progBloomUp.u.uSrc, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, base.colors[0]); gl.uniform1i(progBloomUp.u.uBase, 1);
    gl.uniform2f(progBloomUp.u.uTexel, 1 / srcW, 1 / srcH);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    srcTex = rt.colors[0]; srcW = rt.w; srcH = rt.h;
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, viewW, viewH);
  gl.useProgram(progFinal.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, compRT.colors[0]); gl.uniform1i(progFinal.u.uSharp, 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, dofRT.colors[0]); gl.uniform1i(progFinal.u.uBlur, 1);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, srcTex); gl.uniform1i(progFinal.u.uBloom, 2);
  gl.uniform1f(progFinal.u.uTime, time);
  gl.uniform2f(progFinal.u.uAspect, viewW / max(1, viewH), 1.0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
