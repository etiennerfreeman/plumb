// Smart plants: a library of species with mature sizes, plan symbols drawn at 1:1, and simple 3D forms.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PLANT_ROWS, COLOR_TOKENS, BLOOM_TOKENS, CATEGORIES } from './plantdata.js';
export { CATEGORIES };

const FT = 12;
// d = mature canopy diameter, h = mature height (inches)
export const PLANT_PRESETS = [
  { id: 'que-agr', code: 'QUE AGR', name: 'Coast live oak', bot: 'Quercus agrifolia', type: 'Tree', form: 'round', d: 30 * FT, h: 30 * FT, color: '#56703a', char: { habit: 'mound', tex: 'medium', evergreen: true, lobes: 9 } },
  { id: 'ace-rub', code: 'ACE RUB', name: 'Red maple', bot: 'Acer rubrum', type: 'Tree', form: 'round', d: 30 * FT, h: 40 * FT, color: '#7a8b3c', char: { habit: 'mound', tex: 'medium', lobes: 6 } },
  { id: 'ace-pal', code: 'ACE PAL', name: 'Japanese maple', bot: 'Acer palmatum', type: 'Tree', form: 'spreading', d: 15 * FT, h: 15 * FT, color: '#9a4a32', char: { habit: 'layered', tex: 'fine', open: true, stems: 3 } },
  { id: 'ole-eur', code: 'OLE EUR', name: 'Olive', bot: 'Olea europaea', type: 'Tree', form: 'round', d: 20 * FT, h: 20 * FT, color: '#8a9670', char: { habit: 'open', tex: 'fine', open: true, stems: 2, evergreen: true } },
  { id: 'lag-ind', code: 'LAG IND', name: 'Crape myrtle', bot: 'Lagerstroemia indica', type: 'Tree', form: 'spreading', d: 15 * FT, h: 20 * FT, color: '#6f8a45', char: { habit: 'vase', tex: 'medium', open: true, stems: 5 }, bloom: '#e06d9c' },
  { id: 'cup-sem', code: 'CUP SEM', name: 'Italian cypress', bot: 'Cupressus sempervirens', type: 'Tree', form: 'columnar', d: 4 * FT, h: 35 * FT, color: '#3f5a33', char: { habit: 'column', tex: 'fine', evergreen: true } },
  { id: 'ced-deo', code: 'CED DEO', name: 'Deodar cedar', bot: 'Cedrus deodara', type: 'Tree', form: 'conifer', d: 25 * FT, h: 50 * FT, color: '#4d6a4a', char: { habit: 'tiered', tex: 'needle', evergreen: true } },
  { id: 'was-rob', code: 'WAS ROB', name: 'Mexican fan palm', bot: 'Washingtonia robusta', type: 'Palm', form: 'palm', d: 10 * FT, h: 50 * FT, color: '#6b8a3a', char: { habit: 'fronds', tex: 'coarse', open: true } },
  { id: 'arc-den', code: 'ARC DEN', name: 'Manzanita', bot: 'Arctostaphylos densiflora', type: 'Shrub', form: 'shrub', d: 6 * FT, h: 6 * FT, color: '#5f7a3f', char: { habit: 'mound', tex: 'medium', evergreen: true, stems: 3 }, bloom: '#f2c9d2' },
  { id: 'hyd-mac', code: 'HYD MAC', name: 'Bigleaf hydrangea', bot: 'Hydrangea macrophylla', type: 'Shrub', form: 'shrub', d: 5 * FT, h: 4 * FT, color: '#6d8b52', char: { habit: 'mound', tex: 'coarse' }, bloom: '#8ea6de' },
  { id: 'bux-sem', code: 'BUX SEM', name: 'Boxwood', bot: 'Buxus sempervirens', type: 'Shrub', form: 'shrub', d: 3 * FT, h: 3 * FT, color: '#3f6a2e', char: { habit: 'mound', tex: 'fine', evergreen: true, lobes: 4 } },
  { id: 'ros-off', code: 'ROS OFF', name: 'Rosemary', bot: 'Salvia rosmarinus', type: 'Shrub', form: 'shrub', d: 4 * FT, h: 3 * FT, color: '#6f8466', char: { habit: 'mound', tex: 'needle', evergreen: true }, bloom: '#a9bce8' },
  { id: 'lav-ang', code: 'LAV ANG', name: 'English lavender', bot: 'Lavandula angustifolia', type: 'Perennial', form: 'shrub', d: 3 * FT, h: 2 * FT, color: '#8f9c7e', char: { habit: 'mound', tex: 'fine', evergreen: true, bloomAmt: 0.9 }, bloom: '#8a6cc6' },
  { id: 'nas-ten', code: 'NAS TEN', name: 'Mexican feather grass', bot: 'Nassella tenuissima', type: 'Grass', form: 'grass', d: 2 * FT, h: 2 * FT, color: '#b8b06a', char: { habit: 'clump', tex: 'fine' } },
  { id: 'fes-gla', code: 'FES GLA', name: 'Blue fescue', bot: 'Festuca glauca', type: 'Grass', form: 'grass', d: 1 * FT, h: 1 * FT, color: '#7e9aa0', char: { habit: 'clump', tex: 'fine' } },
  { id: 'aga-ame', code: 'AGA AME', name: 'Century plant', bot: 'Agave americana', type: 'Succulent', form: 'spiky', d: 6 * FT, h: 4 * FT, color: '#7f9a96', char: { habit: 'rosette', tex: 'coarse' } },
  { id: 'thy-ser', code: 'THY SER', name: 'Creeping thyme', bot: 'Thymus serpyllum', type: 'Groundcover', form: 'groundcover', d: 1.5 * FT, h: 3, color: '#6c8a4a', char: { habit: 'mat', tex: 'fine' }, bloom: '#c58ad0' },
];
export const FORMS = { round: 'Round canopy tree', spreading: 'Spreading tree', columnar: 'Columnar tree', conifer: 'Conifer', palm: 'Palm', shrub: 'Shrub', grass: 'Ornamental grass', spiky: 'Agave / succulent', groundcover: 'Groundcover' };

