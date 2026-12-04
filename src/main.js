// ============================================================================
// renderer, camera, post-processing, controls, and UI
// ============================================================================
const $ = (id) => document.getElementById(id);
const canvas = $('c'), info = $('i'), body = document.body, capEl = $('cap');
const qs = new URLSearchParams(location.search);

let loaded = 0, dead = false;
const say = (m, to, ms) => {
  if (!dead) $('s').textContent = m;
  const a = $('b').animate({ transform: [`scaleX(${loaded})`, `scaleX(${to})`] }, { duration: ms, fill: 'forwards', easing: 'cubic-bezier(.3,.5,.5,1)' });
  loaded = to;
  return new Promise((r) => { a.ready.then(() => setTimeout(r)); setTimeout(r, document.hidden ? 0 : 800); });
};
const fail = (m) => { throw new Error(m, { cause: 1 }); };

if (!navigator.gpu) fail('This world needs WebGPU. Try Chrome or Edge on desktop.');
const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
if (!adapter) fail('No WebGPU adapter found.');
$('w').hidden = !!navigator.userAgentData;

const hasTS = adapter.features.has('timestamp-query');
const device = await adapter.requestDevice({ requiredFeatures: hasTS ? ['timestamp-query'] : [] });
device.addEventListener('uncapturederror', (e) => {
  console.error('GPU error:', e.error.message);
  try { fetch('/__log', { method: 'POST', body: 'GPU: ' + e.error.message }).catch(() => {}); } catch {}
});
device.lost.then((l) => {
  if (l.reason === 'destroyed') return;
  if (LV < 2) { keep('earthly', LV + 1); location.reload(); }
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
const tex = (w, h, format, usage) => device.createTexture({ size: [max(1, w), max(1, h), 1], format, usage });

// ---------------------------------------------------------------- static resources & layouts
const sLin = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
const sCmp = device.createSampler({ compare: 'less-equal', magFilter: 'linear', minFilter: 'linear' });
const tShadow = tex(SHADOW_RES, SHADOW_RES, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
const tShadowView = tShadow.createView();

const U_FLOATS = 64;
const UB = new Float32Array(U_FLOATS);
const ubo = device.createBuffer({ size: U_FLOATS * 4, usage: BU.UNIFORM | BU.COPY_DST });

const VF = SS.VERTEX | SS.FRAGMENT;
const bglScene = device.createBindGroupLayout({
  entries: [
    { binding: 0, visibility: VF, buffer: {} },
    { binding: 1, visibility: VF, texture: { sampleType: 'depth' } },
    { binding: 2, visibility: VF, sampler: { type: 'comparison' } },
  ],
});
const bgScene = device.createBindGroup({
  layout: bglScene,
  entries: [
    { binding: 0, resource: { buffer: ubo } },
    { binding: 1, resource: tShadowView },
    { binding: 2, resource: sCmp },
  ],
});
const plScene = device.createPipelineLayout({ bindGroupLayouts: [bglScene] });

const bglSky = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: VF, buffer: {} }] });
const bgSky = device.createBindGroup({ layout: bglSky, entries: [{ binding: 0, resource: { buffer: ubo } }] });
const plSky = device.createPipelineLayout({ bindGroupLayouts: [bglSky] });

const bglPost = device.createBindGroupLayout({
  entries: [
    { binding: 0, visibility: SS.FRAGMENT, buffer: {} },
    { binding: 1, visibility: SS.FRAGMENT, texture: {} },
    { binding: 2, visibility: SS.FRAGMENT, texture: {} },
    { binding: 3, visibility: SS.FRAGMENT, sampler: {} },
    { binding: 4, visibility: SS.FRAGMENT, texture: { sampleType: 'depth' } },
  ],
});
const plPost = device.createPipelineLayout({ bindGroupLayouts: [bglPost] });

await say('Compiling black-hole shaders…', 0.16, 300);
const [mSky, mSolid, mGrass, mSpark, mPost] = await Promise.all([
  mod(W_SKY, 'sky'),
  mod(W_SOLID, 'solid'),
  mod(W_GRASS, 'grass'),
  mod(W_SPARK, 'spark'),
  mod(W_POST, 'post'),
]);

