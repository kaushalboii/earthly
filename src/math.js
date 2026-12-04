// ============================================================================
// math, PRNG, noise, and Planck blackbody star colors
// ============================================================================
const { sin, cos, sqrt, min, max, abs, floor, ceil, PI, pow, atan2, hypot, exp, log, round } = Math;
const TAU = PI * 2;

let _seed = 20261204;
const rseed = (s) => { _seed = (20261204 + Math.imul(s, 7919)) | 0; };
const rnd = () => {
  _seed = (_seed + 0x6D2B79F5) | 0;
  let t = Math.imul(_seed ^ (_seed >>> 15), 1 | _seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const rr = (a, b) => a + (b - a) * rnd();
const gauss = () => sqrt(-2 * log(max(rnd(), 1e-7))) * cos(TAU * rnd());
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Approximate sRGB color from stellar surface temperature (2,600 K - 28,000 K)
function starColor(tempK) {
  const t = tempK / 100;
  let r, g, b;
  if (t <= 66) {
    r = 1.0;
    g = clamp((99.4708 * log(max(t, 1)) - 161.1195) / 255, 0, 1);
    b = t <= 19 ? 0 : clamp((138.5177 * log(max(t - 10, 1)) - 305.0448) / 255, 0, 1);
  } else {
    r = clamp((329.6987 * pow(t - 60, -0.1332)) / 255, 0, 1);
    g = clamp((288.1222 * pow(t - 60, -0.0755)) / 255, 0, 1);
    b = 1.0;
  }
  return [r, g, b];
}
