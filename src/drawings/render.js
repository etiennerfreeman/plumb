// Rendering drawings: trace-paper canvas for the editor, and vector painting for sheets.
import { drawList, PENS, penById, LTYPES, TINTS, dashPolyline, textLines, P } from './geom.js';
import { FONT_STACK } from '../sheets/doc.js';

export const INK = '#26292c';
export const penMM = (pens, id) => (pens && pens[id] != null ? pens[id] : penById(id).mm);
const CAP = [1.1, 1.4, 1.8, 2.4, 3.2, 4.4];

// images (view screenshots) placed in drawings: decoded once, redraw when they arrive
const IMGS = new Map();
export function drawingImg(src) {
  let im = IMGS.get(src); if (im) return im;
  im = new Image(); im.onload = () => window.dispatchEvent(new Event('plumb-img')); im.src = src; IMGS.set(src, im); return im;
}
export function paintImages(g, list, X, z) {
  for (const it of list) {
    const im = drawingImg(it.src); if (!im.complete || !im.naturalWidth) continue;
    const o = X.s(it.p); g.save(); g.globalAlpha = it.op ?? 1; g.translate(o.x, o.y); g.rotate(-(it.rot || 0));
    g.drawImage(im, 0, -it.h * z, it.w * z, it.h * z); g.restore();
  }
}

// world (drawing inches, y up) -> screen px
export function viewXf(v) {
  return { x: (p) => v.W / 2 + (p.x - v.cx) * v.z, y: (p) => v.H / 2 - (p.y - v.cy) * v.z, s: (p) => ({ x: v.W / 2 + (p.x - v.cx) * v.z, y: v.H / 2 - (p.y - v.cy) * v.z }) };
}

// draw the drawing on a 2D canvas, sheet by sheet, washing each sheet of trace over the ones below
export function renderCanvas(g, dw, syms, v, S, pens, o = {}) {
  const X = viewXf(v);
  const list = drawList(dw, syms, S, { hidden: o.hidden });
  const visible = dw.sheets.filter((s) => !s.hidden);
  const tint = (s) => (TINTS.find((t) => t.id === s.tint) || TINTS.find((t) => t.id === 'white')).c;
  g.fillStyle = visible.length ? tint(visible[0]) : '#ffffff'; g.fillRect(0, 0, v.W, v.H);
  const by = new Map(visible.map((s) => [s.id, { strokes: [], fills: [], texts: [], images: [] }]));
  for (const k of ['strokes', 'fills', 'texts', 'images']) for (const it of list[k]) by.get(it.sheet)?.[k].push(it);
  visible.forEach((s, i) => {
    if (i > 0 && s.tint !== 'clear') { g.globalAlpha = 0.5; g.fillStyle = tint(s); g.fillRect(0, 0, v.W, v.H); g.globalAlpha = 1; }
    const L = by.get(s.id); if (L.images.length) paintImages(g, L.images, X, v.z); paintLists(g, L, X, v, S, pens, o.color || INK);
  });
}

export function linePx(pens, pen, S, z) {
  const mm = penMM(pens, pen); const rank = penById(pen).rank;
  const print = (mm / 25.4) * S * z;
  return Math.max(0.55, Math.min(print, CAP[rank]));
}

