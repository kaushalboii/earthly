// ============================================================================
// Woolgathering — WebGL2 Multi-Pass HDR, Volumetric Clouds, DoF & Controls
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
const GRASS_COUNT = isCoarse ? 90000 : 165000;
const CLOUD_SCALE = isCoarse ? 0.5 : 0.58;
const CLOUD_STEPS = isCoarse ? 34 : 46;
const LIGHT_STEPS = isCoarse ? 4 : 6;
const SHELLS = isCoarse ? 4 : 6;

const HDR_IFMT = extFloat ? gl.RGBA16F : gl.RGBA8;
const HDR_TYPE = extFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

// ---- Helpers ---------------------------------------------------------------
function compileShader(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error('Shader compile failed:\n' + gl.getShaderInfoLog(s) + '\n' + src.slice(0, 400));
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
    throw new Error('Program link failed: ' + gl.getProgramInfoLog(p));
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
  const colors = [];
  const attachments = [];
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
function resizeFbo(rt, w, h, ifmt = HDR_IFMT, fmt = gl.RGBA, type = HDR_TYPE) {
  w = max(1, w); h = max(1, h);
  if (rt.w === w && rt.h === h) return;
  rt.w = w; rt.h = h;
  for (const ct of rt.colors) {
    gl.bindTexture(gl.TEXTURE_2D, ct);
    gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, null);
  }
  if (rt.depthTex) {
    gl.bindTexture(gl.TEXTURE_2D, rt.depthTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  }
}

// Float32 -> IEEE 754 binary16 for R16F heightmap upload
const f32View = new Float32Array(1), u32View = new Uint32Array(f32View.buffer);
function toHalf(val) {
  f32View[0] = val;
  const x = u32View[0];
  let bits = (x >> 16) & 0x8000;
  let m = (x >> 12) & 0x07ff;
  const e = (x >> 23) & 0xff;
  if (e < 103) return bits;
  if (e > 142) { bits |= 0x7c00; bits |= (e === 255 && (x & 0x007fffff)) ? 1 : 0; return bits; }
  if (e < 113) { m |= 0x0800; bits |= (m >> (114 - e)) + ((m >> (113 - e)) & 1); return bits; }
  bits |= ((e - 112) << 10) | (m >> 1);
  return bits + (m & 1);
}

// ---- Compile Programs ------------------------------------------------------
const progNoise3D = makeProg(QUAD_VS, NOISE3D_FS);
const progLightmap = makeProg(QUAD_VS, LIGHTMAP_FS);
const progDynShadow = makeProg(QUAD_VS, DYNSHADOW_FS);
const progSky = makeProg(SKY_VS, SKY_FS);
const progTerrain = makeProg(TERRAIN_VS, TERRAIN_FS);
const progGrass = makeProg(GRASS_VS, GRASS_FS);
const progDaisy = makeProg(DAISY_VS, DAISY_FS);
const progSheep = makeProg(SHEEP_VS, SHEEP_FS);
const progCloud = makeProg(QUAD_VS, CLOUD_FS);
const progParticle = makeProg(PARTICLE_VS, PARTICLE_FS);
const progComp = makeProg(QUAD_VS, COMP_FS);
const progBokeh = makeProg(QUAD_VS, BOKEH_FS);
const progBloomDown = makeProg(QUAD_VS, BLOOM_DOWN_FS);
const progBloomUp = makeProg(QUAD_VS, BLOOM_UP_FS);
const progFinal = makeProg(QUAD_VS, FINAL_FS);

const vaoQuad = gl.createVertexArray();

// ---- Bake 3D Perlin-Worley Noise Texture (64^3) ----------------------------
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

// ---- Prebake Terrain Heightmap & Terrain Light/AO Map ----------------------
const H_RES = 512;
const heightHalf = new Uint16Array(H_RES * H_RES);
for (let j = 0; j < H_RES; j++) {
  const z = TERRAIN_BOUNDS[1] + ((j + 0.5) / H_RES) * TERRAIN_BOUNDS[3];
  for (let i = 0; i < H_RES; i++) {
    const x = TERRAIN_BOUNDS[0] + ((i + 0.5) / H_RES) * TERRAIN_BOUNDS[2];
    heightHalf[j * H_RES + i] = toHalf(terrainY(x, z));
  }
}
const heightTex = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, heightTex);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, H_RES, H_RES, 0, gl.RED, gl.HALF_FLOAT, heightHalf);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

const terrainLightRT = makeFbo(512, 512, { ifmt: extFloat ? gl.RGBA16F : gl.RGBA8, type: HDR_TYPE });
{
  gl.bindFramebuffer(gl.FRAMEBUFFER, terrainLightRT.fbo);
  gl.viewport(0, 0, 512, 512);
  gl.useProgram(progLightmap.p);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, heightTex);
  gl.uniform1i(progLightmap.u.uHeight, 0);
  gl.uniform4fv(progLightmap.u.uBounds, TERRAIN_BOUNDS);
  gl.uniform3fv(progLightmap.u.uSun, SUN_DIR);
  gl.bindVertexArray(vaoQuad);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}