// ---------- the PNW library ----------
const HABIT = { mo: 'mound', la: 'layered', va: 'vase', op: 'open', we: 'weeping', co: 'column', ti: 'tiered', fr: 'fronds', fe: 'fern', cl: 'clump', ro: 'rosette', ma: 'mat' };
const TEX = { f: 'fine', m: 'medium', c: 'coarse', n: 'needle' };
const TYPE = { TD: 'Tree', TE: 'Tree', TC: 'Conifer', TP: 'Palm', SD: 'Shrub', SE: 'Shrub', SC: 'Conifer', PE: 'Perennial', GR: 'Grass', FE: 'Fern', GC: 'Groundcover', VI: 'Vine', SU: 'Succulent', BA: 'Bamboo', FR: 'Fruit' };
const slug = (t) => t.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function formOf(cat, habit, h) {
  if (cat === 'TP') return 'palm';
  if (cat === 'GC' || habit === 'ma') return 'groundcover';
  if (cat === 'GR' || cat === 'FE' || habit === 'cl') return 'grass';
  if (cat === 'SU' || (habit === 'ro' && cat === 'SU')) return 'spiky';
  if (cat === 'TC') return habit === 'co' ? 'columnar' : habit === 'mo' ? 'shrub' : 'conifer';
  if (habit === 'co') return h >= 72 ? 'columnar' : 'shrub';
  if (cat === 'TD' || cat === 'TE' || (cat === 'FR' && h > 96)) return habit === 'mo' ? 'round' : 'spreading';
  return 'shrub';
}
function codeOf(bot, cv) {
  const w = bot.replace(/\(.*?\)/g, '').replace(/\bx\b/g, '').split(/\s+/).filter(Boolean);
  const g = (w[0] || '').slice(0, 3).toUpperCase(), sp = (w[1] || '').replace(/[^a-z]/gi, '').slice(0, 3).toUpperCase();
  const c = cv ? cv.replace(/\(.*?\)/g, '').split(/[\s-]+/).filter(Boolean).map((t) => t[0]).join('').slice(0, 2).toUpperCase() : '';
  return [g, sp, c].filter(Boolean).join(' ');
}
let LIB = null;
export function plantLibrary() {
  if (LIB) return LIB;
  const out = []; const codes = new Set(); const ids = new Set();
  for (const line of PLANT_ROWS.split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [bot, cv, common, cat, w, h, hb, tx, fl = '', fol, blo, note] = line.split('|').map((t) => (t ?? '').trim());
    let habit = HABIT[hb] || 'mound'; let tex = TEX[tx] || 'medium';
    if (habit === 'rosette' && cat !== 'SU') { habit = 'mound'; tex = 'coarse'; }
    const d = (+w || 2) * FT, hh = (+h || 2) * FT;
    let id = slug(bot + (cv ? ' ' + cv : '')); while (ids.has(id)) id += '-2'; ids.add(id);
    let code = codeOf(bot, cv); if (codes.has(code)) { let k = 2; while (codes.has(code + k)) k++; code += k; } codes.add(code);
    out.push({
      id, code, cat, type: TYPE[cat] || 'Plant', form: formOf(cat, hb, hh), d, h: hh,
      name: common + (cv ? ` '${cv}'` : ''), common, bot: bot + (cv ? ` '${cv}'` : ''), cultivar: cv || '',
      color: COLOR_TOKENS[fol] || (fol && fol.startsWith('#') ? fol : '#6f8b45'), bloom: blo && blo !== '-' ? BLOOM_TOKENS[blo] || (blo.startsWith('#') ? blo : null) : null,
      char: { habit, tex, open: fl.includes('o'), evergreen: fl.includes('e'), stems: fl.includes('s') ? 3 : 1 },
      native: fl.includes('w') ? 'wv' : fl.includes('n') ? 'pnw' : '', invasive: fl.includes('i') ? note || 'Invasive concern' : '', note: fl.includes('i') ? '' : note || '', est: true,
    });
  }
  return (LIB = out);
}
let INDEX = null;
const indexOf = () => INDEX || (INDEX = new Map([...PLANT_PRESETS, ...plantLibrary()].map((p) => [p.id, p])));
// everything you can place: the library plus your own plants (built-in presets stay resolvable for older drawings)
// plants saved to the Components library (shared by every project)
let LIBPLANTS = [];
export function setLibraryPlants(list) { LIBPLANTS = list || []; }
export function plantLib(model) {
  const own = model.plants || []; const ownIds = new Set(own.map((p) => p.id));
  const lib = LIBPLANTS.filter((p) => !ownIds.has(p.id)); const libIds = new Set(lib.map((p) => p.id));
  return [...plantLibrary().filter((p) => !ownIds.has(p.id) && !libIds.has(p.id)), ...lib, ...own];
}
export function getPlant(model, id) { return (model.plants || []).find((p) => p.id === id) || LIBPLANTS.find((p) => p.id === id) || indexOf().get(id) || PLANT_PRESETS[0]; }
// a project keeps its own copy of library plants it uses, so the file opens the same anywhere
export function adoptPlant(model, id) {
  if ((model.plants || []).some((p) => p.id === id)) return;
  const lp = LIBPLANTS.find((p) => p.id === id); if (lp) (model.plants = model.plants || []).push(JSON.parse(JSON.stringify(lp)));
}

