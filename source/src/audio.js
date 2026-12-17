// ============================================================================
// Procedural Web Audio: Meadow Wind, Birdsong, Flute, Bleats, Stretch & Pops
// ============================================================================
const AudioEngine = (() => {
  let ac = null, master = null, wet = null, noiseBuf = null;
  let windGain = null, windFilter = null;
  let stretchGain = null, stretchOsc = null, stretchNoiseGain = null;
  let inflateGain = null, inflateOsc = null;
  let fluteTimer = 2.0, birdTimer = 4.5, bleatTimer = 8.5, chordIdx = 0;
  let muted = false, active = false, ready = false;
  const VOL = 0.72;
  const listeners = new Set();

  // Warm pastoral chords (Fmaj7 - Dm9 - Bbmaj7 - C6 in gentle register)
  const CHORDS = [
    { root: 174.61, pad: [220.0, 261.63, 329.63], melody: [523.25, 587.33, 659.25, 783.99, 880.0] },
    { root: 146.83, pad: [220.0, 261.63, 329.63], melody: [440.0, 523.25, 587.33, 659.25, 783.99] },
    { root: 116.54, pad: [174.61, 220.0, 293.66], melody: [440.0, 466.16, 587.33, 698.46, 783.99] },
    { root: 130.81, pad: [196.0, 220.0, 329.63], melody: [392.0, 440.0, 523.25, 659.25, 783.99] },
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
    comp.threshold.value = -9;
    comp.knee.value = 10;
    comp.ratio.value = 8;
    comp.attack.value = 0.005;
    comp.release.value = 0.35;
    comp.connect(ac.destination);

    master = ac.createGain();
    master.gain.value = 0;
    master.connect(comp);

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

    const ir = makeNoiseBuffer(ac, 3.4, (d, n, sr) => {
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        lp += (Math.random() * 2 - 1 - lp) * (0.07 + 0.25 * exp(-t * 1.6));
        d[i] = lp * (1 - exp(-t * 18)) * exp(-t * 1.55) * (1 - i / n);
      }
    });
    const conv = ac.createConvolver();
    conv.buffer = ir;
    wet = ac.createGain();
    wet.gain.value = 0.42;
    conv.connect(wet);
    wet.connect(master);

    // Gentle wind
    const windSrc = ac.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;
    windFilter = ac.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 370;
    windFilter.Q.value = 0.65;
    windGain = ac.createGain();
    windGain.gain.value = 0.13;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windGain.connect(conv);
    windSrc.start();

    const windLfo = ac.createOscillator();
    windLfo.frequency.value = 0.085;
    const windLfoG = ac.createGain();
    windLfoG.gain.value = 140;
    windLfo.connect(windLfoG);
    windLfoG.connect(windFilter.frequency);
    windLfo.start();

    // Stretch loop: gentle airy wool rustle + harmonic tension
    stretchOsc = ac.createOscillator();
    stretchOsc.type = 'sine';
    stretchOsc.frequency.value = 300;
    stretchGain = ac.createGain();
    stretchGain.gain.value = 0;
    stretchOsc.connect(stretchGain);
    stretchGain.connect(master);
    stretchGain.connect(conv);
    stretchOsc.start();

    const stretchNoise = ac.createBufferSource();
    stretchNoise.buffer = noiseBuf;
    stretchNoise.loop = true;
    const snf = ac.createBiquadFilter();
    snf.type = 'bandpass';
    snf.frequency.value = 1100;
    snf.Q.value = 1.6;
    stretchNoiseGain = ac.createGain();
    stretchNoiseGain.gain.value = 0;
    stretchNoise.connect(snf);
    snf.connect(stretchNoiseGain);
    stretchNoiseGain.connect(master);
    stretchNoise.start();

    // Inflate loop
    inflateOsc = ac.createOscillator();
    inflateOsc.type = 'triangle';
    inflateOsc.frequency.value = 150;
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
    if (!ac) { muted = false; unlock(); return; }
    muted = !muted;
    if (ac.state === 'suspended' && !muted) ac.resume();
    if (master) master.gain.setTargetAtTime(muted ? 0 : VOL, ac.currentTime, 0.08);
    notify();
  }

  function playWarmPad(chord) {
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    const freqs = [chord.root, ...chord.pad];
    for (let i = 0; i < freqs.length; i++) {
      const o = ac.createOscillator();
      o.type = i === 0 ? 'triangle' : 'sine';
      o.frequency.value = freqs[i];
      const g = ac.createGain();
      const peak = i === 0 ? 0.022 : 0.015;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 1.8);
      g.gain.setValueAtTime(peak * 0.85, t + 5.2);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 8.5);
      o.connect(g);
      g.connect(master);
      g.connect(wet);
      o.start(t);
      o.stop(t + 8.6);
    }
  }

  function playAiryFluteNote(freq, startT, dur, pan = 0) {
    if (!ac || muted) return;
    const panner = ac.createStereoPanner();
    panner.pan.value = pan;
    panner.connect(master);
    panner.connect(wet);

    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.985, startT);
    osc.frequency.exponentialRampToValueAtTime(freq, startT + 0.09);

    const tri = ac.createOscillator();
    tri.type = 'triangle';
    tri.frequency.value = freq;
    const triG = ac.createGain();
    triG.gain.value = 0.2;

    const vib = ac.createOscillator();
    vib.frequency.value = 4.8;
    const vibG = ac.createGain();
    vibG.gain.value = freq * 0.007;
    vib.connect(vibG);
    vibG.connect(osc.frequency);
    vibG.connect(tri.frequency);

    const breath = ac.createBufferSource();
    breath.buffer = noiseBuf;
    const bf = ac.createBiquadFilter();
    bf.type = 'bandpass';
    bf.frequency.value = freq * 2.0;
    bf.Q.value = 3.5;
    const bg = ac.createGain();
    bg.gain.setValueAtTime(0.0001, startT);
    bg.gain.linearRampToValueAtTime(0.035, startT + 0.06);
    bg.gain.exponentialRampToValueAtTime(0.002, startT + dur * 0.6);

    const env = ac.createGain();
    env.gain.setValueAtTime(0.0001, startT);
    env.gain.linearRampToValueAtTime(0.052, startT + 0.16);
    env.gain.setValueAtTime(0.042, startT + dur * 0.55);
    env.gain.exponentialRampToValueAtTime(0.0001, startT + dur);

    osc.connect(env);
    tri.connect(triG); triG.connect(env);
    breath.connect(bf); bf.connect(bg); bg.connect(env);
    env.connect(panner);
    osc.start(startT); osc.stop(startT + dur + 0.05);
    tri.start(startT); tri.stop(startT + dur + 0.05);
    vib.start(startT); vib.stop(startT + dur + 0.05);
    breath.start(startT); breath.stop(startT + dur + 0.05);
  }

  function playDistantBird() {
    if (!ac || muted || ac.state !== 'running') return;
    const t0 = ac.currentTime + 0.05;
    const pan = ac.createStereoPanner();
    pan.pan.value = (Math.random() - 0.5) * 1.1;
    pan.connect(master);
    pan.connect(wet);
    const chirps = 2 + ((Math.random() * 3) | 0);
    let t = t0;
    const base = 1950 + Math.random() * 850;
    for (let i = 0; i < chirps; i++) {
      const o = ac.createOscillator();
      o.type = 'sine';
      const dur = 0.075 + Math.random() * 0.06;
      const f1 = base * (0.9 + Math.random() * 0.25);
      const f2 = f1 * (1.18 + Math.random() * 0.28);
      o.frequency.setValueAtTime(f1, t);
      o.frequency.exponentialRampToValueAtTime(f2, t + dur * 0.6);
      o.frequency.exponentialRampToValueAtTime(f1 * 0.95, t + dur);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.022, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(pan);
      o.start(t); o.stop(t + dur + 0.02);
      t += dur + 0.05 + Math.random() * 0.07;
    }
  }

  function playBleat(pitch = 1.0, vol = 0.11, panVal = 0) {
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    const dur = 0.34 + Math.random() * 0.18;
    const f0 = (265 + Math.random() * 55) * pitch;

    const pan = ac.createStereoPanner();
    pan.pan.value = clamp(panVal, -0.8, 0.8);
    pan.connect(master);
    pan.connect(wet);

    const osc = ac.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f0 * 1.06, t);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.93, t + dur);

    const vib = ac.createOscillator();
    vib.frequency.value = 13.5 + Math.random() * 2.5;
    const vibG = ac.createGain();
    vibG.gain.value = f0 * 0.045;
    vib.connect(vibG); vibG.connect(osc.frequency);

    const f1 = ac.createBiquadFilter();
    f1.type = 'bandpass'; f1.frequency.setValueAtTime(670 * pitch, t);
    f1.frequency.linearRampToValueAtTime(550 * pitch, t + dur); f1.Q.value = 3.2;

    const f2 = ac.createBiquadFilter();
    f2.type = 'bandpass'; f2.frequency.value = 1460 * pitch; f2.Q.value = 4.0;

    const env = ac.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.035);
    env.gain.setValueAtTime(vol * 0.85, t + dur * 0.55);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(f1); osc.connect(f2);
    f1.connect(env); f2.connect(env); env.connect(pan);
    osc.start(t); osc.stop(t + dur + 0.04);
    vib.start(t); vib.stop(t + dur + 0.04);
  }

  function playCloudGrab() {
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    const src = ac.createBufferSource(); src.buffer = noiseBuf;
    const f = ac.createBiquadFilter(); f.type = 'bandpass';
    f.frequency.setValueAtTime(460, t); f.frequency.exponentialRampToValueAtTime(920, t + 0.18);
    f.Q.value = 1.6;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.065, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t); src.stop(t + 0.24);
  }

  function setStretch(amount) {
    if (!ac || !stretchGain) return;
    const t = ac.currentTime;
    const a = clamp(amount, 0, 1);
    stretchGain.gain.setTargetAtTime(muted ? 0 : a * 0.038, t, 0.04);
    stretchOsc.frequency.setTargetAtTime(280 + a * 260, t, 0.05);
    stretchNoiseGain.gain.setTargetAtTime(muted ? 0 : a * 0.028, t, 0.05);
  }

  function playCloudTear() {
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(420, t);
    o.frequency.exponentialRampToValueAtTime(660, t + 0.12);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.06, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0004, t + 0.24);
    o.connect(g); g.connect(master); g.connect(wet);
    o.start(t); o.stop(t + 0.26);
  }

  function playCondenseDrop() {
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(587.33, t);
    o.frequency.exponentialRampToValueAtTime(293.66, t + 0.36);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.055, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.38);
    o.connect(g); g.connect(master); g.connect(wet);
    o.start(t); o.stop(t + 0.4);
  }

  function playGrassLand() {
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(132, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.14);
    const og = ac.createGain();
    og.gain.setValueAtTime(0.001, t); og.gain.linearRampToValueAtTime(0.11, t + 0.015);
    og.gain.exponentialRampToValueAtTime(0.0005, t + 0.18);
    o.connect(og); og.connect(master);
    o.start(t); o.stop(t + 0.2);

    const src = ac.createBufferSource(); src.buffer = noiseBuf;
    const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1750;
    const ng = ac.createGain();
    ng.gain.setValueAtTime(0.001, t); ng.gain.linearRampToValueAtTime(0.06, t + 0.02);
    ng.gain.exponentialRampToValueAtTime(0.0005, t + 0.22);
    src.connect(f); f.connect(ng); ng.connect(master);
    src.start(t); src.stop(t + 0.24);
  }

  function playPetRub() {
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    const src = ac.createBufferSource(); src.buffer = noiseBuf;
    const f = ac.createBiquadFilter(); f.type = 'bandpass';
    f.frequency.setValueAtTime(920 + Math.random() * 420, t); f.Q.value = 1.4;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.042, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.15);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t); src.stop(t + 0.17);
  }

  function playPetHeart() {
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    const ch = CHORDS[chordIdx % CHORDS.length];
    const note = ch.melody[(Math.random() * ch.melody.length) | 0];
    const o = ac.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(note * 1.5, t);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0005, t); g.gain.linearRampToValueAtTime(0.045, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0002, t + 0.48);
    o.connect(g); g.connect(master); g.connect(wet);
    o.start(t); o.stop(t + 0.5);
  }

  function playSheepPress() {
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(290, t + 0.1);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.04, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.15);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.16);
  }

  function setInflate(amount) {
    if (!ac || !inflateGain) return;
    const t = ac.currentTime;
    const a = clamp(amount, 0, 1);
    inflateGain.gain.setTargetAtTime(muted ? 0 : a * 0.048, t, 0.04);
    inflateOsc.frequency.setTargetAtTime(145 + a * 270, t, 0.04);
  }

  function playSheepCancel() {
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(300, t); o.frequency.exponentialRampToValueAtTime(160, t + 0.18);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.04, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.2);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.22);
  }

  function playPop() {
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(350, t); o.frequency.exponentialRampToValueAtTime(82, t + 0.095);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(g); g.connect(master); g.connect(wet);
    o.start(t); o.stop(t + 0.14);

    const src = ac.createBufferSource(); src.buffer = noiseBuf;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1150;
    const ng = ac.createGain();
    ng.gain.setValueAtTime(0.085, t); ng.gain.exponentialRampToValueAtTime(0.0005, t + 0.2);
    src.connect(f); f.connect(ng); ng.connect(master);
    src.start(t); src.stop(t + 0.22);
  }

  function update(dt, gust = 0) {
    if (!ac || ac.state !== 'running') return;
    if (windGain) windGain.gain.setTargetAtTime(0.12 + gust * 0.12, ac.currentTime, 0.28);

    fluteTimer -= dt;
    if (fluteTimer <= 0) {
      const ch = CHORDS[chordIdx % CHORDS.length];
      chordIdx++;
      playWarmPad(ch);
      const count = 3 + ((Math.random() * 3) | 0);
      let t = ac.currentTime + 0.4;
      const pan = (Math.random() - 0.5) * 0.5;
      for (let i = 0; i < count; i++) {
        const f = ch.melody[(Math.random() * ch.melody.length) | 0];
        const dur = i === count - 1 ? 1.7 : 0.48 + Math.random() * 0.3;
        playAiryFluteNote(f, t, dur, pan);
        t += dur * 0.85;
      }
      fluteTimer = 8.5 + Math.random() * 5.5;
    }

    birdTimer -= dt;
    if (birdTimer <= 0) {
      playDistantBird();
      birdTimer = 7 + Math.random() * 11;
    }

    bleatTimer -= dt;
    if (bleatTimer <= 0) {
      playBleat(0.92 + Math.random() * 0.18, 0.036, (Math.random() - 0.5) * 0.7);
      bleatTimer = 10 + Math.random() * 12;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!ac) return;
    if (document.hidden) ac.suspend().catch(() => {});
    else if (!muted) ac.resume().catch(() => {});
  });

  return {
    unlock, toggleMute, update,
    playCloudGrab, setStretch, playCloudTear, playCondenseDrop, playGrassLand,
    playBleat, playPetRub, playPetHeart, playSheepPress, setInflate, playSheepCancel, playPop,
    onStateChange(fn) {
      listeners.add(fn);
      fn({ ready, active: active && !muted, muted });
      return () => listeners.delete(fn);
    },
  };
})();
