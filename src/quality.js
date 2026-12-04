// ============================================================================
// quality presets and persistence
// ============================================================================
const mob = matchMedia('(pointer:coarse)').matches;
const mem = navigator.deviceMemory || 8;
const keep = (k, v) => { try { v === '' ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const load = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };

let LV = load('earthly_gal');
let savedPix = 0;
if (Array.isArray(LV)) { savedPix = +LV[1] || 0; LV = LV[0]; }
if (LV !== 0 && LV !== 1 && LV !== 2) LV = mob ? (mem >= 8 ? 1 : 2) : (mem <= 4 ? 2 : 0);
if (load('earthlyGalLoad')) { keep('earthlyGalLoad', ''); if (LV < 2) { LV++; savedPix = 0; keep('earthly_gal', LV); } }

// LV 0 = High, 1 = Medium, 2 = Low
const STAR_MUL = [1.0, 0.55, 0.28][LV];
const VOL_STEPS = [44, 30, 20][LV];
const PIXMIN = [480 * 270, 384 * 216, 320 * 180][LV];
const PIXMAX = [3840 * 2160, 2560 * 1440, 1280 * 720][LV];