function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let s = seed || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const circ = (r, n = 48, f = null) => { const pts = []; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; const rr = f ? f(a) : r; pts.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr }); } return pts; };

import { plantChar, isTree, planClumps, profileOf, crownModel, buildPlantGeometry } from './plantform.js';
export { plantChar, planClumps, profileOf };
// kept for older callers: plan clumps in units of the canopy radius
export function clumpLayout(ch, key) { return planClumps({ id: String(key), form: 'round', char: ch, d: 120, h: 120 }); }

// the outer edge of a set of clumps, as polylines (gaps between clumps stay open), with a textured edge
function clumpOutline(cl, tex, R, r) {
  const runs = []; const bump = { fine: 0.025, medium: 0.05, coarse: 0.08, needle: 0.03 }[tex] || 0.05;
  cl.forEach((k, i) => {
    const rad = k.r * R; const n = Math.max(24, Math.min(160, Math.round(rad * 1.2))); const lobes = Math.max(5, Math.round((2 * Math.PI * rad) / Math.max(4, R * bump * 6))); const ph = r() * 6;
    let run = [];
    for (let j = 0; j <= n; j++) {
      const a = (j / n) * Math.PI * 2; const m = tex === 'fine' ? 1 + bump * 0.6 * Math.sin(a * lobes * 2 + ph) : 1 + bump * Math.abs(Math.sin((a * lobes) / 2 + ph));
      const q = { x: k.x * R + Math.cos(a) * rad * m, y: k.y * R + Math.sin(a) * rad * m };
      const outer = cl.every((o, oi) => oi === i || Math.hypot(q.x - o.x * R, q.y - o.y * R) > o.r * R * 0.985);
      if (outer) run.push(q); else { if (run.length > 1) runs.push(run); run = []; }
    }
    if (run.length > 1) runs.push(run);
  });
  return runs;
}
const ring = (R, n, cx = 0, cy = 0) => circ(R, n).map((p) => ({ x: p.x + cx, y: p.y + cy }));

