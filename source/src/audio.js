// ============================================================================
// Procedural Web Audio: golden-hour breeze, airy flute, bleats, wool & pops
// ============================================================================
const AudioEngine = (() => {
  let ac = null, master = null, wet = null, noiseBuf = null;
  let windGain = null, windFilter = null;
  let stretchGain = null, stretchOsc = null, stretchFilt = null;
  let inflateGain = null, inflateOsc = null;
  let fluteTimer = 2.5, bleatTimer = 9.0;
  let muted = false, active = false, ready = false;
  const VOL = 0.72;
  const listeners = new Set();

  // D major pentatonic (D, E, F#, A, B) across octaves for pastoral flute
  const FLUTE_NOTES = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0];
  const PHRASES = [
    [3, 4, 5, 4, 2],
    [5, 6, 7, 5, 3],
    [2, 3, 4, 2, 0],
    [4, 5, 6, 5],
    [0, 2, 3, 4, 3],
  ];

  function notify() {
    for (const fn of listeners) fn({ ready, active: active && !muted, muted });
  }

  function makeNoiseBuffer(ctx, secs, shape) {
    const sr = ctx.sampleRate;
    const n = (sr * secs) | 0;
    const b = ctx.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) shape(b.getChannelData(ch), n, sr, ch);
    return b;
  }

  function initGraph() {
    if (ac) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    ac = new Ctx({ latencyHint: 'playback' });

    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -8;
    comp.knee.value = 8;
    comp.ratio.value = 10;
    comp.attack.value = 0.005;
    comp.release.value = 0.35;
    comp.connect(ac.destination);

    master = ac.createGain();
    master.gain.value = 0;
    master.connect(comp);

    // Warm meadow pink-ish noise loop
    noiseBuf = makeNoiseBuffer(ac, 10, (d, n) => {
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < n + 2048; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        const v = (b0 + b1 + b2 + w * 0.02) * 1.4;
        if (i < n) d[i] = v;
        else {
          const k = (i - n) / 2048;
          d[i - n] = d[i - n] * k + v * (1 - k);
        }
      }
    });

    // Soft open-air impulse response for gentle reverb
    const ir = makeNoiseBuffer(ac, 3.2, (d, n, sr) => {
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        lp += (Math.random() * 2 - 1 - lp) * (0.08 + 0.25 * exp(-t * 1.8));
        d[i] = lp * (1 - exp(-t * 18)) * exp(-t * 1.65) * (1 - i / n);
      }
    });
    const conv = ac.createConvolver();
    conv.buffer = ir;
    wet = ac.createGain();
    wet.gain.value = 0.38;
    conv.connect(wet);
    wet.connect(master);

    // Gentle wind layer
    const windSrc = ac.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;
    windFilter = ac.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 380;
    windFilter.Q.value = 0.7;
    windGain = ac.createGain();
    windGain.gain.value = 0.14;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windGain.connect(conv);
    windSrc.start();

    const windLfo = ac.createOscillator();
    windLfo.frequency.value = 0.09;
    const windLfoG = ac.createGain();
    windLfoG.gain.value = 145;
    windLfo.connect(windLfoG);
    windLfoG.connect(windFilter.frequency);
    windLfo.start();

    // Warm golden-hour drone pad (D3, A3, E4)
    const padGain = ac.createGain();
    padGain.gain.value = 0.032;
    padGain.connect(master);
    padGain.connect(conv);
    [146.83, 220.0, 329.63].forEach((f, idx) => {
      const o = ac.createOscillator();
      o.type = idx === 0 ? 'triangle' : 'sine';
      o.frequency.value = f;
      const og = ac.createGain();
      og.gain.value = 0.42 - idx * 0.1;
      o.connect(og);
      og.connect(padGain);
      o.start();
    });

    // Continuous cloud-stretch harmonic voice (silent until dragging)
    stretchOsc = ac.createOscillator();
    stretchOsc.type = 'sine';
    stretchOsc.frequency.value = 320;
    stretchFilt = ac.createBiquadFilter();
    stretchFilt.type = 'lowpass';
    stretchFilt.frequency.value = 900;
    stretchGain = ac.createGain();
    stretchGain.gain.value = 0;
    stretchOsc.connect(stretchFilt);
    stretchFilt.connect(stretchGain);
    stretchGain.connect(master);
    stretchGain.connect(conv);
    stretchOsc.start();

    // Continuous sheep-inflate voice
    inflateOsc = ac.createOscillator();
    inflateOsc.type = 'triangle';
    inflateOsc.frequency.value = 160;
    inflateGain = ac.createGain();
    inflateGain.gain.value = 0;
    inflateOsc.connect(inflateGain);
    inflateGain.connect(master);
    inflateOsc.start();

    ready = true;
  }

  function unlock() {
    if (!ac) initGraph();
    if (!ac) return;
    if (ac.state === 'suspended') {
      ac.resume().then(() => {
        active = ac.state === 'running';
        if (master) master.gain.setTargetAtTime(muted ? 0 : VOL, ac.currentTime, 0.25);
        notify();
      }).catch(() => {});
    } else {
      active = ac.state === 'running';
      if (master) master.gain.setTargetAtTime(muted ? 0 : VOL, ac.currentTime, 0.25);
      notify();
    }
  }

  function toggleMute() {
    if (!ac) {
      muted = false;
      unlock();
      return;
    }
    muted = !muted;
    if (ac.state === 'suspended' && !muted) ac.resume();
    if (master) master.gain.setTargetAtTime(muted ? 0 : VOL, ac.currentTime, 0.08);
    notify();
  }

  function playFluteNote(freq, startT, dur, pan = 0) {
    if (!ac || muted) return;
    const panner = ac.createStereoPanner();
    panner.pan.value = pan;
    panner.connect(master);
    panner.connect(wet);

    // Breathy sine + soft triangle + gentle vibrato
    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.985, startT);
    osc.frequency.exponentialRampToValueAtTime(freq, startT + 0.08);

    const tri = ac.createOscillator();
    tri.type = 'triangle';
    tri.frequency.value = freq;
    const triG = ac.createGain();
    triG.gain.value = 0.22;

    const vib = ac.createOscillator();
    vib.frequency.value = 4.6;
    const vibG = ac.createGain();
    vibG.gain.value = freq * 0.008;
    vib.connect(vibG);
    vibG.connect(osc.frequency);
    vibG.connect(tri.frequency);

    // Soft air chiff
    const breath = ac.createBufferSource();
    breath.buffer = noiseBuf;
    const bf = ac.createBiquadFilter();
    bf.type = 'bandpass';
    bf.frequency.value = freq * 2.1;
    bf.Q.value = 3.5;
    const bg = ac.createGain();
    bg.gain.setValueAtTime(0, startT);
    bg.gain.linearRampToValueAtTime(0.04, startT + 0.05);
    bg.gain.exponentialRampToValueAtTime(0.003, startT + dur * 0.65);

    const env = ac.createGain();
    env.gain.setValueAtTime(0.0001, startT);
    env.gain.linearRampToValueAtTime(0.055, startT + 0.14);
    env.gain.setValueAtTime(0.046, startT + dur * 0.55);
    env.gain.exponentialRampToValueAtTime(0.0001, startT + dur);

    osc.connect(env);
    tri.connect(triG);
    triG.connect(env);
    breath.connect(bf);
    bf.connect(bg);
    bg.connect(env);
    env.connect(panner);

    osc.start(startT); osc.stop(startT + dur + 0.05);
    tri.start(startT); tri.stop(startT + dur + 0.05);
    vib.start(startT); vib.stop(startT + dur + 0.05);
    breath.start(startT); breath.stop(startT + dur + 0.05);
  }

  function playFlutePhrase() {
    if (!ac || muted || ac.state !== 'running') return;
    const phrase = PHRASES[(Math.random() * PHRASES.length) | 0];
    const pan = (Math.random() - 0.5) * 0.5;
    let t = ac.currentTime + 0.05;
    for (let i = 0; i < phrase.length; i++) {
      const f = FLUTE_NOTES[phrase[i]];
      const dur = i === phrase.length - 1 ? 1.55 : 0.45 + Math.random() * 0.25;
      playFluteNote(f, t, dur, pan);
      t += dur * 0.82;
    }
  }

  function playBleat(pitch = 1.0, vol = 0.11) {
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    const dur = 0.34 + Math.random() * 0.18;
    const f0 = (265 + Math.random() * 55) * pitch;

    const pan = ac.createStereoPanner();
    pan.pan.value = (Math.random() - 0.5) * 0.6;
    pan.connect(master);
    pan.connect(wet);

    const osc = ac.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f0 * 1.06, t);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.94, t + dur);

    // Classic gentle wooly bleat vibrato (~12 Hz subtle flutter)
    const vib = ac.createOscillator();
    vib.frequency.value = 13 + Math.random() * 3;
    const vibG = ac.createGain();
    vibG.gain.value = f0 * 0.045;
    vib.connect(vibG);
    vibG.connect(osc.frequency);

    const f1 = ac.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(680 * pitch, t);
    f1.frequency.linearRampToValueAtTime(560 * pitch, t + dur);
    f1.Q.value = 3.2;

    const f2 = ac.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.value = 1480 * pitch;
    f2.Q.value = 4.0;

    const env = ac.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.035);
    env.gain.setValueAtTime(vol * 0.85, t + dur * 0.55);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(f1); osc.connect(f2);
    f1.connect(env); f2.connect(env);
    env.connect(pan);

    osc.start(t); osc.stop(t + dur + 0.04);
    vib.start(t); vib.stop(t + dur + 0.04);
  }

  function playCloudGrab() {
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(480, t);
    f.frequency.exponentialRampToValueAtTime(920, t + 0.18);
    f.Q.value = 1.6;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.07, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t); src.stop(t + 0.24);
  }

  function setStretch(amount) {
    if (!ac || !stretchGain) return;
    const t = ac.currentTime;
    const a = clamp(amount, 0, 1);
    stretchGain.gain.setTargetAtTime(muted ? 0 : a * 0.042, t, 0.04);
    stretchOsc.frequency.setTargetAtTime(290 + a * 260, t, 0.05);
  }

  function playCondenseDrop() {
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(587.33, t);
    o.frequency.exponentialRampToValueAtTime(293.66, t + 0.35);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.06, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.38);
    o.connect(g); g.connect(master); g.connect(wet);
    o.start(t); o.stop(t + 0.4);
  }

  function playGrassLand() {
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    // Soft thud
    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(135, t);
    o.frequency.exponentialRampToValueAtTime(52, t + 0.14);
    const og = ac.createGain();
    og.gain.setValueAtTime(0.001, t);
    og.gain.linearRampToValueAtTime(0.11, t + 0.015);
    og.gain.exponentialRampToValueAtTime(0.0005, t + 0.18);
    o.connect(og); og.connect(master);
    o.start(t); o.stop(t + 0.2);

    // Grass rustle
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 1800;
    const ng = ac.createGain();
    ng.gain.setValueAtTime(0.001, t);
    ng.gain.linearRampToValueAtTime(0.055, t + 0.02);
    ng.gain.exponentialRampToValueAtTime(0.0005, t + 0.2);
    src.connect(f); f.connect(ng); ng.connect(master);
    src.start(t); src.stop(t + 0.22);
  }

  function playPetRub() {
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(900 + Math.random() * 400, t);
    f.Q.value = 1.4;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.04, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.14);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t); src.stop(t + 0.16);
  }

  function playPetHeart() {
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    const note = FLUTE_NOTES[(3 + Math.random() * 5) | 0];
    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(note * 1.5, t);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0005, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0002, t + 0.45);
    o.connect(g); g.connect(master); g.connect(wet);
    o.start(t); o.stop(t + 0.48);
  }

  function setInflate(amount) {
    if (!ac || !inflateGain) return;
    const t = ac.currentTime;
    const a = clamp(amount, 0, 1);
    inflateGain.gain.setTargetAtTime(muted ? 0 : a * 0.05, t, 0.04);
    inflateOsc.frequency.setTargetAtTime(140 + a * 260, t, 0.04);
  }

  function playPop() {
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(340, t);
    o.frequency.exponentialRampToValueAtTime(85, t + 0.09);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    o.connect(g); g.connect(master); g.connect(wet);
    o.start(t); o.stop(t + 0.12);

    // Airy puff
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1100;
    const ng = ac.createGain();
    ng.gain.setValueAtTime(0.08, t);
    ng.gain.exponentialRampToValueAtTime(0.0005, t + 0.18);
    src.connect(f); f.connect(ng); ng.connect(master);
    src.start(t); src.stop(t + 0.2);
  }

  function update(dt, gust = 0) {
    if (!ac || ac.state !== 'running') return;
    if (windGain) {
      windGain.gain.setTargetAtTime(0.13 + gust * 0.11, ac.currentTime, 0.25);
    }
    fluteTimer -= dt;
    if (fluteTimer <= 0) {
      playFlutePhrase();
      fluteTimer = 10 + Math.random() * 10;
    }
    bleatTimer -= dt;
    if (bleatTimer <= 0) {
      playBleat(0.9 + Math.random() * 0.2, 0.035);
      bleatTimer = 11 + Math.random() * 12;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!ac) return;
    if (document.hidden) ac.suspend().catch(() => {});
    else if (!muted) ac.resume().catch(() => {});
  });

  return {
    unlock,
    toggleMute,
    update,
    playCloudGrab,
    setStretch,
    playCondenseDrop,
    playGrassLand,
    playBleat,
    playPetRub,
    playPetHeart,
    setInflate,
    playPop,
    onStateChange(fn) {
      listeners.add(fn);
      fn({ ready, active: active && !muted, muted });
      return () => listeners.delete(fn);
    },
  };
})();
