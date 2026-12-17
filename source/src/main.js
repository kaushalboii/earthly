// ============================================================================
// WebGPU renderer, 24h cycle, manual Ronin control, C-angle switcher, shortcut HUD
// ============================================================================
const $ = (id) => document.getElementById(id);
const canvas = $('c'), info = $('i'), body = document.body, hintEl = $('hint'), controlsEl = $('controls');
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
const [mSky, mSolid, mGrass, mDaisy, mBird, mEmber, mPost] = await Promise.all([
  mod(W_SKY, 'sky'),
  mod(W_SOLID, 'solid'),
  mod(W_GRASS, 'grass'),
  mod(W_DAISY, 'daisy'),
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
  arrayStride: 32,
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x3' },
    { shaderLocation: 1, offset: 12, format: 'float32x3' },
    { shaderLocation: 2, offset: 24, format: 'float32x2' },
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

const ibGrassLayout = {
  arrayStride: 48,
  stepMode: 'instance',
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x4' },
    { shaderLocation: 1, offset: 16, format: 'float32x4' },
    { shaderLocation: 2, offset: 32, format: 'float32x4' },
  ],
};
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
  vertex: { module: mGrass, entryPoint: 'vs', buffers: [ibGrassLayout], constants: { ROWS: rows } },
  fragment: { module: mGrass, entryPoint: 'fs', targets: [{ format: HDR }] },
  primitive: { topology: 'triangle-strip', cullMode: 'none' },
  depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: 'greater' },
  multisample: { count: AA },
});
const pGrassHi = grassPipe(8);
const pGrassLo = grassPipe(4);

const pDaisy = device.createRenderPipeline({
  layout: plScene,
  vertex: { module: mDaisy, entryPoint: 'vs', buffers: [ibInstLayout] },
  fragment: { module: mDaisy, entryPoint: 'fs', targets: [{ format: HDR }] },
  primitive: { topology: 'triangle-strip', cullMode: 'none' },
  depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: 'greater' },
  multisample: { count: AA },
});

const pBird = device.createRenderPipeline({
  layout: plScene,
  vertex: { module: mBird, entryPoint: 'vs', buffers: [ibInstLayout] },
  fragment: { module: mBird, entryPoint: 'fs', targets: [{ format: HDR }] },
  primitive: { topology: 'triangle-list', cullMode: 'none' },
  depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: 'greater' },
  multisample: { count: AA },
});

const ADD = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };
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
await say('Sculpting granite sanctuary & Moyogi bonsai…', 0.48, 360);
const terr = buildTerrainMesh();
const props = buildProps();
const sanct = buildSanctuary();
const vbTerr = buf(terr.vb, BU.VERTEX), ibTerr = buf(terr.ib, BU.INDEX);
const vbProps = buf(props.vb, BU.VERTEX), ibProps = buf(props.ib, BU.INDEX);
const vbSanct = buf(sanct.vb, BU.VERTEX), ibSanct = buf(sanct.ib, BU.INDEX);

await say('Growing endless grass & bonsai…', 0.78, 520);
const world = makeWorld();
const ibGrassHi = buf(world.grassHi, BU.VERTEX);
const ibGrassLo = buf(world.grassLo, BU.VERTEX);
const ibNeedles = buf(world.needles, BU.VERTEX);
const ibDaisies = buf(world.daisies, BU.VERTEX);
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

const [sancX, sancZ] = SANCTUARY_BASE;
const sancY = terrainY(sancX, sancZ) - 0.10;
const ANGLES = [
  { name: 'Sanctuary Horizon', tx: -6.2, ty: terrainY(-6.2, -13.8) + 1.55, tz: -13.8, dist: 9.8,  yaw:  0.22, pit: -0.02, fov: 46 },
  { name: 'Toro Lantern Glow', tx: sancX, ty: sancY + 1.15, tz: sancZ, dist: 3.4, yaw:  0.38, pit: -0.04, fov: 42 },
  { name: 'Meadow Wave',       tx: sancX + 2.2, ty: terrainY(sancX + 2.2, sancZ + 3.2) + 0.55, tz: sancZ + 3.2, dist: 4.8, yaw: -0.34, pit: 0.08, fov: 50 },
  { name: 'Bonsai Sanctuary',  eye: [-16.2, -10.8], look: [-6.0, -14.8], fov: 46 },
  { name: 'Alpine Overlook',   tx: -5.8, ty: terrainY(-5.8, -13.5) + 1.4, tz: -13.5, dist: 24.5, yaw: -0.45, pit: -0.26, fov: 52 },
  { name: 'Explorer Walk',     walk: true, fov: 52 },
];

