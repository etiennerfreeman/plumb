// A Plumb drawing -> AutoCAD R12 DXF (opens in AutoCAD, Vectorworks, Rhino, QGIS…).
// Sheets become layers and symbols become blocks. A drawing that came from a CAD file goes back
// out in that file's units and coordinates, so it lines up with the original.
import * as G from '../drawings/geom.js';
import { ShapeUtils, Vector2 } from 'three';
import { EM, UNIT_IN, aci } from './import.js';

// R12 files are 8-bit: feet/inch marks become plain quotes, anything else a \\U+ escape AutoCAD understands
const dxfText = (s) => String(s).replace(/′/g, "'").replace(/″/g, '"').replace(/[^\x20-\x7e]/g, (c) => '\\U+' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0'));
// nearest AutoCAD color index for a hex color
const ACI_RGB = Array.from({ length: 255 }, (_, i) => { const h = aci(i + 1); return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; });
export function nearestACI(hex) { if (!hex || hex[0] !== '#') return 7; const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16); let best = 7, bd = Infinity; ACI_RGB.forEach(([R, G2, B], i) => { if (i + 1 === 7) return; const d = (R - r) ** 2 + (G2 - g) ** 2 + (B - b) ** 2; if (d < bd) { bd = d; best = i + 1; } }); return hex.toLowerCase() === '#1f2326' || hex.toLowerCase() === '#000000' ? 7 : best; }