gl.deleteTexture(heightTex);

// Dynamic Sheep Shadow RT
const dynShadowRT = makeFbo(512, 288, { ifmt: gl.RGBA8, type: gl.UNSIGNED_BYTE });
const sunXZLen = hypot(SUN_DIR[0], SUN_DIR[2]) || 1;
const SUN_XZ = [SUN_DIR[0] / sunXZLen, SUN_DIR[2] / sunXZLen];

// ---- Build Static World Geometry VAOs --------------------------------------
const terrainGeo = buildTerrainGeometry();
const vaoTerrain = gl.createVertexArray();
gl.bindVertexArray(vaoTerrain);
makeBuf(terrainGeo.verts);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
makeBuf(terrainGeo.indices, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER);

const grassData = buildGrassLayers(GRASS_COUNT);
function makeGrassVAO(segs, layer) {
  const geo = buildBladeGeometry(segs);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  makeBuf(geo.verts);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  makeBuf(geo.indices, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER);
  makeBuf(layer.root);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1);
  makeBuf(layer.shape);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(2, 1);
  makeBuf(layer.motion);
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(3, 1);
  return { vao, idxCount: geo.indices.length, instCount: layer.count };
}
const grassNear = makeGrassVAO(7, grassData.near);
const grassFar = makeGrassVAO(4, grassData.far);

const daisyGeo = buildDaisyGeometry();
const daisyInst = buildDaisyInstances();
const vaoDaisy = gl.createVertexArray();
gl.bindVertexArray(vaoDaisy);
makeBuf(daisyGeo.pos);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
makeBuf(daisyGeo.part);
gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 0, 0);
makeBuf(daisyGeo.idx, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER);
makeBuf(daisyInst.root);
gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(2, 1);
makeBuf(daisyInst.params);
gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(3, 1);

// Sculpted Shell-Fur Sheep VAOs
const sheepGeos = buildSheepGeometries(SHELLS);
function makeSheepVAO(part) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  makeBuf(part.pos); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  makeBuf(part.nor); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
  makeBuf(part.col); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 0, 0);
  makeBuf(part.wool); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 0, 0);
  makeBuf(part.shell); gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.FLOAT, false, 0, 0);
  makeBuf(part.idx, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER);
  return {
    vao,
    count: part.idx.length,
    type: part.idx instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
  };
}
const sheepVAOs = {
  body: makeSheepVAO(sheepGeos.body),
  headDark: makeSheepVAO(sheepGeos.headDark),
  headLight: makeSheepVAO(sheepGeos.headLight),
  frontDarkUp: makeSheepVAO(sheepGeos.frontDark.upper),
  frontDarkLo: makeSheepVAO(sheepGeos.frontDark.lower),
  backDarkUp: makeSheepVAO(sheepGeos.backDark.upper),
  backDarkLo: makeSheepVAO(sheepGeos.backDark.lower),
  frontLightUp: makeSheepVAO(sheepGeos.frontLight.upper),
  frontLightLo: makeSheepVAO(sheepGeos.frontLight.lower),
  backLightUp: makeSheepVAO(sheepGeos.backLight.upper),
  backLightLo: makeSheepVAO(sheepGeos.backLight.lower),
};

// Heart Particle VAO
const MAX_PARTS = 128;
const partMatData = new Float32Array(MAX_PARTS * 16);
const vbPartInst = makeBuf(partMatData.byteLength, gl.DYNAMIC_DRAW);
const heartGeo = buildHeartMesh();
const vaoHeart = gl.createVertexArray();
gl.bindVertexArray(vaoHeart);
makeBuf(heartGeo.verts);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
makeBuf(heartGeo.idx, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER);
gl.bindBuffer(gl.ARRAY_BUFFER, vbPartInst);
for (let i = 0; i < 4; i++) {
  gl.enableVertexAttribArray(2 + i);
  gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, 64, i * 16);
  gl.vertexAttribDivisor(2 + i, 1);
}
gl.bindVertexArray(null);

// Cloud Data Texture (256 x 8 RGBA32F)
const cloudDataArr = new Float32Array(256 * 8 * 4);
const cloudDataTex = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, cloudDataTex);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 256, 8, 0, gl.RGBA, gl.FLOAT, cloudDataArr);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