let camIdx = clamp((Number(qs.get('pose')) || 1) - 1, 0, ANGLES.length - 1);
let orbitYaw = 0, orbitPit = 0, zoomMul = 1.0, fovNow = 46;
let freeFly = false, walkMode = Boolean(ANGLES[camIdx].walk);
let focusDist = 9.5;
let pokeX = sancX + 1.2, pokeZ = sancZ + 2.0, pokeStr = 0;

// First-person infinite explorer state (WASD/Arrows walk naturally through the meadow)
const initEx = qs.has('rx') ? Number(qs.get('rx')) : -1.2;
const initEz = qs.has('rz') ? Number(qs.get('rz')) : -6.2;
const EX = { x: initEx, z: initEz, y: terrainY(initEx, initEz) + 1.56, vx: 0, vz: 0, phase: 0 };

const F = new Float64Array(16);
const CX = 0, CY = 1, CZ = 2, YAW = 3, PIT = 4, VX = 5, VY = 6, VZ = 7, TIME = 8, LAST = 9, GPU = 10;

function angleCamGoal(idx) {
  const a = ANGLES[idx];
  if (a.walk) {
    return { cx: EX.x, cy: EX.y, cz: EX.z, yaw: orbitYaw + 0.20, pit: clamp(orbitPit - 0.03, -1.35, 1.35), fov: a.fov, fDist: 9.5 };
  }
  if (a.eye) {
    const ey = terrainY(a.eye[0], a.eye[1]) + 1.5;
    const lx = a.look[0], lz = a.look[1], ly = terrainY(lx, lz) + 2.1;
    const dx = lx - a.eye[0], dy = ly - ey, dz = lz - a.eye[1];
    const yaw = atan2(dx, -dz) + orbitYaw;
    const pit = clamp(atan2(dy, hypot(dx, dz)) + orbitPit, -1.35, 1.35);
    return { cx: a.eye[0], cy: ey, cz: a.eye[1], yaw, pit, fov: a.fov, fDist: hypot(dx, dy, dz) };
  }
  const baseYaw = a.yaw + orbitYaw;
  const pit = clamp(a.pit + orbitPit, -1.35, 1.35);
  const d = a.dist * zoomMul;
  const tx = a.tx, ty = a.ty, tz = a.tz;
  const cp = cos(pit), sp = sin(pit), sy = sin(baseYaw), cy = cos(baseYaw);
  const fx = sy * cp, fy = sp, fz = -cy * cp;
  const cx = tx - fx * d;
  const cz = tz - fz * d;
  let cyPos = ty - fy * d;
  const pad = idx === 2 ? 0.36 : 1.15;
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
  return { cx, cy: cyPos, cz, yaw: baseYaw, pit: outPit, fov: a.fov, fDist: hypot(tx - cx, ty - cyPos, tz - cz) };
}

function selectAngle(idx, snap = false) {
  camIdx = ((idx % ANGLES.length) + ANGLES.length) % ANGLES.length;
  freeFly = false;
  walkMode = Boolean(ANGLES[camIdx].walk);
  orbitYaw = 0; orbitPit = 0; zoomMul = 1.0;
  if (snap) {
    const g = angleCamGoal(camIdx);
    F[CX] = g.cx; F[CY] = g.cy; F[CZ] = g.cz;
    F[YAW] = g.yaw; F[PIT] = g.pit; fovNow = g.fov; focusDist = g.fDist;
  }
}

