// ============================================================================
// Procedural Web Audio: windswept meadow grass, low drone, Hirajoshi chimes
// ============================================================================
const { exp, pow, random: rnd } = Math;
const rr = (a, b) => a + (b - a) * rnd();

let AC, OUT, muted = false;
const VOL = 0.72;

function mkSound(ac) {
  const sr = ac.sampleRate;
  const N = (C, o, ...to) => {
    const n = new C(ac, o);
    for (const d of to) n.connect(d);
    if (n.start) n.start();
    return n;
  };
  const G = (gain, ...to) => N(GainNode, { gain }, ...to);
  const BQ = (type, frequency, Q, ...to) => N(BiquadFilterNode, { type, frequency, Q }, ...to);
  const lfo = (frequency, depth, to) => N(OscillatorNode, { frequency }, G(depth, to));
  const noise = (secs, f) => {
    const n = (sr * secs) | 0;
    const b = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: sr });
    f(b.getChannelData(0), n); f(b.getChannelData(1), n);
    return b;
  };

  const nb = noise(12, (d, n) => {
    for (let i = 0, b = 0; i < n + 4096; i++) {
      b = (b + 0.024 * (rnd() * 2 - 1)) / 1.024;
      if (i < n) d[i] = b * 3.5;
      else { const k = (i - n) / 4096; d[i - n] = d[i - n] * k + b * 3.5 * (1 - k); }
    }
  });
  const ir = noise(5.5, (d, n) => {
    for (let i = 0, b = 0; i < n; i++) {
      const t = i / sr;
      b += (rnd() * 2 - 1 - b) * (0.035 + 0.38 * exp(-t * 1.4));
      d[i] = b * (1 - exp(-t * 22)) * exp(-t * 1.25) * (1 - i / n);
    }
  });

  const lim = N(DynamicsCompressorNode, { threshold: -6, knee: 6, ratio: 18, attack: 0.004, release: 0.35 }, ac.destination);
  const out = OUT = G(0, lim);
  const wet = N(ConvolverNode, { buffer: ir }, out);

  const sub = G(0.24, out);
  N(AudioBufferSourceNode, { buffer: nb, loop: true, playbackRate: 0.72 }, BQ('lowpass', 110, 0.7, sub));
  lfo(0.055, 0.08, sub.gain);

  const windG = G(0.22, out, G(0.45, wet));
  const windF = BQ('bandpass', 440, 0.65, windG);
  N(AudioBufferSourceNode, { buffer: nb, loop: true, playbackRate: 1.0 }, windF);
  lfo(0.11, 160, windF.frequency);
  lfo(0.14, 0.08, windG.gain);

  // Sparse low D-A-Bb drone
  const pad = G(0.6, out, G(1.4, wet));
  [73.42, 110.0, 146.83, 233.08].forEach((f, i) => {
    const g = G(0.016 - i * 0.002, pad);
    lfo(0.04 + i * 0.012, 0.004, g.gain);
    N(OscillatorNode, { type: i < 2 ? 'triangle' : 'sine', frequency: f }, g);
    N(OscillatorNode, { type: 'sine', frequency: f + rr(0.03, 0.11) }, g);
  });

  // Hirajoshi pentatonic chimes (D, E, F, A, Bb)
  const pool = Array.from({ length: 3 }, () => {
    const p = N(StereoPannerNode, {}, out, G(1.6, wet));
    const g = G(0, p);
    return { p, g, o: N(OscillatorNode, { type: 'sine' }, g) };
  });
  const HIRAJOSHI = [0, 2, 3, 7, 8, 12, 14, 15, 19];
  let tNext = ac.currentTime + 2.0;
  out.gain.setTargetAtTime(VOL, ac.currentTime, 1.2);

  return (speed01) => {
    const now = ac.currentTime, t = now + 0.05;
    windG.gain.setTargetAtTime(0.18 + 0.18 * speed01, t, 0.35);
    if (t > tNext) {
      const v = pool.shift(); pool.push(v);
      const f = 293.66 * pow(2, HIRAJOSHI[(rnd() * HIRAJOSHI.length) | 0] / 12);
      v.p.pan.setValueAtTime(rr(-0.7, 0.7), t);
      v.o.frequency.setValueAtTime(f, t);
      v.g.gain.setValueAtTime(0, t);
      v.g.gain.linearRampToValueAtTime(rr(0.018, 0.036), t + 0.04);
      v.g.gain.setTargetAtTime(0, t + 0.06, 1.1);
      tNext = t + rr(3.0, 8.5);
    }
  };
}

let tickAudio = null;
const audioListeners = [];
const notifyAudio = () => {
  const state = { ready: Boolean(AC), active: Boolean(AC && !muted) };
  for (const fn of audioListeners) fn(state);
};
function onAudioState(fn) {
  audioListeners.push(fn);
  fn({ ready: Boolean(AC), active: Boolean(AC && !muted) });
}
function sound() {
  if (!AC) {
    AC = new AudioContext({ latencyHint: 'playback' });
    tickAudio = mkSound(AC);
    if (muted && OUT) OUT.gain.setValueAtTime(0, AC.currentTime);
  }
  if (AC.state === 'suspended' && !document.hidden) AC.resume();
  notifyAudio();
}
function mute() {
  if (!AC) {
    muted = false;
    sound();
    return;
  }
  muted = !muted;
  if (AC.state === 'suspended' && !muted) AC.resume();
  if (OUT) OUT.gain.setTargetAtTime(muted ? 0 : VOL, AC.currentTime, 0.08);
  notifyAudio();
}
function updateAudio(speed01) {
  if (tickAudio) tickAudio(speed01);
}
document.addEventListener('visibilitychange', () => {
  if (AC) document.hidden ? AC.suspend() : AC.resume();
});

export { sound, mute, updateAudio, onAudioState };
