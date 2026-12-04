// ============================================================================
// procedural audio: deep space sub-bass, warp shimmer, and harmonic fifths
// ============================================================================
let AC, OUT, muted = false;
const VOL = 0.68;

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
      b = (b + 0.02 * (rnd() * 2 - 1)) / 1.02;
      if (i < n) d[i] = b * 3.2;
      else { const k = (i - n) / 4096; d[i - n] = d[i - n] * k + b * 3.2 * (1 - k); }
    }
  });
  const ir = noise(6, (d, n) => {
    for (let i = 0, b = 0; i < n; i++) {
      const t = i / sr;
      b += (rnd() * 2 - 1 - b) * (0.028 + 0.32 * exp(-t * 1.3));
      d[i] = b * (1 - exp(-t * 18)) * exp(-t * 1.1) * (1 - i / n);
    }
  });

  const lim = N(DynamicsCompressorNode, { threshold: -6, knee: 6, ratio: 18, attack: 0.004, release: 0.35 }, ac.destination);
  const out = OUT = G(0, lim);
  const wet = N(ConvolverNode, { buffer: ir }, out);

  // Sub-bass cosmic rumble
  const sub = G(0.24, out);
  N(AudioBufferSourceNode, { buffer: nb, loop: true, playbackRate: 0.65 }, BQ('lowpass', 95, 0.8, sub));
  lfo(0.045, 0.08, sub.gain);

  // Warp engine / solar wind hiss reactive to speed
  const warpG = G(0.05, out, G(0.5, wet));
  const warpF = BQ('bandpass', 240, 0.8, warpG);
  N(AudioBufferSourceNode, { buffer: nb, loop: true, playbackRate: 1.0 }, warpF);

  // Deep D-minor / suspended cosmic pad
  const pad = G(0.7, out, G(1.7, wet));
  [58.27, 87.31, 116.54, 174.61, 220.0, 261.63].forEach((f, i) => {
    const g = G(0.018 - i * 0.002, pad);
    lfo(0.035 + i * 0.01, 0.004, g.gain);
    N(OscillatorNode, { type: i < 2 ? 'triangle' : 'sine', frequency: f }, g);
    N(OscillatorNode, { type: 'sine', frequency: f + rr(0.04, 0.12) }, g);
  });

  const pool = Array.from({ length: 3 }, () => {
    const p = N(StereoPannerNode, {}, out, G(1.6, wet));
    const g = G(0, p);
    return { p, g, o: N(OscillatorNode, { type: 'sine' }, g) };
  });
  const SCALE = [0, 3, 5, 7, 10, 12, 14, 19];
  let tNext = ac.currentTime + 2.0;
  out.gain.setTargetAtTime(VOL, ac.currentTime, 1.4);

  return (speed01) => {
    const now = ac.currentTime, t = now + 0.05;
    warpG.gain.setTargetAtTime(0.04 + 0.24 * speed01, t, 0.35);
    warpF.frequency.setTargetAtTime(180 + 750 * speed01, t, 0.35);
    if (t > tNext) {
      const v = pool.shift(); pool.push(v);
      const f = 349.23 * pow(2, SCALE[(rnd() * SCALE.length) | 0] / 12);
      v.p.pan.setValueAtTime(rr(-0.75, 0.75), t);
      v.o.frequency.setValueAtTime(f, t);
      v.g.gain.setValueAtTime(0, t);
      v.g.gain.linearRampToValueAtTime(rr(0.012, 0.026), t + 0.4);
      v.g.gain.setTargetAtTime(0, t + 0.45, 1.3);
      tNext = t + rr(3.5, 9.0);
    }
  };
}

let tickAudio = null;
function sound() {
  if (!AC) {
    AC = new AudioContext({ latencyHint: 'playback' });
    tickAudio = mkSound(AC);
  }
  if (AC.state === 'suspended' && !document.hidden) AC.resume();
}
const mute = () => {
  muted = !muted;
  if (OUT) OUT.gain.setTargetAtTime(muted ? 0 : VOL, AC.currentTime, 0.08);
};
document.addEventListener('visibilitychange', () => {
  if (AC) document.hidden ? AC.suspend() : AC.resume();
});
