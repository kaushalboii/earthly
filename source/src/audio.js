// ============================================================================
// Procedural Space Audio: Orbital Resonance, Ambient Pads, Tether & Re-entry
// ============================================================================
const AudioEngine = (() => {
  let ac = null, master = null, wet = null, noiseBuf = null;
  let tetherGain = null, tetherOsc = null;
  let sailGain = null, sailOsc = null;
  let reentryGain = null, reentryFilt = null;
  let padTimer = 1.5, chimeTimer = 4.0, chordIdx = 0;
  let muted = false, active = false, ready = false;
  const VOL = 0.72;
  const listeners = new Set();

  const CHORDS = [
    { root: 110.0, pad: [164.81, 220.0, 261.63, 329.63], chimes: [523.25, 659.25, 783.99, 987.77, 1046.5] },
    { root: 146.83, pad: [220.0, 261.63, 329.63, 440.0], chimes: [440.0, 523.25, 659.25, 783.99, 880.0] },
    { root: 130.81, pad: [196.0, 246.94, 329.63, 392.0], chimes: [493.88, 587.33, 659.25, 783.99, 987.77] },
    { root: 116.54, pad: [174.61, 220.0, 293.66, 349.23], chimes: [440.0, 587.33, 698.46, 880.0, 1046.5] },
  ];

  function notify() {
    for (const fn of listeners) fn({ ready, active: active && !muted, muted });
  }

  function makeNoise(ctx, secs, shape) {
    const sr = ctx.sampleRate, n = (sr * secs) | 0;
    const b = ctx.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) shape(b.getChannelData(ch), n, sr);
    return b;
  }

  function initGraph() {
    if (ac) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    ac = new Ctx({ latencyHint: 'playback' });

    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -9; comp.knee.value = 10; comp.ratio.value = 8;
    comp.attack.value = 0.005; comp.release.value = 0.35;
    comp.connect(ac.destination);

    master = ac.createGain();
    master.gain.value = 0;
    master.connect(comp);

    noiseBuf = makeNoise(ac, 10, (d, n) => {
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < n + 2048; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        const v = (b0 + b1 + b2 + w * 0.02) * 1.4;
        if (i < n) d[i] = v;
        else { const k = (i - n) / 2048; d[i - n] = d[i - n] * k + v * (1 - k); }
      }
    });

    // Deep orbital space reverb
    const ir = makeNoise(ac, 4.2, (d, n, sr) => {
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        lp += (Math.random() * 2 - 1 - lp) * (0.05 + 0.22 * exp(-t * 1.2));
        d[i] = lp * (1 - exp(-t * 16)) * exp(-t * 1.25) * (1 - i / n);
      }
    });
    const conv = ac.createConvolver();
    conv.buffer = ir;
    wet = ac.createGain();
    wet.gain.value = 0.52;
    conv.connect(wet);
    wet.connect(master);

    // Subtle spacecraft hull resonance & solar wind bed
    const hull = ac.createOscillator();
    hull.type = 'sine'; hull.frequency.value = 55.0;
    const hullG = ac.createGain(); hullG.gain.value = 0.038;
    hull.connect(hullG); hullG.connect(master);
    hull.start();

    const windSrc = ac.createBufferSource();
    windSrc.buffer = noiseBuf; windSrc.loop = true;
    const wf = ac.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 210;
    const wg = ac.createGain(); wg.gain.value = 0.11;
    windSrc.connect(wf); wf.connect(wg); wg.connect(master); wg.connect(conv);
    windSrc.start();

    // Magnetic tether continuous harmonic resonance
    tetherOsc = ac.createOscillator();
    tetherOsc.type = 'sine'; tetherOsc.frequency.value = 220;
    tetherGain = ac.createGain(); tetherGain.gain.value = 0;
    tetherOsc.connect(tetherGain); tetherGain.connect(master); tetherGain.connect(conv);
    tetherOsc.start();

    // Drag sail deploy shimmer
    sailOsc = ac.createOscillator();
    sailOsc.type = 'triangle'; sailOsc.frequency.value = 180;
    sailGain = ac.createGain(); sailGain.gain.value = 0;
    sailOsc.connect(sailGain); sailGain.connect(master); sailGain.connect(conv);
    sailOsc.start();

    // Atmospheric re-entry plasma roar
    const reSrc = ac.createBufferSource();
    reSrc.buffer = noiseBuf; reSrc.loop = true;
    reentryFilt = ac.createBiquadFilter();
    reentryFilt.type = 'bandpass'; reentryFilt.frequency.value = 600; reentryFilt.Q.value = 0.9;
    reentryGain = ac.createGain(); reentryGain.gain.value = 0;
    reSrc.connect(reentryFilt); reentryFilt.connect(reentryGain);
    reentryGain.connect(master); reentryGain.connect(conv);
    reSrc.start();

    ready = true;
  }

  function unlock() {
    if (!ac) initGraph();
    if (!ac) return;
    if (ac.state === 'suspended') {
      ac.resume().then(() => {
        active = ac.state === 'running';
        if (master) master.gain.setTargetAtTime(muted ? 0 : VOL, ac.currentTime, 0.3);
        notify();
      }).catch(() => {});
    } else {
      active = ac.state === 'running';
      if (master) master.gain.setTargetAtTime(muted ? 0 : VOL, ac.currentTime, 0.3);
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

  function playPad(chord) {
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    const freqs = [chord.root, ...chord.pad];
    for (let i = 0; i < freqs.length; i++) {
      const o = ac.createOscillator();
      o.type = i === 0 ? 'triangle' : 'sine';
      o.frequency.value = freqs[i];
      const g = ac.createGain();
      const peak = i === 0 ? 0.022 : 0.013;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 2.4);
      g.gain.setValueAtTime(peak * 0.85, t + 6.0);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 9.5);
      o.connect(g); g.connect(master); g.connect(wet);
      o.start(t); o.stop(t + 9.6);
    }
  }

  function playChime(freq, vol = 0.036, panVal = 0, startAt = null) {
    if (!ac || muted || ac.state !== 'running') return;
    const t = startAt ?? ac.currentTime;
    const pan = ac.createStereoPanner();
    pan.pan.value = clamp(panVal, -0.8, 0.8);
    pan.connect(master); pan.connect(wet);
    const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = freq;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0005, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0002, t + 1.45);
    o.connect(g); g.connect(pan);
    o.start(t); o.stop(t + 1.5);
  }

  function playGrab() {
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(520, t + 0.11);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.055, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.18);
    o.connect(g); g.connect(master); g.connect(wet);
    o.start(t); o.stop(t + 0.2);
  }

  function setTether(amount) {
    if (!ac || !tetherGain) return;
    const t = ac.currentTime;
    const a = clamp(amount, 0, 1);
    tetherGain.gain.setTargetAtTime(muted ? 0 : a * 0.036, t, 0.04);
    tetherOsc.frequency.setTargetAtTime(210 + a * 260, t, 0.05);
  }

  function playRelease(committed) {
    setTether(0);
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(committed ? 440 : 310, t);
    o.frequency.exponentialRampToValueAtTime(committed ? 220 : 180, t + 0.25);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.05, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0004, t + 0.28);
    o.connect(g); g.connect(master); g.connect(wet);
    o.start(t); o.stop(t + 0.3);
  }

  function setRepair(amount) {
    if (!ac || !sailGain) return;
    const t = ac.currentTime;
    const a = clamp(amount, 0, 1);
    sailGain.gain.setTargetAtTime(muted ? 0 : a * 0.042, t, 0.04);
    sailOsc.frequency.setTargetAtTime(196 + a * 340, t, 0.04);
  }

  function playBootSuccess(panVal = 0) {
    setRepair(0);
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    const notes = [329.63, 493.88, 659.25, 739.99];
    notes.forEach((f, i) => {
      const start = t + i * 0.075;
      const pan = ac.createStereoPanner();
      pan.pan.value = clamp(panVal, -0.8, 0.8);
      pan.connect(master); pan.connect(wet);
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0005, start);
      g.gain.linearRampToValueAtTime(0.045, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0002, start + 1.35);
      o.connect(g); g.connect(pan);
      o.start(start); o.stop(start + 1.4);
    });
  }

  function playAlivePing(panVal = 0) {
    if (!ac || muted || ac.state !== 'running') return;
    const t = ac.currentTime;
    [587.33, 880.0].forEach((f, i) => {
      playChime(f, 0.032, panVal, t + i * 0.09);
    });
  }

  function setReentry(heat) {
    if (!ac || !reentryGain) return;
    const t = ac.currentTime;
    const h = clamp(heat, 0, 1);
    reentryGain.gain.setTargetAtTime(muted ? 0 : h * 0.095, t, 0.05);
    reentryFilt.frequency.setTargetAtTime(380 + h * 1500, t, 0.06);
  }

  function playBurnup(panVal = 0) {
    if (!ac || muted || ac.state !== 'running') return;
    const ch = CHORDS[chordIdx % CHORDS.length];
    const f = ch.chimes[(Math.random() * ch.chimes.length) | 0];
    playChime(f, 0.055, panVal);
    playChime(f * 0.5, 0.04, panVal);
  }

  function playSweepSparkle(panVal = 0) {
    if (!ac || muted || ac.state !== 'running') return;
    const ch = CHORDS[chordIdx % CHORDS.length];
    const f = ch.chimes[(Math.random() * ch.chimes.length) | 0];
    playChime(f * (1 + (Math.random() < 0.3 ? 0.5 : 0)), 0.028, panVal);
  }

  function update(dt) {
    if (!ac || ac.state !== 'running') return;
    padTimer -= dt;
    if (padTimer <= 0) {
      const ch = CHORDS[chordIdx % CHORDS.length];
      chordIdx++;
      playPad(ch);
      padTimer = 9.0;
    }
    chimeTimer -= dt;
    if (chimeTimer <= 0) {
      const ch = CHORDS[chordIdx % CHORDS.length];
      const f = ch.chimes[(Math.random() * ch.chimes.length) | 0];
      playChime(f, 0.024, (Math.random() - 0.5) * 0.8);
      chimeTimer = 4.5 + Math.random() * 5.5;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!ac) return;
    if (document.hidden) ac.suspend().catch(() => {});
    else if (!muted) ac.resume().catch(() => {});
  });

  return {
    unlock, toggleMute, update,
    playGrab, setTether, playRelease, setRepair, playBootSuccess, playAlivePing, setReentry, playBurnup, playSweepSparkle,
    onStateChange(fn) {
      listeners.add(fn);
      fn({ ready, active: active && !muted, muted });
      return () => listeners.delete(fn);
    },
  };
})();
