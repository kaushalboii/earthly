// ============================================================================
// WebGPU renderer, 24h cycle, manual Ronin control, C-angle switcher, shortcut HUD
// ============================================================================
const $ = (id) => document.getElementById(id);
const canvas = $('c'), info = $('i'), body = document.body;
const qs = new URLSearchParams(location.search);

let loaded = 0, dead = false;
const say = (m, to, ms) => {
  if (!dead) $('s').textContent = m;
  const a = $('b').animate({ transform: [`scaleX(${loaded})`, `scaleX(${to})`] }, { duration: ms, fill: 'forwards', easing: 'cubic-bezier(.3,.5,.5,1)' });
  loaded = to;
  return new Promise((r) => { a.ready.then(() => setTimeout(r)); setTimeout(r, document.hidden ? 0 : 650); });
};
const fail = (m) => { throw new Error(m, { cause: 1 }); };

if (!navigator.gpu) fail('This scene needs WebGPU. Try Chrome or Edge on desktop.');
const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
if (!adapter) fail('No WebGPU adapter found.');

const hasTS = adapter.features.has('timestamp-query');
const device = await adapter.requestDevice({ requiredFeatures: hasTS ? ['timestamp-query'] : [] });
device.addEventListener('uncapturederror', (e) => {
  console.error('GPU error:', e.error.message);
  try { fetch('/__log', { method: 'POST', body: 'GPU: ' + e.error.message }).catch(() => {}); } catch {}
});
device.lost.then((l) => {
  if (l.reason === 'destroyed') return;
  if (LV < 2) { keep('earthly_ronin', LV + 1); location.reload(); }
  dead = true; body.className = 'l e';
  $('s').textContent = 'The graphics device was lost. Reload the page to try again.';
});

const ctx = canvas.getContext('webgpu');
const FMT = navigator.gpu.getPreferredCanvasFormat();
const Q = device.queue, HDR = 'rgba16float', DEPTH = 'depth32float';
const TU = GPUTextureUsage, BU = GPUBufferUsage, SS = GPUShaderStage;

async function mod(code, label) {
  const m = device.createShaderModule({ code, label });
  const ci = await m.getCompilationInfo();
  for (const msg of ci.messages) {
    if (msg.type === 'error') {
      const line = code.split('\n')[msg.lineNum - 1] || '';
      console.error(`[${label}] ${msg.lineNum}:${msg.linePos} ${msg.message}\n${line}`);
    }
  }
  return m;
}
const buf = (data, usage) => {
  const b = device.createBuffer({ size: (data.byteLength + 3) & ~3, usage: usage | BU.COPY_DST });
  Q.writeBuffer(b, 0, data.buffer || data, data.byteOffset || 0, data.byteLength);
  return b;
};
const tex = (w, h, format, usage, samples = 1) =>
  device.createTexture({ size: [max(1, w), max(1, h), 1], format, usage, sampleCount: samples });

// ---------------------------------------------------------------- static layouts & pipelines
const sLin = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
const U_FLOATS = 60; // 240 bytes matching WGSL U
const UB = new Float32Array(U_FLOATS);
const ubo = device.createBuffer({ size: U_FLOATS * 4, usage: BU.UNIFORM | BU.COPY_DST });

const VF = SS.VERTEX | SS.FRAGMENT;
const bglScene = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: VF, buffer: {} }] });
const bgScene = device.createBindGroup({ layout: bglScene, entries: [{ binding: 0, resource: { buffer: ubo } }] });
const plScene = device.createPipelineLayout({ bindGroupLayouts: [bglScene] });

const bglPost = device.createBindGroupLayout({
  entries: [
    { binding: 0, visibility: SS.FRAGMENT, buffer: {} },
    { binding: 1, visibility: SS.FRAGMENT, texture: {} },
    { binding: 2, visibility: SS.FRAGMENT, texture: {} },
    { binding: 3, visibility: SS.FRAGMENT, sampler: {} },
  ],
});
const plPost = device.createPipelineLayout({ bindGroupLayouts: [bglPost] });

await say('Compiling 24-hour atmosphere shaders…', 0.22, 260);
const [mSky, mSolid, mGrass, mBird, mEmber, mPost] = await Promise.all([
  mod(W_SKY, 'sky'),
  mod(W_SOLID, 'solid'),
  mod(W_GRASS, 'grass'),
  mod(W_BIRD, 'bird'),
  mod(W_EMBER, 'ember'),
  mod(W_POST, 'post'),
]);

const pSky = device.createRenderPipeline({
  layout: plScene,
  vertex: { module: mSky, entryPoint: 'vs' },
  fragment: { module: mSky, entryPoint: 'fs', targets: [{ format: HDR }] },
  depthStencil: { format: DEPTH, depthWriteEnabled: false, depthCompare: 'greater-equal' },
  multisample: { count: AA },
});