// ---------------------------------------------------------------- resize & MSAA render targets (crisp native HiDPI, no blurry downscale)
let W = 0, H = 0, DW = 0, DH = 0;
const det = [1.0, 0.85, 0.7][LV];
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
    W = DW;
    H = DH;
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
  const hNorm = ((hours % 24) + 24) % 24;
  const lanternGlow = clamp(Math.max(1.0 - sstep(5.8, 7.6, hNorm), sstep(17.2, 18.8, hNorm)), 0.06, 1.0);
  UB[36] = 1.04; UB[37] = mix(0.10, 0.05, cel.dayLight); UB[38] = 1.0; UB[39] = cel.dayLight;
  UB[40] = sancX; UB[41] = sancY + 1.58; UB[42] = sancZ; UB[43] = lanternGlow;
  UB[44] = hours / 24.0; UB[45] = hours; UB[46] = cel.sunVis; UB[47] = cel.moonVis;
  UB[48] = pokeX; UB[49] = pokeZ; UB[50] = pokeStr; UB[51] = 0;
  UB[56] = round(cx / TERRAIN_STEP) * TERRAIN_STEP;
  UB[57] = round(cz / TERRAIN_STEP) * TERRAIN_STEP;
  UB[58] = cw;
  UB[59] = focusDist;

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
  rp.setVertexBuffer(0, vbSanct); rp.setIndexBuffer(ibSanct, 'uint32');
  rp.drawIndexed(sanct.ni);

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

  if (world.nDaisies) {
    rp.setPipeline(pDaisy);
    rp.setVertexBuffer(0, ibDaisies);
    rp.draw(4, world.nDaisies);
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

// ---------------------------------------------------------------- glassmorphic UI pills, whisper hint & smooth controls
let kf = 0, kb = 0, kl = 0, kr = 0, ku = 0, kd = 0, ks = 0, tBack = 0, tFwd = 0;
let mdx = 0, mdy = 0, lkx = 0, lky = 0, l2x = 0, l2y = 0;
let gyroEnabled = false, gyroBaseB = null, gyroBaseG = null, gyroTargetX = 0, gyroTargetY = 0, gyroX = 0, gyroY = 0;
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
camBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  dismissHint();
  sound();
  selectAngle(camIdx + 1, false);
});

const timeBtn = mkBtn('Toggle Real-Time / 24h Timelapse (T)', 'time-toggle', iconClock);
const syncTimeBtn = () => {
  timeBtn.classList.toggle('is-on', !realTimeClock);
  timeBtn.setAttribute('aria-pressed', String(!realTimeClock));
};
syncTimeBtn();
timeBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  dismissHint();
  sound();
  realTimeClock = !realTimeClock;
  if (realTimeClock) { hours = nowRealHours(); timePaused = false; }
  syncTimeBtn();
  if (hud) hT = 1;
});