const pSky = device.createRenderPipeline({
  layout: plSky,
  vertex: { module: mSky, entryPoint: 'vs' },
  fragment: { module: mSky, entryPoint: 'fs', targets: [{ format: HDR }] },
  depthStencil: { format: DEPTH, depthWriteEnabled: false, depthCompare: 'greater-equal' },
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
});
const pShadow = device.createRenderPipeline({
  layout: plSky,
  vertex: { module: mSolid, entryPoint: 'vsShadow', buffers: [vbSolidLayout] },
  primitive: { topology: 'triangle-list', cullMode: 'back' },
  depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: 'less', depthBias: 2, depthBiasSlopeScale: 1.5 },
});

const ibGrassLayout = {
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
});
const pGrassHi = grassPipe(5);
const pGrassLo = grassPipe(2);

const ADD = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } };
const pSpark = device.createRenderPipeline({
  layout: plSky,
  vertex: { module: mSpark, entryPoint: 'vs', buffers: [ibGrassLayout] },
  fragment: { module: mSpark, entryPoint: 'fs', targets: [{ format: HDR, blend: ADD }] },
  primitive: { topology: 'triangle-strip', cullMode: 'none' },
  depthStencil: { format: DEPTH, depthWriteEnabled: false, depthCompare: 'greater' },
});

const postPipe = (entry, format, add = false) => device.createRenderPipeline({
  layout: plPost,
  vertex: { module: mPost, entryPoint: 'vs' },
  fragment: { module: mPost, entryPoint: entry, targets: [{ format, blend: add ? ADD : undefined }] },
});
const pDof = postPipe('fsDof', HDR);
const pDown0 = postPipe('fsDown0', HDR);
const pDown = postPipe('fsDown', HDR);
const pUp = postPipe('fsUp', HDR, true);
const pPost = postPipe('fsPost', FMT);

// ---------------------------------------------------------------- build procedural world
await say('Sculpting prairie & violet meadow…', 0.48, 500);
const terr = buildTerrainMesh();
const props = buildSetPieces();
const vbTerr = buf(terr.vb, BU.VERTEX), ibTerr = buf(terr.ib, BU.INDEX);
const vbProps = buf(props.vb, BU.VERTEX), ibProps = buf(props.ib, BU.INDEX);

await say('Growing grass & blossoms…', 0.78, 700);
const field = makeField();
const ibGrass = buf(field.data, BU.VERTEX);
const ibSpark = buf(field.sparks, BU.VERTEX);

// ---------------------------------------------------------------- black hole light & baked shadow map
const BH_DIR = (() => { const v = [0.0, 0.088, -0.996]; const l = hypot(...v); return v.map((c) => c / l); })();
const L_DIR = (() => { const v = [BH_DIR[0], 0.19, BH_DIR[2]]; const l = hypot(...v); return v.map((c) => c / l); })();