const vbSolidLayout = {
  arrayStride: 36,
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x3' },
    { shaderLocation: 1, offset: 12, format: 'float32x3' },
    { shaderLocation: 2, offset: 24, format: 'float32x2' },
    { shaderLocation: 3, offset: 32, format: 'unorm8x4' },
  ],
};
const pSolid = device.createRenderPipeline({
  layout: plScene,
  vertex: { module: mSolid, entryPoint: 'vs', buffers: [vbSolidLayout] },
  fragment: { module: mSolid, entryPoint: 'fs', targets: [{ format: HDR }] },
  primitive: { topology: 'triangle-list', cullMode: 'back' },
  depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: 'greater' },
  multisample: { count: AA },
});
const pProps = device.createRenderPipeline({
  layout: plScene,
  vertex: { module: mSolid, entryPoint: 'vs', buffers: [vbSolidLayout] },
  fragment: { module: mSolid, entryPoint: 'fs', targets: [{ format: HDR }] },
  primitive: { topology: 'triangle-list', cullMode: 'none' },
  depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: 'greater' },
  multisample: { count: AA },
});

const ibInstLayout = {
  arrayStride: 32,
  stepMode: 'instance',
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x4' },
    { shaderLocation: 1, offset: 16, format: 'float32x4' },
  ],
};
const grassPipe = (rows) => device.createRenderPipeline({
  layout: plScene,
  vertex: { module: mGrass, entryPoint: 'vs', buffers: [ibInstLayout], constants: { ROWS: rows } },
  fragment: { module: mGrass, entryPoint: 'fs', targets: [{ format: HDR }] },
  primitive: { topology: 'triangle-strip', cullMode: 'none' },
  depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: 'greater' },
  multisample: { count: AA },
});
const pGrassHi = grassPipe(8);
const pGrassLo = grassPipe(4);

const pBird = device.createRenderPipeline({
  layout: plScene,
  vertex: { module: mBird, entryPoint: 'vs', buffers: [ibInstLayout] },
  fragment: { module: mBird, entryPoint: 'fs', targets: [{ format: HDR }] },
  primitive: { topology: 'triangle-list', cullMode: 'none' },
  depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: 'greater' },
  multisample: { count: AA },
});

const ADD = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } };
const pEmber = device.createRenderPipeline({
  layout: plScene,
  vertex: { module: mEmber, entryPoint: 'vs', buffers: [ibInstLayout] },
  fragment: { module: mEmber, entryPoint: 'fs', targets: [{ format: HDR, blend: ADD }] },
  primitive: { topology: 'triangle-strip', cullMode: 'none' },
  depthStencil: { format: DEPTH, depthWriteEnabled: false, depthCompare: 'greater' },
  multisample: { count: AA },
});

const postPipe = (entry, format, add = false) => device.createRenderPipeline({
  layout: plPost,
  vertex: { module: mPost, entryPoint: 'vs' },
  fragment: { module: mPost, entryPoint: entry, targets: [{ format, blend: add ? ADD : undefined }] },
});
const pDown0 = postPipe('fsDown0', HDR);
const pDown = postPipe('fsDown', HDR);
const pUp = postPipe('fsUp', HDR, true);
const pPost = postPipe('fsPost', FMT);

// ---------------------------------------------------------------- build procedural world
await say('Loading Mizu & sculpting Moyogi bonsai…', 0.48, 360);
const terr = buildTerrainMesh();
const props = buildProps();
const ronin = await loadMizuMesh();
const vbTerr = buf(terr.vb, BU.VERTEX), ibTerr = buf(terr.ib, BU.INDEX);
const vbProps = buf(props.vb, BU.VERTEX), ibProps = buf(props.ib, BU.INDEX);
const vbRonin = buf(ronin.vb, BU.VERTEX), ibRonin = buf(ronin.ib, BU.INDEX);

await say('Growing endless grass & bonsai…', 0.78, 520);
const world = makeWorld();
const ibGrassHi = buf(world.grassHi, BU.VERTEX);
const ibGrassLo = buf(world.grassLo, BU.VERTEX);
const ibNeedles = buf(world.needles, BU.VERTEX);
const ibBirds = buf(world.birds, BU.VERTEX);
const ibEmbers = buf(world.embers, BU.VERTEX);

// ---------------------------------------------------------------- real-world time & 24h cycle + Camera Angles (cycled with C)
const SUN_RAD = 0.072;
const MOON_RAD = 0.048;
const DAY_SPEED = 0.28; // timelapse hours per second (~85s full 24h cycle)
const nowRealHours = () => {
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600 + d.getMilliseconds() / 3600000;
};
let realTimeClock = !qs.has('hour') && qs.get('pause') !== '1';
let hours = qs.has('hour') ? ((Number(qs.get('hour')) % 24) + 24) % 24 : nowRealHours();
let timePaused = qs.get('pause') === '1';

const phaseName = (h) => {
  if (h >= 21.5 || h < 4.5) return 'Night';
  if (h < 7.2) return 'Dawn';
  if (h < 11.2) return 'Morning';
  if (h < 14.5) return 'Midday';
  if (h < 17.2) return 'Afternoon';
  if (h < 19.3) return 'Evening Sunset';
  return 'Twilight Moonrise';
};

