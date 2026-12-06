// Takeoffs and estimates: counts plants and objects, measures hatched areas and painted surfaces,
// and prices them from the Components library (or job-specific prices saved with the project).
import * as THREE from 'three';
import { drawList, HATCHES } from './drawings/geom.js';
import { getPlant } from './drawings/plants.js';
import { library } from './library.js';
import { units } from './units.js';

const metric = () => ['mm', 'cm', 'm'].includes(units.format);
export const areaUnit = () => (metric() ? 'm²' : 'sf');
const toArea = (sqin) => (metric() ? sqin * 0.00064516 : sqin / 144);
const loopArea = (L) => { let a = 0; for (let i = 0; i < L.length; i++) { const p = L[i], q = L[(i + 1) % L.length]; a += p.x * q.y - q.x * p.y; } return Math.abs(a) / 2; };

export const money = (v) => (v == null || v === '' || !isFinite(v) ? '' : '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

// scopes: 'model' (the active model, plus drawings placed in it), 'all' (every drawing + the active model), or a drawing id
export function scopes(model) {
  return [{ id: 'model', name: 'This model (and drawings placed in it)' }, { id: 'all', name: 'Every drawing + this model' }, ...(model.drawings || []).map((d) => ({ id: d.id, name: `Drawing: ${d.name}` }))];
}

export function computeTakeoff(model, scope = 'model') {
  const rates = (model.settings.rates = model.settings.rates || {});
  const syms = model.symbols || {};
  const plants = new Map(), objects = new Map(), areas = new Map();
  const bump = (map, key, init, n = 1) => { if (!map.has(key)) map.set(key, { ...init, qty: 0 }); map.get(key).qty += n; };

  // which drawings, and which of their sheets, count
  const dws = []; // { dw, hidden: [sheet ids] }
  if (scope === 'all') for (const dw of model.drawings || []) dws.push({ dw, hidden: [] });
  else if (scope === 'model') {
    const seen = new Set();
    // a drawing placed whole counts whole; placed only in parts, just those parts count (each piece once)
    const by = new Map();
    model.walk((inst) => { const d = model.def(inst.def); if (d?.kind === 'drawing' && !inst.hidden) { const dw = model.drawingOf(d); if (!dw) return; const r = by.get(dw.id) || { dw, hidden: inst.dsheets || [], whole: false, ids: new Set() }; if (inst.dgroup) for (const e of model.drawingOf(d, inst).ents) r.ids.add(e.id); else r.whole = true; by.set(dw.id, r); } });
    for (const r of by.values()) { seen.add(r.dw.id); dws.push({ dw: r.whole ? r.dw : { ...r.dw, ents: r.dw.ents.filter((e) => r.ids.has(e.id)) }, hidden: r.hidden }); }
  } else { const dw = (model.drawings || []).find((d) => d.id === scope); if (dw) dws.push({ dw, hidden: [] }); }

  for (const { dw, hidden } of dws) {
    const L = drawList(dw, syms, dw.scale || 48, { hidden });
    for (const p of L.plants) bump(plants, p.plant.id, { pl: p.plant });
    const sh = new Map(dw.sheets.map((s) => [s.id, s])); const hid = new Set(hidden);
    for (const e of dw.ents) {
      const s = sh.get(e.sheet); if (!s || s.hidden || hid.has(s.id)) continue;
      if (e.t === 'hatch') {
        const a = Math.max(0, loopArea(e.loops[0] || []) - e.loops.slice(1).reduce((t, l) => t + loopArea(l), 0));
        const key = 'hatch:' + e.pat + (e.pat === 'solid' ? ':' + (e.color || '') : '');
        bump(areas, key, { name: (HATCHES[e.pat] || e.pat) + (e.pat === 'solid' && e.color ? ` (${e.color})` : ''), color: e.color }, toArea(a));
      } else if (e.t === 'insert') {
        const sym = syms[e.sym]; if (!sym) continue; const key = 'obj:' + (sym.lib || sym.id);
        bump(objects, key, { name: sym.name, lib: sym.lib || null });
      }
    }
  }
  if (scope === 'model' || scope === 'all') {
    // plants and components placed straight in the model
    model.walk((inst, parent) => {
      if (inst.hidden) return false; const d = model.def(inst.def); if (!d) return false;
      if (d.kind === 'plant') { const pl = getPlant(model, d.plant); bump(plants, pl.id, { pl }); return false; }
      if (d.kind === 'component') { bump(objects, 'obj:' + (d.lib || d.id), { name: d.name, lib: d.lib || null }); return false; }
      if (d.kind === 'drawing') return false;
      return true; // look inside groups
    });
    // painted upward-facing surfaces (paving, decking, gravel…) by material
    const walkFaces = (def, W) => {
      const nm = new THREE.Matrix3().getNormalMatrix(W);
      for (const f of def.mesh.f.values()) {
        if (!f.mat) continue; const n = def.mesh.faceNormal(f).applyMatrix3(nm).normalize(); if (n.z < 0.7) continue;
        const k = new THREE.Vector3().setFromMatrixColumn(W, 0).length() * new THREE.Vector3().setFromMatrixColumn(W, 1).length();
        const m = model.materials.get(f.mat); bump(areas, 'mat:' + f.mat, { name: (m?.name || f.mat) + ' (model surface)', color: m?.color }, toArea(def.mesh.faceArea(f) * k));
      }
      for (const i of def.insts) { if (i.hidden) continue; const d = model.def(i.def); if (d && (d.kind === 'group' || d.kind === 'component' || d.kind === 'model')) walkFaces(d, W.clone().multiply(i.m)); }
    };
    walkFaces(model.root, new THREE.Matrix4());
  }

  const libItem = (id) => library.items.find((x) => x.id === id);
  const price = (key, fallback) => { const r = rates[key]; return r !== undefined && r !== '' ? Number(r) : fallback !== undefined && fallback !== '' ? Number(fallback) : null; };
  const sections = [];
  const plantRows = [...plants.entries()].map(([id, v]) => {
    const info = library.plantInfo[id] || {}; const key = 'plant:' + id; const rate = price(key, info.cost);
    return { key, name: v.pl.common || v.pl.name, sub: [v.pl.bot, info.container].filter(Boolean).join(' · '), qty: v.qty, unit: 'ea', rate, total: rate != null ? rate * v.qty : null, fromLib: rates[key] === undefined && info.cost != null, cat: v.pl.type };
  }).sort((a, b) => (a.cat || '').localeCompare(b.cat || '') || a.name.localeCompare(b.name));
  if (plantRows.length) sections.push({ title: 'Plants', rows: plantRows });
  const objRows = [...objects.entries()].map(([key, v]) => {
    const it = v.lib ? libItem(v.lib) : null; const rate = price(key, it?.info?.cost);
    return { key, name: v.name, sub: it ? (it.info?.supplier || '') : 'Project component', qty: v.qty, unit: 'ea', rate, total: rate != null ? rate * v.qty : null, fromLib: rates[key] === undefined && it?.info?.cost != null };
  }).sort((a, b) => a.name.localeCompare(b.name));
  if (objRows.length) sections.push({ title: 'Objects', rows: objRows });
  const areaRows = [...areas.entries()].map(([key, v]) => {
    const qty = Math.round(v.qty * 10) / 10; const rate = price(key);
    return { key, name: v.name, sub: key.startsWith('mat:') ? 'Top surfaces in the model' : 'Hatched area', qty, unit: areaUnit(), rate, total: rate != null ? rate * qty : null, color: v.color };
  }).filter((r) => r.qty > 0.05).sort((a, b) => b.qty - a.qty);
  if (areaRows.length) sections.push({ title: 'Areas', rows: areaRows });
  const est = model.settings.estimate || {}; const skip = new Set(est.skip || []);
  for (const s of sections) { for (const r of s.rows) r.skip = skip.has(r.key); s.subtotal = s.rows.reduce((t, r) => t + (r.skip ? 0 : r.total || 0), 0); } const markup = Number(est.markup) || 0, tax = Number(est.tax) || 0;
  const subtotal = sections.reduce((t, s) => t + s.subtotal, 0);
  const mk = subtotal * markup / 100; const tx = (subtotal + mk) * tax / 100;
  const missing = sections.reduce((n, s) => n + s.rows.filter((r) => r.rate == null && !r.skip).length, 0);
  return { sections, subtotal, markup, markupAmt: mk, tax, taxAmt: tx, total: subtotal + mk + tx, missing };
}

export function takeoffCSV(T) {
  const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const lines = [['Section', 'Item', 'Details', 'Qty', 'Unit', 'Unit cost', 'Total'].join(',')];
  for (const s of T.sections) for (const r of s.rows) if (!r.skip) lines.push([q(s.title), q(r.name), q(r.sub), r.qty, r.unit, r.rate ?? '', r.total != null ? r.total.toFixed(2) : ''].join(','));
  lines.push(['', 'Subtotal', '', '', '', '', T.subtotal.toFixed(2)].join(','));
  if (T.markup) lines.push(['', `Markup ${T.markup}%`, '', '', '', '', T.markupAmt.toFixed(2)].join(','));
  if (T.tax) lines.push(['', `Tax ${T.tax}%`, '', '', '', '', T.taxAmt.toFixed(2)].join(','));
  lines.push(['', 'Total', '', '', '', '', T.total.toFixed(2)].join(','));
  return lines.join('\n');
}
