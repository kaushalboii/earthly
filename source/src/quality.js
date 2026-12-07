// ============================================================================
// quality presets and persistence (always crisp native DPR, zero blurry scaling)
// ============================================================================
const mob = matchMedia('(pointer:coarse)').matches;
const mem = navigator.deviceMemory || 8;
const keep = (k, v) => { try { v === '' ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const load = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };

try { localStorage.removeItem('earthly_ronin'); } catch {}
let LV = load('earthly_lv');
if (LV !== 0 && LV !== 1 && LV !== 2) LV = mob ? (mem >= 8 ? 1 : 2) : (mem <= 4 ? 2 : 0);

// LV 0 = High, 1 = Medium, 2 = Low
const AA = LV > 1 ? 1 : 4; // 4x MSAA for razor-sharp grass blades, twigs, and hat edges
const GRASS_MUL = [1.0, 0.55, 0.28][LV];