const ANGLES = [
  { name: 'Epic Horizon',       dist: 8.6,  relYaw:  0.18, pit:  0.03, targetY: 1.32, fov: 46, chase: false },
  { name: 'Samurai Follow',     dist: 4.5,  relYaw:  0.16, pit: -0.09, targetY: 1.38, fov: 50, chase: true  },
  { name: 'Blade & Hat Profile',dist: 3.5,  relYaw:  0.26, pit:  0.03, targetY: 1.30, fov: 44, chase: false },
  { name: 'Meadow Worm’s-Eye',  dist: 4.6,  relYaw: -0.48, pit:  0.14, targetY: 1.46, fov: 50, chase: false },
  { name: 'Bonsai Sanctuary',   dist: 0,    eye: [-16.2, -10.8], look: [-3.0, -16.8], targetY: 1.6, fov: 46, chase: false },
  { name: 'Skyline Overlook',   dist: 24.5, relYaw: -0.52, pit: -0.26, targetY: 1.20, fov: 52, chase: false },
];

let camIdx = clamp((Number(qs.get('pose')) || 1) - 1, 0, ANGLES.length - 1);
let orbitYaw = 0, orbitPit = 0, zoomMul = 1.0, fovNow = 46;
let freeFly = false;

// Ronin manual state (zero automatic movement, infinite free roaming anywhere across hills & peaks)
const initRx = qs.has('rx') ? Number(qs.get('rx')) : -1.4;
const initRz = qs.has('rz') ? Number(qs.get('rz')) : -11.5;
const R = {
  x: initRx,
  z: initRz,
  y: terrainY(initRx, initRz) - 0.03,
  yaw: 1.15,
  vx: 0,
  vz: 0,
  walkPhase: 0,
  walkBlend: 0,
};

const F = new Float64Array(16);
const CX = 0, CY = 1, CZ = 2, YAW = 3, PIT = 4, VX = 5, VY = 6, VZ = 7, TIME = 8, LAST = 9, GPU = 10;

function angleCamGoal(idx) {
  const a = ANGLES[idx];
  if (a.eye) {
    const ey = terrainY(a.eye[0], a.eye[1]) + 1.5;
    const lx = mix(a.look[0], R.x, 0.25), lz = mix(a.look[1], R.z, 0.25);
    const ly = terrainY(lx, lz) + 2.4;
    const dx = lx - a.eye[0], dy = ly - ey, dz = lz - a.eye[1];
    const yaw = atan2(dx, -dz) + orbitYaw;
    const pit = clamp(atan2(dy, hypot(dx, dz)) + orbitPit, -1.35, 1.35);
    return { cx: a.eye[0], cy: ey, cz: a.eye[1], yaw, pit, fov: a.fov };
  }
  const baseYaw = (a.chase ? PI - R.yaw : 0) + a.relYaw + orbitYaw;
  const pit = clamp(a.pit + orbitPit, -1.35, 1.35);
  const d = a.dist * zoomMul;
  const tx = R.x, ty = R.y + a.targetY, tz = R.z;
  const cp = cos(pit), sp = sin(pit), sy = sin(baseYaw), cy = cos(baseYaw);
  const fx = sy * cp, fy = sp, fz = -cy * cp;
  const cx = tx - fx * d;
  const cz = tz - fz * d;
  let cyPos = ty - fy * d;
  const pad = idx === 3 ? 0.42 : 1.25;
  let minGround = max(terrainY(cx, cz), terrainY(cx + cy * 1.2, cz + sy * 1.2), terrainY(cx - cy * 1.2, cz - sy * 1.2)) + pad;
  for (const s of [0.15, 0.35, 0.55, 0.75, 0.90]) {
    const reqY = terrainY(mix(cx, tx, s), mix(cz, tz, s)) + pad;
    if (reqY > minGround) minGround = reqY;
  }
  let outPit = pit;
  if (cyPos < minGround) {
    cyPos = minGround;
    outPit = clamp(atan2(ty - cyPos, hypot(tx - cx, tz - cz)), -1.35, 1.35);
  }
  return { cx, cy: cyPos, cz, yaw: baseYaw, pit: outPit, fov: a.fov };
}

function selectAngle(idx, snap = false) {
  camIdx = ((idx % ANGLES.length) + ANGLES.length) % ANGLES.length;
  freeFly = false;
  orbitYaw = 0; orbitPit = 0; zoomMul = 1.0;
  if (snap) {
    const g = angleCamGoal(camIdx);
    F[CX] = g.cx; F[CY] = g.cy; F[CZ] = g.cz;
    F[YAW] = g.yaw; F[PIT] = g.pit; fovNow = g.fov;
  }
}

// ---------------------------------------------------------------- resize & MSAA render targets
let W = 0, H = 0, DW = 0, DH = 0;
let pix = savedPix || 1920 * 1080, det = savedDet || 1.0;
let tMsaa, vMsaa, tHdr, vHdr, tDepth, vDepth, tBlm = [], vBlm = [];
let bgDown = [], bgUp = [], bgPost;
let passScene, bloomPass = [], passPost;
const colorAtt = (view, clear, resolveTarget) => ({
  view, resolveTarget, loadOp: clear ? 'clear' : 'load', storeOp: 'store', clearValue: [0, 0, 0, 0],
});

function makePostBG(srcV, auxV) {
  return device.createBindGroup({
    layout: bglPost,
    entries: [
      { binding: 0, resource: { buffer: ubo } },
      { binding: 1, resource: srcV },
      { binding: 2, resource: auxV },
      { binding: 3, resource: sLin },
    ],
  });
}