{
  // Orthographic shadow matrix covering [-85, 85] around (0, 0, 12)
  const cx = 0, cy = 0, cz = 12, R = 88, d0 = -110, d1 = 110;
  let rx = L_DIR[2], ry = 0, rz = -L_DIR[0];
  const rl = hypot(rx, ry, rz) || 1; rx /= rl; rz /= rl;
  const ux = L_DIR[1] * rz - L_DIR[2] * ry;
  const uy = L_DIR[2] * rx - L_DIR[0] * rz;
  const uz = L_DIR[0] * ry - L_DIR[1] * rx;
  const m = UB;
  m[16] = rx / R; m[20] = ry / R; m[24] = rz / R; m[28] = -(rx * cx + ry * cy + rz * cz) / R;
  m[17] = ux / R; m[21] = uy / R; m[25] = uz / R; m[29] = -(ux * cx + uy * cy + uz * cz) / R;
  m[18] = -L_DIR[0] / (d1 - d0); m[22] = -L_DIR[1] / (d1 - d0); m[26] = -L_DIR[2] / (d1 - d0);
  m[30] = (d1 + (L_DIR[0] * cx + L_DIR[1] * cy + L_DIR[2] * cz)) / (d1 - d0);
  m[19] = 0; m[23] = 0; m[27] = 0; m[31] = 1;
  Q.writeBuffer(ubo, 64, UB.subarray(16, 32));

  const enc = device.createCommandEncoder();
  const rp = enc.beginRenderPass({
    colorAttachments: [],
    depthStencilAttachment: { view: tShadowView, depthClearValue: 1.0, depthLoadOp: 'clear', depthStoreOp: 'store' },
  });
  rp.setPipeline(pShadow);
  rp.setBindGroup(0, bgSky);
  rp.setVertexBuffer(0, vbTerr); rp.setIndexBuffer(ibTerr, 'uint32');
  rp.drawIndexed(terr.ni);
  rp.setVertexBuffer(0, vbProps); rp.setIndexBuffer(ibProps, 'uint32');
  rp.drawIndexed(props.ni);
  rp.end();
  Q.submit([enc.finish()]);
}

// ---------------------------------------------------------------- viewports, camera, settings
const S = {
  bhScale: 1.08,
  diskTilt: 0.05,
  exposure: 0.94,
  bloom: 0.34,
  dof: DOF_ENABLED ? 0.70 : 0.0,
  wind: 1.00,
};

const POSES = [
  {
    name: '1 · Violet Meadow — Event Horizon',
    pos: [-0.30, terrainY(-0.30, -24.7) + 1.18, -24.7],
    look: [-0.70, terrainY(-0.70, -45) + 2.45, -45.0],
    focus: 4.3, bhScale: 1.06, diskTilt: 0.018, dof: DOF_ENABLED ? 0.85 : 0.0, free: false,
  },
  {
    name: '2 · Golden Prairie — Farmhouse & Truck',
    pos: [2.8, terrainY(2.8, 66.5) + 1.55, 66.5],
    look: [-1.2, terrainY(-1.2, 10) + 4.8, 10.0],
    focus: 19.0, bhScale: 1.24, diskTilt: 0.22, dof: DOF_ENABLED ? 0.28 : 0.0, free: false,
  },
  {
    name: '3 · Farmhouse Porch Glow',
    pos: [1.5, terrainY(1.5, 51.0) + 1.50, 51.0],
    look: [-7.5, terrainY(-7.5, 42.0) + 2.4, 41.5],
    focus: 9.0, bhScale: 1.15, diskTilt: 0.16, dof: DOF_ENABLED ? 0.45 : 0.0, free: false,
  },
  {
    name: '4 · Twilight Crossing',
    pos: [8.0, terrainY(8.0, 5.5) + 1.35, 5.5],
    look: [-1.0, terrainY(-1.0, -30) + 3.2, -30.0],
    focus: 14.0, bhScale: 1.10, diskTilt: 0.09, dof: DOF_ENABLED ? 0.45 : 0.0, free: false,
  },
  {
    name: '5 · Horizon Overlook',
    pos: [24.0, terrainY(24.0, 56.0) + 15.0, 56.0],
    look: [-2.0, terrainY(-2.0, -18) + 2.0, -18.0],
    focus: 35.0, bhScale: 1.15, diskTilt: 0.13, dof: 0.0, free: true,
  },
  {
    name: '6 · Visor Reflection',
    pos: [-0.95, terrainY(-1.6, -29) + 1.56, -27.9],
    look: [-1.6, terrainY(-1.6, -29) + 1.52, -29.0],
    focus: 1.35, bhScale: 1.05, diskTilt: 0.05, dof: DOF_ENABLED ? 0.65 : 0.0, free: false,
  },
];

// Camera state in flat Float64Array (zero per-frame heap allocations)
const F = new Float64Array(24);
const CX = 0, CY = 1, CZ = 2, YAW = 3, PIT = 4, VX = 5, VY = 6, VZ = 7, TIME = 8, LAST = 9, GPU = 10, FOCUS = 11;
let freeFly = false;
let capTimer = 0;