// ---- Render Targets --------------------------------------------------------
const sceneRT = makeFbo(4, 4, { colorCount: 1, depth: true });
const cloudRT = makeFbo(4, 4, { colorCount: 2, depth: false });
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
  resizeFbo(cloudRT, max(1, Math.round(w * CLOUD_SCALE)), max(1, Math.round(h * CLOUD_SCALE)));
  resizeFbo(compRT, w, h);
  const dofScale = min(0.5, 720 / h);
  let bw = max(1, Math.round(w * dofScale)), bh = max(1, Math.round(h * dofScale));
  resizeFbo(dofRT, bw, bh);
  for (let i = 0; i < bloomDownRTs.length; i++) {
    bw = max(1, bw >> 1); bh = max(1, bh >> 1);
    resizeFbo(bloomDownRTs[i], bw, bh);
  }
  for (let i = 0; i < bloomUpRTs.length; i++) {
    const src = bloomDownRTs[bloomDownRTs.length - 2 - i];
    resizeFbo(bloomUpRTs[i], src.w, src.h);
  }
}
window.addEventListener('resize', resize);
resize();

// ---- World & Floating Controls UI ------------------------------------------
const world = new WoolWorld();

const SVG_NS = 'http://www.w3.org/2000/svg';
function mkIcon(paths) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '18'); svg.setAttribute('height', '18');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d); svg.append(p);
  }
  return svg;
}
const iconSoundOn = mkIcon([
  'M11 5L6 9H2v6h4l5 4V5z',
  'M15.54 8.46a5 5 0 0 1 0 7.07',
  'M19.07 4.93a10 10 0 0 1 0 14.14',
]);
const iconSoundOff = mkIcon(['M11 5L6 9H2v6h4l5 4V5z', 'M22 9l-6 6', 'M16 9l6 6']);
const iconGyro = mkIcon(['M12 2a10 10 0 1 0 10 10', 'M12 6a6 6 0 1 0 6 6', 'M12 12h8']);

const soundBtn = document.createElement('button');
soundBtn.type = 'button';
soundBtn.className = 'floating-icon-btn sound-toggle';
soundBtn.title = 'Toggle sound (M)';
const soundSpan = document.createElement('span');
soundSpan.className = 'sound-toggle-icon';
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
gyroBtn.type = 'button';
gyroBtn.className = 'floating-icon-btn gyro-toggle is-hidden';
gyroBtn.title = 'Enable tilt parallax';
gyroBtn.setAttribute('aria-label', 'Enable tilt parallax');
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

const hintTimer = setTimeout(() => { if (!world.hasPulledOnce) hintEl.classList.add('show'); }, 1500);
const dismissHint = () => { clearTimeout(hintTimer); hintEl.classList.remove('show'); };

// ---- Camera & Pointer Interaction ------------------------------------------
const EYE_Y = terrainY(0, 0) + 1.05;
const BASE_PITCH = (0.6 * PI) / 180;
const camPos = [0, EYE_Y, 0];
const camTarget = [0, EYE_Y + sin(BASE_PITCH) * 24, -24];
const V = new Float32Array(16), P = new Float32Array(16), VP = new Float32Array(16);
const V_INV = new Float32Array(16), P_INV = new Float32Array(16), VP_INV = new Float32Array(16);

let ndcX = 0, ndcY = 0, lastPtrX = 0, lastPtrY = 0, parX = 0, parY = 0;
let pokeX = 0, pokeZ = -12, pokeStrength = 0;
let hoverCloud = null, hoverSheep = null;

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
  canvas.classList.toggle('can-grab', !world.grab && Boolean(hoverCloud));
  canvas.classList.toggle('can-pet', !world.grab && !hoverCloud && Boolean(hoverSheep));
}

canvas.addEventListener('pointerdown', (e) => {
  AudioEngine.unlock();
  lastPtrX = e.clientX; lastPtrY = e.clientY;
  const { o, d } = pointerRay(e.clientX, e.clientY);
  if (world.beginGrab(o, d)) {
    dismissHint();
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    updateCursor();
    return;
  }
  if (world.beginSheepPress(o, d)) {
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  }
});

canvas.addEventListener('pointermove', (e) => {
  const { o, d } = pointerRay(e.clientX, e.clientY);
  const movePx = hypot(e.clientX - lastPtrX, e.clientY - lastPtrY);
  lastPtrX = e.clientX; lastPtrY = e.clientY;

  if (d[1] < -0.02) {
    const tg = (terrainY(0, -14) - o[1]) / d[1];
    if (tg > 1.5 && tg < 48) {
      pokeX = o[0] + d[0] * tg; pokeZ = o[2] + d[2] * tg;
      pokeStrength = min(1, pokeStrength + movePx * 0.035);
    }
  }

  if (world.grab) {
    world.updateGrab(o, d);
    updateCursor();
    return;
  }
  if (world.pressed) return;

  const ch = world.pickCloud(o, d);
  hoverCloud = ch ? ch.cloud : null;
  hoverSheep = ch ? null : world.hoverPet(o, d, e.clientX, e.clientY, e.timeStamp || performance.now());
  updateCursor();
});

function releasePtr(e) {
  if (world.grab) world.endGrab();
  if (world.pressed) world.endSheepPress();
  try { if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId); } catch {}
  updateCursor();
}
canvas.addEventListener('pointerup', releasePtr);
canvas.addEventListener('pointercancel', releasePtr);
window.addEventListener('keydown', (e) => { if (e.key === 'm' || e.key === 'M') AudioEngine.toggleMute(); });