function rebuildTargets() {
  if (tHdr) { tHdr.destroy(); tDepth.destroy(); if (tMsaa) tMsaa.destroy(); tBlm.forEach((t) => t.destroy()); }
  tHdr = tex(W, H, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
  vHdr = tHdr.createView();
  tDepth = tex(W, H, DEPTH, TU.RENDER_ATTACHMENT, AA);
  vDepth = tDepth.createView();
  if (AA > 1) {
    tMsaa = tex(W, H, HDR, TU.RENDER_ATTACHMENT, AA);
    vMsaa = tMsaa.createView();
  }

  tBlm = []; vBlm = [];
  let bw = max(2, W >> 1), bh = max(2, H >> 1);
  for (let i = 0; i < 5; i++) {
    const bt = tex(bw, bh, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
    tBlm.push(bt);
    vBlm.push(bt.createView());
    bw = max(2, bw >> 1); bh = max(2, bh >> 1);
  }
  bgDown = [makePostBG(vHdr, vHdr)];
  for (let i = 0; i < 4; i++) bgDown.push(makePostBG(vBlm[i], vHdr));
  bgUp = [];
  for (let i = 0; i < 4; i++) bgUp.push(makePostBG(vBlm[4 - i], vHdr));
  bgPost = makePostBG(vHdr, vBlm[0]);

  passScene = {
    colorAttachments: [AA > 1 ? colorAtt(vMsaa, true, vHdr) : colorAtt(vHdr, true)],
    depthStencilAttachment: { view: vDepth, depthLoadOp: 'clear', depthStoreOp: 'discard', depthClearValue: 0 },
  };
  bloomPass = [];
  for (let i = 0; i < 5; i++) bloomPass.push({ colorAttachments: [colorAtt(vBlm[i], true)] });
  for (let i = 0; i < 4; i++) bloomPass.push({ colorAttachments: [colorAtt(vBlm[3 - i], false)] });
  passPost = { colorAttachments: [colorAtt(undefined, false)] };
}

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  DW = Math.max(1, Math.round(innerWidth * dpr));
  DH = Math.max(1, Math.round(innerHeight * dpr));
  const qw = Number(qs.get('w')), qh = Number(qs.get('h'));
  if (qw > 0 && qh > 0) {
    W = qw; H = qh;
  } else {
    const sc = Math.min(1, Math.sqrt(Math.min(pix, DW * DH) / (DW * DH)));
    W = Math.max(64, Math.round(DW * sc));
    H = Math.max(64, Math.round(DH * sc));
  }
  canvas.width = W; canvas.height = H;
  ctx.configure({ device, format: FMT, usage: TU.RENDER_ATTACHMENT | TU.COPY_SRC, alphaMode: 'opaque' });
  rebuildTargets();
}

// ---------------------------------------------------------------- GPU timestamp queries & frustum culling
const qSet = hasTS ? device.createQuerySet({ type: 'timestamp', count: 2 }) : null;
const qResolve = hasTS ? device.createBuffer({ size: 16, usage: BU.QUERY_RESOLVE | BU.COPY_SRC }) : null;
const qRead = hasTS ? device.createBuffer({ size: 16, usage: BU.MAP_READ | BU.COPY_DST }) : null;
let qPending = false, dynT = 0, dynN = 0, dynG = 0, dynGN = 0;

const planes = new Float32Array(24);
function extractPlanes(vp) {
  for (let i = 0; i < 4; i++) {
    planes[i] = vp[i * 4 + 3] + vp[i * 4];
    planes[4 + i] = vp[i * 4 + 3] - vp[i * 4];
    planes[8 + i] = vp[i * 4 + 3] + vp[i * 4 + 1];
    planes[12 + i] = vp[i * 4 + 3] - vp[i * 4 + 1];
    planes[16 + i] = vp[i * 4 + 2];
    planes[20 + i] = vp[i * 4 + 3] - vp[i * 4 + 2];
  }
}
function cellVisible(cx, cz, loY, hiY, rPad) {
  const cy = (loY + hiY) * 0.5, ry = (hiY - loY) * 0.5 + 1.0;
  for (let p = 0; p < 6; p++) {
    const a = planes[p * 4], b = planes[p * 4 + 1], c = planes[p * 4 + 2], d = planes[p * 4 + 3];
    if (a * cx + b * cy + c * cz + d < -(abs(a) * rPad + abs(b) * ry + abs(c) * rPad)) return false;
  }
  return true;
}

// ---------------------------------------------------------------- celestial sun & moon arcs over 24 hours
function updateCelestial(hr) {
  // Natural solar path: Dawn horizon (05:15) -> high sunlit sky (12:30, ~44 deg) -> Evening sunset ridge (18:30)
  const su = clamp((hr - 5.2) / 13.6, 0, 1);
  const sunEl = 0.04 + sin(su * PI) * 0.72;
  const sunAz = mix(-0.34, 0.22, su);
  const sdx = sin(sunAz) * cos(sunEl), sdy = sin(sunEl), sdz = -cos(sunAz) * cos(sunEl);
  const sl = hypot(sdx, sdy, sdz) || 1;
  UB[32] = sdx / sl; UB[33] = sdy / sl; UB[34] = sdz / sl; UB[35] = SUN_RAD;

  // Natural nocturnal Moon path rising gracefully over the evening/night ridge
  const mHr = hr < 12 ? hr + 24 : hr;
  const mu = clamp((mHr - 19.0) / 10.4, 0, 1);
  const moonEl = 0.14 + sin(mu * PI) * 0.34;
  const moonAz = mix(0.08, 0.28, mu);
  const mdx = sin(moonAz) * cos(moonEl), mdy = sin(moonEl), mdz = -cos(moonAz) * cos(moonEl);
  const ml = hypot(mdx, mdy, mdz) || 1;
  UB[52] = mdx / ml; UB[53] = mdy / ml; UB[54] = mdz / ml; UB[55] = MOON_RAD;

  const sunVis = sstep(4.9, 5.6, hr) * (1.0 - sstep(18.5, 19.2, hr));
  const moonVis = sstep(18.8, 19.8, mHr) * (1.0 - sstep(28.5, 29.6, mHr));
  const dayLight = sunVis * (0.18 + 0.82 * sin(su * PI));
  return { sunVis, moonVis, dayLight };
}

// ---------------------------------------------------------------- render frame
const submitList = [null];
let frameIdx = 0;
let shotName = qs.get('shot') || '';
let shotTaken = false;

function render() {
  const yaw = F[YAW], pit = F[PIT];
  const cp = cos(pit), sp = sin(pit), sy = sin(yaw), cy = cos(yaw);
  const fx = sy * cp, fy = sp, fz = -cy * cp;
  const rx = cy, ry = 0, rz = sy;
  const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;

  const aspect = W / H;
  const tanHalf = Math.tan(fovNow * (PI / 360));
  const f = 1.0 / tanHalf;
  const near = 0.15;

  const cx = F[CX], cyPos = F[CY], cz = F[CZ];
  const tx = -(rx * cx + ry * cyPos + rz * cz);
  const ty = -(ux * cx + uy * cyPos + uz * cz);
  const tz = (fx * cx + fy * cyPos + fz * cz);

  const sx = f / aspect;
  UB[0] = rx * sx; UB[4] = ry * sx; UB[8]  = rz * sx; UB[12] = tx * sx;
  UB[1] = ux * f;  UB[5] = uy * f;  UB[9]  = uz * f;  UB[13] = ty * f;
  UB[2] = 0;       UB[6] = 0;       UB[10] = 0;       UB[14] = near;
  UB[3] = fx;      UB[7] = fy;      UB[11] = fz;      UB[15] = -tz;

  const drawDist = 72.0 * det;
  UB[16] = cx; UB[17] = cyPos; UB[18] = cz; UB[19] = F[TIME];
  UB[20] = fx; UB[21] = fy;    UB[22] = fz; UB[23] = tanHalf;
  UB[24] = rx; UB[25] = ry;    UB[26] = rz; UB[27] = aspect;
  UB[28] = ux; UB[29] = uy;    UB[30] = uz; UB[31] = drawDist;

const climateWind = (hr) => {
  const h = ((hr % 24) + 24) % 24;
  // Calm crisp dawn/night (~0.55) -> rising morning breeze (~0.85) -> gusty sunny afternoon/sunset (~1.42)
  return 0.88 - 0.34 * cos((h - 4.0) * (TAU / 24)) + 0.18 * sin((h - 12.0) * (TAU / 12));
};

  const cel = updateCelestial(hours);
  const cw = climateWind(hours);
  UB[36] = 1.02; UB[37] = mix(0.16, 0.10, cel.dayLight); UB[38] = 1.0; UB[39] = cel.dayLight;
  UB[40] = R.x; UB[41] = R.y; UB[42] = R.z; UB[43] = R.yaw;
  UB[44] = hours / 24.0; UB[45] = hours; UB[46] = cel.sunVis; UB[47] = cel.moonVis;
  UB[48] = R.walkPhase; UB[49] = R.walkBlend; UB[50] = sin(F[TIME] * 1.4); UB[51] = 0;
  UB[56] = round(cx / TERRAIN_STEP) * TERRAIN_STEP;
  UB[57] = round(cz / TERRAIN_STEP) * TERRAIN_STEP;
  UB[58] = cw;
  UB[59] = 0;

  Q.writeBuffer(ubo, 0, UB);
  extractPlanes(UB);

  const enc = device.createCommandEncoder();
  const doTS = hasTS && !qPending && (frameIdx & 7) === 0;
  if (doTS) {
    passScene.timestampWrites = { querySet: qSet, beginningOfPassWriteIndex: 0 };
    passPost.timestampWrites = { querySet: qSet, endOfPassWriteIndex: 1 };
  } else {
    passScene.timestampWrites = undefined;
    passPost.timestampWrites = undefined;
  }

  let rp = enc.beginRenderPass(passScene);
  rp.setBindGroup(0, bgScene);
  rp.setPipeline(pSolid);
  rp.setVertexBuffer(0, vbTerr); rp.setIndexBuffer(ibTerr, 'uint32');
  rp.drawIndexed(terr.ni);
  rp.setVertexBuffer(0, vbRonin); rp.setIndexBuffer(ibRonin, 'uint32');
  rp.drawIndexed(ronin.ni);

  rp.setPipeline(pProps);
  rp.setVertexBuffer(0, vbProps); rp.setIndexBuffer(ibProps, 'uint32');
  rp.drawIndexed(props.ni);

  // Infinite toroidal wrapping grass around viewer + static Moyogi bonsai pine needle rosettes
  rp.setPipeline(pGrassHi);
  rp.setVertexBuffer(0, ibGrassHi);
  rp.draw(18, world.nHi);

  rp.setPipeline(pGrassLo);
  rp.setVertexBuffer(0, ibGrassLo);
  rp.draw(10, world.nLo);
  if (world.nNeedles) {
    rp.setVertexBuffer(0, ibNeedles);
    rp.draw(10, world.nNeedles);
  }

  rp.setPipeline(pBird);
  rp.setVertexBuffer(0, ibBirds);
  rp.draw(6, world.nBirds);

  rp.setPipeline(pSky);
  rp.draw(3);

  if (world.nEmbers) {
    rp.setPipeline(pEmber);
    rp.setVertexBuffer(0, ibEmbers);
    rp.draw(4, world.nEmbers);
  }
  rp.end();

  for (let i = 0; i < 5; i++) {
    rp = enc.beginRenderPass(bloomPass[i]);
    rp.setPipeline(i === 0 ? pDown0 : pDown);
    rp.setBindGroup(0, bgDown[i]);
    rp.draw(3);
    rp.end();
  }
  for (let i = 0; i < 4; i++) {
    rp = enc.beginRenderPass(bloomPass[5 + i]);
    rp.setPipeline(pUp);
    rp.setBindGroup(0, bgUp[i]);
    rp.draw(3);
    rp.end();
  }

  const swapTex = ctx.getCurrentTexture();
  passPost.colorAttachments[0].view = swapTex.createView();
  rp = enc.beginRenderPass(passPost);
  rp.setPipeline(pPost);
  rp.setBindGroup(0, bgPost);
  rp.draw(3);
  rp.end();

  if (doTS) {
    enc.resolveQuerySet(qSet, 0, 2, qResolve, 0);
    enc.copyBufferToBuffer(qResolve, 0, qRead, 0, 16);
  }

  let shotBuf = null, shotBpr = 0;
  if (shotName && !shotTaken && frameIdx >= 8) {
    shotTaken = true;
    shotBpr = Math.ceil((W * 4) / 256) * 256;
    shotBuf = device.createBuffer({ size: shotBpr * H, usage: BU.MAP_READ | BU.COPY_DST });
    enc.copyTextureToBuffer({ texture: swapTex }, { buffer: shotBuf, bytesPerRow: shotBpr }, [W, H]);
  }

  submitList[0] = enc.finish();
  Q.submit(submitList);

  if (doTS) {
    qPending = true;
    qRead.mapAsync(GPUMapMode.READ).then(() => {
      const t = new BigInt64Array(qRead.getMappedRange());
      const ms = Number(t[1] - t[0]) * 1e-6;
      qRead.unmap();
      qPending = false;
      if (ms > 0 && ms < 200) { F[GPU] = ms; dynG += ms; dynGN++; }
    }, () => { qPending = false; });
  }
  if (shotBuf) saveShot(shotBuf, shotBpr);
  frameIdx++;
}

async function saveShot(buf, bpr) {
  await buf.mapAsync(GPUMapMode.READ);
  const src = new Uint8Array(buf.getMappedRange());
  const img = new ImageData(W, H);
  const bgra = FMT === 'bgra8unorm';
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const s = y * bpr + x * 4, d = (y * W + x) * 4;
      img.data[d] = src[s + (bgra ? 2 : 0)];
      img.data[d + 1] = src[s + 1];
      img.data[d + 2] = src[s + (bgra ? 0 : 2)];
      img.data[d + 3] = 255;
    }
  }
  buf.unmap();
  buf.destroy();
  const oc = new OffscreenCanvas(W, H);
  oc.getContext('2d').putImageData(img, 0, 0);
  const blob = await oc.convertToBlob({ type: 'image/png' });
  await fetch('/__shot?name=' + encodeURIComponent(shotName), { method: 'POST', body: blob });
  document.title = 'SHOT DONE';
}