function showCap(txt) {
  capEl.textContent = txt;
  capEl.classList.add('show');
  clearTimeout(capTimer);
  capTimer = setTimeout(() => capEl.classList.remove('show'), 2800);
}

function syncSliders() {
  for (const [k, id] of [['bhScale', 'bh'], ['diskTilt', 'tilt'], ['exposure', 'exp'], ['bloom', 'blm'], ['dof', 'dof'], ['wind', 'wnd']]) {
    const inp = $('s_' + id), val = $('v_' + id);
    if (inp && val) { inp.value = String(S[k]); val.textContent = S[k].toFixed(2); }
  }
}

function applyPose(idx, quiet = false) {
  const p = POSES[clamp(idx, 0, POSES.length - 1)];
  F[CX] = p.pos[0]; F[CY] = p.pos[1]; F[CZ] = p.pos[2];
  const dx = p.look[0] - p.pos[0], dy = p.look[1] - p.pos[1], dz = p.look[2] - p.pos[2];
  F[YAW] = atan2(dx, -dz);
  F[PIT] = atan2(dy, hypot(dx, dz));
  F[VX] = F[VY] = F[VZ] = 0;
  F[FOCUS] = p.focus;
  S.bhScale = p.bhScale;
  S.diskTilt = p.diskTilt;
  S.dof = p.dof;
  freeFly = p.free;
  syncSliders();
  if (!quiet) showCap(p.name);
}

// ---------------------------------------------------------------- resize & dynamic targets
let W = 0, H = 0, DW = 0, DH = 0;
let pix = savedPix || 1920 * 1080, det = savedDet || 1.0;
let tHdr, tDepth, tDof, vHdr, vDepth, vDof;
let tBlm = [], vBlm = [];
let bgDof, bgDown = [], bgUp = [], bgPost;
let passScene, passDof, bloomPass = [], passPost;
const colorAtt = (view, clear) => ({ view, loadOp: clear ? 'clear' : 'load', storeOp: 'store', clearValue: [0, 0, 0, 0] });

function makePostBG(srcV, auxV) {
  return device.createBindGroup({
    layout: bglPost,
    entries: [
      { binding: 0, resource: { buffer: ubo } },
      { binding: 1, resource: srcV },
      { binding: 2, resource: auxV },
      { binding: 3, resource: sLin },
      { binding: 4, resource: vDepth },
    ],
  });
}

