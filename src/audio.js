// ============================================================================
// procedural audio: cosmic sub-bass, prairie wind, and soft organ/pad fifths
// ============================================================================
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
    f(b.getChannelData(0), n);
    f(b.getChannelData(1), n);
    return b;
  };

  // Seamless brown/pink wind bed loop
  const nb = noise(12, (d, n) => {
    for (let i = 0, b = 0; i < n + 4096; i++) {
      b = (b + 0.024 * (rnd() * 2 - 1)) / 1.024;
      if (i < n) d[i] = b * 3.4;
      else {
        const k = (i - n) / 4096;
        d[i - n] = d[i - n] * k + b * 3.4 * (1 - k);
      }
    }
  });

  // Vast cosmic hall reverb impulse (6 s)
  const ir = noise(6, (d, n) => {
    for (let i = 0, b = 0; i < n; i++) {
      const t = i / sr;
      b += (rnd() * 2 - 1 - b) * (0.03 + 0.35 * exp(-t * 1.4));
      d[i] = b * (1 - exp(-t * 20)) * exp(-t * 1.15) * (1 - i / n);
    }
  });

  const lim = N(DynamicsCompressorNode, { threshold: -6, knee: 6, ratio: 18, attack: 0.004, release: 0.35 }, ac.destination);
  const out = OUT = G(0, lim);
  const wet = N(ConvolverNode, { buffer: ir }, out);

  // Deep gravitational horizon sub-rumble
  const sub = G(0.28, out);
  N(AudioBufferSourceNode, { buffer: nb, loop: true, playbackRate: 0.72 }, BQ('lowpass', 110, 0.8, sub));
  lfo(0.05, 0.09, sub.gain);

  // Prairie grass wind sweep
  const windG = G(0.18, out, G(0.45, wet));
  const windF = BQ('bandpass', 360, 0.65, windG);
  N(AudioBufferSourceNode, { buffer: nb, loop: true, playbackRate: 1.0 }, windF);
  lfo(0.08, 120, windF.frequency);
  lfo(0.11, 0.07, windG.gain);

  // Warm Interstellar-inspired organ/pad fifths in A minor / C (A1, E2, A2, E3, B3, C#4 subtle)
  const pad = G(0.75, out, G(1.6, wet));
  const freqs = [55.0, 82.41, 110.0, 164.81, 220.0, 246.94];
  freqs.forEach((f, i) => {
    const g = G(0.019 - i * 0.0022, pad);
    const l = lfo(0.04 + i * 0.011, 0.005, g.gain);
    void l;
    N(OscillatorNode, { type: i < 2 ? 'triangle' : 'sine', frequency: f }, g);
    N(OscillatorNode, { type: 'sine', frequency: f + rr(0.04, 0.14) }, g);
  });

  // Occasional soft high harmonic bell shimmer
  const pool = Array.from({ length: 3 }, () => {
    const p = N(StereoPannerNode, {}, out, G(1.5, wet));
    const g = G(0, p);
    return { p, g, o: N(OscillatorNode, { type: 'sine' }, g) };
  });
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16]; // A major pentatonic shimmer
  let tNext = ac.currentTime + 2.5;
  out.gain.setTargetAtTime(VOL, ac.currentTime, 1.4);

  return (speed01, windMul) => {
    const now = ac.currentTime, t = now + 0.05;
    windG.gain.setTargetAtTime((0.12 + 0.16 * speed01) * clamp(windMul, 0.2, 2.0), t, 0.4);
    if (t > tNext) {
      const v = pool.shift(); pool.push(v);
      const f = 440 * pow(2, SCALE[(rnd() * SCALE.length) | 0] / 12);
      v.p.pan.setValueAtTime(rr(-0.7, 0.7), t);
      v.o.frequency.setValueAtTime(f, t);
      v.g.gain.setValueAtTime(0, t);
      v.g.gain.linearRampToValueAtTime(rr(0.015, 0.03), t + 0.35);
      v.g.gain.setTargetAtTime(0, t + 0.4, 1.2);
      tNext = t + rr(3.5, 9.5);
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