const LT_DXF = { solid: 'CONTINUOUS', dashed: 'DASHED', hidden: 'HIDDEN', center: 'CENTER', phantom: 'PHANTOM', dot: 'DOT' };
// dash patterns at 1:1 paper scale; $LTSCALE = drawing scale
const LT_DEF = { DASHED: [0.125, -0.0625], HIDDEN: [0.0625, -0.03125], CENTER: [0.375, -0.0625, 0.0625, -0.0625], PHANTOM: [0.5, -0.0625, 0.0625, -0.0625, 0.0625, -0.0625], DOT: [0, -0.04] };
const PEN_ACI = { xf: 8, f: 7, m: 7, b: 7, h: 7, c: 7 };
const safeName = (s) => String(s || 'LAYER').replace(/[<>/\\":;?*|=`,]/g, '_').slice(0, 31) || 'LAYER';

export function drawingDXF(dw, syms) {
  const S = dw.scale || 48;
  // back to the source file's units and position when there is one
  const k = dw.cad?.u ? 1 / dw.cad.u : 1; const o = dw.cad?.origin || { x: 0, y: 0 };
  const X = (p) => ({ x: p.x * k + (dw.cad ? o.x : 0), y: p.y * k + (dw.cad ? o.y : 0) });
  const L = []; const w = (c, v) => L.push(String(c), typeof v === 'number' ? fmt(v) : String(v));
  const fmt = (v) => (Number.isInteger(v) ? String(v) : (Math.round(v * 1e8) / 1e8).toString());

  const layerName = new Map(); const used = new Set();
  for (const s of dw.sheets) { let n = safeName(s.name); let i = 2; while (used.has(n.toUpperCase())) n = safeName(s.name).slice(0, 28) + '_' + i++; used.add(n.toUpperCase()); layerName.set(s.id, n); }
  const hatchLayer = (sid) => safeName(layerName.get(sid) + '-HATCH');

  // blocks for every symbol used (and the symbols they use)
  const need = new Set(); const want = (id, d = 0) => { if (need.has(id) || d > 6 || !syms[id]) return; need.add(id); for (const e of syms[id].ents) if (e.t === 'insert') want(e.sym, d + 1); };
  for (const e of dw.ents) if (e.t === 'insert') want(e.sym);
  const blockName = new Map(); const bUsed = new Set();
  for (const id of need) { let n = safeName(syms[id].name).replace(/^\*/, ''); let i = 2; while (bUsed.has(n.toUpperCase())) n = safeName(syms[id].name).slice(0, 26) + '_' + i++; bUsed.add(n.toUpperCase()); blockName.set(id, n); }

  // ---- entity writer: P maps drawing points to file points, kk scales lengths ----
  const write = (e, layer, P, kk, inBlock) => {
    const lt = e.lt && e.lt !== 'solid' ? LT_DXF[e.lt] : null;
    const head = (type, lay = layer) => { w(0, type); w(8, lay); if (lt) w(6, lt); if (e.pen && !inBlock) w(62, PEN_ACI[e.pen] || 7); };
    const poly = (pts, closed, lay = layer) => { if (pts.length < 2) return; head('POLYLINE', lay); w(66, 1); w(10, 0); w(20, 0); w(30, 0); w(70, closed ? 1 : 0); for (const p of pts) { const q = P(p); w(0, 'VERTEX'); w(8, lay); w(10, q.x); w(20, q.y); w(30, 0); } w(0, 'SEQEND'); w(8, lay); };
    const text = (t, lay = layer) => {
      const q = P(t.p); const h = (t.size * S * kk) / EM; const rot = ((t.rot || 0) * 180) / Math.PI;
      const lines = G.textLines(t); const lh = t.size * S * 1.45;
      lines.forEach((line, i) => {
        if (!line.trim()) return; const off = { x: t.p.x + Math.sin(t.rot || 0) * lh * i, y: t.p.y - Math.cos(t.rot || 0) * lh * i }; const qq = P(off);
        head('TEXT', lay); w(10, qq.x); w(20, qq.y); w(30, 0); w(40, h); w(1, dxfText(line.replace(/\r?\n/g, ' '))); if (rot) w(50, rot);
        const ha = t.align === 'center' ? 1 : t.align === 'right' ? 2 : 0; if (ha) { w(72, ha); w(11, qq.x); w(21, qq.y); w(31, 0); }
      });
      void q;
    };
    switch (e.t) {
      case 'line': { const a = P(e.a), b = P(e.b); head('LINE'); w(10, a.x); w(20, a.y); w(30, 0); w(11, b.x); w(21, b.y); w(31, 0); break; }
      case 'pline': poly(e.pts, e.closed); break;
      case 'circle': { const c = P(e.c); head('CIRCLE'); w(10, c.x); w(20, c.y); w(30, 0); w(40, e.r * kk); break; }
      case 'arc': { const c = P(e.c); head('ARC'); w(10, c.x); w(20, c.y); w(30, 0); w(40, e.r * kk); w(50, (G.normAng(e.a0) * 180) / Math.PI); w(51, (G.normAng(e.a1) * 180) / Math.PI); break; }
      case 'text': text(e); break;
      case 'dim': { const g = G.dimGeom(e, S); for (const [a, b] of g.segs) poly([a, b], false); text(g.text); break; }
      case 'leader': {
        poly(e.pts, false);
        if (e.pts.length > 1) { const u = G.norm(G.sub(e.pts[1], e.pts[0])); const Lh = (1 / 8) * S, wd = (1 / 32) * S; const b = G.add(e.pts[0], G.mul(u, Lh)); const c1 = P(G.add(b, G.mul(G.perp(u), wd))), c2 = P(G.sub(b, G.mul(G.perp(u), wd))), t0 = P(e.pts[0]); head('SOLID'); w(10, t0.x); w(20, t0.y); w(30, 0); w(11, c1.x); w(21, c1.y); w(31, 0); w(12, c2.x); w(22, c2.y); w(32, 0); w(13, c2.x); w(23, c2.y); w(33, 0); }
        if (e.text) text(G.leaderText(e, S)); break;
      }
      case 'hatch': {
        const lay = inBlock ? layer : hatchLayer(e.sheet);
        for (const l of e.loops) poly(l, true, lay);
        if (e.pat === 'solid') {
          // filled: triangles (R12 has no hatch entity)
          try {
            const [outer, ...holes] = e.loops.map((l) => l.map((p) => new Vector2(p.x, p.y)));
            const tris = ShapeUtils.triangulateShape(outer, holes); const all = [outer, ...holes].flat(); const col = nearestACI(e.color);
            for (const [i, j, k2] of tris) { const A = P(all[i]), B = P(all[j]), C = P(all[k2]); w(0, 'SOLID'); w(8, lay); w(62, col); w(10, A.x); w(20, A.y); w(30, 0); w(11, B.x); w(21, B.y); w(31, 0); w(12, C.x); w(22, C.y); w(32, 0); w(13, C.x); w(23, C.y); w(33, 0); }
          } catch {}
        } else { const lst = G.drawList({ sheets: [{ id: 's' }], ents: [{ ...e, sheet: 's' }] }, syms, S); for (const s of lst.strokes) if (s.hatch) poly(s.pts, false, lay); }
        break;
      }
      case 'plant': { const lst = G.drawList({ sheets: [{ id: 's' }], ents: [{ ...e, sheet: 's' }] }, syms, S, { tags: false }); for (const s of lst.strokes) poly(s.pts, false); break; }
      case 'insert': {
        const bn = blockName.get(e.sym); if (!bn) break; const m = e.m; const p = P({ x: m.e, y: m.f });
        const sx = Math.hypot(m.a, m.b); const det = m.a * m.d - m.b * m.c; const sy = det / (sx || 1); const rot = (Math.atan2(m.b, m.a) * 180) / Math.PI;
        head('INSERT'); w(2, bn); w(10, p.x); w(20, p.y); w(30, 0); if (Math.abs(sx - 1) > 1e-9) w(41, sx); if (Math.abs(sy - 1) > 1e-9) w(42, sy); if (Math.abs(rot) > 1e-9) w(50, rot);
        break;
      }
    }
  };

  // ---- header ----
  const box = G.drawingBox(dw, syms, S) || { x0: 0, y0: 0, x1: 0, y1: 0 }; const a = X({ x: box.x0, y: box.y0 }), b = X({ x: box.x1, y: box.y1 });
  w(0, 'SECTION'); w(2, 'HEADER'); w(9, '$ACADVER'); w(1, 'AC1009'); w(9, '$DWGCODEPAGE'); w(3, 'ANSI_1252'); w(9, '$INSBASE'); w(10, 0); w(20, 0); w(30, 0);
  w(9, '$EXTMIN'); w(10, a.x); w(20, a.y); w(30, 0); w(9, '$EXTMAX'); w(10, b.x); w(20, b.y); w(30, 0); w(9, '$LTSCALE'); w(40, S * k);
  w(9, '$LUNITS'); w(70, dw.cad && dw.cad.u !== 1 ? 2 : 4); w(0, 'ENDSEC');
  // ---- tables ----
  w(0, 'SECTION'); w(2, 'TABLES');
  w(0, 'TABLE'); w(2, 'LTYPE'); w(70, 6);
  w(0, 'LTYPE'); w(2, 'CONTINUOUS'); w(70, 0); w(3, 'Solid line'); w(72, 65); w(73, 0); w(40, 0);
  for (const [n, d] of Object.entries(LT_DEF)) { w(0, 'LTYPE'); w(2, n); w(70, 0); w(3, n.toLowerCase()); w(72, 65); w(73, d.length); w(40, d.reduce((s, x) => s + Math.abs(x), 0)); for (const x of d) w(49, x); }
  w(0, 'ENDTAB');
  const layers = []; for (const s of dw.sheets) { layers.push([layerName.get(s.id), s.hidden, LT_DXF[s.lt] || 'CONTINUOUS', s.cadColor || PEN_ACI[s.pen] || 7]); if (dw.ents.some((e) => e.sheet === s.id && e.t === 'hatch')) layers.push([hatchLayer(s.id), s.hidden, 'CONTINUOUS', 8]); }
  w(0, 'TABLE'); w(2, 'LAYER'); w(70, layers.length + 1);
  w(0, 'LAYER'); w(2, '0'); w(70, 0); w(62, 7); w(6, 'CONTINUOUS');
  for (const [n, hid, lt, c] of layers) { w(0, 'LAYER'); w(2, n); w(70, 0); w(62, hid ? -c : c); w(6, lt); }
  w(0, 'ENDTAB');
  w(0, 'TABLE'); w(2, 'STYLE'); w(70, 1); w(0, 'STYLE'); w(2, 'STANDARD'); w(70, 0); w(40, 0); w(41, 1); w(50, 0); w(71, 0); w(42, 0.2); w(3, 'txt'); w(4, ''); w(0, 'ENDTAB');
  w(0, 'ENDSEC');
  // ---- blocks (symbol geometry stays in drawing inches, scaled to file units) ----
  w(0, 'SECTION'); w(2, 'BLOCKS');
  for (const id of need) {
    const bn = blockName.get(id); w(0, 'BLOCK'); w(8, '0'); w(2, bn); w(70, 0); w(10, 0); w(20, 0); w(30, 0); w(3, bn);
    const P = (p) => ({ x: p.x * k, y: p.y * k });
    for (const e of syms[id].ents) write(e, '0', P, k, true);
    w(0, 'ENDBLK'); w(8, '0');
  }
  w(0, 'ENDSEC');
  // ---- entities ----
  w(0, 'SECTION'); w(2, 'ENTITIES');
  for (const e of dw.ents) { if (e.t === 'image') continue; const lay = layerName.get(e.sheet) || '0'; if (e.t === 'insert') { write({ ...e, m: { ...e.m, a: e.m.a, b: e.m.b, c: e.m.c, d: e.m.d } }, lay, X, k, false); continue; } write(e, lay, X, k, false); }
  w(0, 'ENDSEC'); w(0, 'EOF');
  return L.join('\n') + '\n';
}
export { UNIT_IN };