// ---------------------------------------------------------------- controls & frame loop (zero UI buttons!)
let kf = 0, kb = 0, kl = 0, kr = 0, ku = 0, kd = 0, ks = 0, tBack = 0, tFwd = 0;
let mdx = 0, mdy = 0, lkx = 0, lky = 0, l2x = 0, l2y = 0;
let hud = qs.get('hud') === '1', hN = 0, hT = 0;
if (hud) info.className = 'on';

const wrapAngle = (a) => ((a + PI) % TAU + TAU) % TAU - PI;
const fmtClock = (hr) => {
  const mTotal = Math.floor(((hr % 24 + 24) % 24) * 60);
  const hh = String(Math.floor(mTotal / 60)).padStart(2, '0');
  const mm = String(mTotal % 60).padStart(2, '0');
  return `${hh}:${mm}`;
};

function frame(now) {
  requestAnimationFrame(frame);
  const dtr = now - F[LAST];
  F[LAST] = now;
  const dt = min(dtr / 1000, 0.1);
  F[TIME] += dt;

  // Sync live with local real-world clock OR run 24h timelapse + manual [ / ] time scrub
  if (tFwd - tBack !== 0) {
    realTimeClock = false;
    hours = ((hours + (tFwd - tBack) * 2.4 * dt) % 24 + 24) % 24;
  } else if (realTimeClock) {
    hours = nowRealHours();
  } else if (!timePaused) {
    hours = (hours + DAY_SPEED * dt) % 24;
  }

  if (!qs.get('w') && dtr < 1000) {
    dynT += dtr; dynN++;
    if (dynT > 900) {
      const avg = dynT / dynN;
      const g = dynGN ? dynG / dynGN : 0;
      let k = 1;
      if (g) { if (g > 13.8 || g < 9.0) k = 11.5 / g; }
      else if (avg > 17.8) k = 15.0 / avg;
      else if (avg < 12.2) k = 14.5 / avg;
      k = clamp(k, 0.55, 1.45);
      const area = DW * DH, top = min(PIXMAX, area), mid = max(top * 0.5, PIXMIN);
      const prev = pix + det;
      if (k < 1 ? pix > mid || det <= DETMIN : pix < mid || det >= 1) {
        const end = k < 1 ? (det > DETMIN ? mid : PIXMIN) : det < 1 ? mid : top;
        pix = k < 1 ? max(end, pix * k) : min(end, pix * k);
      } else {
        det = clamp(det * sqrt(k), DETMIN, 1.0);
      }
      if (abs(prev - (pix + det)) > 1e-3) keep('earthly_ronin', [LV, pix < top ? pix | 0 : 0, det]);
      dynT = dynN = dynG = dynGN = 0;
      resize();
    }
  }

  // Mouse look smoothing
  const kq = 1 - exp(-dt * 28);
  lkx += mdx * 0.0022; lky += mdy * 0.0022; mdx = 0; mdy = 0;
  const ax = lkx * kq, ay = lky * kq; lkx -= ax; lky -= ay; l2x += ax; l2y += ay;
  const dyw = l2x * kq, dpt = l2y * kq; l2x -= dyw; l2y -= dpt;

  const mf = kf - kb, mr = kr - kl, mu = ku - kd;

  if (freeFly) {
    // Free-Fly exploration camera
    F[YAW] += dyw;
    F[PIT] = clamp(F[PIT] - dpt, -1.52, 1.52);
    const sp = ks ? 16 : 6.0;
    const k = 1 - exp(-dt * 6.0);
    const sy = sin(F[YAW]), cy = cos(F[YAW]), cp = cos(F[PIT]), spt = sin(F[PIT]);
    const dirX = sy * cp * mf + cy * mr;
    const dirY = spt * mf + mu;
    const dirZ = -cy * cp * mf + sy * mr;
    F[VX] += (dirX * sp - F[VX]) * k;
    F[VY] += (dirY * sp - F[VY]) * k;
    F[VZ] += (dirZ * sp - F[VZ]) * k;
    // Infinite Free-Fly exploration camera anywhere across the world
    F[CX] += F[VX] * dt;
    F[CZ] += F[VZ] * dt;
    const floorY = terrainY(F[CX], F[CZ]) + 0.9;
    F[CY] = clamp(F[CY] + F[VY] * dt, floorY, 180);
    R.walkBlend *= exp(-dt * 8.0);
    R.vx *= exp(-dt * 8.0);
    R.vz *= exp(-dt * 8.0);
  } else {
    // Manual Ronin control ONLY (camera orbits smoothly, WASD/Arrows move the Ronin infinitely!)
    orbitYaw += dyw;
    orbitPit = clamp(orbitPit - dpt, -0.75, 0.75);

    const kR = 1 - exp(-dt * 9.0);
    let moveX = sin(F[YAW]) * mf + cos(F[YAW]) * mr;
    let moveZ = -cos(F[YAW]) * mf + sin(F[YAW]) * mr;
    const mag = hypot(moveX, moveZ);
    const targetSp = ks ? 8.8 : 3.8;
    if (mag > 0.01) {
      moveX /= mag; moveZ /= mag;
      R.vx += (moveX * targetSp - R.vx) * kR;
      R.vz += (moveZ * targetSp - R.vz) * kR;
    } else {
      R.vx += -R.vx * kR;
      R.vz += -R.vz * kR;
    }
    const rSpeed = hypot(R.vx, R.vz);
    if (rSpeed > 0.06) {
      const targetYaw = atan2(R.vx, R.vz);
      R.yaw += wrapAngle(targetYaw - R.yaw) * (1 - exp(-dt * 9.5));
      R.walkPhase += rSpeed * dt * 1.45;
    }
    R.walkBlend += (clamp(rSpeed / 3.0, 0, 1) - R.walkBlend) * (1 - exp(-dt * 10.0));
    R.x += R.vx * dt;
    R.z += R.vz * dt;
    R.y = terrainY(R.x, R.z) - 0.03;

    // Smooth camera glide to selected C angle framing the Ronin
    const g = angleCamGoal(camIdx);
    const kc = 1 - exp(-dt * 7.5);
    F[CX] = mix(F[CX], g.cx, kc);
    F[CY] = mix(F[CY], g.cy, kc);
    F[CZ] = mix(F[CZ], g.cz, kc);
    F[YAW] += wrapAngle(g.yaw - F[YAW]) * kc;
    F[PIT] = mix(F[PIT], g.pit, kc);
    fovNow = mix(fovNow, g.fov, kc);
  }

  if (tickAudio) tickAudio(clamp(hypot(R.vx, R.vz) / 8 + (freeFly ? hypot(F[VX], F[VZ]) / 12 : 0), 0, 1));
  render();

  if (hud) {
    hN++; hT += dtr / 1000;
    if (hT > 0.25) {
      const qName = ['Low', 'Med', 'High'][LV];
      const timeLabel = realTimeClock ? 'Real-Time Clock [T]' : timePaused ? 'Paused [Space]' : '24h Timelapse [T]';
      info.textContent =
        `${fmtClock(hours)} · ${phaseName(hours)} (${timeLabel})\n` +
        `Camera [C]: ${camIdx + 1}/${ANGLES.length} ${ANGLES[camIdx].name}${freeFly ? ' · Free-Fly [F]' : ''}\n` +
        `${(hN / hT).toFixed(0)} fps · GPU ${F[GPU].toFixed(2)} ms · ${W}x${H} · ${AA}x MSAA · ${qName} [P]\n` +
        `WASD/Arrows Move Ronin · Shift Sprint · Mouse Look · Scroll Zoom\n` +
        `C Angle (1-6) · T Real-Time / 24h · Space Pause · [ ] Scrub · 7-0 Presets · F Fly · M Audio · H HUD`;
      hN = 0; hT = 0;
    }
  }
}