const hudBtn = mkBtn('Toggle HUD & shortcuts (H)', 'hud-toggle', iconInfo);
const syncHudBtn = () => {
  hudBtn.classList.toggle('is-on', hud);
  hudBtn.setAttribute('aria-pressed', String(hud));
};
syncHudBtn();
hudBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  dismissHint();
  hud = !hud;
  info.className = hud ? 'on' : '';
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

  // Native HiDPI kept crisp cleanly; only GPU timestamps sampled when available
  if (0) {
    dynT += dtr;
  }

  // Mouse/touch look + optional mobile gyro tilt smoothing
  const kq = 1 - exp(-dt * 28);
  lkx += mdx * 0.0024; lky += mdy * 0.0024; mdx = 0; mdy = 0;
  const ax = lkx * kq, ay = lky * kq; lkx -= ax; lky -= ay; l2x += ax; l2y += ay;
  const dyw = l2x * kq, dpt = l2y * kq; l2x -= dyw; l2y -= dpt;

  const kg = 1 - exp(-dt * 8);
  const nxtGX = gyroX + (gyroTargetX - gyroX) * kg;
  const nxtGY = gyroY + (gyroTargetY - gyroY) * kg;
  const dGyroX = nxtGX - gyroX, dGyroY = nxtGY - gyroY;
  gyroX = nxtGX; gyroY = nxtGY;

  const mf = kf - kb, mr = kr - kl, mu = ku - kd;
  pokeStr *= exp(-dt * 2.4);

  if (freeFly) {
    // Free-Fly exploration camera
    F[YAW] += dyw + dGyroX * 0.45;
    F[PIT] = clamp(F[PIT] - dpt - dGyroY * 0.35, -1.52, 1.52);
    const sp = ks ? 16 : 6.0;
    const k = 1 - exp(-dt * 6.0);
    const sy = sin(F[YAW]), cy = cos(F[YAW]), cp = cos(F[PIT]), spt = sin(F[PIT]);
    const dirX = sy * cp * mf + cy * mr;
    const dirY = spt * mf + mu;
    const dirZ = -cy * cp * mf + sy * mr;
    F[VX] += (dirX * sp - F[VX]) * k;
    F[VY] += (dirY * sp - F[VY]) * k;
    F[VZ] += (dirZ * sp - F[VZ]) * k;
    F[CX] += F[VX] * dt;
    F[CZ] += F[VZ] * dt;
    const floorY = terrainY(F[CX], F[CZ]) + 0.9;
    F[CY] = clamp(F[CY] + F[VY] * dt, floorY, 180);
    EX.vx *= exp(-dt * 8.0);
    EX.vz *= exp(-dt * 8.0);
    focusDist = mix(focusDist, 14.0, 1 - exp(-dt * 5.0));
  } else {
    // Drag/tilt orbit look + pressing WASD/Arrows enters seamless infinite Explorer Walk across the meadow
    if (mf !== 0 || mr !== 0) {
      if (!walkMode) {
        EX.x = F[CX]; EX.z = F[CZ];
        EX.y = terrainY(EX.x, EX.z) + 1.56;
        walkMode = true;
        camIdx = ANGLES.length - 1;
        orbitYaw = F[YAW] - 0.20;
        orbitPit = F[PIT] + 0.03;
      }
    }

    if (walkMode) {
      F[YAW] += dyw + dGyroX * 0.45;
      F[PIT] = clamp(F[PIT] - dpt - dGyroY * 0.35, -1.25, 1.25);
      const kE = 1 - exp(-dt * 9.0);
      let moveX = sin(F[YAW]) * mf + cos(F[YAW]) * mr;
      let moveZ = -cos(F[YAW]) * mf + sin(F[YAW]) * mr;
      const mag = hypot(moveX, moveZ);
      const targetSp = ks ? 9.0 : 4.0;
      if (mag > 0.01) {
        moveX /= mag; moveZ /= mag;
        EX.vx += (moveX * targetSp - EX.vx) * kE;
        EX.vz += (moveZ * targetSp - EX.vz) * kE;
      } else {
        EX.vx += -EX.vx * kE;
        EX.vz += -EX.vz * kE;
      }
      const spNow = hypot(EX.vx, EX.vz);
      if (spNow > 0.08) {
        EX.phase += spNow * dt * 2.2;
        pokeX = EX.x; pokeZ = EX.z; pokeStr = max(pokeStr, 0.85);
      }
      EX.x += EX.vx * dt;
      EX.z += EX.vz * dt;
      const bob = sin(EX.phase) * 0.032 * clamp(spNow / 3.5, 0, 1);
      EX.y = mix(EX.y, terrainY(EX.x, EX.z) + 1.56 + bob, 1 - exp(-dt * 14.0));
      F[CX] = EX.x; F[CY] = EX.y; F[CZ] = EX.z;
      fovNow = mix(fovNow, 52, 1 - exp(-dt * 6.0));
      focusDist = mix(focusDist, 9.5, 1 - exp(-dt * 5.0));
    } else {
      orbitYaw += dyw + dGyroX * 0.45;
      orbitPit = clamp(orbitPit - dpt - dGyroY * 0.35, -0.75, 0.75);
      EX.vx *= exp(-dt * 8.0);
      EX.vz *= exp(-dt * 8.0);
      const g = angleCamGoal(camIdx);
      const kc = 1 - exp(-dt * 7.5);
      F[CX] = mix(F[CX], g.cx, kc);
      F[CY] = mix(F[CY], g.cy, kc);
      F[CZ] = mix(F[CZ], g.cz, kc);
      F[YAW] += wrapAngle(g.yaw - F[YAW]) * kc;
      F[PIT] = mix(F[PIT], g.pit, kc);
      fovNow = mix(fovNow, g.fov, kc);
      focusDist = mix(focusDist, g.fDist, kc);
    }
  }

  if (tickAudio) tickAudio(clamp(hypot(EX.vx, EX.vz) / 8 + (freeFly ? hypot(F[VX], F[VZ]) / 12 : 0), 0, 1));
  render();

  if (hud) {
    hN++; hT += dtr / 1000;
    if (hT > 0.25) {
      const qName = ['Low', 'Med', 'High'][LV];
      const timeLabel = realTimeClock ? 'Real-Time Clock [T]' : timePaused ? 'Paused [Space]' : '24h Timelapse [T]';
      const fpsStr = hT > 0.01 && hN > 0 ? (hN / hT).toFixed(0) : '--';
      info.textContent =
        `${fmtClock(hours)} · ${phaseName(hours)} (${timeLabel})\n` +
        `Camera [C]: ${camIdx + 1}/${ANGLES.length} ${ANGLES[camIdx].name}${freeFly ? ' · Free-Fly [F]' : ''}\n` +
        `${fpsStr} fps · GPU ${F[GPU].toFixed(2)} ms · ${W}x${H} · ${AA}x MSAA · ${qName} [P]\n` +
        `WASD/Arrows Walk Meadow · Shift Sprint · Drag Look/Stir Grass · Scroll Zoom\n` +
        `C Angle (1-6) · T Real-Time / 24h · Space Pause · [ ] Scrub · 7-0 Presets · F Fly · M Audio · H HUD`;
      hN = 0; hT = 0;
    }
  }
}