function rebuildTargets() {
  if (tHdr) { tHdr.destroy(); tDepth.destroy(); tDof.destroy(); tBlm.forEach((t) => t.destroy()); }
  tHdr = tex(W, H, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
  tDepth = tex(W, H, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
  tDof = tex(W, H, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
  vHdr = tHdr.createView();
  vDepth = tDepth.createView();
  vDof = tDof.createView();

  tBlm = []; vBlm = [];
  let bw = max(2, W >> 1), bh = max(2, H >> 1);
  for (let i = 0; i < 5; i++) {
    const bt = tex(bw, bh, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
    tBlm.push(bt);
    vBlm.push(bt.createView());
    bw = max(2, bw >> 1);
    bh = max(2, bh >> 1);
  }

  bgDof = makePostBG(vHdr, vHdr);
  bgDown = [makePostBG(vDof, vDof)];
  for (let i = 1; i < 5; i++) bgDown.push(makePostBG(vBlm[i - 1], vBlm[i - 1]));
  bgUp = [];
  for (let i = 3; i >= 0; i--) bgUp.push(makePostBG(vBlm[i + 1], vBlm[i + 1]));
  bgPost = makePostBG(vDof, vBlm[0]);

  passScene = {
    colorAttachments: [colorAtt(vHdr, true)],
    depthStencilAttachment: { view: vDepth, depthClearValue: 0.0, depthLoadOp: 'clear', depthStoreOp: 'store' },
  };
  passDof = { colorAttachments: [colorAtt(vDof, true)] };
  bloomPass = [];
  for (let i = 0; i < 5; i++) bloomPass.push({ colorAttachments: [colorAtt(vBlm[i], true)] });
  for (let i = 3; i >= 0; i--) bloomPass.push({ colorAttachments: [colorAtt(vBlm[i], false)] });
  passPost = { colorAttachments: [colorAtt(vHdr, true)] };
}

function resize() {
  const fw = Number(qs.get('w')) || 0;
  const fh = Number(qs.get('h')) || 0;
  const dpr = min(devicePixelRatio || 1, 2);
  DW = fw || max(320, round(innerWidth * dpr));
  DH = fh || max(180, round(innerHeight * dpr));
  const area = DW * DH;
  const tgt = fw ? area : clamp(pix, PIXMIN, min(PIXMAX, area));
  const sc = sqrt(tgt / area);
  const nw = max(320, round(DW * sc)), nh = max(180, round(DH * sc));
  if (nw === W && nh === H) return;
  W = nw; H = nh;
  canvas.width = W; canvas.height = H;
  ctx.configure({ device, format: FMT, alphaMode: 'opaque', usage: TU.RENDER_ATTACHMENT | TU.COPY_SRC });
  rebuildTargets();
}

// ---------------------------------------------------------------- GPU timestamp queries
const qSet = hasTS ? device.createQuerySet({ type: 'timestamp', count: 2 }) : null;
const qResolve = hasTS ? device.createBuffer({ size: 16, usage: BU.QUERY_RESOLVE | BU.COPY_SRC }) : null;
const qRead = hasTS ? device.createBuffer({ size: 16, usage: BU.MAP_READ | BU.COPY_DST }) : null;
let qPending = false, dynT = 0, dynN = 0, dynG = 0, dynGN = 0;

// ---------------------------------------------------------------- frustum culling + draw
const planes = new Float32Array(24);
function extractPlanes(vp) {
  for (let i = 0; i < 4; i++) {
    planes[i] = vp[i * 4 + 3] + vp[i * 4];          // left
    planes[4 + i] = vp[i * 4 + 3] - vp[i * 4];      // right
    planes[8 + i] = vp[i * 4 + 3] + vp[i * 4 + 1];  // bottom
    planes[12 + i] = vp[i * 4 + 3] - vp[i * 4 + 1]; // top
    planes[16 + i] = vp[i * 4 + 2];                 // far (reverse-Z >= 0)
    planes[20 + i] = vp[i * 4 + 3] - vp[i * 4 + 2]; // near
  }
}

function cellVisible(cx, cz, loY, hiY, rPad) {
  const cy = (loY + hiY) * 0.5;
  const ry = (hiY - loY) * 0.5 + 1.0;
  for (let p = 0; p < 6; p++) {
    const a = planes[p * 4], b = planes[p * 4 + 1], c = planes[p * 4 + 2], d = planes[p * 4 + 3];
    const dist = a * cx + b * cy + c * cz + d;
    const rad = abs(a) * rPad + abs(b) * ry + abs(c) * rPad;
    if (dist < -rad) return false;
  }
  return true;
}

const submitList = [null];
const houseGlowY = terrainY(HOUSE_POS[0], HOUSE_POS[1]) + 2.2;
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
  const fovY = 50 * (PI / 180);
  const tanHalf = Math.tan(fovY * 0.5);
  const f = 1.0 / tanHalf;
  const near = 0.15;

  // View matrix rows -> column-major VP (reverse-Z infinite far)
  const cx = F[CX], cyPos = F[CY], cz = F[CZ];
  const tx = -(rx * cx + ry * cyPos + rz * cz);
  const ty = -(ux * cx + uy * cyPos + uz * cz);
  const tz = (fx * cx + fy * cyPos + fz * cz);

  const sx = f / aspect;
  UB[0] = rx * sx; UB[4] = ry * sx; UB[8]  = rz * sx; UB[12] = tx * sx;
  UB[1] = ux * f;  UB[5] = uy * f;  UB[9]  = uz * f;  UB[13] = ty * f;
  UB[2] = 0;       UB[6] = 0;       UB[10] = 0;       UB[14] = near;
  UB[3] = fx;      UB[7] = fy;      UB[11] = fz;      UB[15] = -tz;

  UB[32] = cx; UB[33] = cyPos; UB[34] = cz; UB[35] = F[TIME];
  UB[36] = fx; UB[37] = fy;    UB[38] = fz; UB[39] = tanHalf;
  UB[40] = rx; UB[41] = ry;    UB[42] = rz; UB[43] = aspect;
  UB[44] = ux; UB[45] = uy;    UB[46] = uz; UB[47] = F[FOCUS];

  UB[48] = BH_DIR[0]; UB[49] = BH_DIR[1]; UB[50] = BH_DIR[2]; UB[51] = S.bhScale;
  UB[52] = S.diskTilt; UB[53] = S.exposure; UB[54] = S.bloom; UB[55] = S.dof;
  const drawDist = 115.0 * det;
  UB[56] = S.wind; UB[57] = drawDist; UB[58] = 0.5; UB[59] = 0.0012;
  UB[60] = HOUSE_POS[0]; UB[61] = houseGlowY; UB[62] = HOUSE_POS[1] + 2.2; UB[63] = 2.4;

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

  // 1. Opaque scene + Sky (reverse-Z sky last so foreground occludes heavy raymarch)
  let rp = enc.beginRenderPass(passScene);
  rp.setBindGroup(0, bgScene);
  rp.setPipeline(pSolid);
  rp.setVertexBuffer(0, vbTerr); rp.setIndexBuffer(ibTerr, 'uint32');
  rp.drawIndexed(terr.ni);
  rp.setVertexBuffer(0, vbProps); rp.setIndexBuffer(ibProps, 'uint32');
  rp.drawIndexed(props.ni);

  // Cell-culled instanced grass & flowers (near 5-row vs mid 2-row)
  rp.setVertexBuffer(0, ibGrass);
  const halfCell = CELL_W * 0.5 + 1.5;
  rp.setPipeline(pGrassHi);
  for (let czI = 0; czI < CELLS; czI++) {
    const zc = -WORLD_R + (czI + 0.5) * CELL_W;
    for (let cxI = 0; cxI < CELLS; cxI++) {
      const c = cxI + czI * CELLS;
      const cnt = field.count[c];
      if (!cnt) continue;
      const xc = -WORLD_R + (cxI + 0.5) * CELL_W;
      const dist = hypot(xc - cx, zc - cz);
      if (dist > 34 + halfCell || dist > drawDist + halfCell) continue;
      if (cellVisible(xc, zc, field.lo[c], field.hi[c], halfCell)) rp.draw(12, cnt, 0, field.start[c]);
    }
  }
  rp.setPipeline(pGrassLo);
  for (let czI = 0; czI < CELLS; czI++) {
    const zc = -WORLD_R + (czI + 0.5) * CELL_W;
    for (let cxI = 0; cxI < CELLS; cxI++) {
      const c = cxI + czI * CELLS;
      const cnt = field.count[c];
      if (!cnt) continue;
      const xc = -WORLD_R + (cxI + 0.5) * CELL_W;
      const dist = hypot(xc - cx, zc - cz);
      if (dist <= 34 + halfCell || dist > drawDist + halfCell) continue;
      if (cellVisible(xc, zc, field.lo[c], field.hi[c], halfCell)) rp.draw(6, cnt, 0, field.start[c]);
    }
  }

  // Sky + Black Hole (drawn at z = 0.0 with greater-equal depth compare)
  rp.setPipeline(pSky);
  rp.setBindGroup(0, bgSky);
  rp.draw(3);

  // Floating golden dust sparks
  if (field.nSparks) {
    rp.setPipeline(pSpark);
    rp.setVertexBuffer(0, ibSpark);
    rp.draw(4, field.nSparks);
  }
  rp.end();

  // 2. Shallow Depth of Field
  rp = enc.beginRenderPass(passDof);
  rp.setPipeline(pDof);
  rp.setBindGroup(0, bgDof);
  rp.draw(3);
  rp.end();

  // 3. Bloom Downsample + Additive Upsample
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

  // 4. Composite (AgX + Vignette + Dither)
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

// ---------------------------------------------------------------- controls & frame loop
let kf = 0, kb = 0, kl = 0, kr = 0, ku = 0, kd = 0, ks = 0;
let mdx = 0, mdy = 0, lkx = 0, lky = 0, l2x = 0, l2y = 0;
let hud = false, hN = 0, hT = 0;
let menu = qs.get('ui') !== '0';

function frame(now) {
  requestAnimationFrame(frame);
  const dtr = now - F[LAST];
  F[LAST] = now;
  const dt = min(dtr / 1000, 0.1);
  F[TIME] += dt;

  // Dynamic resolution targeting smooth 60 fps (disabled if explicit ?w= set)
  if (!qs.get('w') && dtr < 1000) {
    dynT += dtr; dynN++;
    if (dynT > (menu ? 450 : 1100)) {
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
      if (abs(prev - (pix + det)) > 1e-3) keep('earthly', [LV, pix < top ? pix | 0 : 0, det]);
      dynT = dynN = dynG = dynGN = 0;
      resize();
    }
  }

  // Smooth two-stage low-pass mouse look
  const kq = 1 - exp(-dt * 28);
  lkx += mdx * 0.0021; lky += mdy * 0.0021; mdx = 0; mdy = 0;
  const ax = lkx * kq, ay = lky * kq; lkx -= ax; lky -= ay; l2x += ax; l2y += ay;
  const dyw = l2x * kq, dpt = l2y * kq; l2x -= dyw; l2y -= dpt;
  F[YAW] += dyw;
  F[PIT] = clamp(F[PIT] - dpt, -1.52, 1.52);

  // Grounded walk or Free-fly velocity
  const sp = ks ? 18 : 6.2;
  const k = 1 - exp(-dt * 5.5);
  const mf = kf - kb, mr = kr - kl, mu = ku - kd;
  const sy = sin(F[YAW]), cy = cos(F[YAW]), cp = cos(F[PIT]), spt = sin(F[PIT]);
  const dirY = freeFly ? spt * mf + mu : 0;
  const dirX = sy * (freeFly ? cp : 1) * mf + cy * mr;
  const dirZ = -cy * (freeFly ? cp : 1) * mf + sy * mr;

  F[VX] += (dirX * sp - F[VX]) * k;
  F[VY] += (dirY * sp - F[VY]) * k;
  F[VZ] += (dirZ * sp - F[VZ]) * k;

  let nx = F[CX] + F[VX] * dt;
  let ny = F[CY] + F[VY] * dt;
  let nz = F[CZ] + F[VZ] * dt;
  const rad = hypot(nx, nz);
  if (rad > 132) { nx *= 132 / rad; nz *= 132 / rad; }

  const ground = terrainY(nx, nz) + 1.42;
  if (freeFly) {
    ny = clamp(ny, ground - 0.35, 85);
  } else {
    // Gentle spring follow over undulating field + E/Q subtle crouch/stand offset
    ny = mix(ny, ground + mu * 0.6, 1 - exp(-dt * 9));
  }
  F[CX] = nx; F[CY] = ny; F[CZ] = nz;

  if (tickAudio) tickAudio(clamp(hypot(F[VX], F[VZ]) / 12, 0, 1), S.wind);

  render();

  if (hud) {
    hN++; hT += dtr / 1000;
    if (hT > 0.45) {
      const mode = freeFly ? 'Fly' : 'Walk';
      info.textContent = `${(hN / hT).toFixed(0)} fps · GPU ${F[GPU].toFixed(2)} ms · ${W}x${H} · ${mode}`;
      hN = 0; hT = 0;
    }
  }
}

// ---------------------------------------------------------------- input & UI wiring
const release = () => { kf = kb = kl = kr = ku = kd = ks = 0; };
const capture = () => {
  sound();
  const p = canvas.requestPointerLock?.({ unadjustedMovement: true });
  if (p && p.catch) p.catch(() => canvas.requestPointerLock?.()).catch(() => {});
};
const ui = (m) => {
  if (dead) return;
  menu = m;
  body.className = m ? 'm' : document.pointerLockElement === canvas ? 'g p' : 'g';
  if (m) { release(); setTimeout(() => menu && $('d').focus(), 80); }
  else document.activeElement?.blur?.();
};

const panel = $('panel');
for (const [k, id] of [['bhScale', 'bh'], ['diskTilt', 'tilt'], ['exposure', 'exp'], ['bloom', 'blm'], ['dof', 'dof'], ['wind', 'wnd']]) {
  const inp = $('s_' + id), val = $('v_' + id);
  inp.addEventListener('input', () => {
    S[k] = parseFloat(inp.value);
    val.textContent = S[k].toFixed(2);
  });
}

addEventListener('keydown', (e) => {
  if (e.code === 'KeyM' && !e.repeat) { sound(); mute(); return; }
  if (e.code === 'KeyH' && !e.repeat) { hud = !hud; if (!hud) info.textContent = ''; return; }
  if (menu) return;
  sound();
  switch (e.code) {
    case 'KeyW': kf = 1; break; case 'KeyS': kb = 1; break;
    case 'KeyA': kl = 1; break; case 'KeyD': kr = 1; break;
    case 'KeyE': case 'Space': ku = 1; break;
    case 'KeyQ': case 'KeyC': kd = 1; break;
    case 'ShiftLeft': case 'ShiftRight': ks = 1; break;
    default:
      if (!e.repeat) {
        if (e.code === 'Escape') {
          if (panel.classList.contains('open')) panel.classList.remove('open');
          else ui(true);
        } else if (e.code === 'KeyF') {
          freeFly = !freeFly;
          showCap(freeFly ? 'Free-Fly Mode' : 'Grounded Walk Mode');
        } else if (e.code === 'KeyP') {
          panel.classList.toggle('open');
          if (panel.classList.contains('open') && document.pointerLockElement) document.exitPointerLock?.();
        } else if (e.code >= 'Digit1' && e.code <= 'Digit6') {
          applyPose(e.code.charCodeAt(5) - 49);
        }
      }
  }
});
addEventListener('keyup', (e) => {
  switch (e.code) {
    case 'KeyW': kf = 0; break; case 'KeyS': kb = 0; break;
    case 'KeyA': kl = 0; break; case 'KeyD': kr = 0; break;
    case 'KeyE': case 'Space': ku = 0; break;
    case 'KeyQ': case 'KeyC': kd = 0; break;
    case 'ShiftLeft': case 'ShiftRight': ks = 0; break;
  }
});

canvas.addEventListener('click', () => {
  if (menu) return;
  panel.classList.remove('open');
  capture();
});
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === canvas || (!menu && (e.buttons & 1))) {
    mdx += e.movementX;
    mdy += e.movementY;
  }
});
addEventListener('blur', release);
addEventListener('resize', resize);

$('d').onclick = () => {
  sound();
  ui(false);
  $('d').textContent = 'Resume';
  capture();
};
$('o').onclick = () => ui(true);
$('q').querySelectorAll('button').forEach((b, i) => {
  const tier = 2 - i;
  if (tier === LV) b.className = 'on';
  else b.onclick = () => { keep('earthly', tier); location.reload(); };
});
document.addEventListener('pointerlockchange', () => {
  if (!menu && !panel.classList.contains('open')) body.className = document.pointerLockElement === canvas ? 'g p' : 'g';
});

// ---------------------------------------------------------------- boot & warm-up
const startPose = (Number(qs.get('pose')) || 1) - 1;
applyPose(startPose, true);
resize();

await say('Igniting event horizon…', 0.96, 300);
keep('earthlyLoad', 1);
addEventListener('pagehide', () => keep('earthlyLoad', ''));

render();
await Q.onSubmittedWorkDone();
setTimeout(keep, 10000, 'earthlyLoad', '');

ui(menu);
requestAnimationFrame((t) => { F[LAST] = t; requestAnimationFrame(frame); });
