// ============================================================================
// multi-scale first-person WebGPU galaxy & planetary renderer
// ============================================================================
const $ = (id) => document.getElementById(id);
const canvas = $('c'), body = document.body;
const hudName = $('hudName'), hudSub = $('hudSub'), hudStats = $('hudStats');
const reticle = $('reticle'), retLbl = $('retLbl');
const qs = new URLSearchParams(location.search);

let loaded = 0, dead = false;
const say = (m, to, ms) => {
  if (!dead) $('s').textContent = m;
  const a = $('b').animate({ transform: [`scaleX(${loaded})`, `scaleX(${to})`] }, { duration: ms, fill: 'forwards', easing: 'cubic-bezier(.3,.5,.5,1)' });
  loaded = to;
  return new Promise((r) => { a.ready.then(() => setTimeout(r)); setTimeout(r, document.hidden ? 0 : 700); });
};
const fail = (m) => { throw new Error(m, { cause: 1 }); };

if (!navigator.gpu) fail('This galaxy explorer needs WebGPU. Try Chrome or Edge on desktop.');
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
  if (LV < 2) { keep('earthly_gal', LV + 1); location.reload(); }
  dead = true; body.className = 'l e';
  $('s').textContent = 'The graphics device was lost. Reload the page to try again.';
});

const ctx = canvas.getContext('webgpu');
const FMT = navigator.gpu.getPreferredCanvasFormat();
const Q = device.queue, HDR = 'rgba16float';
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

// ---------------------------------------------------------------- static resources & pipelines
const sLin = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
const U_FLOATS = 140;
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

await say('Compiling galaxy & planetary shaders…', 0.28, 300);
const [mGal, mStars, mSys, mEden, mPost] = await Promise.all([
  mod(W_GALAXY, 'galaxy'),
  mod(W_STARS, 'stars'),
  mod(W_SYSTEM, 'system'),
  mod(W_EDEN, 'eden'),
  mod(W_POST, 'post'),
]);

const ADD = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } };
const PREMUL = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };

const pGal = device.createRenderPipeline({
  layout: plScene,
  vertex: { module: mGal, entryPoint: 'vs' },
  fragment: { module: mGal, entryPoint: 'fs', targets: [{ format: HDR }] },
});

const pEden = device.createRenderPipeline({
  layout: plScene,
  vertex: { module: mEden, entryPoint: 'vs' },
  fragment: { module: mEden, entryPoint: 'fs', targets: [{ format: HDR }] },
});

const ibStarsLayout = {
  arrayStride: 32,
  stepMode: 'instance',
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x4' },
    { shaderLocation: 1, offset: 16, format: 'float32x4' },
  ],
};
const pStars = device.createRenderPipeline({
  layout: plScene,
  vertex: { module: mStars, entryPoint: 'vs', buffers: [ibStarsLayout] },
  fragment: { module: mStars, entryPoint: 'fs', targets: [{ format: HDR, blend: ADD }] },
  primitive: { topology: 'triangle-strip' },
});