// ---------------------------------------------------------------- unified pointer, touch, gyro & keyboard shortcuts
const release = () => { kf = kb = kl = kr = ku = kd = ks = tBack = tFwd = 0; };
let dragId = null, lastPX = 0, lastPY = 0;

addEventListener('keydown', (e) => {
  dismissHint();
  sound();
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
        else if (e.code === 'Digit9') { realTimeClock = false; hours = 18.15; syncTimeBtn(); }
        else if (e.code === 'Digit0') { realTimeClock = false; hours = 23.0; syncTimeBtn(); }
        else if (e.code === 'KeyT') {
          realTimeClock = !realTimeClock;
          if (realTimeClock) { hours = nowRealHours(); timePaused = false; }
          syncTimeBtn();
        }
        else if (e.code === 'Space') { realTimeClock = false; timePaused = !timePaused; syncTimeBtn(); e.preventDefault(); }
        else if (e.code === 'KeyF') freeFly = !freeFly;
        else if (e.code === 'KeyM') mute();
        else if (e.code === 'KeyH') {
          hud = !hud;
          info.className = hud ? 'on' : '';
          if (hud) { hT = 1; hN = 0; }
          syncHudBtn();
        }
        else if (e.code === 'KeyP') { keep('earthly_lv', (LV + 2) % 3); location.reload(); }
        else if (e.code === 'KeyR') {
          EX.x = initEx; EX.z = initEz; EX.y = terrainY(initEx, initEz) + 1.56; EX.vx = EX.vz = 0;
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

function stirGrassAt(clientX, clientY) {
  const ndcX = (clientX / max(innerWidth, 1)) * 2 - 1;
  const ndcY = 1 - (clientY / max(innerHeight, 1)) * 2;
  const yaw = F[YAW], pit = F[PIT];
  const cp = cos(pit), sp = sin(pit), sy = sin(yaw), cy = cos(yaw);
  const fx = sy * cp, fy = sp, fz = -cy * cp;
  const rx = cy, ry = 0, rz = sy;
  const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
  const tanHalf = Math.tan(fovNow * (PI / 360)), aspect = (W || innerWidth) / (H || innerHeight);
  let rdx = fx + rx * (ndcX * tanHalf * aspect) + ux * (ndcY * tanHalf);
  let rdy = fy + ry * (ndcX * tanHalf * aspect) + uy * (ndcY * tanHalf);
  let rdz = fz + rz * (ndcX * tanHalf * aspect) + uz * (ndcY * tanHalf);
  const rl = hypot(rdx, rdy, rdz) || 1;
  rdx /= rl; rdy /= rl; rdz /= rl;
  for (let d = 2.0; d <= 26.0; d += 1.0) {
    const px = F[CX] + rdx * d, py = F[CY] + rdy * d, pz = F[CZ] + rdz * d;
    if (py <= terrainY(px, pz) + 0.45) {
      pokeX = px; pokeZ = pz; pokeStr = 1.0;
      return;
    }
  }
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  dismissHint();
  sound();
  stirGrassAt(e.clientX, e.clientY);
  dragId = e.pointerId;
  lastPX = e.clientX;
  lastPY = e.clientY;
  canvas.classList.add('grabbing');
  canvas.setPointerCapture?.(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  stirGrassAt(e.clientX, e.clientY);
  if (document.pointerLockElement === canvas) {
    mdx += e.movementX; mdy += e.movementY;
  } else if (dragId === e.pointerId) {
    mdx += e.clientX - lastPX;
    mdy += e.clientY - lastPY;
    lastPX = e.clientX;
    lastPY = e.clientY;
  }
});
const endDrag = (e) => {
  if (dragId === e.pointerId) {
    dragId = null;
    canvas.classList.remove('grabbing');
  }
};
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('dblclick', () => {
  const p = canvas.requestPointerLock?.({ unadjustedMovement: true });
  if (p && p.catch) p.catch(() => canvas.requestPointerLock?.()).catch(() => {});
});
canvas.addEventListener('wheel', (e) => {
  zoomMul = clamp(zoomMul * exp(e.deltaY * 0.001), 0.45, 2.2);
}, { passive: true });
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