// ---------------------------------------------------------------- input shortcuts (zero buttons)
const release = () => { kf = kb = kl = kr = ku = kd = ks = tBack = tFwd = 0; };
const capture = () => {
  sound();
  const p = canvas.requestPointerLock?.({ unadjustedMovement: true });
  if (p && p.catch) p.catch(() => canvas.requestPointerLock?.()).catch(() => {});
};

addEventListener('keydown', (e) => {
  sound();
  switch (e.code) {
    case 'KeyW': case 'ArrowUp': kf = 1; break;
    case 'KeyS': case 'ArrowDown': kb = 1; break;
    case 'KeyA': case 'ArrowLeft': kl = 1; break;
    case 'KeyD': case 'ArrowRight': kr = 1; break;
    case 'KeyE': ku = 1; break;
    case 'KeyQ': kd = 1; break;
    case 'ShiftLeft': case 'ShiftRight': ks = 1; break;
    case 'BracketLeft': tBack = 1; break;
    case 'BracketRight': tFwd = 1; break;
    default:
      if (!e.repeat) {
        if (e.code === 'KeyC') selectAngle(camIdx + 1, false);
        else if (e.code >= 'Digit1' && e.code <= 'Digit6') selectAngle(e.code.charCodeAt(5) - 49, false);
        else if (e.code === 'Digit7') { realTimeClock = false; hours = 5.75; }  // Dawn
        else if (e.code === 'Digit8') { realTimeClock = false; hours = 12.5; }  // Midday
        else if (e.code === 'Digit9') { realTimeClock = false; hours = 18.15; } // Evening Sunset
        else if (e.code === 'Digit0') { realTimeClock = false; hours = 23.0; }  // Starry Night
        else if (e.code === 'KeyT') {
          realTimeClock = !realTimeClock;
          if (realTimeClock) { hours = nowRealHours(); timePaused = false; }
        }
        else if (e.code === 'Space') { realTimeClock = false; timePaused = !timePaused; e.preventDefault(); }
        else if (e.code === 'KeyF') freeFly = !freeFly;
        else if (e.code === 'KeyM') mute();
        else if (e.code === 'KeyH') {
          hud = !hud;
          info.className = hud ? 'on' : '';
          if (hud) { hT = 1; hN = 0; }
        }
        else if (e.code === 'KeyP') { keep('earthly_ronin', (LV + 2) % 3); location.reload(); }
        else if (e.code === 'KeyR') {
          R.x = -1.4; R.z = -11.5; R.y = terrainY(R.x, R.z) - 0.05; R.yaw = 1.15; R.vx = R.vz = 0;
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

canvas.addEventListener('click', capture);
canvas.addEventListener('wheel', (e) => {
  zoomMul = clamp(zoomMul * exp(e.deltaY * 0.001), 0.45, 2.2);
}, { passive: true });
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === canvas || (e.buttons & 1)) {
    mdx += e.movementX; mdy += e.movementY;
  }
});
addEventListener('blur', release);
addEventListener('resize', resize);
document.addEventListener('pointerlockchange', () => {
  if (!dead) body.className = document.pointerLockElement === canvas ? 'g p' : 'g';
});

// ---------------------------------------------------------------- boot directly into scene
selectAngle(camIdx, true);
resize();

await say('Lighting the 24-hour horizon…', 0.96, 260);
keep('earthlyRoninLoad', 1);
addEventListener('pagehide', () => keep('earthlyRoninLoad', ''));

render();
await Q.onSubmittedWorkDone();
setTimeout(keep, 10000, 'earthlyRoninLoad', '');

body.className = 'g';
requestAnimationFrame((t) => { F[LAST] = t; requestAnimationFrame(frame); });
