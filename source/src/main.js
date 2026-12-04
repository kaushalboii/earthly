// ============================================================================
// WebGPU renderer, 4x MSAA + Bloom + AgX post, camera, controls
// ============================================================================
const $ = (id) => document.getElementById(id);
const canvas = $('c'), info = $('i'), body = document.body;
const qs = new URLSearchParams(location.search);

let loaded = 0, dead = false;
const say = (m, to, ms) => {
  if (!dead) $('s').textContent = m;
  const a = $('b').animate({ transform: [`scaleX(${loaded})`, `scaleX(${to})`] }, { duration: ms, fill: 'forwards', easing: 'cubic-bezier(.3,.5,.5,1)' });
  loaded = to;
  return new Promise((r) => { a.ready.then(() => setTimeout(r)); setTimeout(r, document.hidden ? 0 : 750); });
};
const fail = (m) => { throw new Error(m, { cause: 1 }); };

if (!navigator.gpu) fail('This scene needs WebGPU. Try Chrome or Edge on desktop.');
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
const U_FLOATS = 44; // 176 bytes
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

await say('Compiling crimson-sun shaders…', 0.20, 300);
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
await say('Sculpting mountain & Ronin…', 0.48, 450);
const terr = buildTerrainMesh();
const props = buildProps();
const ronin = buildRonin();
const vbTerr = buf(terr.vb, BU.VERTEX), ibTerr = buf(terr.ib, BU.INDEX);
const vbProps = buf(props.vb, BU.VERTEX), ibProps = buf(props.ib, BU.INDEX);
const vbRonin = buf(ronin.vb, BU.VERTEX), ibRonin = buf(ronin.ib, BU.INDEX);

await say('Growing wind-swept grass…', 0.78, 650);
const world = makeWorld();
const ibGrass = buf(world.grass, BU.VERTEX);
const ibBirds = buf(world.birds, BU.VERTEX);
const ibEmbers = buf(world.embers, BU.VERTEX);

// ---------------------------------------------------------------- sun & viewpoints
const SUN = (() => { const v = [0.06, 0.165, -0.984]; const l = hypot(...v); return v.map((c) => c / l); })();
const SUN_RAD = 0.285;

const POSES = [
  // 1. Exact reference composition: low in tall dark grass behind Ronin, bonsai left, giant crimson sun & sloped ridge
  [0.2, terrainY(0.2, -3.8) + 1.02, -3.8, -0.6, terrainY(-0.6, -35) + 4.8, -35.0],
  // 2. Closer side-profile of Ronin hat & katana against sun limb
  [-4.2, terrainY(-4.2, -9.8) + 1.35, -9.8, 1.6, terrainY(1.6, -24) + 3.2, -24.0],
  // 3. Under the gnarled pine tree looking across the ridge toward the sun
  [-15.8, terrainY(-15.8, -11.6) + 1.45, -11.6, 0.2, terrainY(0.2, -32.0) + 4.4, -32.0],
  // 4. Low grass macro shot looking through swaying crimson blades
  [4.5, terrainY(4.5, -6.5) + 0.72, -6.5, -1.2, terrainY(-1.2, -28) + 3.0, -28.0],
  // 5. Elevated ridge overlook showing valley mist and mountain silhouette
  [18.0, terrainY(18.0, 14.0) + 9.5, 14.0, 0.0, terrainY(0.0, -35) + 3.0, -35.0],
  // 6. Front-side twilight silhouette looking back from the valley toward the Ronin
  [3.5, terrainY(3.5, -24.0) + 1.6, -24.0, -1.4, terrainY(-1.4, -11.5) + 1.4, -11.5],
];

const F = new Float64Array(16);
const CX = 0, CY = 1, CZ = 2, YAW = 3, PIT = 4, VX = 5, VY = 6, VZ = 7, TIME = 8, LAST = 9, GPU = 10;
let freeFly = false;

