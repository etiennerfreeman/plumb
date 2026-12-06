// Painting sheet items through one small interface, implemented for SVG (screen), Canvas (PNG) and jsPDF (PDF).
// All coordinates are paper inches, y down.
import { FONTS, FONT_STACK, layoutText, resolveFields, scaleLabel, itemBox, vtypeName } from './doc.js';
import { formatLength, units } from '../units.js';
import { textureCanvas } from '../textures.js';

const escX = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fix = (v) => +v.toFixed(4);
export const asciiFor = (font, s) => (FONTS[font]?.ascii ? s.replace(/′/g, "'").replace(/″/g, '"') : s);

export class SvgPainter {
  constructor() { this.out = []; }
  push(s) { this.out.push(s); }
  group(opacity, fn) { this.push(`<g opacity="${opacity}">`); fn(); this.push('</g>'); }
  rect(x, y, w, h, o = {}) {
    this.push(`<rect x="${fix(x)}" y="${fix(y)}" width="${fix(Math.max(0, w))}" height="${fix(Math.max(0, h))}"${o.radius ? ` rx="${fix(o.radius)}"` : ''} fill="${o.fill || 'none'}"${o.stroke ? ` stroke="${o.stroke}" stroke-width="${fix(o.sw || 0.01)}"` : ''}${o.opacity != null && o.opacity < 1 ? ` opacity="${o.opacity}"` : ''}/>`);
  }
  poly(pts, o = {}) {
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${fix(p.x)} ${fix(p.y)}`).join('') + (o.closed ? 'Z' : '');
    this.push(`<path d="${d}" fill="${o.fill || 'none'}"${o.stroke ? ` stroke="${o.stroke}" stroke-width="${fix(o.sw || 0.01)}" stroke-linecap="${o.cap || 'butt'}" stroke-linejoin="round"` : ''}${o.dash ? ` stroke-dasharray="${o.dash.map(fix).join(' ')}"` : ''}/>`);
  }
  circle(cx, cy, r, o = {}) { this.push(`<circle cx="${fix(cx)}" cy="${fix(cy)}" r="${fix(r)}" fill="${o.fill || 'none'}"${o.stroke ? ` stroke="${o.stroke}" stroke-width="${fix(o.sw || 0.01)}"` : ''}/>`); }
  text(str, x, y, o) {
    const anchor = o.align === 'center' ? 'middle' : o.align === 'right' ? 'end' : 'start';
    const tr = o.angle ? ` transform="rotate(${fix(o.angle)} ${fix(x)} ${fix(y)})"` : '';
    this.push(`<text x="${fix(x)}" y="${fix(y)}" font-family='${FONT_STACK(o.font)}' font-size="${fix(o.size)}" font-weight="${o.bold && FONTS[o.font]?.bold ? 600 : 400}" fill="${o.color || '#000'}" text-anchor="${anchor}" xml:space="preserve"${tr}>${escX(asciiFor(o.font, str))}</text>`);
  }
  image(src, x, y, w, h, o = {}) {
    const url = src.url || src.data; if (!url) return;
    const img = `<image href="${escX(url)}" x="${fix(x)}" y="${fix(y)}" width="${fix(w)}" height="${fix(h)}" preserveAspectRatio="none"${o.opacity != null && o.opacity < 1 ? ` opacity="${o.opacity}"` : ''}/>`;
    if (o.clip) { const c = o.clip; this.push(`<svg x="${fix(c.x)}" y="${fix(c.y)}" width="${fix(c.w)}" height="${fix(c.h)}" viewBox="${fix(c.x)} ${fix(c.y)} ${fix(c.w)} ${fix(c.h)}" overflow="hidden">${img}</svg>`); }
    else this.push(img);
  }
  toString() { return this.out.join(''); }
}

export class CanvasPainter {
  constructor(ctx, ppi) { this.g = ctx; this.k = ppi; }
  group(opacity, fn) { this.g.save(); this.g.globalAlpha *= opacity; fn(); this.g.restore(); }
  _stroke(o) { const g = this.g; if (o.dash) g.setLineDash(o.dash.map((d) => d * this.k)); g.lineWidth = (o.sw || 0.01) * this.k; g.strokeStyle = o.stroke; g.lineCap = o.cap || 'butt'; g.lineJoin = 'round'; g.stroke(); g.setLineDash([]); }
  rect(x, y, w, h, o = {}) {
    const g = this.g, k = this.k; g.save(); if (o.opacity != null) g.globalAlpha *= o.opacity;
    g.beginPath(); if (o.radius && g.roundRect) g.roundRect(x * k, y * k, w * k, h * k, o.radius * k); else g.rect(x * k, y * k, w * k, h * k);
    if (o.fill) { g.fillStyle = o.fill; g.fill(); } if (o.stroke) this._stroke(o); g.restore();
  }
  poly(pts, o = {}) {
    const g = this.g, k = this.k; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x * k, p.y * k) : g.moveTo(p.x * k, p.y * k))); if (o.closed) g.closePath();
    if (o.fill) { g.fillStyle = o.fill; g.fill(); } if (o.stroke) this._stroke(o);
  }
  circle(cx, cy, r, o = {}) { const g = this.g, k = this.k; g.beginPath(); g.arc(cx * k, cy * k, r * k, 0, Math.PI * 2); if (o.fill) { g.fillStyle = o.fill; g.fill(); } if (o.stroke) this._stroke(o); }
  text(str, x, y, o) {
    const g = this.g, k = this.k; g.save();
    g.font = `${o.bold && FONTS[o.font]?.bold ? 600 : 400} ${o.size * k}px ${FONT_STACK(o.font)}`; g.fillStyle = o.color || '#000';
    g.textAlign = o.align || 'left'; g.textBaseline = 'alphabetic';
    g.translate(x * k, y * k); if (o.angle) g.rotate((o.angle * Math.PI) / 180);
    g.fillText(asciiFor(o.font, str), 0, 0); g.restore();
  }
  image(src, x, y, w, h, o = {}) {
    if (!src.el) return; const g = this.g, k = this.k; g.save(); if (o.opacity != null) g.globalAlpha *= o.opacity;
    if (o.clip) { g.beginPath(); g.rect(o.clip.x * k, o.clip.y * k, o.clip.w * k, o.clip.h * k); g.clip(); }
    g.drawImage(src.el, x * k, y * k, w * k, h * k); g.restore();
  }
}

export class PdfPainter {
  constructor(pdf) { this.d = pdf; this.alpha = 1; }
  _col(c) { return c || '#000000'; }
  group(opacity, fn) { const prev = this.alpha; this.alpha *= opacity; this._gs(); fn(); this.alpha = prev; this._gs(); }
  _gs(a = this.alpha) { this.d.setGState(new this.d.GState({ opacity: a, 'stroke-opacity': a })); }
  _style(o) {
    if (o.fill) this.d.setFillColor(o.fill);
    if (o.stroke) { this.d.setDrawColor(o.stroke); this.d.setLineWidth(o.sw || 0.01); this.d.setLineDashPattern(o.dash || [], 0); this.d.setLineCap(o.cap === 'round' ? 'round' : 'butt'); this.d.setLineJoin('round'); }
    return o.fill && o.stroke ? 'FD' : o.fill ? 'F' : 'S';
  }
  rect(x, y, w, h, o = {}) {
    if (!o.fill && !o.stroke) return;
    if (o.opacity != null && o.opacity < 1) this._gs(this.alpha * o.opacity);
    const st = this._style(o);
    if (o.radius) this.d.roundedRect(x, y, w, h, o.radius, o.radius, st); else this.d.rect(x, y, w, h, st);
    if (o.opacity != null && o.opacity < 1) this._gs();
  }
  poly(pts, o = {}) {
    if (pts.length < 2 || (!o.fill && !o.stroke)) return;
    const st = this._style(o); const segs = [];
    for (let i = 1; i < pts.length; i++) segs.push([pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y]);
    this.d.lines(segs, pts[0].x, pts[0].y, [1, 1], st, !!o.closed);
    this.d.setLineDashPattern([], 0);
  }
  circle(cx, cy, r, o = {}) { const st = this._style(o); this.d.circle(cx, cy, r, st); }
  text(str, x, y, o) {
    const d = this.d; d.setFont(o.font in FONTS ? o.font : 'sans', o.bold && FONTS[o.font]?.bold ? 'bold' : 'normal');
    d.setFontSize(o.size * 72); d.setTextColor(this._col(o.color));
    d.text(asciiFor(o.font, str), x, y, { align: o.align || 'left', baseline: 'alphabetic', angle: o.angle ? -o.angle : 0 });
  }
  image(src, x, y, w, h, o = {}) {
    if (!src.data) return;
    if (o.opacity != null && o.opacity < 1) this._gs(this.alpha * o.opacity);
    this.d.addImage(src.data, src.fmt || 'PNG', x, y, w, h, src.alias, src.fmt === 'PNG' ? 'FAST' : undefined);
    if (o.opacity != null && o.opacity < 1) this._gs();
  }
}

// ---------- shared image sources ----------
const imgEls = new Map();
export function imageEl(url, onload) {
  if (imgEls.has(url)) return imgEls.get(url);
  const im = new Image(); im.onload = () => onload && onload(); im.src = url; imgEls.set(url, im); return im;
}
export function loadImage(url) { return new Promise((res) => { const im = imageEl(url); if (im.complete && im.naturalWidth) res(im); else { im.addEventListener('load', () => res(im), { once: true }); im.addEventListener('error', () => res(im), { once: true }); } }); }
const swatchSrc = new Map();
export function materialSwatch(m) {
  const key = m.id + (m.img ? m.img.length : '') + (m.color || '');
  if (swatchSrc.has(key)) return swatchSrc.get(key);
  let src = null;
  if (m.gen || m.img) {
    const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d');
    if (m.gen) g.drawImage(textureCanvas(m), 0, 0, 512 * 0.6, 512 * 0.6, 0, 0, 96, 96);
    else { const im = imageEl(m.img); if (im.complete) g.drawImage(im, 0, 0, 96, 96); }
    const data = c.toDataURL('image/jpeg', 0.9);
    src = { el: c, url: data, data, fmt: 'JPEG', alias: 'sw-' + m.id };
  }
  swatchSrc.set(key, src); return src;
}

// ---------- item geometry helpers ----------
export function arrowHead(P, tip, from, size, color) {
  const dx = tip.x - from.x, dy = tip.y - from.y; const L = Math.hypot(dx, dy) || 1; const ux = dx / L, uy = dy / L;
  const b = { x: tip.x - ux * size, y: tip.y - uy * size };
  P.poly([tip, { x: b.x - uy * size * 0.35, y: b.y + ux * size * 0.35 }, { x: b.x + uy * size * 0.35, y: b.y - ux * size * 0.35 }], { fill: color, closed: true });
}

export function usedMaterials(model) {
  const ids = new Set();
  for (const d of model.defs.values()) {
    if (d.id !== 'root' && !instUsed(model, d.id)) continue;
    for (const f of d.mesh.f.values()) { if (f.mat) ids.add(f.mat); }
    for (const i of d.insts) if (i.mat && !i.hidden) ids.add(i.mat);
  }
  return [...model.materials.values()].filter((m) => ids.has(m.id));
}
function instUsed(model, defId) { let u = false; model.walk((i) => { if (i.def === defId && !i.hidden) u = true; return !i.hidden; }); return u; }

export function legendLayout(it, mats) {
  const fs = (it.size || 8) / 72; const sw = fs * 2.2; const rowH = sw * 1.35; const cols = Math.max(1, it.cols || 1);
  const titleH = it.title ? fs * 2.4 : 0; const rows = Math.ceil(mats.length / cols) || 1;
  return { fs, sw, rowH, cols, titleH, h: titleH + rows * rowH, colW: it.w / cols };
}

export function scheduleLayout(it, n) {
  const fs = (it.size || 7.5) / 72; const rowH = fs * 2.1; const titleH = it.title ? fs * 2.4 : 0;
  const cols = [{ label: 'Key', w: 0.15 }, { label: 'Qty', w: 0.08, right: true }, { label: 'Common name', w: 0.3 }, { label: 'Botanical name', w: 0.31 }, { label: 'Mature size', w: 0.16 }];
  return { fs, rowH, titleH, cols, h: titleH + rowH * (n + 1) };
}
// estimate / takeoff table: lines come from the sheet editor (computeTakeoff)
export function estimateLayout(it, n) {
  const fs = (it.size || 7.5) / 72; const rowH = fs * 2.1; const titleH = it.title ? fs * 2.4 : 0;
  const cols = it.prices === false ? [{ label: 'Item', w: 0.7 }, { label: 'Qty', w: 0.15, right: true }, { label: 'Unit', w: 0.15 }]
    : [{ label: 'Item', w: 0.44 }, { label: 'Qty', w: 0.11, right: true }, { label: 'Unit', w: 0.08 }, { label: 'Unit cost', w: 0.17, right: true }, { label: 'Total', w: 0.2, right: true }];
  return { fs, rowH, titleH, cols, h: titleH + rowH * (n + 1) };
}
export function scalebarSpec(it, S) {
  const metric = ['mm', 'cm', 'm'].includes(units.format);
  const unitIn = metric ? 39.3701 : 12;
  const maxModel = (it.w * S) / unitIn; // in feet or meters
  const nice = metric ? [0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 250, 500] : [0.5, 1, 2, 4, 5, 8, 10, 16, 20, 25, 40, 50, 100, 200, 250, 500, 1000];
  let step = nice[0]; for (const n of nice) if (n * 4 <= maxModel) step = n;
  const segs = 4; const segPaper = (step * unitIn) / S;
  return { step, segs, segPaper, unit: metric ? ' m' : '′', metric };
}

// ---------- painting ----------
// C: { model, resolve(str), viewSrc(it), point(anchor) -> {x,y}, dimValue(it, a, b), viewById(id) }
// a typed view's title, US style: the view number in a circle, the title on a heavy line running out from it, and
// the scale under the line. (The sheet number is left out: it's the sheet you're looking at. Split bubbles with a
// sheet number are for callouts pointing here from elsewhere.)
export const TITLE_H = 0.62; // paper inches below the view
export const TITLE_R = 0.2;
export const titleBubble = (it) => ({ x: it.x + TITLE_R, y: it.y + it.h + 0.1 + TITLE_R, r: TITLE_R });
export function viewTitle(P, it, C, scaleTxt) {
  const ink = '#1f2120'; const { x: cx, y: cy, r } = titleBubble(it);
  const raw = it.caption ? C.resolve(it.caption) : ''; const title = (raw.replace(/\s*[-–—,:|]?\s*\{scale\}/gi, '').trim() || vtypeName(it.vtype)).toUpperCase();
  const fs = 10 / 72; const x0 = cx + r + 0.08; const len = Math.max(1.6, title.length * fs * 0.62 + 0.15);
  P.circle(cx, cy, r, { stroke: ink, sw: 1 / 72 });
  const vn = String(it.vnum || '?'); const ns = Math.min(12 / 72, (r * 1.7) / Math.max(1, vn.length * 0.62)); // long numbers shrink to fit
  P.text(vn, cx, cy + ns * 0.36, { font: 'sans', size: ns, bold: true, color: ink, align: 'center' });
  P.poly([{ x: cx + r, y: cy }, { x: x0 + len, y: cy }], { stroke: ink, sw: 1.6 / 72 });
  P.text(title, x0, cy - 0.06, { font: 'sans', size: fs, bold: true, color: ink });
  if (scaleTxt) P.text(`SCALE: ${scaleTxt}`.toUpperCase(), x0, cy + 0.13, { font: 'sans', size: 7 / 72, color: '#3b3f3d' });
}

export function paintItem(P, it, C) {
  switch (it.type) {
    case 'rect': P.rect(it.x, it.y, it.w, it.h, { fill: it.fill || null, stroke: it.stroke || null, sw: (it.sw ?? 0.75) / 72, radius: it.radius || 0, opacity: it.opacity ?? 1 }); break;
    case 'line': {
      const sw = (it.sw ?? 1) / 72; const pts = it.pts;
      P.poly(pts, { stroke: it.stroke || '#222', sw, dash: it.dash ? [sw * 6, sw * 4] : null, cap: 'round' });
      const ah = Math.max(0.06, sw * 7);
      if (it.arrow === 'end' || it.arrow === 'both') arrowHead(P, pts[pts.length - 1], pts[pts.length - 2], ah, it.stroke || '#222');
      if (it.arrow === 'both') arrowHead(P, pts[0], pts[1], ah, it.stroke || '#222');
      break;
    }
    case 'text': {
      const L = layoutText(it, C.resolve(it.text || ''));
      for (const l of L.lines) P.text(l.text, l.x, l.y, { font: L.ts.font, size: L.size, bold: L.ts.bold, color: L.ts.color, align: L.ts.align });
      break;
    }
    case 'image': {
      if (!it.src) break;
      P.image({ url: it.src, data: it.src, fmt: it.src.startsWith('data:image/png') ? 'PNG' : 'JPEG', el: imageEl(it.src, C.redraw), alias: 'img-' + it.id }, it.x, it.y, it.w, it.h, { opacity: it.opacity ?? 1 });
      break;
    }
    case 'view': {
      const src = C.viewSrc(it);
      if (src) {
        // an image rendered for an earlier crop of the same camera frame: keep it where the frame is on the page, clipped to the box
        const r = src.rect, f = it.crop ? { w: it.crop.w, h: it.crop.h, x: it.crop.x, y: it.crop.y } : { w: it.w, h: it.h, x: 0, y: 0 };
        if (r && Math.abs(r.fw - f.w) < 1e-6 && Math.abs(r.fh - f.h) < 1e-6 && (Math.abs(r.x - f.x) > 1e-6 || Math.abs(r.y - f.y) > 1e-6 || Math.abs(r.w - it.w) > 1e-6 || Math.abs(r.h - it.h) > 1e-6)) {
          const ox = it.x - f.x, oy = it.y - f.y;
          P.image(src, ox + r.x, oy + r.y, r.w, r.h, { clip: { x: it.x, y: it.y, w: it.w, h: it.h } });
        } else P.image(src, it.x, it.y, it.w, it.h);
      }
      else if (C.placeholders) { P.rect(it.x, it.y, it.w, it.h, { fill: '#eef0ec' }); P.text('Rendering view…', it.x + it.w / 2, it.y + it.h / 2, { font: 'sans', size: 0.13, color: '#8b928d', align: 'center' }); }
      if (it.frame) P.rect(it.x, it.y, it.w, it.h, { stroke: '#2a2c2b', sw: 0.75 / 72 });
      if (it.vtype) viewTitle(P, it, C, it.scale ? scaleLabel(it.scale) : 'Not to scale');
      else if (it.caption) {
        const cap = C.resolve(it.caption).replace(/\{scale\}/gi, it.scale ? scaleLabel(it.scale) : 'Not to scale');
        P.text(cap.toUpperCase(), it.x, it.y + it.h + 0.2, { font: 'sans', size: 8 / 72, bold: true, color: '#2a2c2b' });
        if (it.scale) P.text(scaleLabel(it.scale), it.x, it.y + it.h + 0.34, { font: 'sans', size: 7 / 72, color: '#5d625f' });
      }
      break;
    }
    case 'drawing': {
      if (C.paintDrawing) C.paintDrawing(P, it);
      if (it.frame) P.rect(it.x, it.y, it.w, it.h, { stroke: '#2a2c2b', sw: 0.75 / 72 });
      if (it.vtype) viewTitle(P, it, C, scaleLabel(it.scale || 48));
      else if (it.caption) {
        P.text(C.resolve(it.caption).toUpperCase(), it.x, it.y + it.h + 0.2, { font: 'sans', size: 8 / 72, bold: true, color: '#2a2c2b' });
        P.text(scaleLabel(it.scale || 48), it.x, it.y + it.h + 0.34, { font: 'sans', size: 7 / 72, color: '#5d625f' });
      }
      break;
    }
    case 'label': {
      const a = C.point(it.pts[0]), e = it.pts[1]; const col = it.color || '#222'; const sw = 0.75 / 72;
      const right = e.x >= a.x; const land = 0.14; const end = { x: e.x + (right ? land : -land), y: e.y };
      P.poly([a, e, end], { stroke: col, sw });
      if (it.head === 'dot') P.circle(a.x, a.y, 0.03, { fill: col }); else arrowHead(P, a, e, 0.09, col);
      const t = { ...it, x: 0, y: 0, w: it.tw || 0, align: right ? 'left' : 'right' };
      const L0 = layoutText(t, C.resolve(it.text || ''));
      const x0 = right ? end.x + 0.05 : end.x - 0.05 - L0.w; const y0 = e.y - L0.h / 2;
      const L = layoutText({ ...t, x: x0, y: y0, w: L0.w }, C.resolve(it.text || ''));
      for (const l of L.lines) P.text(l.text, l.x, l.y, { font: L.ts.font, size: L.size, bold: L.ts.bold, color: L.ts.color, align: L.ts.align });
      break;
    }
    case 'dim': {
      const a = C.point(it.a), b = C.point(it.b); const col = it.color || '#222'; const sw = 0.6 / 72;
      const g = dimGeom(a, b, it.dir, it.off ?? 0.3); if (!g || g.len < 1e-4) break;
      const ux = g.u.x, uy = g.u.y, nx = g.n.x, ny = g.n.y; const { A2, B2 } = g; const dx = ux, dy = uy;
      const ext = 0.07;
      for (const [p, q, o] of [[a, A2, g.offA], [b, B2, g.offB]]) { const sg = Math.sign(o) || 1; const gap = Math.min(0.05, Math.abs(o) * 0.3); P.poly([{ x: p.x + nx * gap * sg, y: p.y + ny * gap * sg }, { x: q.x + nx * ext * sg, y: q.y + ny * ext * sg }], { stroke: col, sw }); }
      P.poly([{ x: A2.x - ux * 0.06, y: A2.y - uy * 0.06 }, { x: B2.x + ux * 0.06, y: B2.y + uy * 0.06 }], { stroke: col, sw });
      if (it.head === 'arrow') { arrowHead(P, A2, B2, 0.08, col); arrowHead(P, B2, A2, 0.08, col); }
      else { const t = 0.055; for (const p of [A2, B2]) P.poly([{ x: p.x - (ux + nx) * t, y: p.y - (uy + ny) * t }, { x: p.x + (ux + nx) * t, y: p.y + (uy + ny) * t }], { stroke: col, sw: sw * 2.2 }); }
      void dx; void dy;
      const L = dimLabel(it, a, b, C); if (!L) break;
      P.text(L.text, L.x, L.y, { font: it.font || 'sans', size: L.size, color: col, align: 'center', angle: L.ang });
      break;
    }
    case 'plants': {
      const rows = C.plantRows ? C.plantRows(it) : []; const Lo = scheduleLayout(it, rows.length); const col = '#2a2c2b';
      if (it.title) P.text(it.title.toUpperCase(), it.x, it.y + Lo.fs * 1.2, { font: 'sans', size: Lo.fs * 0.85, bold: true, color: '#5d625f' });
      const y0 = it.y + Lo.titleH; let x = it.x; const xs = Lo.cols.map((c) => { const v = x; x += c.w * it.w; return v; });
      Lo.cols.forEach((c, i) => P.text(c.label.toUpperCase(), xs[i] + (c.right ? c.w * it.w - Lo.fs * 0.4 : 0), y0 + Lo.rowH * 0.68, { font: 'sans', size: Lo.fs * 0.8, bold: true, color: col, align: c.right ? 'right' : 'left' }));
      P.poly([{ x: it.x, y: y0 + Lo.rowH }, { x: it.x + it.w, y: y0 + Lo.rowH }], { stroke: col, sw: 0.9 / 72 });
      if (!rows.length) { P.text('Place plants in a drawing to list them here', it.x, y0 + Lo.rowH * 1.7, { font: 'sans', size: Lo.fs, color: '#8b928d' }); break; }
      rows.forEach((r, j) => {
        const y = y0 + Lo.rowH * (j + 1);
        const vals = [r.code, String(r.qty), r.name, r.bot, r.size];
        Lo.cols.forEach((c, i) => P.text(vals[i] || '', xs[i] + (c.right ? c.w * it.w - Lo.fs * 0.4 : 0), y + Lo.rowH * 0.68, { font: 'sans', size: Lo.fs, color: col, align: c.right ? 'right' : 'left', bold: i === 0 }));
        P.poly([{ x: it.x, y: y + Lo.rowH }, { x: it.x + it.w, y: y + Lo.rowH }], { stroke: '#b9bcb6', sw: 0.4 / 72 });
      });
      break;
    }
    case 'estimate': {
      const lines = C.estimateLines ? C.estimateLines(it) : []; const Lo = estimateLayout(it, Math.max(1, lines.length)); const col = '#2a2c2b';
      if (it.title) P.text(it.title.toUpperCase(), it.x, it.y + Lo.fs * 1.2, { font: 'sans', size: Lo.fs * 0.85, bold: true, color: '#5d625f' });
      const y0 = it.y + Lo.titleH; let x = it.x; const xs = Lo.cols.map((c) => { const v = x; x += c.w * it.w; return v; });
      const cellX = (c, i) => xs[i] + (c.right ? c.w * it.w - Lo.fs * 0.4 : 0);
      Lo.cols.forEach((c, i) => P.text(c.label.toUpperCase(), cellX(c, i), y0 + Lo.rowH * 0.68, { font: 'sans', size: Lo.fs * 0.8, bold: true, color: col, align: c.right ? 'right' : 'left' }));
      P.poly([{ x: it.x, y: y0 + Lo.rowH }, { x: it.x + it.w, y: y0 + Lo.rowH }], { stroke: col, sw: 0.9 / 72 });
      if (!lines.length) { P.text('Place plants, objects or hatches to list them here', it.x, y0 + Lo.rowH * 1.7, { font: 'sans', size: Lo.fs, color: '#8b928d' }); break; }
      lines.forEach((ln, j) => {
        const y = y0 + Lo.rowH * (j + 1); const bold = ln.kind !== 'row';
        if (ln.kind === 'head') P.text(ln.cells[0].toUpperCase(), it.x, y + Lo.rowH * 0.72, { font: 'sans', size: Lo.fs * 0.82, bold: true, color: '#5d625f' });
        else Lo.cols.forEach((c, i) => { const v = ln.cells[i]; if (v) P.text(String(v), cellX(c, i), y + Lo.rowH * 0.68, { font: 'sans', size: Lo.fs, color: col, align: c.right ? 'right' : 'left', bold }); });
        const next = lines[j + 1];
        if (ln.kind === 'total') P.poly([{ x: it.x, y: y }, { x: it.x + it.w, y: y }], { stroke: col, sw: 0.9 / 72 });
        else if (!next || next.kind !== 'head') P.poly([{ x: it.x, y: y + Lo.rowH }, { x: it.x + it.w, y: y + Lo.rowH }], { stroke: '#b9bcb6', sw: 0.4 / 72 });
      });
      break;
    }
    case 'legend': {
      const mats = usedMaterials(C.model); const Lo = legendLayout(it, mats); const col = '#2a2c2b';
      if (it.title) P.text((it.title || '').toUpperCase(), it.x, it.y + Lo.fs * 1.2, { font: 'sans', size: Lo.fs * 0.85, bold: true, color: '#5d625f' });
      if (!mats.length) { P.text('Paint the model to list its materials here', it.x, it.y + Lo.titleH + Lo.fs, { font: 'sans', size: Lo.fs, color: '#8b928d' }); break; }
      mats.forEach((m, i) => {
        const c = i % Lo.cols, r = Math.floor(i / Lo.cols); const x = it.x + c * Lo.colW, y = it.y + Lo.titleH + r * Lo.rowH;
        const src = materialSwatch(m);
        if (src) P.image(src, x, y, Lo.sw, Lo.sw); else P.rect(x, y, Lo.sw, Lo.sw, { fill: m.color });
        P.rect(x, y, Lo.sw, Lo.sw, { stroke: '#9a9a96', sw: 0.4 / 72 });
        P.text(m.name, x + Lo.sw + Lo.fs * 0.7, y + Lo.sw / 2 + Lo.fs * 0.35, { font: 'sans', size: Lo.fs, color: col });
      });
      break;
    }
    case 'north': {
      const s = it.w; const cx = it.x + s / 2, cy = it.y + s * 0.58; const r = s * 0.36; const col = '#222';
      const rot = ((it.rot || 0) * Math.PI) / 180; const R = (x, y) => ({ x: cx + x * Math.cos(rot) - y * Math.sin(rot), y: cy + x * Math.sin(rot) + y * Math.cos(rot) });
      P.circle(cx, cy, r, { stroke: col, sw: 0.75 / 72 });
      const tip = R(0, -r * 1.05), bl = R(-r * 0.38, r * 0.62), br = R(r * 0.38, r * 0.62), mid = R(0, r * 0.3);
      P.poly([tip, bl, mid], { fill: col, closed: true }); P.poly([tip, br, mid], { fill: '#ffffff', stroke: col, sw: 0.6 / 72, closed: true });
      const np = R(0, -r * 1.42);
      P.text('N', np.x, np.y + s * 0.07, { font: 'sans', size: s * 0.2, bold: true, color: col, align: 'center' });
      break;
    }
    case 'scalebar': {
      const v = C.viewById(it.view); const col = '#222';
      if (!v || !v.scale) { P.text('Scale bar: choose a view with a set scale', it.x, it.y + 0.15, { font: 'sans', size: 7 / 72, color: '#8b928d' }); break; }
      const sp = scalebarSpec(it, v.scale); const h = 0.07; const y = it.y + 0.16;
      P.text(scaleLabel(v.scale).toUpperCase(), it.x, it.y + 0.09, { font: 'sans', size: 6.5 / 72, bold: true, color: '#5d625f' });
      for (let i = 0; i < sp.segs; i++) P.rect(it.x + i * sp.segPaper, y, sp.segPaper, h, { fill: i % 2 ? '#ffffff' : col, stroke: col, sw: 0.5 / 72 });
      for (let i = 0; i <= sp.segs; i++) {
        const val = +(sp.step * i).toFixed(2);
        P.text(i === sp.segs ? `${val}${sp.unit}` : String(val), it.x + i * sp.segPaper, y + h + 0.13, { font: 'sans', size: 6.5 / 72, color: col, align: 'center' });
      }
      break;
    }
  }
}

// dimension geometry on paper. dir: 'aligned' (point to point), 'h' (horizontal distance) or 'v' (vertical distance)
export function dimGeom(a, b, dir, off = 0.3) {
  const dx = b.x - a.x, dy = b.y - a.y; const L = Math.hypot(dx, dy); if (L < 1e-4) return null;
  const u = dir === 'h' ? { x: Math.sign(dx) || 1, y: 0 } : dir === 'v' ? { x: 0, y: Math.sign(dy) || 1 } : { x: dx / L, y: dy / L };
  const n = { x: -u.y, y: u.x };
  const offB = off + (a.x - b.x) * n.x + (a.y - b.y) * n.y; // the dimension line is one straight line; b's extension may be longer
  const A2 = { x: a.x + n.x * off, y: a.y + n.y * off }, B2 = { x: b.x + n.x * offB, y: b.y + n.y * offB };
  return { u, n, A2, B2, offA: off, offB, len: Math.abs(dx * u.x + dy * u.y) };
}
// what a dimension says, like LayOut: "<>" stands for the measured length, so "<> TYP." or "≈ <>"
// keep measuring; text without "<>" replaces the measurement (it stops updating). Empty = just the measurement.
export function dimText(raw, measured) { if (!raw || raw.trim() === '<>') return measured; return raw.replace(/<>/g, measured); }
export const dimIsOverridden = (raw) => !!raw && raw.trim() !== '' && !raw.includes('<>');
// where the text sits: on the outside of the dimension line, reading upward; tpos slides it along the line (0.5 = middle)
export function dimLabel(it, a, b, C) {
  const g = dimGeom(a, b, it.dir, it.off ?? 0.3); if (!g || g.len < 1e-4) return null;
  let ang = (Math.atan2(g.u.y, g.u.x) * 180) / Math.PI;
  // text reads left to right, or bottom to top on (nearly) vertical dimensions, never upside down
  if (ang > 89 || ang <= -91) ang += ang > 0 ? -180 : 180;
  const r = (ang * Math.PI) / 180; const up = { x: Math.sin(r), y: -Math.cos(r) };
  // the text goes on the outside of the dimension line, away from what's measured (the way the extension lines run)
  const sg = Math.sign(it.off ?? 0.3) || 1; const away = { x: g.n.x * sg, y: g.n.y * sg };
  const size = (it.size || 8) / 72; const gap = size * 0.35, cap = size * 0.72;
  // glyphs grow toward the text's "up": if that points back at the drawing, set the baseline a text-height further out
  const baseOff = up.x * away.x + up.y * away.y > 0 ? gap : gap + cap;
  const t = it.tpos ?? 0.5;
  const mx = g.A2.x + (g.B2.x - g.A2.x) * t, my = g.A2.y + (g.B2.y - g.A2.y) * t;
  const bx = mx + away.x * baseOff, by = my + away.y * baseOff;
  const measured = C ? C.dimValue(it, a, b) : '';
  const text = C ? C.resolve(dimText(it.text, measured)) : '';
  return { x: bx, y: by, cx: bx + up.x * cap * 0.5, cy: by + up.y * cap * 0.5, ang, up, away, size, text, measured, g };
}

// which kind of dimension the cursor asks for, like AutoCAD's DIMLINEAR: above or below the two points → horizontal,
// beside them → vertical, out past a corner (the aligned side) → point to point
export function dimDirFor(a, b, p) {
  const tol = 1e-3; if (Math.abs(b.x - a.x) < tol || Math.abs(b.y - a.y) < tol) return 'aligned';
  const inX = p.x > Math.min(a.x, b.x) && p.x < Math.max(a.x, b.x), inY = p.y > Math.min(a.y, b.y) && p.y < Math.max(a.y, b.y);
  if (inX && !inY) return 'h'; if (inY && !inX) return 'v'; return 'aligned';
}

// bounding box on paper, used for hit testing and selection
export function itemBounds(it, C) {
  switch (it.type) {
    case 'text': { const L = layoutText(it, C.resolve(it.text || '')); return { x: it.x, y: it.y, w: L.w, h: L.h }; }
    case 'label': case 'dim': {
      const pts = it.type === 'dim' ? [C.point(it.a), C.point(it.b)] : [C.point(it.pts[0]), it.pts[1]];
      if (it.type === 'dim') { const [a, b] = pts; const g = dimGeom(a, b, it.dir, it.off ?? 0.3); if (g) pts.push(g.A2, g.B2); }
      else { const e = it.pts[1]; const a = pts[0]; const L = layoutText({ ...it, x: 0, y: 0, w: it.tw || 0 }, C.resolve(it.text || '')); const right = e.x >= a.x; const x = right ? e.x + 0.19 : e.x - 0.19 - L.w; pts.push({ x, y: e.y - L.h / 2 }, { x: x + L.w, y: e.y + L.h / 2 }); }
      const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y); return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    }
    case 'legend': { const Lo = legendLayout(it, usedMaterials(C.model)); return { x: it.x, y: it.y, w: it.w, h: Lo.h }; }
    case 'plants': { const n = C.plantRows ? C.plantRows(it).length : 0; const Lo = scheduleLayout(it, Math.max(1, n)); return { x: it.x, y: it.y, w: it.w, h: Lo.h }; }
    case 'estimate': { const n = C.estimateLines ? C.estimateLines(it).length : 0; const Lo = estimateLayout(it, Math.max(1, n)); return { x: it.x, y: it.y, w: it.w, h: Lo.h }; }
    case 'north': return { x: it.x, y: it.y, w: it.w, h: it.w };
    case 'scalebar': return { x: it.x, y: it.y, w: it.w, h: 0.42 };
    case 'view': case 'drawing': return { x: it.x, y: it.y, w: it.w, h: it.h + (it.vtype ? TITLE_H : it.caption ? 0.4 : 0) };
    default: return itemBox(it);
  }
}

export { formatLength };