// ---- Matrix Helper for Articulated Sheep -----------------------------------
const TMP_MAT = new Float32Array(16);
function buildModelMat(px, py, pz, yaw, pitch, roll, sx, sy, sz, out = TMP_MAT) {
  const cy = cos(yaw), syw = sin(yaw);
  const cp = cos(pitch), sp = sin(pitch);
  const cr = cos(roll), sr = sin(roll);
  const r00 = cy * cr + syw * sp * sr, r10 = cp * sr, r20 = -syw * cr + cy * sp * sr;
  const r01 = -cy * sr + syw * sp * cr, r11 = cp * cr, r21 = syw * sr + cy * sp * cr;
  const r02 = syw * cp, r12 = -sp, r22 = cy * cp;
  out[0] = r00 * sx; out[1] = r10 * sx; out[2] = r20 * sx; out[3] = 0;
  out[4] = r01 * sy; out[5] = r11 * sy; out[6] = r21 * sy; out[7] = 0;
  out[8] = r02 * sz; out[9] = r12 * sz; out[10] = r22 * sz; out[11] = 0;
  out[12] = px; out[13] = py; out[14] = pz; out[15] = 1;
  return out;
}

function drawSheepPart(vaoInfo, mat, fade, inflate, seed, rootX, rootY, rootZ, petGlow) {
  gl.uniformMatrix4fv(progSheep.u.uModel, false, mat);
  gl.uniform1f(progSheep.u.uFade, fade);
  gl.uniform1f(progSheep.u.uInflate, inflate);
  gl.uniform1f(progSheep.u.uNoiseSeed, seed);
  gl.uniform3f(progSheep.u.uRoot, rootX, rootY, rootZ);
  gl.uniform1f(progSheep.u.uPetGlow, petGlow);
  gl.bindVertexArray(vaoInfo.vao);
  gl.drawElements(gl.TRIANGLES, vaoInfo.count, vaoInfo.type, 0);
}

function setSharedUniforms(u, time) {
  if (u.uTime) gl.uniform1f(u.uTime, time);
  if (u.uSunDir) gl.uniform3fv(u.uSunDir, SUN_DIR);
  if (u.uSunColor) gl.uniform3fv(u.uSunColor, SUN_COLOR);
  if (u.uSkyAmbient) gl.uniform3fv(u.uSkyAmbient, SKY_AMBIENT);
  if (u.uGroundBounce) gl.uniform3fv(u.uGroundBounce, GROUND_BOUNCE);
  if (u.uWindDir) gl.uniform2fv(u.uWindDir, WIND_DIR);
  if (u.uTerrainBounds) gl.uniform4fv(u.uTerrainBounds, TERRAIN_BOUNDS);
  if (u.uDynBounds) gl.uniform4fv(u.uDynBounds, DYN_BOUNDS);
  if (u.uTerrainLight) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, terrainLightRT.colors[0]);
    gl.uniform1i(u.uTerrainLight, 0);
  }
  if (u.uDynShadow) {
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, dynShadowRT.colors[0]);
    gl.uniform1i(u.uDynShadow, 1);
  }
}

// ---- Main Frame Loop -------------------------------------------------------
let prevNow = performance.now(), frameId = 0;
const castA = new Float32Array(64 * 4), castB = new Float32Array(64 * 4);