// plan symbol strokes in plant-local coordinates (R = canopy radius); returns [{ pts, pen }]
export function plantStrokes(pl, R, seedKey = '') {
  const r = rng(hashStr(pl.id + seedKey)); const out = []; const S = (pts, pen) => out.push({ pts, pen });
  const ch = plantChar(pl); const tree = isTree(pl); const trunk = Math.max(1.5, R * 0.035);
  const branch = (from, to, pen = 'xf') => { const mx = (from.x + to.x) / 2 + (r() - 0.5) * R * 0.08, my = (from.y + to.y) / 2 + (r() - 0.5) * R * 0.08; const pts = [from, { x: mx, y: my }, to]; S(pts, pen); const fa = Math.atan2(to.y - my, to.x - mx); for (const sg of [-1, 1]) { const L = Math.hypot(to.x - mx, to.y - my) * 0.45; S([{ x: mx + (to.x - mx) * 0.4, y: my + (to.y - my) * 0.4 }, { x: mx + (to.x - mx) * 0.4 + Math.cos(fa + sg * 0.6) * L, y: my + (to.y - my) * 0.4 + Math.sin(fa + sg * 0.6) * L }], 'xf'); } };
  const stems = []; const ns = Math.max(1, ch.stems || 1);
  for (let i = 0; i < ns; i++) { const a = (i / ns) * Math.PI * 2 + r(); const d = ns > 1 ? R * (0.06 + r() * 0.06) : 0; stems.push({ x: Math.cos(a) * d, y: Math.sin(a) * d }); }
  const bloomDots = (amt) => { if (!ch.bloom) return; const n = Math.round(4 + amt * Math.min(30, R / 2)); for (let i = 0; i < n; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * R * 0.8; S(ring(Math.max(0.6, R * 0.035), 7, Math.cos(a) * d, Math.sin(a) * d), 'xf'); } };
  switch (ch.habit) {
    case 'tiered': {
      const n = 26 + Math.floor(R / 12) * 2; const pts = []; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; const rr = i % 2 ? R * (0.78 + r() * 0.06) : R * (0.97 + r() * 0.05); pts.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr }); } S(pts, 'm');
      for (const t of [0.4, 0.7]) { const m2 = Math.round(n * t); const p2 = []; for (let i = 0; i <= m2; i++) { const a = (i / m2) * Math.PI * 2 + 0.1; const rr = R * t * (i % 2 ? 0.8 : 1); p2.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr }); } S(p2, 'xf'); }
      for (let i = 0; i < n; i += 2) { const a = (i / n) * Math.PI * 2; S([{ x: Math.cos(a) * R * 0.1, y: Math.sin(a) * R * 0.1 }, { x: Math.cos(a) * R * 0.9, y: Math.sin(a) * R * 0.9 }], 'xf'); }
      S(ring(trunk, 12), 'b'); break;
    }
    case 'column': { S(circ(R, 48), 'm'); const sp = []; for (let t = 0; t < 5 * Math.PI; t += 0.25) { const rr = R * 0.85 * (t / (5 * Math.PI)); sp.push({ x: Math.cos(t) * rr, y: Math.sin(t) * rr }); } S(sp, 'xf'); break; }
    case 'fronds': {
      const n = 9 + Math.floor(r() * 3); for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r() * 0.2; const pts = []; for (let t = 0; t <= 6; t++) { const s2 = t / 6; const aa = a + 0.18 * s2 * s2; pts.push({ x: Math.cos(aa) * R * s2, y: Math.sin(aa) * R * s2 }); } S(pts, 'f');
        const fan = []; for (let t = -1; t <= 1.001; t += 0.25) { const aa = a + 0.18 + t * 0.22; fan.push({ x: Math.cos(aa) * R * (0.9 + 0.08 * Math.abs(Math.sin(t * 6))), y: Math.sin(aa) * R * (0.9 + 0.08 * Math.abs(Math.sin(t * 6))) }); } S(fan, 'xf');
      }
      S(ring(trunk * 1.3, 12), 'b'); break;
    }
    case 'fern': {
      const n = 8 + Math.floor(r() * 5); for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r() * 0.3; const L = R * (0.85 + r() * 0.15); const pts = []; for (let t = 0; t <= 8; t++) { const s2 = t / 8; const aa = a + 0.25 * s2 * s2; pts.push({ x: Math.cos(aa) * L * s2, y: Math.sin(aa) * L * s2 }); } S(pts, 'f');
        for (let t = 2; t <= 7; t++) { const s2 = t / 8; const aa = a + 0.25 * s2 * s2; const p = { x: Math.cos(aa) * L * s2, y: Math.sin(aa) * L * s2 }; const w = R * 0.14 * (1 - s2 * 0.7); for (const sg of [-1, 1]) S([p, { x: p.x + Math.cos(aa + sg * 1.1) * w, y: p.y + Math.sin(aa + sg * 1.1) * w }], 'xf'); }
      }
      break;
    }
    case 'clump': {
      const n = Math.max(12, Math.min(26, Math.round(R / 1.2))); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + r() * 0.2; const k = a + (r() - 0.5) * 0.5; const L = R * (0.75 + r() * 0.25); S([{ x: Math.cos(a) * R * 0.1, y: Math.sin(a) * R * 0.1 }, { x: Math.cos((a + k) / 2) * L * 0.6, y: Math.sin((a + k) / 2) * L * 0.6 }, { x: Math.cos(k) * L, y: Math.sin(k) * L }], 'f'); }
      if (ch.bloom) for (let i = 0; i < 6; i++) { const a = r() * 6.28; S(ring(R * 0.05, 6, Math.cos(a) * R * 0.85, Math.sin(a) * R * 0.85), 'xf'); }
      break;
    }
    case 'rosette': {
      const n = 9 + Math.floor(r() * 4); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + r() * 0.15; const w = ch.tex === 'fine' ? 0.06 : 0.16; const L = R * (0.8 + r() * 0.2); S([{ x: Math.cos(a - w) * R * 0.18, y: Math.sin(a - w) * R * 0.18 }, { x: Math.cos(a - w * 0.4) * L * 0.6, y: Math.sin(a - w * 0.4) * L * 0.6 }, { x: Math.cos(a) * L, y: Math.sin(a) * L }, { x: Math.cos(a + w * 0.4) * L * 0.6, y: Math.sin(a + w * 0.4) * L * 0.6 }, { x: Math.cos(a + w) * R * 0.18, y: Math.sin(a + w) * R * 0.18 }], 'f'); }
      break;
    }
    case 'mat': {
      const ph = r() * 6; S(circ(R, 60, (a) => R * (0.9 + 0.08 * Math.sin(a * 7 + ph) + 0.04 * Math.sin(a * 13))), 'xf');
      for (let i = 0; i < 8; i++) { const a = r() * Math.PI * 2, d = r() * R * 0.7; S(ring(R * 0.06, 6, Math.cos(a) * d, Math.sin(a) * d), 'xf'); }
      bloomDots(0.6); break;
    }
    default: {
      // canopies built from clumps: outline by texture, structure by habit and leaf type
      const pr = profileOf(pl); const cl = planClumps(pl);
      if (pr.conifer && pr.conifer !== 'pine' && pr.conifer !== 'tufts' && cl.length && cl[0].x === 0 && cl[0].y === 0 && crownModel(pl).tiers.length) {
        // needle conifers: a star of branch tips; cedars show their broad tiers, hemlocks soft drooping tips
        const tips = pr.conifer === 'cedar' ? 18 : pr.conifer === 'spruce' ? 34 : 26; const inner = pr.conifer === 'hemlock' ? 0.88 : pr.conifer === 'spruce' ? 0.78 : 0.82;
        const pts = []; for (let i = 0; i <= tips * 2; i++) { const a = (i / (tips * 2)) * Math.PI * 2; const rr = R * (i % 2 ? inner + r() * 0.05 : 0.96 + r() * 0.05); pts.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr }); } S(pts, 'm');
        const rings = pr.conifer === 'cedar' ? [0.35, 0.6, 0.8] : [0.45, 0.72]; for (const t of rings) { const m2 = Math.round(tips * t); const p2 = []; for (let i = 0; i <= m2 * 2; i++) { const a = (i / (m2 * 2)) * Math.PI * 2 + 0.13; p2.push({ x: Math.cos(a) * R * t * (i % 2 ? 0.86 : 1), y: Math.sin(a) * R * t * (i % 2 ? 0.86 : 1) }); } S(p2, 'xf'); }
        for (let i = 0; i < tips; i += pr.conifer === 'cedar' ? 1 : 2) { const a = (i / tips) * Math.PI * 2; const bend = pr.conifer === 'hemlock' ? 0.12 : 0; S([{ x: Math.cos(a) * R * 0.08, y: Math.sin(a) * R * 0.08 }, { x: Math.cos(a + bend) * R * 0.55, y: Math.sin(a + bend) * R * 0.55 }, { x: Math.cos(a + bend * 2) * R * 0.92, y: Math.sin(a + bend * 2) * R * 0.92 }], 'xf'); }
        S(ring(trunk, 12), 'b'); break;
      }
      for (const run of clumpOutline(cl, ch.tex, R, r)) S(run, tree ? 'm' : 'f');
      if (pr.conifer === 'pine' || pr.conifer === 'tufts') {
        // pines: needle bursts at each tuft, branches back to the trunk
        for (const k of cl) { const n = 9; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + r() * 0.3; S([{ x: k.x * R, y: k.y * R }, { x: k.x * R + Math.cos(a) * k.r * R * 0.85, y: k.y * R + Math.sin(a) * k.r * R * 0.85 }], 'xf'); } if (tree) S([{ x: 0, y: 0 }, { x: k.x * R, y: k.y * R }], 'xf'); }
        if (tree) S(ring(trunk, 12), 'b'); break;
      }
      if (pr.conifer === 'scale' || pr.conifer === 'fan' || pr.conifer === 'mop') {
        // scale-leaved conifers: soft sprays, shown as feathery strokes swirling from the center
        const n = Math.max(8, Math.round(R / 3)); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + r() * 0.2; const pts = []; for (let t = 0; t <= 4; t++) { const s2 = 0.15 + t * 0.18; pts.push({ x: Math.cos(a + s2 * 0.5) * R * s2, y: Math.sin(a + s2 * 0.5) * R * s2 }); } S(pts, 'xf'); }
        if (tree) S(ring(trunk, 12), 'b'); break;
      }
      if (pr.leafy) { const n = 9; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + r() * 0.3; const L = R * 0.85; const pts = []; for (let t = 0; t <= 10; t++) { const u = t / 10; const w = Math.sin(Math.PI * u) * R * 0.22; const s2 = 0.15 + u * 0.85; const side = t <= 5 ? 1 : -1; void side; pts.push({ x: Math.cos(a) * L * s2 - Math.sin(a) * w, y: Math.sin(a) * L * s2 + Math.cos(a) * w }); } for (let t = 10; t >= 0; t--) { const u = t / 10; const w = Math.sin(Math.PI * u) * R * 0.22; const s2 = 0.15 + u * 0.85; pts.push({ x: Math.cos(a) * L * s2 + Math.sin(a) * w, y: Math.sin(a) * L * s2 - Math.cos(a) * w }); } S(pts, 'xf'); S([{ x: Math.cos(a) * L * 0.15, y: Math.sin(a) * L * 0.15 }, { x: Math.cos(a) * L * 0.95, y: Math.sin(a) * L * 0.95 }], 'xf'); } bloomDots(0.3); break; }
      if (ch.habit === 'weeping') { const n = 18; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + r() * 0.2; const pts = []; for (let t = 0; t <= 5; t++) { const s2 = 0.2 + (t / 5) * 0.75; const aa = a + Math.sin(s2 * 3) * 0.08; pts.push({ x: Math.cos(aa) * R * s2, y: Math.sin(aa) * R * s2 }); } S(pts, 'xf'); } }
      else if (tree && (ch.open || ['layered', 'vase', 'open'].includes(ch.habit))) {
        // open canopies: show the branching from each stem out to the clumps
        for (const k of cl.filter((q) => q.r <= 0.6).sort((p, q) => Math.hypot(q.x, q.y) - Math.hypot(p.x, p.y)).filter((q, i, arr) => arr.slice(0, i).every((o) => Math.abs(Math.atan2(o.y, o.x) - Math.atan2(q.y, q.x)) > 0.55 && Math.abs(Math.abs(Math.atan2(o.y, o.x) - Math.atan2(q.y, q.x)) - 2 * Math.PI) > 0.55)).slice(0, 8)) { const s0 = stems[Math.floor(r() * stems.length)]; branch(s0, { x: k.x * R * 0.92, y: k.y * R * 0.92 }); }
      } else if (tree && !ch.evergreen) {
        const nb = 5; const ph = r() * 6; for (let i = 0; i < nb; i++) { const a = ph + (i / nb) * Math.PI * 2 + r() * 0.4; branch({ x: 0, y: 0 }, { x: Math.cos(a) * R * 0.68, y: Math.sin(a) * R * 0.68 }); }
      } else if (tree) {
        // evergreen broadleaf: an inner scalloped ring instead of branches
        const ph = r() * 6; S(circ(R * 0.62, 72, (a) => R * 0.62 * (0.9 + 0.1 * Math.abs(Math.sin(a * 5 + ph)))), 'xf');
      } else if (ch.evergreen) {
        for (let i = 0; i < 4; i++) { const a = r() * 6.28, d = R * (0.2 + r() * 0.4); S(ring(R * 0.09, 8, Math.cos(a) * d, Math.sin(a) * d).slice(0, 7), 'xf'); }
      } else {
        S([{ x: -R * 0.14, y: 0 }, { x: R * 0.14, y: 0 }], 'xf'); S([{ x: 0, y: -R * 0.14 }, { x: 0, y: R * 0.14 }], 'xf');
        for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4 + r() * 0.3; S([{ x: Math.cos(a) * R * 0.14, y: Math.sin(a) * R * 0.14 }, { x: Math.cos(a + 0.2) * R * 0.5, y: Math.sin(a + 0.2) * R * 0.5 }], 'xf'); }
      }
      if (tree) for (const s0 of stems) S(ring(ns > 1 ? trunk * 0.7 : trunk, 12, s0.x, s0.y), 'b');
      bloomDots(ch.bloomAmt ?? 0.45);
    }
  }
  return out;
}

// ---------- 3D forms (unit size: diameter 1, height 1, base at z = 0), built per species from its crown model ----------
export function plantGeometry(pl) {
  if (typeof pl === 'string') pl = { id: 'form-' + pl, form: pl, type: '' };
  return buildPlantGeometry(pl);
}