export function paintLists(g, L, X, v, S, pens, color) {
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const f of L.fills) {
    g.beginPath(); for (const l of f.loops) l.forEach((p, i) => (i ? g.lineTo(X.x(p), X.y(p)) : g.moveTo(X.x(p), X.y(p))));
    g.closePath(); g.fillStyle = f.color === '#1f2326' ? color : f.color; g.fill('evenodd');
  }
  // batch strokes by width + dash
  const groups = new Map();
  for (const s of L.strokes) {
    const w = linePx(pens, s.pen, S, v.z); const pat = LTYPES[s.lt]?.d; const dashPx = pat ? pat.map((d) => d * S * v.z) : null;
    const usePat = dashPx && dashPx.reduce((a, b) => a + b, 0) > 4 ? dashPx : null;
    const key = (s.hatch ? 'h' : '') + w.toFixed(2) + '|' + (usePat ? usePat.map((d) => d.toFixed(1)).join(',') : '');
    if (!groups.has(key)) groups.set(key, { w, dash: usePat, list: [] }); groups.get(key).list.push(s);
  }
  g.strokeStyle = color;
  for (const gr of groups.values()) {
    if (gr.list[0].hatch) g.globalAlpha = 0.55; else g.globalAlpha = 1;
    g.lineWidth = gr.w; g.setLineDash(gr.dash || []); g.beginPath();
    for (const s of gr.list) { s.pts.forEach((p, i) => (i ? g.lineTo(X.x(p), X.y(p)) : g.moveTo(X.x(p), X.y(p)))); }
    g.stroke();
  }
  g.setLineDash([]); g.globalAlpha = 1;
  g.fillStyle = color;
  for (const t of L.texts) {
    const px = t.size * S * v.z; if (px < 1.6) continue;
    g.save(); g.translate(X.x(t.p), X.y(t.p)); g.rotate(-(t.rot || 0));
    g.font = `400 ${px}px ${FONT_STACK(t.font || 'sans')}`; g.textAlign = t.align || 'left'; g.textBaseline = 'alphabetic';
    textLines(t).forEach((line, i) => g.fillText(line, 0, i * px * 1.45));
    g.restore();
  }
}