const pSys = device.createRenderPipeline({
  layout: plScene,
  vertex: { module: mSys, entryPoint: 'vs' },
  fragment: { module: mSys, entryPoint: 'fs', targets: [{ format: HDR, blend: PREMUL }] },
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

await say('Generating 220,000 stars…', 0.72, 500);
const galaxy = generateGalaxyStars();
const ibStars = buf(galaxy.data, BU.VERTEX);

// ---------------------------------------------------------------- camera, multi-scale coords & warp autopilot
const LOC_PER_GAL = 180.0; // 180 local units = 1 galaxy unit
const S = {
  exposure: 1.05,
  bloom: 0.42,
  nebula: 1.00,
  starBright: 1.00,
  speedMul: 1.00,
};

// High-precision camera state (Float64)
const F = new Float64Array(16);
const GX = 0, GY = 1, GZ = 2, YAW = 3, PIT = 4, VX = 5, VY = 6, VZ = 7, TIME = 8, LAST = 9, GPU = 10;

let mode = 'galaxy'; // 'galaxy' | 'eden'
let edenFree = false;
let activeSysIdx = 0;
let targetSysIdx = 1;
let warpActive = false;
let warpT = 0;
const warpDur = 2.6;
const warpStartG = [0, 0, 0];
const warpEndG = [0, 0, 0];
let warpStartYaw = 0, warpStartPit = 0, warpEndYaw = 0, warpEndPit = 0;

function enterEden() {
  mode = 'eden';
  warpActive = false;
  edenFree = false;
  F[GX] = 18;
  F[GZ] = 140;
  F[GY] = terrainEden(18, 140) + 18.0;
  F[YAW] = 0.05;
  F[PIT] = 0.08;
  F[VX] = F[VY] = F[VZ] = 0;
}

function bodyWorldLocal(sys, idx, t) {
  const b = sys.bodies[idx];
  let lx = b.pos[0], ly = b.pos[1], lz = b.pos[2];
  if (b.orbitSpd) {
    if (b.parent !== undefined) {
      const p = bodyWorldLocal(sys, b.parent, t);
      const px = b.pos[0] - sys.bodies[b.parent].pos[0];
      const pz = b.pos[2] - sys.bodies[b.parent].pos[2];
      const a = t * b.orbitSpd * 0.14;
      const ca = cos(a), sa = sin(a);
      lx = p[0] + px * ca - pz * sa;
      ly = p[1] + (b.pos[1] - sys.bodies[b.parent].pos[1]);
      lz = p[2] + px * sa + pz * ca;
    } else {
      // Rotate smoothly around (0,0,0) starting from exact b.pos at t=0
      const a = t * b.orbitSpd * 0.04;
      const ca = cos(a), sa = sin(a);
      lx = b.pos[0] * ca - b.pos[2] * sa;
      lz = b.pos[0] * sa + b.pos[2] * ca;
    }
  }
  return [lx, ly, lz];
}

function snapToSystem(idx) {
  if (idx === 8) { enterEden(); return; }
  mode = 'galaxy';
  const sys = SYSTEMS[clamp(idx, 0, SYSTEMS.length - 1)];
  activeSysIdx = sys.id;
  targetSysIdx = (sys.id + 1) % SYSTEMS.length;
  warpActive = false;
  F[GX] = sys.gal[0] + sys.approach[0] / LOC_PER_GAL;
  F[GY] = sys.gal[1] + sys.approach[1] / LOC_PER_GAL;
  F[GZ] = sys.gal[2] + sys.approach[2] / LOC_PER_GAL;
  const dx = sys.look[0] - sys.approach[0];
  const dy = sys.look[1] - sys.approach[1];
  const dz = sys.look[2] - sys.approach[2];
  F[YAW] = atan2(dx, -dz);
  F[PIT] = atan2(dy, hypot(dx, dz));
  F[VX] = F[VY] = F[VZ] = 0;
}

function shortestAngle(a, b) {
  let d = ((b - a + PI) % TAU) - PI;
  if (d < -PI) d += TAU;
  return a + d;
}

function warpToSystem(idx) {
  if (mode === 'eden') {
    snapToSystem(idx);
    return;
  }
  const sys = SYSTEMS[clamp(idx, 0, SYSTEMS.length - 1)];
  activeSysIdx = sys.id;
  targetSysIdx = (sys.id + 1) % SYSTEMS.length;
  warpStartG[0] = F[GX]; warpStartG[1] = F[GY]; warpStartG[2] = F[GZ];
  warpEndG[0] = sys.gal[0] + sys.approach[0] / LOC_PER_GAL;
  warpEndG[1] = sys.gal[1] + sys.approach[1] / LOC_PER_GAL;
  warpEndG[2] = sys.gal[2] + sys.approach[2] / LOC_PER_GAL;

  const dx = sys.look[0] - sys.approach[0];
  const dy = sys.look[1] - sys.approach[1];
  const dz = sys.look[2] - sys.approach[2];
  warpStartYaw = F[YAW];
  warpStartPit = F[PIT];
  warpEndYaw = shortestAngle(F[YAW], atan2(dx, -dz));
  warpEndPit = atan2(dy, hypot(dx, dz));
  warpT = 0;
  warpActive = true;
}

// ---------------------------------------------------------------- resize & render targets
let W = 0, H = 0, DW = 0, DH = 0;
let pix = savedPix || 1920 * 1080;
let tHdr, vHdr, tBlm = [], vBlm = [];
let bgDown = [], bgUp = [], bgPost;
let passScene, bloomPass = [], passPost;
const colorAtt = (view, clear) => ({ view, loadOp: clear ? 'clear' : 'load', storeOp: 'store', clearValue: [0, 0, 0, 0] });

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
  if (tHdr) { tHdr.destroy(); tBlm.forEach((t) => t.destroy()); }
  tHdr = tex(W, H, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
  vHdr = tHdr.createView();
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

  passScene = { colorAttachments: [colorAtt(vHdr, true)] };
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

// ---------------------------------------------------------------- render frame
const submitList = [null];
let frameIdx = 0;
let shotName = qs.get('shot') || '';
let shotTaken = false;
let nearestSys = SYSTEMS[0];
let nearestDistGal = 0;

function findNearestSystem() {
  let best = SYSTEMS[0], bestD = 1e9;
  for (let i = 0; i < SYSTEMS.length; i++) {
    const s = SYSTEMS[i];
    if (s.bodies.length === 0) continue;
    const d = hypot(F[GX] - s.gal[0], F[GY] - s.gal[1], F[GZ] - s.gal[2]);
    if (d < bestD) { bestD = d; best = s; }
  }
  nearestSys = best;
  nearestDistGal = bestD;
}

function render() {
  findNearestSystem();
  const sysFade = sstep(2.2, 0.75, nearestDistGal);

  const yaw = F[YAW], pit = F[PIT];
  const cp = cos(pit), sp = sin(pit), sy = sin(yaw), cy = cos(yaw);
  const fx = sy * cp, fy = sp, fz = -cy * cp;
  const rx = cy, ry = 0, rz = sy;
  const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;

  const aspect = W / H;
  const fovY = 52 * (PI / 180);
  const tanHalf = Math.tan(fovY * 0.5);
  const f = 1.0 / tanHalf;
  const near = 0.05;

  UB[0] = F[GX]; UB[1] = F[GY]; UB[2] = F[GZ]; UB[3] = F[TIME];
  UB[4] = fx;    UB[5] = fy;    UB[6] = fz;    UB[7] = tanHalf;
  UB[8] = rx;    UB[9] = ry;    UB[10] = rz;   UB[11] = aspect;
  UB[12] = ux;   UB[13] = uy;   UB[14] = uz;   UB[15] = sysFade;

  // Camera-relative reverse-Z VP matrix for galaxy stars
  const sx = f / aspect;
  UB[16] = rx * sx; UB[20] = ry * sx; UB[24] = rz * sx; UB[28] = 0;
  UB[17] = ux * f;  UB[21] = uy * f;  UB[25] = uz * f;  UB[29] = 0;
  UB[18] = 0;       UB[22] = 0;       UB[26] = 0;       UB[30] = near;
  UB[19] = fx;      UB[23] = fy;      UB[27] = fz;      UB[31] = 0;

  UB[32] = S.exposure; UB[33] = S.bloom; UB[34] = S.nebula; UB[35] = S.starBright;
  UB[36] = nearestSys.nebTint[0]; UB[37] = nearestSys.nebTint[1]; UB[38] = nearestSys.nebTint[2];
  UB[39] = nearestSys.nebStrength;

  // Active system center relative to camera in local coordinates (Float64 -> Float32)
  UB[40] = (nearestSys.gal[0] - F[GX]) * LOC_PER_GAL;
  UB[41] = (nearestSys.gal[1] - F[GY]) * LOC_PER_GAL;
  UB[42] = (nearestSys.gal[2] - F[GZ]) * LOC_PER_GAL;
  UB[43] = VOL_STEPS;

  // Pack up to 6 active celestial bodies in exact camera-relative local space
  const tSim = F[TIME];
  for (let i = 0; i < 6; i++) {
    const off = 44 + i * 16;
    if (i < nearestSys.bodies.length && sysFade > 0.002) {
      const b = nearestSys.bodies[i];
      const lp = bodyWorldLocal(nearestSys, i, tSim);
      UB[off + 0] = (nearestSys.gal[0] - F[GX]) * LOC_PER_GAL + lp[0];
      UB[off + 1] = (nearestSys.gal[1] - F[GY]) * LOC_PER_GAL + lp[1];
      UB[off + 2] = (nearestSys.gal[2] - F[GZ]) * LOC_PER_GAL + lp[2];
      UB[off + 3] = b.radius;

      UB[off + 4] = b.col[0]; UB[off + 5] = b.col[1]; UB[off + 6] = b.col[2]; UB[off + 7] = b.type;
      UB[off + 8] = b.ringIn || 0; UB[off + 9] = b.ringOut || 0; UB[off + 10] = b.seed; UB[off + 11] = tSim;
      UB[off + 12] = 0.24; UB[off + 13] = -0.14; UB[off + 14] = sysFade; UB[off + 15] = 0;
    } else {
      UB.fill(0, off, off + 16);
    }
  }

  Q.writeBuffer(ubo, 0, UB);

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
  if (mode === 'eden') {
    rp.setPipeline(pEden);
    rp.draw(3);
  } else {
    rp.setPipeline(pGal);
    rp.draw(3);
    rp.setPipeline(pStars);
    rp.setVertexBuffer(0, ibStars);
    rp.draw(4, galaxy.count);
    if (sysFade > 0.005) {
      rp.setPipeline(pSys);
      rp.draw(3);
    }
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

  // Update target reticle projection for the next destination system
  if (mode === 'galaxy' && !menu && qs.get('ui') !== '0') {
    const tgt = SYSTEMS[targetSysIdx];
    const tx = tgt.gal[0] - F[GX], ty = tgt.gal[1] - F[GY], tz = tgt.gal[2] - F[GZ];
    const vz = tx * fx + ty * fy + tz * fz;
    const dGal = hypot(tx, ty, tz);
    if (vz > 0.2 && dGal > 0.5) {
      const vx = tx * rx + ty * ry + tz * rz;
      const vy = tx * ux + ty * uy + tz * uz;
      const ndcX = (vx / vz) / (tanHalf * aspect);
      const ndcY = (vy / vz) / tanHalf;
      if (abs(ndcX) < 0.96 && abs(ndcY) < 0.96) {
        reticle.style.display = 'block';
        reticle.style.left = ((ndcX * 0.5 + 0.5) * innerWidth) + 'px';
        reticle.style.top = ((0.5 - ndcY * 0.5) * innerHeight) + 'px';
        retLbl.textContent = `${tgt.name} (${(dGal * 500).toFixed(0)} ly)`;
      } else {
        reticle.style.display = 'none';
      }
    } else {
      reticle.style.display = 'none';
    }
  } else {
    reticle.style.display = 'none';
  }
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
let showStats = false, hN = 0, hT = 0;
let menu = qs.get('ui') !== '0';

function frame(now) {
  requestAnimationFrame(frame);
  const dtr = now - F[LAST];
  F[LAST] = now;
  const dt = min(dtr / 1000, 0.1);
  F[TIME] += dt;

  // Dynamic 60 fps resolution scaler (off when explicit ?w= is requested)
  if (!qs.get('w') && dtr < 1000) {
    dynT += dtr; dynN++;
    if (dynT > (menu ? 450 : 1100)) {
      const avg = dynT / dynN;
      const g = dynGN ? dynG / dynGN : 0;
      let k = 1;
      if (g) { if (g > 13.8 || g < 9.0) k = 11.5 / g; }
      else if (avg > 17.8) k = 15.0 / avg;
      else if (avg < 12.2) k = 14.5 / avg;
      k = clamp(k, 0.58, 1.4);
      const area = DW * DH, top = min(PIXMAX, area);
      const next = clamp(pix * k, PIXMIN, top);
      if (abs(next - pix) > 1000) { pix = next; keep('earthly_gal', [LV, pix < top ? pix | 0 : 0]); }
      dynT = dynN = dynG = dynGN = 0;
      resize();
    }
  }

  // Smooth two-stage mouse look
  const kq = 1 - exp(-dt * 28);
  lkx += mdx * 0.0021; lky += mdy * 0.0021; mdx = 0; mdy = 0;
  const ax = lkx * kq, ay = lky * kq; lkx -= ax; lky -= ay; l2x += ax; l2y += ay;
  const dyw = l2x * kq, dpt = l2y * kq; l2x -= dyw; l2y -= dpt;
  F[YAW] += dyw;
  F[PIT] = clamp(F[PIT] - dpt, -1.52, 1.52);

  let speedGal = 0;
  if (mode === 'eden') {
    const sp = (ks ? 36 : 12) * S.speedMul;
    const k = 1 - exp(-dt * 6.0);
    const mf = kf - kb, mr = kr - kl, mu = ku - kd;
    const sy = sin(F[YAW]), cy = cos(F[YAW]), cp = cos(F[PIT]), spt = sin(F[PIT]);
    const dirX = sy * (edenFree ? cp : 1) * mf + cy * mr;
    const dirY = edenFree ? spt * mf + mu : 0;
    const dirZ = -cy * (edenFree ? cp : 1) * mf + sy * mr;
    F[VX] += (dirX * sp - F[VX]) * k;
    F[VY] += (dirY * sp - F[VY]) * k;
    F[VZ] += (dirZ * sp - F[VZ]) * k;
    F[GX] += F[VX] * dt;
    F[GY] += F[VY] * dt;
    F[GZ] += F[VZ] * dt;
    const ground = terrainEden(F[GX], F[GZ]) + 2.2;
    if (edenFree) F[GY] = clamp(F[GY], ground, 220);
    else F[GY] = mix(F[GY], ground + mu * 4.5, 1 - exp(-dt * 8));
    speedGal = hypot(F[VX], F[VZ]) * 0.08;
  } else if (warpActive) {
    warpT += dt / warpDur;
    if (warpT >= 1.0) {
      warpActive = false;
      F[GX] = warpEndG[0]; F[GY] = warpEndG[1]; F[GZ] = warpEndG[2];
      F[YAW] = warpEndYaw; F[PIT] = warpEndPit;
    } else {
      const s = warpT * warpT * (3 - 2 * warpT);
      const arc = sin(warpT * PI) * min(hypot(warpEndG[0] - warpStartG[0], warpEndG[2] - warpStartG[2]) * 0.16, 12.0);
      F[GX] = mix(warpStartG[0], warpEndG[0], s);
      F[GY] = mix(warpStartG[1], warpEndG[1], s) + arc;
      F[GZ] = mix(warpStartG[2], warpEndG[2], s);
      F[YAW] = mix(warpStartYaw, warpEndYaw, s);
      F[PIT] = mix(warpStartPit, warpEndPit, s);
      speedGal = sin(warpT * PI) * 28.0;
    }
  } else {
    // Manual first-person 6-DOF flight with distance-adaptive speed
    const k = 1 - exp(-dt * 5.2);
    const mf = kf - kb, mr = kr - kl, mu = ku - kd;
    const sy = sin(F[YAW]), cy = cos(F[YAW]), cp = cos(F[PIT]), spt = sin(F[PIT]);
    const dirX = sy * cp * mf + cy * mr;
    const dirY = spt * mf + mu;
    const dirZ = -cy * cp * mf + sy * mr;

    // Scale speed seamlessly from planetary glide (0.04 gal/s = 7.2 local/s) up to galactic warp (22 gal/s)
    const distScale = clamp(nearestDistGal * 0.45, 0.035, 18.0);
    const baseSp = (ks ? distScale * 3.8 : distScale) * S.speedMul;

    F[VX] += (dirX * baseSp - F[VX]) * k;
    F[VY] += (dirY * baseSp - F[VY]) * k;
    F[VZ] += (dirZ * baseSp - F[VZ]) * k;

    F[GX] += F[VX] * dt;
    F[GY] += F[VY] * dt;
    F[GZ] += F[VZ] * dt;

    // Keep within outer galaxy bounds (r <= 185)
    const rGal = hypot(F[GX], F[GY], F[GZ]);
    if (rGal > 185) { F[GX] *= 185 / rGal; F[GY] *= 185 / rGal; F[GZ] *= 185 / rGal; }

    // Gentle planet surface collision push-out when orbiting closely
    if (nearestDistGal < 1.2) {
      for (let i = 0; i < nearestSys.bodies.length; i++) {
        const b = nearestSys.bodies[i];
        const lp = bodyWorldLocal(nearestSys, i, F[TIME]);
        const rx = (F[GX] - nearestSys.gal[0]) * LOC_PER_GAL - lp[0];
        const ry = (F[GY] - nearestSys.gal[1]) * LOC_PER_GAL - lp[1];
        const rz = (F[GZ] - nearestSys.gal[2]) * LOC_PER_GAL - lp[2];
        const d = hypot(rx, ry, rz);
        const minR = b.radius * (b.type === BODY_BH ? 2.4 : 1.16);
        if (d > 1e-4 && d < minR) {
          const push = (minR - d) / LOC_PER_GAL;
          F[GX] += (rx / d) * push;
          F[GY] += (ry / d) * push;
          F[GZ] += (rz / d) * push;
        }
      }
    }
    speedGal = hypot(F[VX], F[VY], F[VZ]);
  }

  if (tickAudio) tickAudio(clamp(speedGal / 12.0, 0, 1));
  render();

  if (!menu && qs.get('ui') !== '0') {
    if (mode === 'eden') {
      hudName.textContent = 'Eden Horizon';
      hudSub.textContent = 'Planetary Surface · Rolling Prairie & Crescent Giant · Press 1–8 for Galaxy';
    } else {
      const inSys = nearestDistGal < 1.1;
      const curSys = inSys ? nearestSys : SYSTEMS[7];
      if (inSys) {
        hudName.textContent = curSys.name;
        hudSub.textContent = curSys.sub + ' · ' + curSys.spectral;
      } else {
        const distCore = (hypot(F[GX], F[GY], F[GZ]) * 500).toFixed(0);
        hudName.textContent = 'Interstellar Space';
        hudSub.textContent = `${distCore} ly from Galactic Core · Next: ${SYSTEMS[targetSysIdx].name}`;
      }
    }
  }

  if (showStats) {
    hN++; hT += dtr / 1000;
    if (hT > 0.4) {
      const lyS = (speedGal * 500).toFixed(1);
      hudStats.textContent = `${(hN / hT).toFixed(0)} fps · GPU ${F[GPU].toFixed(2)} ms · ${W}x${H} · ${lyS} ly/s`;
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
for (const [k, id] of [['exposure', 'exp'], ['bloom', 'blm'], ['nebula', 'neb'], ['starBright', 'str'], ['speedMul', 'spd']]) {
  const inp = $('s_' + id), val = $('v_' + id);
  inp.addEventListener('input', () => { S[k] = parseFloat(inp.value); val.textContent = S[k].toFixed(2); });
}

addEventListener('wheel', (e) => {
  if (menu) return;
  S.speedMul = clamp(S.speedMul * (e.deltaY < 0 ? 1.15 : 0.87), 0.15, 6.0);
  $('s_spd').value = String(clamp(S.speedMul, 0.2, 3.0));
  $('v_spd').textContent = S.speedMul.toFixed(2);
}, { passive: true });

addEventListener('keydown', (e) => {
  if (e.code === 'KeyM' && !e.repeat) { sound(); mute(); return; }
  if (e.code === 'KeyH' && !e.repeat) { showStats = !showStats; if (!showStats) hudStats.textContent = ''; return; }
  if (menu) return;
  sound();
  switch (e.code) {
    case 'KeyW': kf = 1; warpActive = false; break;
    case 'KeyS': kb = 1; warpActive = false; break;
    case 'KeyA': kl = 1; warpActive = false; break;
    case 'KeyD': kr = 1; warpActive = false; break;
    case 'KeyE': case 'Space': ku = 1; warpActive = false; break;
    case 'KeyQ': case 'KeyC': kd = 1; warpActive = false; break;
    case 'ShiftLeft': case 'ShiftRight': ks = 1; break;
    default:
      if (!e.repeat) {
        if (e.code === 'Escape') {
          if (panel.classList.contains('open')) panel.classList.remove('open');
          else ui(true);
        } else if (e.code === 'KeyN') {
          warpToSystem((activeSysIdx + 1) % SYSTEMS.length);
        } else if (e.code === 'KeyB') {
          warpToSystem((activeSysIdx - 1 + SYSTEMS.length) % SYSTEMS.length);
        } else if (e.code === 'KeyF' && mode === 'eden') {
          edenFree = !edenFree;
        } else if (e.code === 'KeyP') {
          panel.classList.toggle('open');
          if (panel.classList.contains('open') && document.pointerLockElement) document.exitPointerLock?.();
        } else if (e.code === 'Digit9') {
          enterEden();
        } else if (e.code >= 'Digit1' && e.code <= 'Digit8') {
          warpToSystem(e.code.charCodeAt(5) - 49);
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
    mdx += e.movementX; mdy += e.movementY;
    if (e.buttons & 1) warpActive = false;
  }
});
addEventListener('blur', release);
addEventListener('resize', resize);

$('d').onclick = () => { sound(); ui(false); $('d').textContent = 'Resume'; capture(); };
$('eBtn').onclick = () => { enterEden(); sound(); ui(false); $('d').textContent = 'Resume'; capture(); };
$('o').onclick = () => ui(true);
$('q').querySelectorAll('button').forEach((b, i) => {
  const tier = 2 - i;
  if (tier === LV) b.className = 'on';
  else b.onclick = () => { keep('earthly_gal', tier); location.reload(); };
});
document.addEventListener('pointerlockchange', () => {
  if (!menu && !panel.classList.contains('open')) body.className = document.pointerLockElement === canvas ? 'g p' : 'g';
});

// ---------------------------------------------------------------- boot & warm-up
// Default start: Galactic Zenith overview (8) or ?sys=1..8
const startSys = (Number(qs.get('sys') || qs.get('pose')) || 8) - 1;
snapToSystem(startSys);
resize();

await say('Igniting stellar cores…', 0.96, 300);
keep('earthlyGalLoad', 1);
addEventListener('pagehide', () => keep('earthlyGalLoad', ''));

render();
await Q.onSubmittedWorkDone();
setTimeout(keep, 10000, 'earthlyGalLoad', '');

ui(menu);
requestAnimationFrame((t) => { F[LAST] = t; requestAnimationFrame(frame); });