function applyPose(idx) {
  const p = POSES[clamp(idx, 0, POSES.length - 1)];
  F[CX] = p[0]; F[CY] = p[1]; F[CZ] = p[2];
  const dx = p[3] - p[0], dy = p[4] - p[1], dz = p[5] - p[2];
  F[YAW] = atan2(dx, -dz);
  F[PIT] = atan2(dy, hypot(dx, dz));
  F[VX] = F[VY] = F[VZ] = 0;
  freeFly = idx === 4;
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
  for (let i = 1; i < 5; i++) bgDown.push(makePostBG(vBlm[i - 1], vBlm[i - 1]));
  bgUp = [];
  for (let i = 3; i >= 0; i--) bgUp.push(makePostBG(vBlm[i + 1], vBlm[i + 1]));
  bgPost = makePostBG(vHdr, vBlm[0]);

  passScene = {
    colorAttachments: [AA > 1 ? colorAtt(vMsaa, true, vHdr) : colorAtt(vHdr, true)],
    depthStencilAttachment: { view: vDepth, depthClearValue: 0.0, depthLoadOp: 'clear', depthStoreOp: 'store' },
  };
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
  const fovY = 48 * (PI / 180);
  const tanHalf = Math.tan(fovY * 0.5);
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
  UB[32] = SUN[0]; UB[33] = SUN[1]; UB[34] = SUN[2]; UB[35] = SUN_RAD;
  UB[36] = 1.02; UB[37] = 0.12; UB[38] = 1.0; UB[39] = 0;

  // Live walking Ronin patrolling calmly along a scenic elliptical path across the ridge
  const walkT = F[TIME] * 0.14;
  const rxR = RONIN_POS[0] + sin(walkT) * 4.8;
  const rzR = RONIN_POS[1] + (cos(walkT) - 1.0) * 2.2;
  const dxR = cos(walkT) * 4.8;
  const dzR = -sin(walkT) * 2.2;
  UB[40] = rxR;
  UB[41] = terrainY(rxR, rzR) - 0.08;
  UB[42] = rzR;
  UB[43] = atan2(dxR, dzR);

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

  rp.setPipeline(pProps);
  rp.setVertexBuffer(0, vbProps); rp.setIndexBuffer(ibProps, 'uint32');
  rp.drawIndexed(props.ni);
  rp.setVertexBuffer(0, vbRonin); rp.setIndexBuffer(ibRonin, 'uint32');
  rp.drawIndexed(ronin.ni);

  // Cell-culled grass & pine needles
  rp.setVertexBuffer(0, ibGrass);
  const halfCell = max(CWX, CWZ) * 0.5 + 1.5;
  rp.setPipeline(pGrassHi);
  for (let czI = 0; czI < CELLS; czI++) {
    const zc = GZ0 + (czI + 0.5) * CWZ;
    for (let cxI = 0; cxI < CELLS; cxI++) {
      const c = cxI + czI * CELLS;
      const cnt = world.count[c];
      if (!cnt) continue;
      const xc = GX0 + (cxI + 0.5) * CWX;
      const dist = hypot(xc - cx, zc - cz);
      if (dist > 26 + halfCell || dist > drawDist + halfCell) continue;
      if (cellVisible(xc, zc, world.lo[c], world.hi[c], halfCell)) rp.draw(18, cnt, 0, world.start[c]);
    }
  }
  rp.setPipeline(pGrassLo);
  for (let czI = 0; czI < CELLS; czI++) {
    const zc = GZ0 + (czI + 0.5) * CWZ;
    for (let cxI = 0; cxI < CELLS; cxI++) {
      const c = cxI + czI * CELLS;
      const cnt = world.count[c];
      if (!cnt) continue;
      const xc = GX0 + (cxI + 0.5) * CWX;
      const dist = hypot(xc - cx, zc - cz);
      if (dist <= 26 + halfCell || dist > drawDist + halfCell) continue;
      if (cellVisible(xc, zc, world.lo[c], world.hi[c], halfCell)) rp.draw(10, cnt, 0, world.start[c]);
    }
  }

  // Circling silhouette birds
  rp.setPipeline(pBird);
  rp.setVertexBuffer(0, ibBirds);
  rp.draw(6, world.nBirds);

  // Sky + Giant Crimson Sun at far plane (z = 0.0)
  rp.setPipeline(pSky);
  rp.draw(3);

  // Drifting glowing embers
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
      if (abs(prev - (pix + det)) > 1e-3) keep('earthly_ronin', [LV, pix < top ? pix | 0 : 0, det]);
      dynT = dynN = dynG = dynGN = 0;
      resize();
    }
  }

  const kq = 1 - exp(-dt * 28);
  lkx += mdx * 0.0021; lky += mdy * 0.0021; mdx = 0; mdy = 0;
  const ax = lkx * kq, ay = lky * kq; lkx -= ax; lky -= ay; l2x += ax; l2y += ay;
  const dyw = l2x * kq, dpt = l2y * kq; l2x -= dyw; l2y -= dpt;
  F[YAW] += dyw;
  F[PIT] = clamp(F[PIT] - dpt, -1.52, 1.52);

  const sp = ks ? 16 : 5.5;
  const k = 1 - exp(-dt * 5.5);
  const mf = kf - kb, mr = kr - kl, mu = ku - kd;
  const sy = sin(F[YAW]), cy = cos(F[YAW]), cp = cos(F[PIT]), spt = sin(F[PIT]);
  const dirX = sy * (freeFly ? cp : 1) * mf + cy * mr;
  const dirY = freeFly ? spt * mf + mu : 0;
  const dirZ = -cy * (freeFly ? cp : 1) * mf + sy * mr;

  F[VX] += (dirX * sp - F[VX]) * k;
  F[VY] += (dirY * sp - F[VY]) * k;
  F[VZ] += (dirZ * sp - F[VZ]) * k;

  let nx = clamp(F[CX] + F[VX] * dt, GX0 + 4, GX1 - 4);
  let nz = clamp(F[CZ] + F[VZ] * dt, GZ0 + 4, GZ1 - 4);
  let ny = F[CY] + F[VZ] * 0 + F[VY] * dt;
  const ground = terrainY(nx, nz) + 1.25;
  if (freeFly) ny = clamp(ny, ground - 0.25, 65);
  else ny = mix(ny, ground + mu * 0.65, 1 - exp(-dt * 9));
  F[CX] = nx; F[CY] = ny; F[CZ] = nz;

  if (tickAudio) tickAudio(clamp(hypot(F[VX], F[VZ]) / 12, 0, 1));
  render();

  if (hud) {
    hN++; hT += dtr / 1000;
    if (hT > 0.45) {
      info.textContent = `${(hN / hT).toFixed(0)} fps · GPU ${F[GPU].toFixed(2)} ms · ${W}x${H} · ${AA}x MSAA`;
      hN = 0; hT = 0;
    }
  }
}