// ---------- vector painting for sheets (paper inches, y down) ----------
// it: sheet item { x, y, w, h, scale, cx, cy }; painter from sheets/paint.js
export function paintDrawingItem(Pn, it, dw, syms, pens) {
  const S = it.scale || dw.scale || 48;
  const list = drawList(dw, syms, S, { hidden: it.hidden, inView: it.id }); // (a callout isn't shown inside the view it points to)
  const box = { x0: it.x, y0: it.y, x1: it.x + it.w, y1: it.y + it.h };
  const toP = (p) => ({ x: it.x + it.w / 2 + (p.x - it.cx) / S, y: it.y + it.h / 2 - (p.y - it.cy) / S });
  const color = it.color || '#1d1f21';
  for (const im of list.images) paintSheetImage(Pn, im, toP, box, S);
  for (const f of list.fills) {
    for (const l of f.loops) { const pts = l.map(toP); if (f.callout || pts.every((p) => inBox(box, p))) Pn.poly(pts, { fill: f.color === '#1f2326' ? color : f.color, closed: true }); }
  }
  for (const s of list.strokes) {
    const sw = penMM(pens, s.pen) / 25.4; const pat = LTYPES[s.lt]?.d;
    const pts = s.pts.map(toP);
    const pieces = pat ? dashPolyline(pts, pat) : [pts];
    for (const pc of pieces) for (const run of s.callout ? [pc] : clipPolyline(pc, box)) Pn.poly(run, { stroke: color, sw, cap: 'round' }); // marks may reach past the frame
  }
  for (const t of list.texts) {
    const p = toP(t.p); if (!t.callout && !inBox(box, p)) continue;
    const ang = -((t.rot || 0) * 180) / Math.PI; const rad = (ang * Math.PI) / 180;
    textLines(t).forEach((line, i) => {
      const dy = i * t.size * 1.45; const q = { x: p.x - Math.sin(rad) * dy, y: p.y + Math.cos(rad) * dy };
      Pn.text(line, q.x, q.y, { font: t.font || 'sans', size: t.size, color, align: t.align || 'left', angle: ang });
    });
  }
}
// crop an image to the drawing frame on a sheet (unrotated images)
const CROPS = new Map();
function paintSheetImage(Pn, im, toP, box, S) {
  const el = drawingImg(im.src); if (!el.complete || !el.naturalWidth) return;
  const a = toP({ x: im.p.x, y: im.p.y + im.h }); const w = im.w / S, h = im.h / S; // paper rect (top-left)
  const x0 = Math.max(box.x0, a.x), y0 = Math.max(box.y0, a.y), x1 = Math.min(box.x1, a.x + w), y1 = Math.min(box.y1, a.y + h);
  if (x1 <= x0 || y1 <= y0) return;
  const full = x0 === a.x && y0 === a.y && x1 === a.x + w && y1 === a.y + h;
  if (full || im.rot) { Pn.image({ el, url: im.src, data: im.src, fmt: im.src.startsWith('data:image/png') ? 'PNG' : 'JPEG', alias: 'dimg-' + im.id }, a.x, a.y, w, h, { opacity: im.op }); return; }
  const sx = el.naturalWidth / w, sy = el.naturalHeight / h; const key = [im.id, x0 - a.x, y0 - a.y, x1 - x0, y1 - y0].map((v) => (typeof v === 'number' ? v.toFixed(3) : v)).join('|');
  let c = CROPS.get(key);
  if (!c) { const cw = Math.max(1, Math.round((x1 - x0) * sx)), ch = Math.max(1, Math.round((y1 - y0) * sy)); const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; cv.getContext('2d').drawImage(el, (x0 - a.x) * sx, (y0 - a.y) * sy, cw, ch, 0, 0, cw, ch); c = { el: cv, url: cv.toDataURL('image/jpeg', 0.9) }; CROPS.set(key, c); }
  Pn.image({ el: c.el, url: c.url, data: c.url, fmt: 'JPEG', alias: 'dimgc-' + key }, x0, y0, x1 - x0, y1 - y0, { opacity: im.op });
}
const inBox = (b, p) => p.x >= b.x0 - 1e-6 && p.x <= b.x1 + 1e-6 && p.y >= b.y0 - 1e-6 && p.y <= b.y1 + 1e-6;
// Liang-Barsky clipping of a polyline into runs inside the box
export function clipPolyline(pts, b) {
  const runs = []; let cur = null;
  for (let i = 0; i < pts.length - 1; i++) {
    const c = clipSeg(pts[i], pts[i + 1], b);
    if (!c) { if (cur) { runs.push(cur); cur = null; } continue; }
    if (cur && Math.hypot(cur[cur.length - 1].x - c[0].x, cur[cur.length - 1].y - c[0].y) < 1e-9) cur.push(c[1]);
    else { if (cur) runs.push(cur); cur = [c[0], c[1]]; }
    if (c[2]) { runs.push(cur); cur = null; }
  }
  if (cur) runs.push(cur);
  return runs;
}
function clipSeg(a, bp, b) {
  let t0 = 0, t1 = 1; const dx = bp.x - a.x, dy = bp.y - a.y;
  for (const [p, q] of [[-dx, a.x - b.x0], [dx, b.x1 - a.x], [-dy, a.y - b.y0], [dy, b.y1 - a.y]]) {
    if (Math.abs(p) < 1e-12) { if (q < 0) return null; continue; }
    const r = q / p; if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return [{ x: a.x + dx * t0, y: a.y + dy * t0 }, { x: a.x + dx * t1, y: a.y + dy * t1 }, t1 < 1 - 1e-9];
}
export { PENS, P };

// ---------- marker-style raster for sheets ----------
import { renderMarker } from './marker.js';
const mkCache = new Map();
export function drawingKey(dw) { return JSON.stringify([dw.ents, dw.sheets, dw.marker || null, dw.plantTags || false]); }
export function markerRaster(it, dw, syms, ppi, envKey = '') {
  const S = it.scale || dw.scale || 48;
  while (it.w * it.h * ppi * ppi > 30e6 && ppi > 24) ppi *= 0.85;
  const W = Math.max(1, Math.round(it.w * ppi)), H = Math.max(1, Math.round(it.h * ppi));
  const key = [drawingKey(dw), envKey, S, it.w, it.h, it.cx, it.cy, (it.hidden || []).join(','), W, H, it.shadows === false ? 0 : 1, it.paper === false ? 'clear' : ''].join('|');
  const hit = mkCache.get(it.id); if (hit && hit.key === key) return hit;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const k = W / it.w;
  renderMarker(g, dw, syms, S, { x: (p) => (it.w / 2 + (p.x - it.cx) / S) * k, y: (p) => (it.h / 2 - (p.y - it.cy) / S) * k, k: k / S }, { W, H, hidden: it.hidden, paper: it.paper === false ? false : '#ffffff', settings: it.shadows === false ? { shadow: 0 } : undefined });
  const out = { key, canvas: c, _url: null, get url() { return this._url || (this._url = c.toDataURL('image/jpeg', 0.9)); } };
  mkCache.set(it.id, out); return out;
}
