// ============================================================================
// Quality presets & persistence
// ============================================================================
const mob = matchMedia('(pointer:coarse)').matches;
const mem = navigator.deviceMemory || 8;
const keep = (k, v) => { try { v === '' ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const load = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };

let LV = load('earthly_lv');
if (LV !== 0 && LV !== 1 && LV !== 2) LV = mob ? (mem >= 8 ? 1 : 2) : (mem <= 4 ? 2 : 0);

// LV 0 = High, 1 = Medium, 2 = Low
const GRASS_MUL = [1.0, 0.58, 0.30][LV];
const MAX_DPR = [2.0, 1.5, 1.25][LV];

export { mob, LV, GRASS_MUL, MAX_DPR, keep, load };