// ---------------------------------------------------------------- input & UI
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
        if (e.code === 'Escape') ui(true);
        else if (e.code === 'KeyF') freeFly = !freeFly;
        else if (e.code >= 'Digit1' && e.code <= 'Digit6') applyPose(e.code.charCodeAt(5) - 49);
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

canvas.addEventListener('click', () => { if (!menu) capture(); });
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === canvas || (!menu && (e.buttons & 1))) {
    mdx += e.movementX; mdy += e.movementY;
  }
});
addEventListener('blur', release);
addEventListener('resize', resize);

$('d').onclick = () => { sound(); ui(false); $('d').textContent = 'Resume'; capture(); };
$('o').onclick = () => ui(true);
$('q').querySelectorAll('button').forEach((b, i) => {
  const tier = 2 - i;
  if (tier === LV) b.className = 'on';
  else b.onclick = () => { keep('earthly_ronin', tier); location.reload(); };
});
document.addEventListener('pointerlockchange', () => {
  if (!menu) body.className = document.pointerLockElement === canvas ? 'g p' : 'g';
});

// ---------------------------------------------------------------- boot
applyPose((Number(qs.get('pose')) || 1) - 1);
resize();

await say('Lighting the crimson sun…', 0.96, 300);
keep('earthlyRoninLoad', 1);
addEventListener('pagehide', () => keep('earthlyRoninLoad', ''));

render();
await Q.onSubmittedWorkDone();
setTimeout(keep, 10000, 'earthlyRoninLoad', '');

ui(menu);
requestAnimationFrame((t) => { F[LAST] = t; requestAnimationFrame(frame); });