function frame(now) {
  const dt = min(0.05, (now - prevNow) * 0.001);
  prevNow = now;
  const time = now * 0.001;
  frameId++;
  resize();
  pokeStrength = max(0, pokeStrength - dt * 2.2);

  // Smooth parallax camera
  const tx = clamp(ndcX * 0.55 + gyroX * 0.85, -1, 1);
  const ty = clamp(ndcY * 0.22 + gyroY * 0.50, -1, 1);
  parX = lerp(parX, tx, clamp(dt * 4.5, 0, 1));
  parY = lerp(parY, ty, clamp(dt * 4.5, 0, 1));

  const yawOff = -parX * ((7.5 * PI) / 180);
  const pitchOff = BASE_PITCH + parY * ((3.5 * PI) / 180);
  camTarget[0] = sin(yawOff) * 24;
  camTarget[1] = EYE_Y + sin(pitchOff) * 24;
  camTarget[2] = -cos(yawOff) * 24;

  mat4Perspective((34 * PI) / 180, viewW / viewH, 0.1, 4000, P);
  mat4LookAt(camPos, camTarget, [0, 1, 0], V);
  mat4Mul(P, V, VP);
  mat4Invert(V, V_INV);
  mat4Invert(P, P_INV);
  mat4Invert(VP, VP_INV);

  world.update(dt, time);
  AudioEngine.update(dt, 0.5 + 0.5 * sin(time * 0.65));

  // 1. Dynamic Sheep & Falling Wool Cast Shadow Pass
  let castN = 0;
  for (const s of world.sheep) {
    if (castN >= 64) break;
    const sc = s.scale * (1 + s.inflate * 0.35);
    castA[castN * 4] = s.x; castA[castN * 4 + 1] = s.z;
    castA[castN * 4 + 2] = 0.58 * sc; castA[castN * 4 + 3] = 0.62 * (1 - s.inflate * 0.45);
    castB[castN * 4] = 2.6 * sc; castB[castN * 4 + 1] = s.yaw;
    castN++;
  }
  for (const p of world.pieces) {
    if (p.state === 'fall' && castN < 64) {
      castA[castN * 4] = p.p[0]; castA[castN * 4 + 1] = p.p[2];
      castA[castN * 4 + 2] = 0.55 * p.size; castA[castN * 4 + 3] = 0.45 * p.f;
      castB[castN * 4] = 1.8; castB[castN * 4 + 1] = p.heading;
      castN++;
    }
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, dynShadowRT.fbo);
  gl.viewport(0, 0, dynShadowRT.w, dynShadowRT.h);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  gl.useProgram(progDynShadow.p);
  gl.uniform4fv(progDynShadow.u['uCastA[0]'], castA);
  gl.uniform4fv(progDynShadow.u['uCastB[0]'], castB);
  gl.uniform1i(progDynShadow.u.uCount, castN);
  gl.uniform4fv(progDynShadow.u.uBounds, DYN_BOUNDS);
  gl.uniform2fv(progDynShadow.u.uSunXZ, SUN_XZ);
  gl.bindVertexArray(vaoQuad);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  // 2. Main HDR Scene Pass
  gl.bindFramebuffer(gl.FRAMEBUFFER, sceneRT.fbo);
  gl.viewport(0, 0, sceneRT.w, sceneRT.h);
  gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS);
  gl.disable(gl.BLEND);
  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  // 2a. Sky
  gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
  gl.useProgram(progSky.p);
  setSharedUniforms(progSky.u, time);
  gl.uniformMatrix4fv(progSky.u.uInvVP, false, VP_INV);
  gl.uniform3fv(progSky.u.uCamPos, camPos);
  gl.bindVertexArray(vaoQuad);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.depthMask(true); gl.depthFunc(gl.LESS);

  // 2b. Terrain
  gl.enable(gl.CULL_FACE);
  gl.useProgram(progTerrain.p);
  setSharedUniforms(progTerrain.u, time);
  gl.uniformMatrix4fv(progTerrain.u.uVP, false, VP);
  gl.uniform3fv(progTerrain.u.uCamPos, camPos);
  gl.bindVertexArray(vaoTerrain);
  gl.drawElements(gl.TRIANGLES, terrainGeo.indices.length, gl.UNSIGNED_INT, 0);

  // 2c. Grass (Near + Far) & Meadow Daisies
  gl.disable(gl.CULL_FACE);
  gl.useProgram(progGrass.p);
  setSharedUniforms(progGrass.u, time);
  gl.uniformMatrix4fv(progGrass.u.uVP, false, VP);
  gl.uniform3fv(progGrass.u.uCamPos, camPos);
  gl.uniform3f(progGrass.u.uPoke, pokeX, pokeZ, pokeStrength);
  for (const gLayer of [grassNear, grassFar]) {
    gl.bindVertexArray(gLayer.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, gLayer.idxCount, gl.UNSIGNED_SHORT, 0, gLayer.instCount);
  }

  gl.useProgram(progDaisy.p);
  setSharedUniforms(progDaisy.u, time);
  gl.uniformMatrix4fv(progDaisy.u.uVP, false, VP);
  gl.uniform3fv(progDaisy.u.uCamPos, camPos);
  gl.bindVertexArray(vaoDaisy);
  gl.drawElementsInstanced(gl.TRIANGLES, daisyGeo.idx.length, gl.UNSIGNED_SHORT, 0, daisyInst.count);

  // 2d. Articulated Shell-Fur Sheep
  gl.enable(gl.CULL_FACE);
  gl.useProgram(progSheep.p);
  setSharedUniforms(progSheep.u, time);
  gl.uniformMatrix4fv(progSheep.u.uVP, false, VP);
  gl.uniform3fv(progSheep.u.uCamPos, camPos);
  gl.uniform1f(progSheep.u.uFurLen, 0.036);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_3D, noiseTex3D);
  gl.uniform1i(progSheep.u.uNoise, 2);

  for (const s of world.sheep) {
    if (s.fade <= 0.02) continue;
    const sc = s.scale * SHEEP_SCALE;
    const swell = 1.0 + s.inflate * 0.48;
    const syB = s.squashY * swell, sxzB = (1 / sqrt(s.squashY)) * swell;
    const lift = s.inflate * 1.35;
    const cy = cos(s.yaw), sy = sin(s.yaw);
    const localToWorld = (lx, ly, lz) => [
      s.x + (cy * lx + sy * lz) * sxzB * sc,
      s.y + lift + ly * syB * sc,
      s.z + (-sy * lx + cy * lz) * sxzB * sc,
    ];

    // Body + fur shells
    buildModelMat(s.x, s.y + lift, s.z, s.yaw, 0, 0, sxzB * sc, syB * sc, sxzB * sc);
    drawSheepPart(sheepVAOs.body, TMP_MAT, s.fade, s.inflate, s.seed, s.x, s.y, s.z, s.pet);

    // Articulated Head (with graze dip & lookYaw)
    const headPitch = s.grazeDip * 0.65 - s.inflate * 0.18;
    const headYaw = s.yaw + s.lookYaw * (1 - s.grazeDip * 0.7);
    const [hx, hy, hz] = localToWorld(SHEEP_HEAD_ROOT[0], SHEEP_HEAD_ROOT[1] - s.grazeDip * 0.18, SHEEP_HEAD_ROOT[2] + s.grazeDip * 0.06);
    buildModelMat(hx, hy, hz, headYaw, headPitch, 0, sc, sc, sc);
    drawSheepPart(s.darkFace ? sheepVAOs.headDark : sheepVAOs.headLight, TMP_MAT, s.fade, s.inflate, s.seed, s.x, s.y, s.z, s.pet);

    // 4 Articulated 2-joint Legs
    const legSpecs = s.darkFace
      ? [
          [sheepVAOs.frontDarkUp, sheepVAOs.frontDarkLo, sheepGeos.frontDark, 0],
          [sheepVAOs.frontDarkUp, sheepVAOs.frontDarkLo, sheepGeos.frontDark, PI],
          [sheepVAOs.backDarkUp, sheepVAOs.backDarkLo, sheepGeos.backDark, PI],
          [sheepVAOs.backDarkUp, sheepVAOs.backDarkLo, sheepGeos.backDark, 0],
        ]
      : [
          [sheepVAOs.frontLightUp, sheepVAOs.frontLightLo, sheepGeos.frontLight, 0],
          [sheepVAOs.frontLightUp, sheepVAOs.frontLightLo, sheepGeos.frontLight, PI],
          [sheepVAOs.backLightUp, sheepVAOs.backLightLo, sheepGeos.backLight, PI],
          [sheepVAOs.backLightUp, sheepVAOs.backLightLo, sheepGeos.backLight, 0],
        ];

    for (let li = 0; li < 4; li++) {
      const [upVao, loVao, legGeo, ph] = legSpecs[li];
      const [rx, ry, rz] = SHEEP_LEG_ROOTS[li];
      const walkAmt = clamp(s.speed / 0.75, 0, 1);
      const kick = s.inflate > 0.05 ? sin(time * 9 + ph) * s.inflate * 0.55 : 0;
      const hipPitch = (sin(s.walkPhase + ph) * 0.42 * walkAmt) + kick;
      const kneeBend = max(0, cos(s.walkPhase + ph)) * 0.45 * walkAmt;
      const [lx, ly, lz] = localToWorld(rx, ry, rz);

      buildModelMat(lx, ly, lz, s.yaw, hipPitch, 0, sc, sc, sc);
      drawSheepPart(upVao, TMP_MAT, s.fade, s.inflate, s.seed, s.x, s.y, s.z, 0);

      // Joint offset rotated by hipPitch
      const cp = cos(hipPitch), sp = sin(hipPitch);
      const jLocalY = legGeo.jy * cp - legGeo.jz * sp;
      const jLocalZ = legGeo.jy * sp + legGeo.jz * cp;
      const kx = lx + sy * jLocalZ * sc;
      const ky = ly + jLocalY * sc;
      const kz = lz + cy * jLocalZ * sc;
      buildModelMat(kx, ky, kz, s.yaw, hipPitch - kneeBend, 0, sc, sc, sc);
      drawSheepPart(loVao, TMP_MAT, s.fade, s.inflate, s.seed, s.x, s.y, s.z, 0);
    }
  }

  // 2e. Floating Petting Hearts
  if (world.particles.length > 0) {
    let pN = 0;
    for (const pt of world.particles) {
      if (pN >= MAX_PARTS) break;
      const u = pt.age / pt.life;
      const sc = pt.scale * sin(min(1, u * 4) * PI * 0.5) * (1 - pow(u, 2.5) * 0.4);
      const alpha = 1 - smoothstep(0.55, 1.0, u);
      const m = buildModelMat(pt.x, pt.y, pt.z, sin(pt.age * 3) * 0.25, 0, 0, sc, sc, sc);
      const off = pN * 16;
      partMatData.set(m, off);
      partMatData[off + 3] = 0.98; partMatData[off + 7] = 0.48; partMatData[off + 11] = 0.46; partMatData[off + 15] = alpha;
      pN++;
    }
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.useProgram(progParticle.p);
    setSharedUniforms(progParticle.u, time);
    gl.uniformMatrix4fv(progParticle.u.uVP, false, VP);
    gl.uniform3fv(progParticle.u.uCamPos, camPos);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbPartInst);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, partMatData.subarray(0, pN * 16));
    gl.bindVertexArray(vaoHeart);
    gl.drawElementsInstanced(gl.TRIANGLES, heartGeo.idx.length, gl.UNSIGNED_SHORT, 0, pN);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }

  // 3. Half-Res Volumetric Raymarched Clouds + Torn Pieces + Inflating Sheep
  cloudDataArr.fill(0);
  let objCount = 0, blobCursor = 0;
  let neckObj = -1, neckMidR = 0;
  let neckA = [0, 0, 0, 0], neckB = [0, 0, 0, 0];

  const writeObj = (cx, cy, cz, boundR, blobs, firm, size, sminK, freq, seed, baseY, isFlat, heading, loose, dens, stretchX, alpha, nOrig, nUnit) => {
    if (objCount >= 32 || blobCursor + blobs.length > 256) return -1;
    const o = objCount++;
    const setR = (row, x, y, z, w) => {
      const idx = (row * 256 + o) * 4;
      cloudDataArr[idx] = x; cloudDataArr[idx + 1] = y; cloudDataArr[idx + 2] = z; cloudDataArr[idx + 3] = w;
    };
    setR(0, cx, cy, cz, boundR);
    setR(1, blobCursor, blobs.length, 0, firm);
    setR(2, size, sminK, freq, seed);
    setR(3, baseY, isFlat, cos(heading), sin(heading));
    setR(4, loose, dens, stretchX, alpha);
    setR(5, nOrig[0], nOrig[1], nOrig[2], nUnit);
    for (const [bx, by, bz, br] of blobs) {
      const bi = (6 * 256 + blobCursor) * 4;
      cloudDataArr[bi] = bx; cloudDataArr[bi + 1] = by; cloudDataArr[bi + 2] = bz; cloudDataArr[bi + 3] = br;
      blobCursor++;
    }
    return o;
  };

  for (const cl of world.clouds) {
    const blobs = [];
    let maxD = 0;
    const cx = cl.c[0] + cl.off[0], cy = cl.c[1] + cl.off[1], cz = cl.c[2] + cl.off[2];
    for (const n of cl.nodes) {
      if (!n.alive && n.g < 0.05) continue;
      const r = n.r * n.g;
      blobs.push([n.p[0], n.p[1], n.p[2], r]);
      maxD = max(maxD, hypot(n.p[0] - cx, n.p[1] - cy, n.p[2] - cz) + r);
    }
    const oi = writeObj(cx, cy, cz, maxD + cl.scale * 2.2, blobs, 0, cl.scale * 1.45, cl.scale * 0.75, cl.noiseFreq, cl.seed, cy - cl.scale * 0.25, cl.isFlat, 0, cl.looseness, cl.density, 1.0, cl.alpha, [cx, cy, cz], cl.unit);
    if (world.grab && !world.grab.piece && world.grab.cloud === cl) {
      const gn = world.grab.node;
      neckObj = oi;
      neckA = [gn.tw[0], gn.tw[1], gn.tw[2], gn.r * 0.78];
      neckB = [gn.p[0], gn.p[1], gn.p[2], gn.r * 0.65];
      neckMidR = gn.r * 0.36;
    } else if (world.stub && world.stub.cloud === cl) {
      const st = world.stub;
      const k = st.life / st.max;
      neckObj = oi;
      neckA = [st.a[0], st.a[1], st.a[2], st.rA * k];
      neckB = [st.b[0], st.b[1], st.b[2], st.rB * k];
      neckMidR = st.rB * 0.65 * k;
    }
  }

  for (const p of world.pieces) {
    const blobs = p.blobs.map((b) => [b.pos[0], b.pos[1], b.pos[2], b.r]);
    let maxR = 0;
    for (const [bx, by, bz, br] of blobs) maxR = max(maxR, hypot(bx - p.p[0], by - p.p[1], bz - p.p[2]) + br);
    const sz = lerp(p.size, p.scale * 0.45, p.f);
    writeObj(p.p[0], p.p[1], p.p[2], maxR + sz * 1.4, blobs, p.f, sz, lerp(sz * 0.65, 0.16 * p.scale, p.f), p.noiseFreq, p.seed, p.p[1], 0, p.heading, p.looseness, p.density, 1.0, p.alpha, p.p, p.noiseUnit0);
  }

  gl.bindTexture(gl.TEXTURE_2D, cloudDataTex);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 8, gl.RGBA, gl.FLOAT, cloudDataArr);

  gl.bindFramebuffer(gl.FRAMEBUFFER, cloudRT.fbo);
  gl.viewport(0, 0, cloudRT.w, cloudRT.h);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
  gl.useProgram(progCloud.p);
  setSharedUniforms(progCloud.u, time);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_3D, noiseTex3D); gl.uniform1i(progCloud.u.uNoise, 2);
  gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, sceneRT.depthTex); gl.uniform1i(progCloud.u.uDepth, 3);
  gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, cloudDataTex); gl.uniform1i(progCloud.u.uCloudData, 4);
  gl.uniformMatrix4fv(progCloud.u.uProjInv, false, P_INV);
  gl.uniformMatrix4fv(progCloud.u.uViewInv, false, V_INV);
  gl.uniform3fv(progCloud.u.uCamPos, camPos);
  gl.uniform1f(progCloud.u.uNear, 0.1);
  gl.uniform1f(progCloud.u.uFar, 4000.0);
  gl.uniform1i(progCloud.u.uObjCount, objCount);
  gl.uniform4fv(progCloud.u.uNeckA, neckA);
  gl.uniform4fv(progCloud.u.uNeckB, neckB);
  gl.uniform4f(progCloud.u.uNeckInfo, neckObj, neckMidR, neckObj >= 0 ? 1 : 0, 0);
  gl.uniform1i(progCloud.u.uSteps, CLOUD_STEPS);
  gl.uniform1i(progCloud.u.uLightSteps, LIGHT_STEPS);
  gl.uniform1f(progCloud.u.uFrame, frameId);
  gl.bindVertexArray(vaoQuad);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  // 4. Composite Clouds + Scene -> DoF CoC -> Bokeh -> Bloom -> Final ACES
  gl.bindFramebuffer(gl.FRAMEBUFFER, compRT.fbo);
  gl.viewport(0, 0, compRT.w, compRT.h);
  gl.useProgram(progComp.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sceneRT.colors[0]); gl.uniform1i(progComp.u.uScene, 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, sceneRT.depthTex); gl.uniform1i(progComp.u.uSceneDepth, 1);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, cloudRT.colors[0]); gl.uniform1i(progComp.u.uCloud, 2);
  gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, cloudRT.colors[1]); gl.uniform1i(progComp.u.uCloudDepth, 3);
  gl.uniform1f(progComp.u.uNear, 0.1); gl.uniform1f(progComp.u.uFar, 4000.0);
  gl.uniform1f(progComp.u.uFocus, 24.0); gl.uniform1f(progComp.u.uAperture, 2.0); gl.uniform1f(progComp.u.uMaxCoc, 15.0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  gl.bindFramebuffer(gl.FRAMEBUFFER, dofRT.fbo);
  gl.viewport(0, 0, dofRT.w, dofRT.h);
  gl.useProgram(progBokeh.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, compRT.colors[0]); gl.uniform1i(progBokeh.u.uColor, 0);
  gl.uniform2f(progBokeh.u.uTexel, 1 / dofRT.w, 1 / dofRT.h);
  gl.uniform1f(progBokeh.u.uMaxRadius, 7.5);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  // Bloom pyramid
  gl.useProgram(progBloomDown.p);
  let srcTex = compRT.colors[0], srcW = compRT.w, srcH = compRT.h;
  for (let i = 0; i < bloomDownRTs.length; i++) {
    const rt = bloomDownRTs[i];
    gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fbo);
    gl.viewport(0, 0, rt.w, rt.h);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, srcTex); gl.uniform1i(progBloomDown.u.uSrc, 0);
    gl.uniform2f(progBloomDown.u.uTexel, 1 / srcW, 1 / srcH);
    gl.uniform1f(progBloomDown.u.uThreshold, i === 0 ? 1.15 : 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    srcTex = rt.colors[0]; srcW = rt.w; srcH = rt.h;
  }
  gl.useProgram(progBloomUp.p);
  for (let i = 0; i < bloomUpRTs.length; i++) {
    const rt = bloomUpRTs[i];
    const base = bloomDownRTs[bloomDownRTs.length - 2 - i];
    gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fbo);
    gl.viewport(0, 0, rt.w, rt.h);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, srcTex); gl.uniform1i(progBloomUp.u.uSrc, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, base.colors[0]); gl.uniform1i(progBloomUp.u.uBase, 1);
    gl.uniform2f(progBloomUp.u.uTexel, 1 / srcW, 1 / srcH);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    srcTex = rt.colors[0]; srcW = rt.w; srcH = rt.h;
  }

  // Final ACES + Grade + Vignette -> Screen
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, viewW, viewH);
  gl.useProgram(progFinal.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, compRT.colors[0]); gl.uniform1i(progFinal.u.uSharp, 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, dofRT.colors[0]); gl.uniform1i(progFinal.u.uBlur, 1);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, srcTex); gl.uniform1i(progFinal.u.uBloom, 2);
  gl.uniform1f(progFinal.u.uExposure, 1.0);
  gl.uniform1f(progFinal.u.uTime, time);
  gl.uniform2f(progFinal.u.uAspect, viewW / max(1, viewH), 1.0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
