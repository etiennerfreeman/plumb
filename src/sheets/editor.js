// Sheets mode: lay out live model views, text, labels, dimensions and a title block on pages.
import * as THREE from 'three';
import { notePaper, VTYPES, PAPER, pageSize, SCALES, scaleLabel, FONTS, TEXT_STYLES, FIELDS, INFO_FIELDS, sid, resolveFields, layoutText, textStyleOf,
  STARTERS, instantiateTemplate, tplToPage, pageToTpl, newDoc, newPage, contentBox, itemBox } from './doc.js';
import { SvgPainter, paintItem, itemBounds, titleBubble, usedMaterials, dimGeom, dimDirFor, dimLabel, dimIsOverridden } from './paint.js';
import { viewModel, scenesOfModel } from './views.js';
import { ViewCache, Projector, viewCam, sceneOf, dimValue, frameOf, topObjects, pickViewObject, objectRect } from './views.js';
import { STYLES } from '../view.js';
import { exportPDF, exportPagePNG } from './export.js';
import { deliver } from '../io.js';
import { paintDrawingItem, markerRaster } from '../drawings/render.js';
import { drawingBox, drawList } from '../drawings/geom.js';
import { partOf, group as groupOf } from '../drawings/groups.js';
import { sectionFromSheet, elevationFromSheet, snapAng, linkDialog, allViews, afterDrawingChange, targetsOf } from '../callouts.js';
import { formatLength } from '../units.js';
import { computeTakeoff, scopes, money } from '../takeoff.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clone = (o) => JSON.parse(JSON.stringify(o));
const ic = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const SICONS = {
  elevmark: ic('<circle cx="12" cy="12" r="4.2"/><path d="M12 3.5 15 7.8H9zM20.5 12 16.2 15V9z" fill="currentColor"/>'),
  secmark: ic('<path d="M4 12h16" stroke-dasharray="5 2 1.5 2"/><circle cx="4.5" cy="12" r="2.6"/><circle cx="19.5" cy="12" r="2.6"/><path d="M2 12h5M17 12h5M4.5 9.4 4.5 6M19.5 9.4V6"/>'),
  select: ic('<path d="M6 3.5 18.5 12l-5.6 1.2L10 19z" fill="currentColor" fill-opacity=".12"/>'),
  drawing: ic('<path d="M4 20h16M4 20V8l6-4 6 4v12"/><path d="M8 20v-6h4v6" stroke-dasharray="2 1.5"/>'),
  view: ic('<rect x="3" y="5" width="18" height="14" rx="1"/><path d="m3 16 5-5 4 4 3-3 6 6"/><circle cx="16" cy="9" r="1.5"/>'),
  text: ic('<path d="M5 6V4.5h14V6M12 4.5v15M9 19.5h6"/>'),
  label: ic('<circle cx="4.5" cy="18.5" r="1.4" fill="currentColor"/><path d="M5.5 17.5 12 9h8"/><path d="M13 5h7M15 13h5"/>'),
  dimension: ic('<path d="M4 7v10M20 7v10M4 12h16"/><path d="m6 14 3-4M15 14l3-4"/>'),
  rect: ic('<rect x="4" y="6" width="16" height="12" rx=".5"/>'),
  line: ic('<path d="M4 19 20 5"/><path d="m15 5h5v5"/>'),
  image: ic('<rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><circle cx="9" cy="10" r="1.8"/><path d="m4 18 5-4.5 3.5 3 3-2.5 4.5 4"/>'),
  symbol: ic('<circle cx="12" cy="13" r="7"/><path d="M12 3v3M12 8l-3 8 3-2 3 2z" fill="currentColor" fill-opacity=".25"/>'),
};
const TOOLS = [['select', 'Select', 'Space'], ['view', 'View', 'W'], ['drawing', 'Drawing (vector, to scale)', 'G'], ['text', 'Text', 'T'], ['label', 'Label', 'L'], ['dimension', 'Dimension', 'D'], ['rect', 'Rectangle', 'R'], ['line', 'Line', 'N'], ['image', 'Image', 'I'], ['secmark', 'Section mark (on a drawing)', ''], ['elevmark', 'Elevation mark (on a drawing)', ''], ['symbol', 'Legend, north arrow, scale bar', '']];
const HINTS = {
  elevmark: 'Elevation mark: click its centre, then click each direction it looks (up to 4, snapping to 45°; Shift for any angle). Enter finishes.',
  secmark: 'Section mark: click where the cut starts (inside or outside the drawing), then where it ends (Shift keeps it straight), then the side you’re looking toward.',
  select: 'Click to select, drag to move. Double-click a view to orbit or pan it, a text or dimension to edit it, the title block to edit the template.',
  view: 'Drag a frame for a model view (or click for a default size). Pick its scene, style and scale in the panel.',
  drawing: 'Drag a frame for one of your 2D drawings. It prints as sharp vector line work at the scale you pick.',
  text: 'Click to type, or drag to set a text width.',
  label: 'Click the point to label (it snaps to the model inside views), then click where the text goes.',
  dimension: 'Click two points (they snap to the model inside views), then click to place the dimension line: above or below for horizontal, beside for vertical, past a corner for aligned. Double-click a dimension to edit its text.',
  rect: 'Drag to draw a rectangle. Use it for panels, color blocks and borders.',
  line: 'Drag to draw a line. Hold Shift for 45° steps.',
  image: 'Click where the image goes, then choose a file (logo, photo, inspiration image).',
  symbol: 'Click to place the selected symbol.',
};
const BG_OPTS = [['', 'Style default'], ['white', 'White'], ['transparent', 'Transparent']];
const DPI = [[150, 'Draft (150 dpi)'], [200, 'Standard (200 dpi)'], [300, 'High (300 dpi)']];
const LIB_KEY = 'plumb-tb-library';

function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
function segDist(p, a, b) { const dx = b.x - a.x, dy = b.y - a.y; const l2 = dx * dx + dy * dy; let t = l2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y); }

export class Sheets {
  constructor(app) {
    window.addEventListener('plumb-img', () => { if (this.app.mode === 'sheets') this.render(); });
    this.app = app; this.ui = app.ui;
    this.z = 60; this.pageIdx = 0; this.sel = new Set(); this.tool = 'select'; this.tplMode = false; this.adjust = null; this.symbol = 'legend';
    this.cache = new ViewCache(app, (id) => this.onViewReady(id));
    this.proj = new Projector(app);
    this.root = $('sheets'); this.scroll = $('sheet-scroll'); this.stage = $('sheet-stage'); this.strip = $('pages-strip');
    this.buildTools(); this.bind();
  }
  get model() { return this.app.model; }
  get doc() { return this.model.doc; }
  page() { return this.doc.pages[Math.min(this.pageIdx, this.doc.pages.length - 1)]; }

  // ---------- mode ----------
  ensureDoc() {
    const m = this.model;
    m.scenes.forEach((s) => { if (!s.id) s.id = sid('s'); });
    if (m.doc) { notePaper(m.doc); return; }
    m.doc = newDoc(m); m.doc.paperNoted = true;
    const p = newPage(m.doc, { name: 'Overview' }); m.doc.pages.push(p);
    const cb = contentBox(m.doc, p);
    // start from the first model that has scenes (it may not be the active one)
    const src = m.models.map((x) => ({ id: x.id, scenes: scenesOfModel(this.app, x.id) })).find((x) => x.scenes.length) || { id: m.activeModel, scenes: m.scenes };
    const scenes = src.scenes;
    const plan = scenes.find((s) => s.cam.ortho);
    const persp = scenes.find((s) => s !== plan);
    if (plan && persp) {
      const W1 = cb.w * 0.62;
      const v = this.newView(cb.x, cb.y, W1, cb.h - 0.45); this.linkScene(v, persp); p.items.push(v);
      const x2 = cb.x + W1 + 0.4, w2 = cb.w - W1 - 0.4;
      const v2 = this.newView(x2, cb.y, w2, w2 * 0.8); this.linkScene(v2, plan); v2.scale = 96; v2.frame = true; p.items.push(v2);
      p.items.push({ id: sid('o'), type: 'north', x: x2 + w2 - 0.55, y: cb.y + w2 * 0.8 + 0.12, w: 0.5, rot: 0 });
      p.items.push({ id: sid('b'), type: 'scalebar', x: x2, y: cb.y + w2 * 0.8 + 0.55, w: Math.min(2.5, w2 - 0.8), view: v2.id });
      p.items.push({ id: sid('g'), type: 'legend', x: x2, y: cb.y + w2 * 0.8 + 1.25, w: w2, cols: 2, size: 8, title: 'Materials' });
    } else {
      const v = this.newView(cb.x, cb.y, cb.w, cb.h - 0.45); if (scenes[0]) this.linkScene(v, scenes[0]); p.items.push(v);
    }
    for (const it of p.items) if (it.type === 'view') it.model = src.id;
  }
  enter() {
    this.ensureDoc();
    const fontsReady = ['400 12px "IBM Plex Sans"', '600 12px "IBM Plex Sans"', '400 12px Oswald', '600 12px Oswald', '400 12px "Libre Baskerville"', '700 12px "Libre Baskerville"', '400 12px "Architects Daughter"'].map((f) => document.fonts?.load(f).catch(() => null));
    Promise.all(fontsReady).then(() => this.render(true));
    this.app.view.beginOffscreen();
    this.pageIdx = Math.min(this.pageIdx, this.doc.pages.length - 1);
    this.sel.clear(); this.setTool('select'); this._syncGrid?.();
    requestAnimationFrame(() => { this.fit(); this.render(true); });
  }
  exit() { this.endEdit(); this.adjust = null; if (this.tplMode) this.exitTpl(); this.app.view.endOffscreen(); }
  refresh() { if (!this.doc) this.ensureDoc(); else notePaper(this.doc); this.pageIdx = Math.max(0, Math.min(this.pageIdx, this.doc.pages.length - 1)); if (this.tplMode) this.loadTpl(); this.pruneSel(); this._syncGrid?.(); this.render(true); }

  // ---------- items ----------
  items() { return this.tplMode ? this.tplItems : this.page().items; }
  byId(id) { return this.items().find((i) => i.id === id); }
  pruneSel() { for (const id of [...this.sel]) if (!this.byId(id)) this.sel.delete(id); }
  begin(label) { this.app.begin(label); this._dirty = true; }
  done(full = false) {
    if (this.tplMode) this.saveTpl();
    this.ui.autosave(); this.render(full);
  }
  loadTpl() { const { w, h } = pageSize(this.page()); this.tplItems = this.doc.template.items.map((it) => tplToPage(it, this.doc.template, w, h)); }
  saveTpl() { const { w, h } = pageSize(this.page()); this.doc.template.items = this.tplItems.map((it) => pageToTpl(it, this.doc.template, w, h)); }
  enterTpl() { this.endEdit(); this.tplMode = true; this.loadTpl(); this.sel.clear(); this.page().showTB = true; this.render(true); this.ui.toast('Editing the title block. It appears on every sheet. Press Esc or Done when finished.'); }
  exitTpl() { this.saveTpl(); this.tplMode = false; this.sel.clear(); this.render(true); }

  linkScene(v, sc) { delete v.crop; v.section = sc.section ?? null; v.sceneId = sc.id; v.linked = true; v.cam = clone(sc.cam); v.style = sc.style || v.style; v.shadows = !!sc.shadows; v.sunTime = sc.sunTime ?? 14; v.sunMonth = sc.sunMonth ?? 6; v.caption = sc.name; }
  newView(x, y, w, h) {
    const sc = this.model.scenes[0]; const sv = this.app.view._saved || {};
    return { id: sid('v'), type: 'view', model: this.model.activeModel, x, y, w: Math.max(0.5, w), h: Math.max(0.5, h), sceneId: sc?.id || null, linked: true, cam: clone(sc ? sc.cam : sv.pose || this.app.view.getPose()),
      style: sc?.style || sv.style || 'shaded', section: sc ? sc.section ?? null : this.model.activeSection ?? null, shadows: sc ? !!sc.shadows : !!sv.shadows, sunTime: sc?.sunTime ?? 14, sunMonth: sc?.sunMonth ?? 6, scale: 0, bg: 'transparent', frame: false, caption: '', lw: 1, ground: false, textures: true };
  }

  // ---------- painting ----------
  pageScale(page) {
    const vs = page.items.filter((i) => i.type === 'view' || i.type === 'drawing'); if (!vs.length) return '';
    const sc = [...new Set(vs.map((v) => (v.type === 'drawing' ? v.scale || 48 : v.scale || 0)))];
    if (sc.length === 1) return sc[0] ? scaleLabel(sc[0]) : 'Not to scale';
    return 'As noted';
  }
  anchorPoint(page, a) {
    if (a.view && a.p) { const v = page.items.find((x) => x.id === a.view && x.type === 'view'); if (v) return this.proj.toPaper(v, a.p); }
    return { x: a.x, y: a.y };
  }
  ctx(page, idx, opts = {}) {
    const doc = this.doc; const scale = this.pageScale(page);
    return {
      model: this.model, placeholders: opts.placeholders !== false, redraw: () => this.render(),
      resolve: (s) => resolveFields(s, { info: doc.info, page, index: idx, count: doc.pages.length, scale }), sheetNo: page?.number?.trim() || String(idx + 1), // blank: its position
      viewSrc: opts.viewSrc || ((it) => this.cache.get(it, opts.ppi || this.displayPpi(it), opts.prio ?? 1)),
      point: (a) => this.anchorPoint(page, a),
      dimValue: (it, a, b) => dimValue(this.app, page, this.proj, it, a, b),
      viewById: (id) => page.items.find((x) => x.id === id),
      plantRows: (it) => this.plantRows(it),
      estimateLines: (it) => this.estimateLines(it),
      paintDrawing: (P, it) => {
        const dw = this.dwOf(it);
        if (!dw) { P.rect(it.x, it.y, it.w, it.h, { stroke: '#c9c9c4', sw: 0.5 / 72 }); P.text('Drawing not found', it.x + it.w / 2, it.y + it.h / 2, { font: 'sans', size: 0.12, color: '#8b928d', align: 'center' }); return; }
        if (it.style === 'marker') {
          const ppi = opts.drawPpi || Math.min(200, this.displayPpi(it) * 1.25);
          const plantKey = JSON.stringify(this.model.plants || []);
          const r = markerRaster(it, dw, this.model.symbols || {}, ppi, plantKey);
          P.image({ el: r.canvas, get url() { return r.url; }, get data() { return r.url; }, fmt: 'JPEG', alias: 'dwmk-' + it.id + '-' + r.canvas.width }, it.x, it.y, it.w, it.h);
          return;
        }
        paintDrawingItem(P, it, dw, this.model.symbols || {}, this.model.settings.pens);
      },
    };
  }
  displayPpi(it) {
    const need = this.z * Math.min(2, window.devicePixelRatio || 1);
    let ppi = [24, 48, 72, 96, 144, 192, 240].find((p) => p >= need) || 240;
    while (it.w * it.h * ppi * ppi > 7e6 && ppi > 24) ppi = Math.round(ppi * 0.75);
    if (this.adjust?.id === it.id && this.adjust.dragging) ppi = Math.max(24, Math.round(ppi / 2));
    return ppi;
  }
  // paint a page (template + items) with a painter
  paintPage(P, page, idx, C, o = {}) {
    const { w, h } = pageSize(page);
    P.rect(0, 0, w, h, { fill: page.bg || '#ffffff' });
    const tplItems = o.tplItems || (page.showTB !== false ? this.doc.template.items.map((it) => tplToPage(it, this.doc.template, w, h)) : []);
    const items = page.items.filter((i) => i.id !== o.skip);
    const paintList = (list) => list.forEach((it) => { if (it.id !== o.skip) paintItem(P, it, C); });
    if (o.fadePage) { paintList(tplItems); P.group(0.28, () => paintList(items)); }
    else { paintList(items.filter((i) => i.type === 'view')); paintList(tplItems); paintList(items.filter((i) => i.type !== 'view')); }
  }

  render(full = false) {
    if (!this.doc || this.app.mode !== 'sheets') return;
    this._full = this._full || full;
    cancelAnimationFrame(this._raf);
    this._raf = requestAnimationFrame(() => { const f = this._full; this._full = false; this._render(f); });
  }
  _render(full) {
    const page = this.page(); const idx = this.pageIdx; const { w, h } = pageSize(page); const z = this.z;
    const C = this.ctx(page, idx, { prio: 2 }); this._C = C;
    const P = new SvgPainter();
    this.paintPage(P, page, idx, C, { tplItems: this.tplMode ? this.tplItems : undefined, fadePage: this.tplMode, skip: this.editing?.dim ? null : this.editing?.id });
    const svg = `<svg class="sheet-page" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * z}" height="${h * z}">${P.toString()}<g class="ov">${this.overlay(C)}</g></svg>`;
    if (!this.svgHost) { this.svgHost = document.createElement('div'); this.stage.appendChild(this.svgHost); }
    this.svgHost.innerHTML = svg; this.svg = this.svgHost.firstChild;
    if (this.editing && this.editing.ta.parentNode !== this.stage) { this.stage.appendChild(this.editing.ta); this.editing.ta.focus(); }
    this.stage.style.width = w * z + 'px'; this.stage.style.height = h * z + 'px';
    $('tpl-banner').hidden = !this.tplMode;
    $('adjust-banner').hidden = !this.adjust;
    if (full) { this.renderStrip(); this.renderPanel(); }
    else { clearTimeout(this._stripT); this._stripT = setTimeout(() => this.renderThumb(this.pageIdx), 400); if (this._panelDirty) { this._panelDirty = false; this.renderPanel(); } }
    $('zoom-label').textContent = Math.round((z / 96) * 100) + '%';
  }
  overlay(C) {
    const z = this.z; const px = 1 / z; const out = [];
    // the layout grid: on screen only, never printed
    { const G = this.grid(); if (G.show) { const { w, h } = pageSize(this.page()); let s = G.size; while (s * z < 6) s *= 2; const major = Math.round(1 / G.size) >= 2 ? Math.round(1 / G.size) : 4; let d = '', dM = ''; let i = 0; for (let x = 0; x <= w + 1e-9; x += s, i++) (i % major ? (d += `M${x} 0V${h}`) : (dM += `M${x} 0V${h}`)); i = 0; for (let y = 0; y <= h + 1e-9; y += s, i++) (i % major ? (d += `M0 ${y}H${w}`) : (dM += `M0 ${y}H${w}`)); out.push(`<path d="${d}" stroke="rgba(29,99,255,.10)" stroke-width="${px}" fill="none" pointer-events="none"/><path d="${dM}" stroke="rgba(29,99,255,.22)" stroke-width="${px}" fill="none" pointer-events="none"/>`); } }
    const sel = [...this.sel].map((id) => this.byId(id)).filter(Boolean);
    const box = (b, col, dash) => out.push(`<rect x="${b.x}" y="${b.y}" width="${Math.max(b.w, px)}" height="${Math.max(b.h, px)}" fill="none" stroke="${col}" stroke-width="${px * 1.2}"${dash ? ` stroke-dasharray="${px * 4} ${px * 3}"` : ''}/>`);
    if (this.adjust) { const v = this.byId(this.adjust.id); if (v) box({ x: v.x - px * 2, y: v.y - px * 2, w: v.w + px * 4, h: v.h + px * 4 }, '#e08a00', true); }
    for (const it of sel) box(this.bounds(it), '#1d63ff', false);
    if (sel.length === 1 && !this.adjust) for (const hd of this.handles(sel[0])) out.push(`<rect x="${hd.x - px * 4}" y="${hd.y - px * 4}" width="${px * 8}" height="${px * 8}" fill="#fff" stroke="#1d63ff" stroke-width="${px * 1.3}"/>`);
    if (this.hover && !this.sel.has(this.hover)) { const it = this.byId(this.hover); if (it) box(this.bounds(it), '#f0a020', false); }
    // two views on this sheet with the same number: a red ring round each bubble (on screen only, never printed)
    { const typed = this.items().filter((o) => o.vtype); const n = new Map(); for (const o of typed) n.set(String(o.vnum), (n.get(String(o.vnum)) || 0) + 1);
      for (const o of typed) if (n.get(String(o.vnum)) > 1) { const b = titleBubble(o); out.push(`<circle class="dup-ring" cx="${b.x}" cy="${b.y}" r="${b.r + px * 5}" fill="none" stroke="#d92d20" stroke-width="${px * 2.2}"/>`); } }
    if (this.band) { const b = this.band; out.push(`<rect x="${Math.min(b.x0, b.x1)}" y="${Math.min(b.y0, b.y1)}" width="${Math.abs(b.x1 - b.x0)}" height="${Math.abs(b.y1 - b.y0)}" fill="rgba(29,99,255,.07)" stroke="#1d63ff" stroke-width="${px}"${b.x1 < b.x0 ? ` stroke-dasharray="${px * 4} ${px * 3}"` : ''}/>`); }
    for (const g of this.guides || []) out.push(`<line x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}" stroke="${g.ext ? '#0e9f6e' : '#d6249f'}" stroke-width="${px * (g.ext ? 1.3 : 1)}"${g.ext ? ` stroke-dasharray="${px * 6} ${px * 3}"` : ''}/>`);
    // extreme points of the selected views and drawings (left-, right-, top-, bottom-most), and matched ones while moving
    const dia = (p, col, r) => `<path d="M${p.x} ${p.y - r}L${p.x + r} ${p.y}L${p.x} ${p.y + r}L${p.x - r} ${p.y}Z" fill="${col}" stroke="#fff" stroke-width="${px * 0.8}"/>`;
    for (const it of sel) { if (it.type !== 'view' && it.type !== 'drawing') continue; const e = this.extremesOf(it); if (e) for (const k of 'LRTB') out.push(dia(e[k], '#0e9f6e', px * 4)); }
    for (const p of this.extMarks || []) out.push(dia(p, '#0e9f6e', px * 5.5));
    if (this.snapMark) { const s = this.snapMark; out.push(`<circle cx="${s.x}" cy="${s.y}" r="${px * 5}" fill="${s.kind === 'mid' ? 'rgba(20,166,201,.25)' : 'rgba(31,168,59,.25)'}" stroke="${s.kind === 'mid' ? '#14a6c9' : '#1fa83b'}" stroke-width="${px * 1.5}"/>`); }
    if (this.preview) out.push(this.preview);
    if (this.hl) { const r = this.hl; out.push(`<rect x="${r.x - px * 3}" y="${r.y - px * 3}" width="${r.w + px * 6}" height="${r.h + px * 6}" fill="rgba(224,138,0,.08)" stroke="#e08a00" stroke-width="${px * 1.6}" stroke-dasharray="${px * 5} ${px * 3}" pointer-events="none"/>`); }
    // drafting crosshair (like Drawings) for the point-picking tools
    if (this.cross && (this.tool === 'dimension' || this.tool === 'label')) { const c = this.cross, L = px * 26, b = px * 4; out.push(`<g stroke="#1f2326" stroke-width="${px}" fill="none" pointer-events="none"><line x1="${c.x - L}" y1="${c.y}" x2="${c.x - b}" y2="${c.y}"/><line x1="${c.x + b}" y1="${c.y}" x2="${c.x + L}" y2="${c.y}"/><line x1="${c.x}" y1="${c.y - L}" x2="${c.x}" y2="${c.y - b}"/><line x1="${c.x}" y1="${c.y + b}" x2="${c.x}" y2="${c.y + L}"/><rect x="${c.x - b}" y="${c.y - b}" width="${b * 2}" height="${b * 2}"/></g>`); }
    return out.join('');
  }
  bounds(it) { return itemBounds(it, this._C || this.ctx(this.page(), this.pageIdx)); }

  // ---------- page strip ----------
  renderStrip() {
    const doc = this.doc;
    this.strip.innerHTML = doc.pages.map((p, i) => `<div class="pg ${i === this.pageIdx ? 'on' : ''}" data-pg="${i}" title="${esc(p.name)}"><div class="thumb" id="thumb-${i}"></div><span><b>${esc(p.number)}</b> ${esc(p.name)}</span></div>`).join('') + `<button class="btn pg-add" id="pg-add">+ Add sheet</button>`;
    doc.pages.forEach((_, i) => this.renderThumb(i));
    this.strip.querySelectorAll('[data-pg]').forEach((el) => {
      el.onclick = () => this.goPage(+el.dataset.pg);
      el.oncontextmenu = (e) => { e.preventDefault(); this.pageMenu(+el.dataset.pg, e.clientX, e.clientY); };
    });
    $('pg-add').onclick = () => this.addPage();
  }
  renderThumb(i) {
    const el = $('thumb-' + i); const page = this.doc.pages[i]; if (!el || !page) return;
    const { w, h } = pageSize(page); const tw = 104; const P = new SvgPainter();
    const C = this.ctx(page, i, { viewSrc: (it) => this.cache.peek(it) || (i === this.pageIdx ? null : this.cache.get(it, 24, 0)), placeholders: true });
    this.paintPage(P, page, i, C);
    el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="${tw}" height="${(tw * h) / w}">${P.toString()}</svg>`;
  }
  onViewReady(id) {
    const cur = this.page();
    if (cur.items.some((i) => i.id === id)) this.render();
    clearTimeout(this._stripAll); this._stripAll = setTimeout(() => this.doc && this.doc.pages.forEach((p, i) => { if (p.items.some((x) => x.id === id)) this.renderThumb(i); }), 250);
  }
  goPage(i) {
    if (i === this.pageIdx) return;
    this.endEdit(); if (this.tplMode) this.saveTpl();
    this.pageIdx = Math.max(0, Math.min(i, this.doc.pages.length - 1)); this.sel.clear(); this.adjust = null;
    if (this.tplMode) this.loadTpl();
    this.fit(); this.render(true);
  }
  addPage(dup = null) {
    this.begin(dup ? 'Duplicate sheet' : 'Add sheet');
    let p;
    if (dup) { p = clone(dup); p.id = sid('p'); p.items.forEach((it) => { const old = it.id; it.id = sid(it.type[0]); p.items.forEach((o) => { for (const a of [o.a, o.b, o.pts?.[0]]) if (a && a.view === old) a.view = it.id; if (o.view === old) o.view = it.id; }); }); p.name += ' copy'; p.number = String(this.doc.pages.length + 1); }
    else p = newPage(this.doc);
    this.doc.pages.splice(dup ? this.doc.pages.indexOf(dup) + 1 : this.doc.pages.length, 0, p);
    this.pageIdx = this.doc.pages.indexOf(p); this.sel.clear(); this.fit(); this.done(true);
  }
  pageMenu(i, x, y) {
    const pages = this.doc.pages; const p = pages[i];
    this.ui.menu(x, y, [
      { label: 'Duplicate sheet', run: () => this.addPage(p) },
      { label: 'Move up', disabled: i === 0, run: () => { this.begin('Move sheet'); pages.splice(i - 1, 0, pages.splice(i, 1)[0]); this.pageIdx = i - 1; this.done(true); } },
      { label: 'Move down', disabled: i === pages.length - 1, run: () => { this.begin('Move sheet'); pages.splice(i + 1, 0, pages.splice(i, 1)[0]); this.pageIdx = i + 1; this.done(true); } },
      '-',
      { label: 'Delete sheet', disabled: pages.length < 2, run: () => this.ui.confirm(`Delete “${p.name}”?`, 'Everything on this sheet will be removed. You can undo this.', 'Delete sheet', () => { this.begin('Delete sheet'); pages.splice(i, 1); this.pageIdx = Math.min(this.pageIdx, pages.length - 1); this.sel.clear(); this.done(true); }) },
    ]);
  }

  // ---------- zoom ----------
  fit() {
    const { w, h } = pageSize(this.page()); const r = this.scroll.getBoundingClientRect();
    if (!r.width) return;
    this.z = Math.max(8, Math.min((r.width - 56) / w, (r.height - 56) / h));
  }
  zoomBy(f, cx, cy) {
    const r = this.scroll.getBoundingClientRect(); const sr = this.stage.getBoundingClientRect();
    if (cx == null) { cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
    const px = (cx - sr.left) / this.z, py = (cy - sr.top) / this.z;
    this.z = Math.max(6, Math.min(600, this.z * f));
    this._render(false);
    const sr2 = this.stage.getBoundingClientRect();
    this.scroll.scrollLeft += sr2.left + px * this.z - cx; this.scroll.scrollTop += sr2.top + py * this.z - cy;
  }

  // ---------- tools ----------
  buildTools() {
    $('sheet-tools').innerHTML = TOOLS.map(([id, name, key]) => `<button class="tool" data-stool="${id}" title="${name}${key ? ' (' + key + ')' : ''}" aria-label="${name}">${SICONS[id]}${key && key.length === 1 ? `<kbd>${key}</kbd>` : ''}</button>`).join('');
  }
  setTool(t) {
    this.endEdit(); this.tool = t; this.toolState = null; this.preview = null; this.snapMark = null; this.adjust = null; this.cross = null; this.stage.style.cursor = '';
    document.querySelectorAll('[data-stool]').forEach((b) => b.classList.toggle('on', b.dataset.stool === t));
    this.root.dataset.tool = t;
    $('hint').textContent = HINTS[t] || '';
    if (t === 'secmark' || t === 'elevmark') this.secmarkStart(); else this.root.classList.remove('picking');
    if (t === 'symbol') this.ui.toast(`Placing: ${{ legend: 'materials legend', north: 'north arrow', scalebar: 'scale bar', plants: 'plant schedule', estimate: 'estimate table' }[this.symbol]}`);
    this.render();
  }

  bind() {
    $('sheet-tools').addEventListener('click', (e) => {
      const b = e.target.closest('[data-stool]'); if (!b) return;
      if (b.dataset.stool === 'symbol') {
        const r = b.getBoundingClientRect();
        this.ui.menu(r.right + 6, r.top, [
          { label: 'Materials legend', run: () => { this.symbol = 'legend'; this.setTool('symbol'); } },
          { label: 'North arrow', run: () => { this.symbol = 'north'; this.setTool('symbol'); } },
          { label: 'Scale bar', run: () => { this.symbol = 'scalebar'; this.setTool('symbol'); } },
          { label: 'Plant schedule', run: () => { this.symbol = 'plants'; this.setTool('symbol'); } },
          { label: 'Estimate / takeoff table', run: () => { this.symbol = 'estimate'; this.setTool('symbol'); } },
        ]);
        return;
      }
      this.setTool(b.dataset.stool);
    });
    const st = this.stage;
    st.addEventListener('pointerdown', (e) => this.down(e));
    st.addEventListener('pointermove', (e) => this.move(e));
    st.addEventListener('pointerup', (e) => this.up(e));
    st.addEventListener('dblclick', (e) => { if ((e.timeStamp || performance.now()) - (this._dblAt || 0) > 500) this.dbl(e); });
    st.addEventListener('pointerleave', () => { if (this.cross || (this.snapMark && !this.drag)) { this.cross = null; if (!this.drag) this.snapMark = null; this.render(); } });
    st.addEventListener('contextmenu', (e) => { e.preventDefault(); const p = this.pt(e);
      if (this.adjust) { const v = this.byId(this.adjust.id); if (v && v.type === 'view' && this.inBox(p, v)) { this.viewObjectMenu(v, p, e.clientX, e.clientY); return; } }
      const it = this.hit(p);
      if (it?.type === 'view' && !this.tplMode) { this.sel = new Set([it.id]); this.render(true); this.viewObjectMenu(it, p, e.clientX, e.clientY, true); return; } if (it && !this.sel.has(it.id)) { this.sel = new Set([it.id]); this.render(true); } this.itemMenu(e.clientX, e.clientY); });
    this.scroll.addEventListener('pointerdown', (e) => { if (e.target === this.scroll || e.target.id === 'sheet-pad') { this.endEdit(); if (this.adjust) { this.adjust = null; this.render(true); } else if (this.sel.size) { this.sel.clear(); this.render(true); } } });
    this.scroll.addEventListener('wheel', (e) => {
      if (this.adjust) { const v = this.byId(this.adjust.id); const p = this.pt(e); if (v && v.type === 'view' && this.inBox(p, v)) { e.preventDefault(); this.adjustZoom(v, Math.pow(1.0015, e.deltaY)); return; } }
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); this.zoomBy(Math.pow(0.9985, e.deltaY), e.clientX, e.clientY); }
    }, { passive: false });
    const syncGrid = () => { const G = this.grid(); $('grid-show').classList.toggle('on', !!G.show); $('grid-snap').classList.toggle('on', !!G.snap); $('grid-size').value = String(G.size); };
    this._syncGrid = syncGrid;
    $('grid-show').onclick = () => { const G = this.grid(); G.show = !G.show; this.ui.autosave(); syncGrid(); this.render(); };
    $('grid-snap').onclick = () => { const G = this.grid(); G.snap = !G.snap; this.ui.autosave(); syncGrid(); this.ui.toast(G.snap ? 'Grid snap on: moved items step along the grid by their left-most and bottom-most points.' : 'Grid snap off', 2500); };
    $('grid-size').onchange = (e) => { this.grid().size = +e.target.value; this.ui.autosave(); this.render(); };
    $('grid-size').addEventListener('keydown', (e) => e.stopPropagation());
    $('zoom-in').onclick = () => this.zoomBy(1.25); $('zoom-out').onclick = () => this.zoomBy(0.8); $('zoom-fit').onclick = () => { this.fit(); this.render(); };
    $('tpl-done').onclick = () => this.exitTpl();
    $('adjust-done').onclick = () => { this.adjust = null; this.render(true); };
    $('file-img').addEventListener('change', (e) => this.readImage(e.target.files[0]));
    new ResizeObserver(() => { if (this.app.mode === 'sheets' && this._autoFit !== false) this.render(); }).observe(this.scroll);
  }
  pt(e) { const r = this.stage.getBoundingClientRect(); return { x: (e.clientX - r.left) / this.z, y: (e.clientY - r.top) / this.z }; }
  inBox(p, b) { return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h; }

  // topmost item under a point
  hit(p, list = this.items()) {
    const tol = 5 / this.z;
    for (let i = list.length - 1; i >= 0; i--) {
      const it = list[i];
      if (it.type === 'line') { if (segDist(p, it.pts[0], it.pts[1]) < tol) return it; continue; }
      if (it.type === 'dim' || it.type === 'label') {
        const b = this.bounds(it); if (p.x >= b.x - tol && p.x <= b.x + b.w + tol && p.y >= b.y - tol && p.y <= b.y + b.h + tol) {
          if (it.type === 'label') return it;
          const a = this.anchorPoint(this.page(), it.a), c = this.anchorPoint(this.page(), it.b); const g = dimGeom(a, c, it.dir, it.off ?? 0.3); if (!g) continue;
          if (segDist(p, g.A2, g.B2) < tol * 3) return it;
          if (segDist(p, a, g.A2) < tol || segDist(p, c, g.B2) < tol) return it;
        }
        continue;
      }
      if (it.type === 'rect' && !it.fill) { const b = it; const inside = this.inBox(p, { x: b.x - tol, y: b.y - tol, w: b.w + 2 * tol, h: b.h + 2 * tol }); const core = this.inBox(p, { x: b.x + tol, y: b.y + tol, w: b.w - 2 * tol, h: b.h - 2 * tol }); if (inside && !core) return it; continue; }
      const b = this.bounds(it); if (this.inBox(p, { x: b.x - tol, y: b.y - tol, w: b.w + 2 * tol, h: b.h + 2 * tol })) return it;
    }
    return null;
  }
  handles(it) {
    const b = this.bounds(it); const hs = [];
    const add = (k, x, y) => hs.push({ k, x, y });
    if (['view', 'rect', 'image', 'drawing'].includes(it.type)) {
      const bb = it.type === 'view' || it.type === 'drawing' ? { x: it.x, y: it.y, w: it.w, h: it.h } : b;
      add('nw', bb.x, bb.y); add('n', bb.x + bb.w / 2, bb.y); add('ne', bb.x + bb.w, bb.y); add('e', bb.x + bb.w, bb.y + bb.h / 2);
      add('se', bb.x + bb.w, bb.y + bb.h); add('s', bb.x + bb.w / 2, bb.y + bb.h); add('sw', bb.x, bb.y + bb.h); add('w', bb.x, bb.y + bb.h / 2);
    } else if (['text', 'legend', 'scalebar', 'plants', 'estimate'].includes(it.type)) { add('w', b.x, b.y + b.h / 2); add('e', b.x + b.w, b.y + b.h / 2); }
    else if (it.type === 'north') add('se', b.x + b.w, b.y + b.h);
    else if (it.type === 'line') { add('p0', it.pts[0].x, it.pts[0].y); add('p1', it.pts[1].x, it.pts[1].y); }
    else if (it.type === 'label') { const a = this.anchorPoint(this.page(), it.pts[0]); add('a', a.x, a.y); add('e', it.pts[1].x, it.pts[1].y); }
    else if (it.type === 'dim') {
      const a = this.anchorPoint(this.page(), it.a), c = this.anchorPoint(this.page(), it.b); add('a', a.x, a.y); add('b', c.x, c.y);
      const L = dimLabel(it, a, c, this._C); if (L) { const g = L.g; const t = (it.tpos ?? 0.5) < 0.5 ? 0.75 : 0.25; add('off', g.A2.x + (g.B2.x - g.A2.x) * t, g.A2.y + (g.B2.y - g.A2.y) * t); add('txt', L.cx, L.cy); }
    }
    return hs;
  }
  // model snapping inside views (for labels and dimensions)
  snapAt(p) {
    if (this.tplMode) return null;
    const views = this.page().items.filter((i) => i.type === 'view');
    for (let i = views.length - 1; i >= 0; i--) {
      const v = views[i]; if (!this.inBox(p, { x: v.x - 0.1, y: v.y - 0.1, w: v.w + 0.2, h: v.h + 0.2 })) continue;
      const s = this.proj.snap(v, p.x, p.y, 9 / this.z); if (s) return { ...s, view: v.id };
    }
    return null;
  }
  // ---------- section marks, drawn over a drawing on the sheet (stored in that drawing) ----------
  straight(a, p, e) { const dx = p.x - a.x, dy = p.y - a.y; const ang = Math.abs(Math.atan2(dy, dx)) % (Math.PI / 2); const near = Math.min(ang, Math.PI / 2 - ang) < (8 * Math.PI) / 180; if (!(e?.shiftKey || near)) return p; return Math.abs(dx) > Math.abs(dy) ? { x: p.x, y: a.y } : { x: a.x, y: p.y }; }
  // step 1 picks the drawing (square cursor); then click anywhere, inside or outside it, to start the cut
  secmarkStart() {
    const one = this.sel.size === 1 ? this.byId([...this.sel][0]) : null;
    this.toolState = one?.type === 'drawing' ? { it: one } : { pick: true }; this.syncPicking();
    $('hint').textContent = this.toolState.pick ? (this.tool === 'elevmark' ? 'Elevation mark: click the drawing (a plan) it goes on.' : 'Section mark: click the drawing it cuts through.') : HINTS[this.tool];
  }
  syncPicking() { this.root.classList.toggle('picking', (this.tool === 'secmark' || this.tool === 'elevmark') && !!this.toolState?.pick); }
  // the first click of either mark tool: pick the drawing
  pickMarkDrawing(p) {
    const it = this.items().filter((i) => i.type === 'drawing' && this.inBox(p, i)).at(-1);
    if (!it) { this.ui.toast(`Click a drawing: ${this.tool === 'elevmark' ? 'an elevation mark goes on the plan it looks from' : 'a section mark goes on the drawing it cuts through'}.`, 3500); return; }
    this.toolState = { it }; this.sel = new Set([it.id]); this.syncPicking(); $('hint').textContent = HINTS[this.tool]; this.render(true);
  }
  // paper y runs down, drawing y up: a pointer's angle in the drawing
  paperAng(c, p, free) { return snapAng(Math.atan2(-(p.y - c.y), p.x - c.x), free); }
  elevmarkDown(p, e) {
    let S = this.toolState; if (!S) { this.secmarkStart(); S = this.toolState; }
    if (S.pick) { this.pickMarkDrawing(p); return; }
    if (!S.c) { S.c = p; S.angs = []; return; }
    if (Math.hypot(p.x - S.c.x, p.y - S.c.y) * this.z < 8) return;
    const a = this.paperAng(S.c, p, e?.shiftKey); if (!S.angs.some((x) => Math.abs(x - a) < 1e-6)) S.angs.push(a);
    if (S.angs.length >= 4) this.elevmarkFinish();
  }
  elevmarkFinish() {
    const S = this.toolState; if (!S?.c || !S.angs?.length) return false;
    const ent = elevationFromSheet(this.app, S.it, S.c, S.angs);
    this.toolState = null; this.preview = null; this.setTool('select'); this.render(true);
    if (ent) linkDialog(this.ui, this.app, ent, { fresh: true, onDone: () => this.render(true) });
    return true;
  }
  elevmarkMove(p, e) {
    const S = this.toolState; const px = 1 / this.z; const blue = '#1d63ff'; let pv = '';
    if (S?.c) {
      const R = 0.22; const ray = (ang, op) => { const d = { x: Math.cos(ang), y: -Math.sin(ang) }; const t = { x: -d.y, y: d.x }; const q = [{ x: S.c.x + t.x * R, y: S.c.y + t.y * R }, { x: S.c.x + d.x * R * 1.75, y: S.c.y + d.y * R * 1.75 }, { x: S.c.x - t.x * R, y: S.c.y - t.y * R }]; return `<path d="M${q.map((v) => `${v.x} ${v.y}`).join('L')}Z" fill="${blue}" fill-opacity="${op}"/>`; };
      pv = S.angs.map((a) => ray(a, 0.9)).join('') + (Math.hypot(p.x - S.c.x, p.y - S.c.y) * this.z > 8 ? ray(this.paperAng(S.c, p, e?.shiftKey), 0.45) : '') + `<circle cx="${S.c.x}" cy="${S.c.y}" r="${R}" fill="#fff" stroke="${blue}" stroke-width="${px * 1.5}"/>`;
    }
    this.preview = pv; this.render();
  }
  secmarkDown(p, e) {
    let S = this.toolState; if (!S) { this.secmarkStart(); S = this.toolState; }
    if (S.pick) { this.pickMarkDrawing(p); return; }
    if (!S.a) { S.a = p; return; }
    if (!S.b) { const b = this.straight(S.a, p, e); if (Math.hypot(b.x - S.a.x, b.y - S.a.y) * this.z < 8) return; S.b = b; return; }
    const cross = (S.b.x - S.a.x) * (p.y - S.a.y) - (S.b.y - S.a.y) * (p.x - S.a.x); // paper y runs down: negative = left of a→b in the drawing
    const ent = sectionFromSheet(this.app, S.it, S.a, S.b, cross < 0 ? 1 : -1);
    this.toolState = null; this.preview = null; this.setTool('select'); this.render(true);
    if (ent) linkDialog(this.ui, this.app, ent, { fresh: true, onDone: () => this.render(true) });
  }
  secmarkMove(p, e) {
    const S = this.toolState; const px = 1 / this.z; let pv = ''; const blue = '#1d63ff';
    if (S?.a && !S.b) { const q = this.straight(S.a, p, e); pv = `<line x1="${S.a.x}" y1="${S.a.y}" x2="${q.x}" y2="${q.y}" stroke="${blue}" stroke-width="${px * 2}" stroke-dasharray="${px * 10} ${px * 4} ${px * 2} ${px * 4}"/>`; }
    else if (S?.b) {
      const m = { x: (S.a.x + S.b.x) / 2, y: (S.a.y + S.b.y) / 2 }; const d = Math.hypot(S.b.x - S.a.x, S.b.y - S.a.y) || 1; const u = { x: (S.b.x - S.a.x) / d, y: (S.b.y - S.a.y) / d };
      const cross = u.x * (p.y - S.a.y) - u.y * (p.x - S.a.x); const n = cross < 0 ? { x: u.y, y: -u.x } : { x: -u.y, y: u.x }; const L = 0.35;
      pv = `<line x1="${S.a.x}" y1="${S.a.y}" x2="${S.b.x}" y2="${S.b.y}" stroke="${blue}" stroke-width="${px * 2}"/><line x1="${m.x}" y1="${m.y}" x2="${m.x + n.x * L}" y2="${m.y + n.y * L}" stroke="${blue}" stroke-width="${px * 2}"/><circle cx="${m.x + n.x * L}" cy="${m.y + n.y * L}" r="${px * 4}" fill="${blue}"/>`;
    }
    this.preview = pv; this.render();
  }
  anchorFrom(p, snap) { return snap ? { x: snap.x, y: snap.y, view: snap.view, p: snap.p } : { x: p.x, y: p.y }; }

  // ---------- pointer ----------
  down(e) {
    if (e.button !== 0) return;
    if (this.editing && e.target === this.editing.ta) return;
    this.endEdit();
    const p = this.pt(e); this.stage.setPointerCapture(e.pointerId);
    this.downAt = p; this.downEv = e; this.moved = false;
    { const now = e.timeStamp || performance.now(), L = this._lastDown; /* the event's own time: a slow re-render between clicks must not break a double-click */ this._lastDown = { t: now, x: e.clientX, y: e.clientY, tool: this.tool };
      if (this.tool === 'select' && L && L.tool === 'select' && now - L.t < 450 && Math.hypot(e.clientX - L.x, e.clientY - L.y) < 6) { this._lastDown = null; this._dblAt = now; this.drag = null; this.band = null; this.downAt = null; this._pendingDbl = e; return; } }
    if (this.adjust) {
      const v = this.byId(this.adjust.id);
      if (v && this.inBox(p, v)) { this.adjust.dragging = { last: { x: e.clientX, y: e.clientY }, pan: e.shiftKey || e.button === 1, started: false }; return; }
      this.adjust = null; this.render(true);
    }
    const t = this.tool;
    if (t === 'select') {
      const one = this.sel.size === 1 ? this.byId([...this.sel][0]) : null;
      if (one) { const hd = this.handles(one).find((h) => Math.hypot(h.x - p.x, h.y - p.y) < 7 / this.z); if (hd) { this.drag = { kind: 'handle', it: one, h: hd.k, orig: clone(one), b0: this.bounds(one) }; return; } }
      const it = this.hit(p);
      if (!it) {
        if (!this.tplMode && !e.shiftKey) { const tpl = this.page().showTB !== false && this.hitTpl(p); if (tpl) { this.sel.clear(); this.render(true); return; } }
        if (!e.shiftKey) this.sel.clear(); this.band = { x0: p.x, y0: p.y, x1: p.x, y1: p.y }; this.render(true); return;
      }
      if (e.shiftKey) { if (this.sel.has(it.id)) this.sel.delete(it.id); else this.sel.add(it.id); this.render(true); return; }
      if (!this.sel.has(it.id)) { this.sel = new Set([it.id]); this._panelDirty = true; }
      const ids = new Set(this.sel);
      if (!this.tplMode) for (const x of this.items()) if (x.type === 'label' && ids.has(x.pts[0].view)) ids.add(x.id);
      this.drag = { kind: 'move', ids, clicked: it.id, orig: new Map([...ids].map((id) => [id, clone(this.byId(id))])), b0: this.unionBounds([...this.sel]) };
      this.render(true); return;
    }
    if (t === 'secmark') { this.secmarkDown(p, this.downEv); return; }
    if (t === 'elevmark') { this.elevmarkDown(p, this.downEv); return; }
    if (t === 'view' || t === 'rect' || t === 'line' || t === 'text' || t === 'drawing') { this.drag = { kind: 'create', t, p0: p }; return; }
    if (t === 'label') {
      const snap = this.snapAt(p);
      if (!this.toolState) { this.toolState = { a: this.anchorFrom(p, snap) }; return; }
      return;
    }
    if (t === 'dimension') {
      const snap = this.snapAt(p); const S = this.toolState;
      if (!S) { this.toolState = { a: this.anchorFrom(p, snap) }; return; }
      if (!S.b) { if (Math.hypot(p.x - S.a.x, p.y - S.a.y) < 0.02) return; S.b = this.anchorFrom(p, snap); return; }
      return;
    }
  }
  move(e) {
    const p = this.pt(e); const z = this.z;
    if (this.downAt && Math.hypot(p.x - this.downAt.x, p.y - this.downAt.y) * z > 3) this.moved = true;
    if (this.adjust?.dragging) {
      const d = this.adjust.dragging; const v = this.byId(this.adjust.id); const dx = e.clientX - d.last.x, dy = e.clientY - d.last.y; d.last = { x: e.clientX, y: e.clientY };
      if (!d.started) { d.started = true; this.begin('Adjust view'); if (v.type === 'view') this.unlink(v); }
      if (v.type === 'drawing') { v.cx -= (dx / this.z) * v.scale; v.cy += (dy / this.z) * v.scale; }
      else if (d.pan || e.shiftKey || v.cam.ortho || v.scale) this.adjustPan(v, dx, dy); else this.adjustOrbit(v, dx, dy);
      this.render(); return;
    }
    const D = this.drag;
    if (D?.kind === 'move' && this.moved) {
      if (!D.started) { D.started = true; this.begin('Move'); }
      let dx = p.x - this.downAt.x, dy = p.y - this.downAt.y;
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const s = this.alignSnap(D.b0, dx, dy, D.ids, D); dx = s.dx; dy = s.dy; this.guides = s.guides;
      for (const id of D.ids) this.translate(this.byId(id), D.orig.get(id), dx, dy);
      this.render(); return;
    }
    if (D?.kind === 'handle') { if (!D.started) { D.started = true; this.begin('Resize'); } this.dragHandle(D, p, e); this.render(); return; }
    if (D?.kind === 'create') {
      let q = p; if (D.t === 'line' && e.shiftKey) q = snap45(D.p0, p);
      const x = Math.min(D.p0.x, q.x), y = Math.min(D.p0.y, q.y), w = Math.abs(q.x - D.p0.x), h = Math.abs(q.y - D.p0.y);
      const px = 1 / z;
      this.preview = D.t === 'line' ? `<line x1="${D.p0.x}" y1="${D.p0.y}" x2="${q.x}" y2="${q.y}" stroke="#1d63ff" stroke-width="${px * 1.5}"/>` : `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="rgba(29,99,255,.06)" stroke="#1d63ff" stroke-width="${px}" stroke-dasharray="${px * 4} ${px * 3}"/>`;
      this.render(); return;
    }
    if (this.band) { this.band.x1 = p.x; this.band.y1 = p.y; this.render(); return; }
    // hover feedback
    if (this.tool === 'select') {
      const it = this.hit(p); const id = it ? it.id : null;
      this.stage.style.cursor = this.adjust ? (this.inBox(p, this.byId(this.adjust.id) || {}) ? 'grab' : 'default') : this.cursorFor(p, it);
      if (id !== this.hover) { this.hover = id; this.render(); }
      return;
    }
    if (this.tool === 'secmark') { this.secmarkMove(p, e); return; }
    if (this.tool === 'elevmark') { this.elevmarkMove(p, e); return; }
    if (this.tool === 'label' || this.tool === 'dimension') {
      this.cross = p;
      const snap = this.snapAt(p); this.snapMark = snap; const S = this.toolState; const px = 1 / z; let pv = '';
      if (this.tool === 'label' && S) { const a = this.anchorPoint(this.page(), S.a); pv = `<polyline points="${a.x},${a.y} ${p.x},${p.y} ${p.x + (p.x >= a.x ? 0.14 : -0.14)},${p.y}" fill="none" stroke="#1d63ff" stroke-width="${px * 1.5}"/>`; }
      if (this.tool === 'dimension' && S) {
        const a = this.anchorPoint(this.page(), S.a);
        if (!S.b) { const q = snap || p; pv = `<line x1="${a.x}" y1="${a.y}" x2="${q.x}" y2="${q.y}" stroke="#1d63ff" stroke-width="${px * 1.5}" stroke-dasharray="${px * 4} ${px * 3}"/>`; }
        else { S.dir = e.altKey ? 'aligned' : dimDirFor(this.anchorPoint(this.page(), S.a), this.anchorPoint(this.page(), S.b), p); S.off = this.offsetFor(S.a, S.b, p, S.dir); const tmp = { type: 'dim', a: S.a, b: S.b, off: S.off, dir: S.dir, size: 8 }; const P = new SvgPainter(); paintItem(P, tmp, this._C); pv = `<g opacity=".8">${P.toString()}</g>`; }
      }
      this.preview = pv; this.render(); return;
    }
  }
  up(e) {
    // a double-click acts on release, so the button-up doesn't pull focus out of an editor it just opened
    if (this._pendingDbl) { const ev = this._pendingDbl; this._pendingDbl = null; this.dbl(ev); return; }
    const p = this.pt(e); const D = this.drag; this.drag = null; this.guides = null; this.extMarks = null; if (D?.kind === 'handle') this.snapMark = null; // the green snap ring is only a hint while dragging an end
    if (this.adjust?.dragging) { this.adjust.dragging = null; this.done(true); this.downAt = null; return; }
    if (this.band) {
      const b = this.band; this.band = null;
      if (Math.abs(b.x1 - b.x0) * this.z > 3) {
        const r = { x: Math.min(b.x0, b.x1), y: Math.min(b.y0, b.y1), w: Math.abs(b.x1 - b.x0), h: Math.abs(b.y1 - b.y0) };
        const crossing = b.x1 < b.x0;
        for (const it of this.items()) { const ib = this.bounds(it); const inside = ib.x >= r.x && ib.y >= r.y && ib.x + ib.w <= r.x + r.w && ib.y + ib.h <= r.y + r.h; const touch = ib.x <= r.x + r.w && ib.x + ib.w >= r.x && ib.y <= r.y + r.h && ib.y + ib.h >= r.y; if (crossing ? touch : inside) this.sel.add(it.id); }
      }
      this.render(true); this.downAt = null; return;
    }
    if (D?.kind === 'move' || D?.kind === 'handle') {
      // a plain click (no drag) on one of several selected items selects just that one
      if (!D.started && D.kind === 'move' && D.clicked && this.sel.size > 1) { this.sel = new Set([D.clicked]); this._panelDirty = true; }
      if (D.started) this.done(true); else this.render(true); this.downAt = null; return;
    }
    if (D?.kind === 'create') { this.preview = null; this.create(D.t, D.p0, p, e); this.downAt = null; return; }
    const t = this.tool;
    if (t === 'image' && this.downAt) { this.imgAt = p; $('file-img').value = ''; $('file-img').click(); }
    if (t === 'symbol' && this.downAt) this.placeSymbol(p);
    if (t === 'label' && this.toolState && this.downAt) {
      const S = this.toolState;
      if (!S.placed) { S.placed = true; if (!this.moved) return; }
      const a = this.anchorPoint(this.page(), S.a); if (Math.hypot(p.x - a.x, p.y - a.y) < 0.05) return;
      this.begin('Label');
      const it = { id: sid('l'), type: 'label', pts: [S.a, { x: p.x, y: p.y }], text: 'Label', style: 'note', size: 8, color: '#222', head: 'arrow' };
      this.items().push(it); this.toolState = null; this.preview = null; this.snapMark = null; this.sel = new Set([it.id]);
      this.done(true); this.editText(it, true);
    }
    if (t === 'dimension' && this.toolState?.b && this.downAt && this.toolState.off != null && this.toolState.placing) {
      const S = this.toolState; this.begin('Dimension');
      const it = { id: sid('d'), type: 'dim', a: S.a, b: S.b, off: S.off, dir: S.dir || 'aligned', size: 8, color: '#222', head: 'tick', text: '' };
      this.items().push(it); this.toolState = null; this.preview = null; this.snapMark = null; this.sel.clear(); this.done(true);
    } else if (t === 'dimension' && this.toolState?.b) this.toolState.placing = true;
    this.downAt = null;
  }
  dbl(e) {
    const p = this.pt(e);
    const it = this.hit(p);
    if (it && (it.type === 'text' || it.type === 'label')) { this.editText(it); return; }
    if (it && it.type === 'dim') { this.editDim(it); return; }
    if (it && it.type === 'drawing' && !this.tplMode) { this.adjust = { id: it.id }; this.sel = new Set([it.id]); this.render(true); this.ui.toast('Drag to slide the drawing inside its frame. Esc when done.'); return; }
    if (it && it.type === 'view' && !this.tplMode) { this.adjust = { id: it.id }; this.sel = new Set([it.id]); this.render(true); this.ui.toast(it.scale ? 'Drag to pan this view. The scale is fixed; change it in the panel.' : 'Drag to orbit, Shift-drag to pan, scroll to zoom. Esc when done.'); return; }
    if (!it && !this.tplMode && this.page().showTB !== false && this.hitTpl(p)) { this.enterTpl(); return; }
  }
  hitTpl(p) { const { w, h } = pageSize(this.page()); const list = this.doc.template.items.map((x) => tplToPage(x, this.doc.template, w, h)); const C = this._C; return this.hit(p, list.filter((x) => !(x.type === 'rect' && (x.pinX === 'stretch' && x.pinY === 'stretch')))) || null; }
  cursorFor(p, it) {
    const one = this.sel.size === 1 ? this.byId([...this.sel][0]) : null;
    if (one) { const hd = this.handles(one).find((h) => Math.hypot(h.x - p.x, h.y - p.y) < 7 / this.z); if (hd) return { n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize' }[hd.k] || 'crosshair'; }
    return it ? 'move' : 'default';
  }
  offsetFor(a0, b0, p, dir) { const a = this.anchorPoint(this.page(), a0), b = this.anchorPoint(this.page(), b0); const g = dimGeom(a, b, dir, 0); if (!g) return 0.3; return (p.x - a.x) * g.n.x + (p.y - a.y) * g.n.y; }

  translate(it, o, dx, dy) {
    if (o.pts) it.pts = o.pts.map((q, i) => {
      if (it.type === 'label' && i === 0) { if (q.view && !this.sel.has(it.id)) return q; const a = this.anchorPoint(this.page(), q); return { x: a.x + dx, y: a.y + dy }; }
      return { x: q.x + dx, y: q.y + dy };
    });
    if (it.type === 'dim') { for (const k of ['a', 'b']) { const a = this.anchorPoint(this.page(), o[k]); it[k] = { x: a.x + dx, y: a.y + dy }; } }
    if (o.x != null && !o.pts) { it.x = o.x + dx; it.y = o.y + dy; }
  }
  unionBounds(ids) {
    let b = null;
    for (const id of ids) { const it = this.byId(id); if (!it) continue; const c = this.bounds(it); if (!b) b = { ...c }; else { const x1 = Math.max(b.x + b.w, c.x + c.w), y1 = Math.max(b.y + b.h, c.y + c.h); b.x = Math.min(b.x, c.x); b.y = Math.min(b.y, c.y); b.w = x1 - b.x; b.h = y1 - b.y; } }
    return b || { x: 0, y: 0, w: 0, h: 0 };
  }
  // the left-, right-, top- and bottom-most points of a placed model view or drawing (what it shows, not its frame)
  extremesOf(it) {
    if (it.type === 'view') { const e = this.proj.extremes(it); if (!e) return null; const o = {}; for (const k of 'LRTB') o[k] = { x: it.x + e[k].x, y: it.y + e[k].y }; return o; }
    if (it.type === 'drawing') {
      const dw = this.dwOf(it); if (!dw) return null;
      const S = it.scale || dw.scale || 48; const key = JSON.stringify([dw.id, S, it.w, it.h, it.cx, it.cy, it.hidden || null, this.model.version]);
      this._dwExt = this._dwExt || new Map(); let hit = this._dwExt.get(it.id);
      if (!hit || hit.key !== key) {
        let L = null, R = null, T = null, B = null; const x0 = it.x, y0 = it.y;
        const Lst = drawList(dw, this.model.symbols || {}, S, { hidden: it.hidden || [] });
        for (const st of Lst.strokes) for (const p of st.pts) {
          const x = it.w / 2 + (p.x - (it.cx || 0)) / S, y = it.h / 2 - (p.y - (it.cy || 0)) / S;
          if (x < 0 || x > it.w || y < 0 || y > it.h) continue;
          if (!L || x < L.x) L = { x, y }; if (!R || x > R.x) R = { x, y }; if (!T || y < T.y) T = { x, y }; if (!B || y > B.y) B = { x, y };
        }
        hit = { key, e: L ? { L, R, T, B } : null }; this._dwExt.set(it.id, hit); void x0; void y0;
      }
      if (!hit.e) return null; const o = {}; for (const k of 'LRTB') o[k] = { x: it.x + hit.e[k].x, y: it.y + hit.e[k].y }; return o;
    }
    return null;
  }
  grid() { const g = (this.doc.settings.grid = this.doc.settings.grid || {}); if (!(g.size > 0)) g.size = 0.25; return g; }
  // align moving items: extreme points of views and drawings line up with other views' and drawings' extreme points;
  // otherwise edges and centers with other items and the page; with grid snap on, the group's left-most and
  // bottom-most points step along the grid
  alignSnap(b0, dx, dy, ids, D = null) {
    const tol = 6 / this.z; const { w: W, h: H } = pageSize(this.page());
    // moving extremes, measured once at their starting positions
    if (D && !D.ext) { D.ext = []; for (const id of ids) { const e = this.extremesOf(this.byId(id)); if (e) D.ext.push(e); } }
    const mExt = D?.ext || [];
    const best = (vals, cands) => { let r = null; for (const v of vals) for (const c of cands) { const d = c.v - v.v; if (Math.abs(d) < tol && (!r || Math.abs(d) < Math.abs(r.d) - 1e-9)) r = { d, c, m: v }; } return r; };
    // 1. extreme points ↔ extreme points (left/right with left/right x's, top/bottom with top/bottom y's)
    const oX = [], oY = [];
    for (const it of this.items()) { if (ids.has(it.id)) continue; const e = this.extremesOf(it); if (!e) continue; for (const k of 'LR') oX.push({ v: e[k].x, p: e[k] }); for (const k of 'TB') oY.push({ v: e[k].y, p: e[k] }); }
    const mX = [], mY = []; for (const e of mExt) { for (const k of 'LR') mX.push({ v: e[k].x + dx, p: { x: e[k].x + dx, y: e[k].y + dy } }); for (const k of 'TB') mY.push({ v: e[k].y + dy, p: { x: e[k].x + dx, y: e[k].y + dy } }); }
    let sx = best(mX, oX), sy = best(mY, oY); const guides = []; const marks = [];
    // 2. frames, edges and centers of everything else, and the page
    const xs = [0, W / 2, W].map((v) => ({ v })), ys = [0, H / 2, H].map((v) => ({ v }));
    for (const it of this.items()) { if (ids.has(it.id)) continue; const b = this.bounds(it); xs.push({ v: b.x }, { v: b.x + b.w / 2 }, { v: b.x + b.w }); ys.push({ v: b.y }, { v: b.y + b.h / 2 }, { v: b.y + b.h }); }
    const mx = [b0.x + dx, b0.x + dx + b0.w / 2, b0.x + dx + b0.w].map((v) => ({ v })), my = [b0.y + dy, b0.y + dy + b0.h / 2, b0.y + dy + b0.h].map((v) => ({ v }));
    const sx2 = sx ? null : best(mx, xs), sy2 = sy ? null : best(my, ys);
    // 3. grid: the left-most and bottom-most points of the moving group land on grid lines
    const G = this.grid(); let gx = null, gy = null;
    if (G.snap) {
      const left = mExt.length ? Math.min(...mExt.map((e) => e.L.x)) : b0.x, bottom = mExt.length ? Math.max(...mExt.map((e) => e.B.y)) : b0.y + b0.h;
      gx = Math.round((left + dx) / G.size) * G.size - (left + dx); gy = Math.round((bottom + dy) / G.size) * G.size - (bottom + dy);
    }
    if (sx) { dx += sx.d; const a = sx.c.p, b = { ...sx.m.p, x: sx.c.v }; const y0 = Math.min(a.y, b.y) - 0.3, y1 = Math.max(a.y, b.y) + 0.3; guides.push({ x1: sx.c.v, y1: y0, x2: sx.c.v, y2: y1, ext: true }); marks.push(a, { x: sx.c.v, y: sx.m.p.y }); }
    else if (sx2) { dx += sx2.d; guides.push({ x1: sx2.c.v, y1: 0, x2: sx2.c.v, y2: H }); }
    else if (gx != null) dx += gx;
    if (sy) { dy += sy.d; const a = sy.c.p, b = sy.m.p; const x0 = Math.min(a.x, b.x) - 0.3, x1 = Math.max(a.x, b.x) + 0.3; guides.push({ x1: x0, y1: sy.c.v, x2: x1, y2: sy.c.v, ext: true }); marks.push(a, { x: sy.m.p.x + (sx ? sx.d : 0), y: sy.c.v }); }
    else if (sy2) { dy += sy2.d; guides.push({ x1: 0, y1: sy2.c.v, x2: W, y2: sy2.c.v }); }
    else if (gy != null) dy += gy;
    this.extMarks = marks;
    return { dx, dy, guides };
  }
  dragHandle(D, p, e) {
    const it = D.it, o = D.orig, k = D.h;
    if (k === 'p0' || k === 'p1') { const i = k === 'p0' ? 0 : 1; const other = it.pts[1 - i]; it.pts[i] = e.shiftKey ? snap45(other, p) : { x: p.x, y: p.y }; return; }
    if (it.type === 'label') { if (k === 'a') { const s = this.snapAt(p); this.snapMark = s; it.pts[0] = this.anchorFrom(p, s); } else it.pts[1] = { x: p.x, y: p.y }; return; }
    if (it.type === 'dim' && k === 'txt') { // slide the text along the dimension line (past the ends too, like LayOut)
      const a = this.anchorPoint(this.page(), it.a), c = this.anchorPoint(this.page(), it.b); const g = dimGeom(a, c, it.dir, it.off ?? 0.3); if (!g) return;
      const L2 = (g.B2.x - g.A2.x) ** 2 + (g.B2.y - g.A2.y) ** 2 || 1; let t = ((p.x - g.A2.x) * (g.B2.x - g.A2.x) + (p.y - g.A2.y) * (g.B2.y - g.A2.y)) / L2;
      if (Math.abs(t - 0.5) < 0.04) t = 0.5; it.tpos = Math.max(-1.5, Math.min(2.5, t)); return;
    }
    if (it.type === 'dim') { if (k === 'off') it.off = this.offsetFor(it.a, it.b, p, it.dir); else { const s = this.snapAt(p); this.snapMark = s; it[k] = this.anchorFrom(p, s); } return; }
    const b = it.type === 'view' || it.type === 'drawing' ? { x: o.x, y: o.y, w: o.w, h: o.h } : D.b0;
    let x0 = b.x, y0 = b.y, x1 = b.x + b.w, y1 = b.y + b.h;
    if (k.includes('w')) x0 = Math.min(p.x, x1 - 0.1); if (k.includes('e')) x1 = Math.max(p.x, x0 + 0.1);
    if (k.includes('n')) y0 = Math.min(p.y, y1 - 0.1); if (k.includes('s')) y1 = Math.max(p.y, y0 + 0.1);
    const keep = (it.type === 'image' || it.type === 'north') !== e.shiftKey && k.length === 2;
    if (keep) { const ar = b.w / Math.max(1e-6, b.h); const w = x1 - x0; const h = w / ar; if (k.includes('n')) y0 = y1 - h; else y1 = y0 + h; }
    if (it.type === 'text' || it.type === 'legend' || it.type === 'scalebar' || it.type === 'plants' || it.type === 'estimate') { it.x = x0; it.w = x1 - x0; return; }
    if (it.type === 'north') { it.w = Math.max(0.3, x1 - x0); return; }
    it.x = x0; it.y = y0; it.w = x1 - x0; it.h = y1 - y0;
    // resizing crops: the model view's camera frame stays where it was on the page, so nothing inside moves
    if (it.type === 'view') { const f0 = o.crop || { w: o.w, h: o.h, x: 0, y: 0 }; it.crop = { w: f0.w, h: f0.h, x: f0.x + (x0 - o.x), y: f0.y + (y0 - o.y) }; if (Math.abs(it.crop.x) < 1e-9 && Math.abs(it.crop.y) < 1e-9 && Math.abs(it.crop.w - it.w) < 1e-9 && Math.abs(it.crop.h - it.h) < 1e-9) delete it.crop; }
    if (it.type === 'drawing') { const s = it.scale || 48; it.cx = (o.cx || 0) + ((x0 + x1) / 2 - (o.x + o.w / 2)) * s; it.cy = (o.cy || 0) - ((y0 + y1) / 2 - (o.y + o.h / 2)) * s; }
  }

  create(t, p0, p1, e) {
    const dragged = Math.hypot(p1.x - p0.x, p1.y - p0.y) * this.z > 6;
    const x = Math.min(p0.x, p1.x), y = Math.min(p0.y, p1.y), w = Math.abs(p1.x - p0.x), h = Math.abs(p1.y - p0.y);
    let it;
    if (t === 'view') { const cb = contentBox(this.doc, this.page()); it = dragged ? this.newView(x, y, w, h) : this.newView(p0.x, p0.y, Math.min(6, cb.w / 2), Math.min(4, cb.h / 2)); }
    else if (t === 'drawing') {
      const dw = (this.model.drawings || [])[0]; if (!dw) { this.ui.toast('Make a drawing in the Drawings mode first.'); return; }
      const cb = contentBox(this.doc, this.page()); const box = dragged ? { x, y, w, h } : { x: p0.x, y: p0.y, w: Math.min(6, cb.w / 2), h: Math.min(4, cb.h / 2) };
      it = { id: sid('w'), type: 'drawing', ...box, drawingId: dw.id, scale: dw.scale || 48, cx: 0, cy: 0, hidden: [], frame: false, caption: dw.name };
      this.centerDrawing(it);
    }
    else if (t === 'rect') { if (!dragged) return; it = { id: sid('r'), type: 'rect', x, y, w, h, fill: '#e9e4d8', stroke: null, sw: 0.75, radius: 0, opacity: 1 }; }
    else if (t === 'line') { if (!dragged) return; it = { id: sid('n'), type: 'line', pts: [p0, e.shiftKey ? snap45(p0, p1) : p1], stroke: '#2a2c2b', sw: 1, arrow: 'none', dash: false }; }
    else if (t === 'text') { it = { id: sid('x'), type: 'text', x: p0.x, y: p0.y, w: dragged ? w : 0, text: '', style: 'body' }; if (dragged) { it.x = x; it.y = y; } }
    this.begin('Add ' + (t === 'view' ? 'view' : t));
    this.items().push(it); this.sel = new Set([it.id]);
    if (t !== 'line' && t !== 'rect') this.setTool('select');
    if (t === 'drawing') this.ui.toast('Double-click the frame to slide the drawing inside it.', 3500);
    this.done(true);
    if (t === 'text') this.editText(it, true);
    if (t === 'view' && !this.model.scenes.length) this.ui.toast('Tip: save Scenes in the model to reuse camera views here.', 4000);
  }
  placeSymbol(p) {
    let it;
    const cb = contentBox(this.doc, this.page());
    if (this.symbol === 'legend') it = { id: sid('g'), type: 'legend', x: p.x, y: p.y, w: 2.6, cols: 1, size: 8, title: 'Materials' };
    else if (this.symbol === 'estimate') it = { id: sid('q'), type: 'estimate', x: p.x, y: p.y, w: 6.5, size: 7.5, title: 'Estimate', source: 'model', prices: true };
    else if (this.symbol === 'plants') it = { id: sid('q'), type: 'plants', x: p.x, y: p.y, w: 5.5, size: 7.5, title: 'Plant schedule', source: 'all' };
    else if (this.symbol === 'north') it = { id: sid('o'), type: 'north', x: p.x, y: p.y, w: 0.6, rot: 0 };
    else { const v = this.page().items.find((i) => i.type === 'view' && i.scale); it = { id: sid('b'), type: 'scalebar', x: p.x, y: p.y, w: 2.5, view: v?.id || null }; if (!v) this.ui.toast('Set a scale on a view first so the scale bar can measure it.', 4000); }
    this.begin('Add symbol'); this.items().push(it); this.sel = new Set([it.id]); this.setTool('select'); this.done(true);
  }
  readImage(f) {
    if (!f) return; const at = this.imgAt || { x: 1, y: 1 };
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 1800; const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
        const png = /png|svg|gif|webp/.test(f.type) && hasAlpha(g, c.width, c.height);
        const src = png ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.88);
        const w = 3; const it = { id: sid('i'), type: 'image', x: at.x, y: at.y, w, h: (w * c.height) / c.width, src, opacity: 1 };
        if (this._replace) { const t = this.byId(this._replace); this._replace = null; if (t) { this.begin('Replace image'); t.src = src; t.h = (t.w * c.height) / c.width; this.done(true); return; } }
        this.begin('Add image'); this.items().push(it); this.sel = new Set([it.id]); this.setTool('select'); this.done(true);
      };
      img.src = r.result;
    };
    r.readAsDataURL(f);
  }

  // keep a sheet's layout when its paper changes: scale everything to the new size
  rescale(page, before) {
    const after = pageSize(page); const k = Math.min(after.w / before.w, after.h / before.h);
    if (Math.abs(k - 1) < 1e-6) return;
    const P = (q) => ({ ...q, x: q.x * k, y: q.y * k });
    for (const it of page.items) {
      if (it.pts) it.pts = it.pts.map(P);
      if (it.a) { it.a = P(it.a); it.b = P(it.b); it.off = (it.off ?? 0.3) * k; }
      if (it.x != null) { it.x *= k; it.y *= k; }
      if (it.w) it.w *= k; if (it.h) it.h *= k; if (it.crop) it.crop = { w: it.crop.w * k, h: it.crop.h * k, x: it.crop.x * k, y: it.crop.y * k };
      if (it.type === 'text' || it.type === 'label' || it.type === 'legend' || it.type === 'dim') it.size = textStyleOf(it).size * k;
      if (it.tw) it.tw *= k;
    }
  }

  estimateLines(it) {
    const T = computeTakeoff(this.model, it.source || 'model'); const prices = it.prices !== false; const out = [];
    const q = (r) => (Number.isInteger(r.qty) ? String(r.qty) : r.qty.toLocaleString('en-US', { maximumFractionDigits: 1 }));
    for (const sec of T.sections) {
      const rows = sec.rows.filter((r) => !r.skip); if (!rows.length) continue;
      out.push({ kind: 'head', cells: [sec.title] });
      for (const r of rows) out.push({ kind: 'row', cells: prices ? [r.name, q(r), r.unit, r.rate != null ? money(r.rate) : '—', r.total != null ? money(r.total) : '—'] : [r.name, q(r), r.unit] });
      if (prices && T.sections.length > 1) out.push({ kind: 'sub', cells: [`${sec.title} subtotal`, '', '', '', money(sec.subtotal)] });
    }
    if (prices && T.sections.length) {
      if (T.markup) out.push({ kind: 'sub', cells: [`Markup ${T.markup}%`, '', '', '', money(T.markupAmt)] });
      if (T.tax) out.push({ kind: 'sub', cells: [`Tax ${T.tax}%`, '', '', '', money(T.taxAmt)] });
      out.push({ kind: 'total', cells: ['Total', '', '', '', money(T.total)] });
    }
    return out;
  }
  plantRows(it) {
    const counts = new Map(); const dws = (this.model.drawings || []).filter((d) => !it.source || it.source === 'all' || d.id === it.source);
    for (const dw of dws) for (const p of drawList(dw, this.model.symbols || {}, dw.scale || 48).plants) { const k = p.plant.id; if (!counts.has(k)) counts.set(k, { pl: p.plant, n: 0 }); counts.get(k).n++; }
    const ft = (v) => (v >= 24 ? Math.round(v / 12) + '′' : formatLength(v));
    return [...counts.values()].sort((a, b) => (a.pl.type === b.pl.type ? a.pl.name.localeCompare(b.pl.name) : a.pl.type.localeCompare(b.pl.type)))
      .map(({ pl, n }) => ({ code: pl.code, qty: n, name: pl.common || pl.name, bot: pl.bot, size: `${ft(pl.d)} × ${ft(pl.h)}`, native: pl.native }));
  }
  // the drawing a sheet item shows: all of it, or just the part (group) that was sent here
  dwOf(it) { const dw = (this.model.drawings || []).find((d) => d.id === it.drawingId); return dw && it.dgroup ? partOf(dw, it.dgroup) : dw; }
  centerDrawing(it) {
    const dw = this.dwOf(it); if (!dw) return;
    const b = drawingBox(dw, this.model.symbols || {}, it.scale || 48); if (!b) { it.cx = 0; it.cy = 0; return; }
    it.cx = (b.x0 + b.x1) / 2; it.cy = (b.y0 + b.y1) / 2;
  }
  fitDrawingScale(it) {
    const dw = this.dwOf(it); if (!dw) return;
    const b = drawingBox(dw, this.model.symbols || {}, it.scale || 48); if (!b) return;
    const need = Math.max((b.x1 - b.x0) / (it.w * 0.92), (b.y1 - b.y0) / (it.h * 0.92));
    const opts = SCALES.filter((s) => s.v > 0).map((s) => s.v).sort((a, c) => a - c);
    it.scale = opts.find((v) => v >= need) || opts[opts.length - 1]; this.centerDrawing(it);
  }

  // right-click inside a viewport you're adjusting: hide the object there, or bring hidden ones back
  viewObjectMenu(v, p, cx, cy, withItem = false) {
    const pick = pickViewObject(this.app, v, p, 7 / this.z); const hitId = pick?.id || null; const objs = topObjects(this.app, viewModel(this.app, v)); const name = (id) => objs.find((o) => o.id === id)?.name || 'object';
    const hidden = v.hide || []; const items = [];
    if (hitId) { this.flashObject(v, hitId, 2500); items.push({ label: `Hide “${name(hitId)}” in this viewport`, run: () => { this.hl = null; this.begin('Hide in view'); v.hide = [...new Set([...hidden, hitId])]; this.done(true); this.renderPanel?.(); } }); }
    else items.push({ label: pick?.loose ? 'That’s loose geometry, not a group: group it in Models to hide it here' : 'No group or component there: right-click right on one', disabled: true });
    if (hidden.length) { items.push('-'); for (const id of hidden) items.push({ label: `Show “${name(id)}”`, run: () => { this.begin('Show in view'); v.hide = hidden.filter((x) => x !== id); if (!v.hide.length) delete v.hide; this.done(true); this.renderPanel?.(); } }); items.push({ label: 'Show all', run: () => { this.begin('Show all objects'); delete v.hide; this.done(true); this.renderPanel?.(); } }); }
    items.push({ label: 'Pick objects to show in the panel…', run: () => { this.sel = new Set([v.id]); this.render(true); this.renderPanel(); document.querySelector('.vobjs')?.scrollIntoView({ block: 'center' }); } });
    if (withItem) { items.push('-', { label: 'Adjust camera', run: () => { this.adjust = { id: v.id }; this.render(true); } }, { label: 'Duplicate', key: '⌘D', run: () => this.duplicateSel() }, { label: 'Move to sheet…', run: () => this.moveDialog() }, { label: 'Bring to front', run: () => this.arrange(true) }, { label: 'Send to back', run: () => this.arrange(false) }, { label: 'Delete', key: '⌫', run: () => this.deleteSel() }); }
    this.ui.menu(cx, cy, items);
  }
  // outline one object of a viewport for a moment (what a menu or list row refers to)
  flashObject(v, id, ms = 0) { const r = objectRect(this.app, v, id); this.hl = r; clearTimeout(this._hlT); if (ms) this._hlT = setTimeout(() => { this.hl = null; this.render(); }, ms); this.render(); }
  // ---------- view camera adjust ----------
  unlink(v) { if (v.linked !== false && sceneOf(this.app, v.sceneId)) v.cam = clone(sceneOf(this.app, v.sceneId).cam); v.linked = false; }
  adjustOrbit(v, dx, dy) {
    const c = v.cam; const pos = new THREE.Vector3().fromArray(c.pos), tgt = new THREE.Vector3().fromArray(c.target), q = new THREE.Quaternion().fromArray(c.q);
    const qz = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -dx * 0.006);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q); let qx = new THREE.Quaternion().setFromAxisAngle(right, -dy * 0.006);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q).applyQuaternion(qx); if (Math.abs(fwd.z) > 0.995) qx = new THREE.Quaternion();
    const r = qz.multiply(qx); pos.sub(tgt).applyQuaternion(r).add(tgt); q.premultiply(r);
    c.pos = pos.toArray(); c.q = q.toArray();
  }
  adjustPan(v, dx, dy) {
    const c = viewCam(this.app, v); const pos = new THREE.Vector3().fromArray(v.cam.pos), tgt = new THREE.Vector3().fromArray(v.cam.target), q = new THREE.Quaternion().fromArray(v.cam.q);
    const hpx = frameOf(v).h * this.z; let s;
    if (c.ortho) s = (c.half * 2) / hpx; else s = (2 * pos.distanceTo(tgt) * Math.tan(THREE.MathUtils.degToRad(this.app.view.persp.fov / 2))) / hpx;
    const d = new THREE.Vector3(1, 0, 0).applyQuaternion(q).multiplyScalar(-dx * s).add(new THREE.Vector3(0, 1, 0).applyQuaternion(q).multiplyScalar(dy * s));
    v.cam.pos = pos.add(d).toArray(); v.cam.target = tgt.add(d).toArray();
  }
  adjustZoom(v, f) {
    if (v.scale) { this.ui.toast('This view has a set scale. Change the scale in the panel, or resize the frame.'); return; }
    this.begin('Zoom view'); this.unlink(v);
    if (v.cam.ortho) v.cam.half *= f;
    else { const pos = new THREE.Vector3().fromArray(v.cam.pos), tgt = new THREE.Vector3().fromArray(v.cam.target); v.cam.pos = pos.sub(tgt).multiplyScalar(f).add(tgt).toArray(); }
    clearTimeout(this._zt); this._zt = setTimeout(() => this.done(true), 300); this.render();
  }

  // ---------- text editing ----------
  editText(it, isNew = false) {
    this.endEdit();
    const ta = document.createElement('textarea'); ta.className = 'sheet-edit'; ta.value = it.text || ''; ta.spellcheck = true;
    const ts = textStyleOf(it); const z = this.z;
    let x = it.x, y = it.y, w = it.w;
    if (it.type === 'label') { const b = this.bounds(it); const right = it.pts[1].x >= this.anchorPoint(this.page(), it.pts[0]).x; x = right ? it.pts[1].x + 0.19 : b.x; y = it.pts[1].y - (ts.size / 72) * 0.7; w = it.tw || 0; }
    Object.assign(ta.style, { left: x * z + 'px', top: y * z + 'px', width: (w ? w * z : Math.max(160, (this.bounds(it).w + 0.6) * z)) + 'px', minHeight: (ts.size / 72) * 1.4 * z + 'px', font: `${ts.bold && FONTS[ts.font]?.bold ? 600 : 400} ${(ts.size / 72) * z}px ${FONTS[ts.font].css}, sans-serif`, color: ts.color, textAlign: it.type === 'label' ? 'left' : ts.align, textTransform: ts.caps ? 'uppercase' : 'none', lineHeight: ts.font === 'display' ? 1.18 : 1.3 });
    const grow = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
    ta.addEventListener('input', grow);
    ta.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); this.endEdit(); } });
    ta.addEventListener('blur', () => setTimeout(() => { if (this.editing?.ta === ta && document.activeElement !== ta && !this._keepEdit) this.endEdit(); }, 120));
    this.editing = { id: it.id, ta, isNew, orig: it.text };
    if (!isNew) this.begin('Edit text');
    this.render(true);
    requestAnimationFrame(() => { ta.focus(); grow(); ta.select(); });
  }
  // edit a dimension's text in place, like LayOut: "<>" is the measured length; type around it, or replace it
  editDim(it) {
    this.endEdit();
    const a = this.anchorPoint(this.page(), it.a), b = this.anchorPoint(this.page(), it.b); const L = dimLabel(it, a, b, this._C || this.ctx(this.page(), this.pageIdx)); if (!L) return;
    const z = this.z; const inp = document.createElement('input'); inp.type = 'text'; inp.className = 'sheet-edit dim-edit'; inp.spellcheck = false;
    inp.value = it.text && it.text.trim() ? it.text : '<>';
    const fs = Math.max(13, L.size * z); const w = Math.max(140, (Math.max(L.text.length, (it.text || '<>').length) + 8) * fs * 0.6);
    Object.assign(inp.style, { left: (L.cx * z - w / 2) + 'px', top: (L.cy * z - fs * 0.9) + 'px', width: w + 'px', height: fs * 1.8 + 'px', font: `400 ${fs}px ${FONTS[it.font || 'sans']?.css || 'sans-serif'}`, textAlign: 'center', transform: `rotate(${L.ang}deg)`, transformOrigin: '50% 50%', color: it.color || '#222', padding: '0 4px' });
    inp.title = '<> is the measured length. Type before or after it (e.g. "<> TYP."), or replace it with your own text. Enter to finish, Esc to cancel.';
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); this.endEdit(); } if (e.key === 'Escape') { e.preventDefault(); inp.value = this.editing?.orig ?? ''; this.editing.cancel = true; this.endEdit(); } });
    inp.addEventListener('blur', () => setTimeout(() => { if (this.editing?.ta === inp && document.activeElement !== inp) this.endEdit(); }, 120));
    this.editing = { id: it.id, ta: inp, isNew: false, orig: it.text || '', dim: true };
    this.begin('Edit dimension text'); this.sel = new Set([it.id]);
    this.render(true); this.ui.status?.();
    $('hint').textContent = '<> is the measured length: type around it ("<> TYP.", "≈ <>"), or replace it with your own text. Enter to finish, Esc to cancel.';
    requestAnimationFrame(() => { inp.focus(); const i = inp.value.indexOf('<>'); if (i >= 0) inp.setSelectionRange(i + 2, i + 2); else inp.select(); });
  }
  endEdit() {
    const E = this.editing; if (!E) return; this.editing = null;
    if (E.dim) {
      const it = this.byId(E.id);
      if (it) { const v = E.cancel ? E.orig : E.ta.value; it.text = !v.trim() || v.trim() === '<>' ? '' : v; if ((it.text || '') === (E.orig || '')) this.model.dropCheckpoint(); }
      E.ta.remove(); $('hint').textContent = HINTS[this.tool] || ''; this.done(true); this.renderPanel?.(); return;
    }
    const it = this.byId(E.id);
    if (it) {
      it.text = E.ta.value;
      if (!it.text.trim()) { const i = this.items().indexOf(it); this.items().splice(i, 1); this.sel.delete(it.id); }
      else if (!E.isNew && it.text === E.orig) this.model.dropCheckpoint();
    }
    E.ta.remove(); this.done(true);
  }
  insertField(f) {
    const tok = `{${f}}`;
    if (this.editing) { const ta = this.editing.ta; const s = ta.selectionStart, e = ta.selectionEnd; ta.value = ta.value.slice(0, s) + tok + ta.value.slice(e); ta.selectionStart = ta.selectionEnd = s + tok.length; ta.focus(); return; }
    const it = [...this.sel].map((id) => this.byId(id)).find((i) => i && (i.type === 'text' || i.type === 'label'));
    if (!it) return; this.begin('Insert field'); it.text = (it.text ? it.text + (it.text.endsWith(' ') ? '' : ' ') : '') + tok; this.done(true);
  }

  // ---------- commands ----------
  deleteSel() {
    if (!this.sel.size) return; this.begin('Delete');
    const list = this.items(); for (const id of this.sel) { const i = list.findIndex((x) => x.id === id); if (i >= 0) list.splice(i, 1); }
    this.sel.clear(); this.done(true);
  }
  duplicateSel(offset = 0.25) {
    if (!this.sel.size) return; this.begin('Duplicate'); const list = this.items(); const nsel = new Set();
    for (const id of this.sel) { const it = this.byId(id); if (!it) continue; const c = clone(it); c.id = sid(it.type[0]); this.translate(c, clone(c), offset, offset); if (c.vtype) c.vnum = this.nextVnum(this.page(), null); list.push(c); nsel.add(c.id); }
    this.sel = nsel; this.done(true);
  }
  // move the selection to another sheet, keeping each item's id (so callouts and the index still find it) and its
  // place on the page; a number already used there gets the next free one
  moveToSheet(to) {
    const from = this.page(); const ids = new Set(this.sel); if (!ids.size || this.tplMode) return;
    let dest; if (to === '_new') { this.addPage(); dest = this.page(); } else dest = this.doc.pages[+to]; // (adding a sheet is its own undo step)
    if (!dest || dest === from) return;
    this.begin('Move to sheet');
    const moving = from.items.filter((i) => ids.has(i.id)); from.items = from.items.filter((i) => !ids.has(i.id));
    for (const it of moving) { if (it.vtype && dest.items.some((o) => o.vtype && String(o.vnum) === String(it.vnum))) it.vnum = this.nextVnum(dest, null); dest.items.push(it); }
    this.pageIdx = this.doc.pages.indexOf(dest); this.sel = new Set(moving.map((i) => i.id)); this.done(true);
    this.ui.toast(`Moved ${moving.length === 1 ? 'it' : `${moving.length} items`} to ${dest.number ? `${dest.number} ` : ''}${dest.name}.`, 3000);
  }
  moveDialog() {
    if (!this.sel.size) return; const cur = this.pageIdx;
    const opts = this.doc.pages.map((p, i) => (i === cur ? '' : `<option value="${i}">${esc(`${p.number || i + 1}  ${p.name}`)}</option>`)).join('') + '<option value="_new">New sheet</option>';
    this.ui.modal(`<h2>Move to sheet</h2><div class="kv"><span class="k">Sheet</span><select id="mv-to">${opts}</select></div><div class="empty">It keeps its place on the page, and anything pointing to it still finds it.</div>
      <div class="row" style="justify-content:flex-end"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Move</button></div>`, (m, close) => {
      m.querySelector('[data-x]').onclick = close; m.querySelector('[data-ok]').onclick = () => { const v = m.querySelector('#mv-to').value; close(); this.moveToSheet(v); };
    });
  }
  copySel() { this.clip = [...this.sel].map((id) => clone(this.byId(id))).filter(Boolean); if (this.clip.length) this.ui.toast('Copied'); }
  paste() {
    if (!this.clip?.length) return; this.begin('Paste'); const list = this.items(); this.sel = new Set();
    const taken = new Set(this.doc.pages.flatMap((p) => p.items.map((i) => i.id)));
    for (const it of this.clip) { const c = clone(it); c.id = taken.has(it.id) ? sid(it.type[0]) : it.id; taken.add(c.id); this.translate(c, clone(c), 0.25, 0.25); if (c.vtype && this.page().items.some((o) => o.vtype && String(o.vnum) === String(c.vnum))) c.vnum = this.nextVnum(this.page(), null); list.push(c); this.sel.add(c.id); }
    this.clip = this.clip.map((it) => { const c = clone(it); this.translate(c, clone(c), 0.25, 0.25); return c; });
    this.done(true);
  }
  arrange(front) {
    const list = this.items(); const picked = list.filter((i) => this.sel.has(i.id)); if (!picked.length) return;
    this.begin(front ? 'Bring to front' : 'Send to back');
    const rest = list.filter((i) => !this.sel.has(i.id)); list.length = 0; list.push(...(front ? [...rest, ...picked] : [...picked, ...rest])); this.done(true);
  }
  align(k) {
    const its = [...this.sel].map((id) => this.byId(id)).filter(Boolean); if (its.length < 2) return;
    const U = this.unionBounds([...this.sel]); this.begin('Align');
    for (const it of its) {
      const b = this.bounds(it); let dx = 0, dy = 0;
      if (k === 'l') dx = U.x - b.x; if (k === 'r') dx = U.x + U.w - b.x - b.w; if (k === 'c') dx = U.x + U.w / 2 - b.x - b.w / 2;
      if (k === 't') dy = U.y - b.y; if (k === 'b') dy = U.y + U.h - b.y - b.h; if (k === 'm') dy = U.y + U.h / 2 - b.y - b.h / 2;
      this.translate(it, clone(it), dx, dy);
    }
    this.done(true);
  }
  itemMenu(x, y) {
    const n = this.sel.size; const one = n === 1 ? this.byId([...this.sel][0]) : null;
    const items = [];
    if (one?.type === 'view') items.push({ label: 'Adjust camera', run: () => { this.adjust = { id: one.id }; this.render(true); } });
    if (one && (one.type === 'text' || one.type === 'label')) items.push({ label: 'Edit text', run: () => this.editText(one) });
    items.push({ label: 'Duplicate', key: '⌘D', disabled: !n, run: () => this.duplicateSel() });
    items.push({ label: 'Bring to front', disabled: !n, run: () => this.arrange(true) }, { label: 'Send to back', disabled: !n, run: () => this.arrange(false) });
    if (!this.tplMode) items.push({ label: 'Move to sheet…', disabled: !n, run: () => this.moveDialog() });
    items.push('-');
    if (!this.tplMode) items.push({ label: 'Edit title block…', run: () => this.enterTpl() }); else items.push({ label: 'Done editing title block', run: () => this.exitTpl() });
    items.push({ label: 'Delete', key: '⌫', disabled: !n, run: () => this.deleteSel() });
    this.ui.menu(x, y, items);
  }

  onKey(e) {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return true;
    const mod = e.metaKey || e.ctrlKey; const k = e.key.toLowerCase();
    if (mod) {
      const map = { z: () => (e.shiftKey ? this.app.redo() : this.app.undo()), y: () => this.app.redo(), s: () => this.ui.save(), o: () => this.ui.open(), a: () => { this.sel = new Set(this.items().map((i) => i.id)); this.render(true); }, d: () => this.duplicateSel(), c: () => this.copySel(), v: () => this.paste(), x: () => { this.copySel(); this.deleteSel(); }, '=': () => this.zoomBy(1.25), '-': () => this.zoomBy(0.8), 0: () => { this.fit(); this.render(); } };
      if (map[k]) { e.preventDefault(); map[k](); }
      return true;
    }
    if (e.key === 'Enter' && this.tool === 'elevmark' && this.elevmarkFinish()) return true;
    if (e.key === 'Escape') {
      if (this.ui.closeMenus()) return true;
      if (this.adjust) { this.adjust = null; this.render(true); return true; }
      if (this.tool === 'secmark' || this.tool === 'elevmark') { this.setTool('select'); return true; }
      if (this.toolState) { this.toolState = null; this.preview = null; this.snapMark = null; this.render(); return true; }
      if (this.tool !== 'select') { this.setTool('select'); return true; }
      if (this.sel.size) { this.sel.clear(); this.render(true); return true; }
      if (this.tplMode) { this.exitTpl(); return true; }
      return true;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.deleteSel(); return true; }
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (arrows[e.key] && this.sel.size) {
      e.preventDefault(); const st = e.shiftKey ? 0.25 : 1 / 16; const [dx, dy] = arrows[e.key];
      if (!this._nudgeT) this.begin('Nudge'); clearTimeout(this._nudgeT); this._nudgeT = setTimeout(() => { this._nudgeT = null; }, 700);
      for (const id of this.sel) { const it = this.byId(id); this.translate(it, clone(it), dx * st, dy * st); }
      this.done(); this._panelDirty = true; return true;
    }
    const keys = { ' ': 'select', w: 'view', g: 'drawing', t: 'text', l: 'label', d: 'dimension', r: 'rect', n: 'line', i: 'image' };
    if (keys[e.key]) { e.preventDefault(); this.setTool(keys[e.key]); return true; }
    if (e.key === '?') { this.ui.help(true); return true; }
    return true;
  }

  // ---------- right panel ----------
  renderPanel() {
    const el = $('sheet-props'); const its = [...this.sel].map((id) => this.byId(id)).filter(Boolean);
    $('sheet-props-title').textContent = !its.length && this.tplMode ? 'Editing title block' : its.length === 1 ? ({ view: 'View', drawing: 'Drawing', plants: 'Plant schedule', estimate: 'Estimate', text: 'Text', label: 'Label', dim: 'Dimension', rect: 'Rectangle', line: 'Line', image: 'Image', legend: 'Materials legend', north: 'North arrow', scalebar: 'Scale bar' }[its[0].type]) : its.length ? `${its.length} items` : this.tplMode ? 'Title block' : 'Sheet';
    el.innerHTML = its.length === 1 ? this.propsHTML(its[0]) : its.length ? this.multiHTML() : this.pageHTML();
    this.bindProps(el, its);
    if (!this._sideBuilt) { this._sideBuilt = true; }
    this.renderSide();
  }
  row(label, html) { return `<span class="k">${label}</span>${html}`; }
  // architectural drawing type and number for a placed view or drawing (off unless the user picks one: Plumb is
  // also used just for sketching ideas). A typed view gets a US-style view title: number over sheet number.
  vtypeRows(it) {
    const dup = it.vtype && it.vnum && this.page().items.some((o) => o !== it && o.vtype && o.vnum === it.vnum);
    return `<div class="kv">${this.row('Drawing type', `<select data-vtype>${VTYPES.map(([v, l]) => `<option value="${v}" ${(it.vtype || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
      ${it.vtype ? this.row('Number', `<input type="text" data-vnum value="${esc(it.vnum || '')}" style="width:5em">`) : ''}</div>
      ${dup ? `<div class="empty" style="color:#b45309">Number ${esc(it.vnum)} is used twice on this sheet.</div>` : ''}`;
  }
  // section marks and detail tags on a drawing shown here: relink, flip or delete them without leaving Sheets
  calloutRows(it) {
    const part = this.dwOf(it); if (!part) return ''; const cos = part.ents.filter((e) => e.t === 'callout'); if (!cos.length) return '';
    const views = allViews(this.model); const one = (id) => { const v = views.find((x) => x.id === id); return v ? `${v.num ?? '?'} / ${v.sheet}` : id ? 'a deleted view' : 'nothing yet'; }; const to = (e) => (e.kind === 'elevation' ? (e.arrows || []).map((a) => one(a.target)).join(', ') : one(e.target));
    return `<div class="matgroup">Marks on this drawing</div>${cos.map((e) => `<div class="kv"><span class="k">${{ section: 'Section mark', elevation: 'Elevation mark' }[e.kind] || 'Detail tag'}</span><span class="v">→ ${esc(to(e))}</span></div>
      <div class="row" style="gap:6px;margin:0 0 8px"><button class="btn" data-co-link="${e.id}">Link…</button>${e.kind === 'section' ? `<button class="btn" data-co-flip="${e.id}">Flip direction</button>` : ''}<button class="btn" data-co-del="${e.id}">Delete</button></div>`).join('')}`;
  }
  coEnt(id) { for (const d of this.model.drawings || []) { const e = d.ents.find((x) => x.id === id); if (e) return { dw: d, e }; } return null; }
  // the next free drawing number on a sheet: 1, 2, 3…
  nextVnum(page, skip) { const used = new Set(page.items.filter((o) => o !== skip && o.vtype).map((o) => String(o.vnum))); let n = 1; while (used.has(String(n))) n++; return String(n); }
  sel_(prop, opts, val) { return `<select data-prop="${prop}">${opts.map(([v, l]) => (v === '__group' ? `<optgroup label="${esc(l)}">` : `<option value="${esc(v)}" ${String(v) === String(val ?? '') ? 'selected' : ''}>${esc(l)}</option>`)).join('')}</select>`; }
  pageHTML() {
    if (this.tplMode) return `<div class="empty">Draw and edit title block items with the tools on the left. Text can show fields like {Project} or {Sheet number} that fill in on every sheet. Each item stays pinned to the nearest page edge, so the block fits all paper sizes.</div><div class="row"><button class="btn primary" id="tpl-done2">Done</button></div>`;
    const p = this.page();
    return `<div class="kv">${this.row('Sheet title', `<input type="text" data-page="name" value="${esc(p.name)}">`)}${this.row('Number', `<input type="text" data-page="number" value="${esc(p.number)}" placeholder="${this.pageIdx + 1}">`)}${!String(p.number || '').trim() ? `<span class="k"></span><span class="v" style="color:#b45309">No number: the title block and callouts use its position (${this.pageIdx + 1}).</span>` : ''}
      ${this.row('Paper', `<select data-page="size">${Object.entries(PAPER).map(([k, v]) => `<option value="${k}" ${p.size === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>`)}
      ${this.row('Orientation', `<div class="seg"><button data-orient="landscape" class="${p.orient !== 'portrait' ? 'on' : ''}">Landscape</button><button data-orient="portrait" class="${p.orient === 'portrait' ? 'on' : ''}">Portrait</button></div>`)}
      ${this.row('Background', `<input type="color" data-page="bg" value="${p.bg || '#ffffff'}">`)}</div>
      <label class="check"><input type="checkbox" data-page="showTB" ${p.showTB !== false ? 'checked' : ''}> Show title block on this sheet</label>`;
  }
  multiHTML() {
    return `<div class="row"><button class="btn" data-align="l" title="Align left">Left</button><button class="btn" data-align="c" title="Align centers">Center</button><button class="btn" data-align="r" title="Align right">Right</button></div>
      <div class="row"><button class="btn" data-align="t">Top</button><button class="btn" data-align="m">Middle</button><button class="btn" data-align="b">Bottom</button></div>
      <div class="row"><button class="btn" data-cmd="dup">Duplicate</button><button class="btn" data-cmd="del">Delete</button></div>`;
  }
  textProps(it, withAlign = true) {
    const ts = textStyleOf(it);
    return `${this.row('Style', this.sel_('style', Object.entries(TEXT_STYLES).map(([k, v]) => [k, v.label]), it.style || 'body'))}
      ${this.row('Font', this.sel_('font', Object.entries(FONTS).map(([k, v]) => [k, v.label]), ts.font))}
      ${this.row('Size (pt)', `<input type="number" data-prop="size" data-num="1" min="4" max="300" step="0.5" value="${+ts.size.toFixed(1)}">`)}
      ${this.row('Color', `<input type="color" data-prop="color" value="${ts.color}">`)}
      ${this.row('', `<div class="row"><label class="check"><input type="checkbox" data-prop="bold" ${ts.bold ? 'checked' : ''}> Bold</label><label class="check"><input type="checkbox" data-prop="caps" ${ts.caps ? 'checked' : ''}> Caps</label></div>`)}
      ${withAlign ? this.row('Align', `<div class="seg">${['left', 'center', 'right'].map((a) => `<button data-set="align" data-val="${a}" class="${ts.align === a ? 'on' : ''}">${a[0].toUpperCase() + a.slice(1)}</button>`).join('')}</div>`) : ''}
      ${this.row('Field', `<select data-field><option value="">Insert a field…</option>${FIELDS.map((f) => `<option>${f}</option>`).join('')}</select>`)}`;
  }
  propsHTML(it) {
    const common = `<div class="row"><button class="btn" data-cmd="front">To front</button><button class="btn" data-cmd="back">To back</button><button class="btn" data-cmd="dup">Duplicate</button><button class="btn" data-cmd="del">Delete</button>${this.tplMode ? '' : '<button class="btn" data-cmd="moveto">Move to sheet…</button>'}</div>`;
    const pins = this.tplMode ? `<div class="kv">${this.row('Pin across', this.sel_('pinX', [['', 'Auto'], ['start', 'Left'], ['end', 'Right'], ['stretch', 'Stretch']], it.pinX || ''))}${this.row('Pin down', this.sel_('pinY', [['', 'Auto'], ['start', 'Top'], ['end', 'Bottom'], ['stretch', 'Stretch']], it.pinY || ''))}</div>` : '';
    let h = '';
    switch (it.type) {
      case 'view': {
        const vm = viewModel(this.app, it); const scenes = scenesOfModel(this.app, vm); const linked = it.linked !== false && sceneOf(this.app, it.sceneId);
        const mods = this.model.models;
        h = this.vtypeRows(it) + `<div class="kv">${mods.length > 1 ? this.row('Model', `<select data-vmodel>${mods.map((x) => `<option value="${x.id}" ${x.id === vm ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`) : ''}${this.row('Scene', `<select data-scene>${scenes.map((s) => `<option value="${s.id}" ${linked && it.sceneId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}<option value="" ${!linked ? 'selected' : ''}>${linked ? 'Custom camera…' : 'Custom camera'}</option></select>`)}
          ${this.row('Scale', `<select data-prop="scale" data-num="1">${SCALES.map((s) => (s.group ? `<optgroup label="${s.group}">` : `<option value="${s.v}" ${(it.scale || 0) === s.v ? 'selected' : ''}>${esc(s.label)}</option>`)).join('')}</select>`)}
          ${this.row('Style', this.sel_('style', Object.entries(STYLES).map(([k, v]) => [k, v.label]), it.style))}
          ${this.row('Background', this.sel_('bg', BG_OPTS, it.bg || ''))}
          ${this.row('Line weight', `<input type="range" data-prop="lw" data-num="1" min="0.4" max="3" step="0.1" value="${it.lw || 1}">`)}
          ${this.row('Caption', `<input type="text" data-prop="caption" value="${esc(it.caption || '')}" placeholder="e.g. Plan view">`)}</div>
          <div class="row"><label class="check"><input type="checkbox" data-prop="shadows" ${it.shadows ? 'checked' : ''}> Shadows</label><label class="check"><input type="checkbox" data-prop="textures" ${it.textures !== false ? 'checked' : ''}> Textures</label><label class="check"><input type="checkbox" data-prop="ground" ${it.ground !== false ? 'checked' : ''}> Ground</label><label class="check"><input type="checkbox" data-prop="frame" ${it.frame ? 'checked' : ''}> Frame</label></div>
          ${it.shadows ? `<div class="kv">${this.row('Sun time', `<input type="range" data-prop="sunTime" data-num="1" min="5" max="20" step="0.25" value="${it.sunTime ?? 14}">`)}${this.row('Month', `<input type="range" data-prop="sunMonth" data-num="1" min="1" max="12" step="1" value="${it.sunMonth ?? 6}">`)}</div>` : ''}
          ${(() => { const objs = topObjects(this.app, vm); if (!objs.length) return ''; const hid = new Set(it.hide || []); return `<div class="matgroup">Objects shown${hid.size ? ` <button class="linkbtn" data-cmd="showall">Show all</button>` : ''}</div><div class="vobjs">${objs.map((o) => `<label class="check"><input type="checkbox" data-vobj="${o.id}" ${hid.has(o.id) ? '' : 'checked'}> ${esc(o.name)}</label>`).join('')}</div>`; })()}
          <div class="row"><button class="btn" data-cmd="adjust">Adjust camera</button><button class="btn" data-cmd="matchmodel" title="Use the camera you left the model view at">Use model camera</button></div>
          <div class="empty">${linked ? 'Linked to its scene: update the scene in the model and this view follows.' : 'Custom camera. Pick a scene to link it again.'}</div>`;
        break;
      }
      case 'drawing': {
        const dws = this.model.drawings || []; const dw = dws.find((d) => d.id === it.drawingId); const hid = new Set(it.hidden || []);
        h = this.vtypeRows(it) + this.calloutRows(it) + `<div class="kv">${this.row('Drawing', `<select data-drawing>${dws.map((d) => `<option value="${d.id}" ${d.id === it.drawingId ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select>`)}
          ${this.row('Scale', `<select data-prop="scale" data-num="1">${SCALES.filter((s) => s.v !== 0).map((s) => (s.group ? `<optgroup label="${s.group}">` : `<option value="${s.v}" ${(it.scale || 48) === s.v ? 'selected' : ''}>${esc(s.label)}</option>`)).join('')}${SCALES.some((s) => s.v === it.scale) ? '' : `<option value="${it.scale}" selected>${esc(scaleLabel(it.scale))}</option>`}</select>`)}
          ${it.dgroup ? this.row('Shows', `<span class="v">${dw && groupOf(dw, it.dgroup) ? `Part: ${esc(groupOf(dw, it.dgroup).name)}` : 'A part that was ungrouped or erased'}</span>`) : ''}
          ${this.row('Caption', `<input type="text" data-prop="caption" value="${esc(it.caption || '')}">`)}
          ${this.row('Style', this.sel_('style', [['line', 'Line work (vector)'], ['marker', 'Marker plan (rendered)']], it.style || 'line'))}</div>
          <div class="row"><label class="check"><input type="checkbox" data-prop="frame" ${it.frame ? 'checked' : ''}> Frame</label>${it.style === 'marker' ? `<label class="check"><input type="checkbox" data-prop="shadows" ${it.shadows !== false ? 'checked' : ''}> Shadows</label>` : ''}</div>
          ${dw ? `<div class="matgroup">Trace sheets shown</div>${[...dw.sheets].reverse().map((sh) => `<label class="check"><input type="checkbox" data-dwsheet="${sh.id}" ${hid.has(sh.id) || sh.hidden ? '' : 'checked'} ${sh.hidden ? 'disabled' : ''}> ${esc(sh.name)}</label>`).join('')}` : ''}
          <div class="row"><button class="btn" data-cmd="dwcenter">Center drawing</button><button class="btn" data-cmd="dwfit">Fit with a standard scale</button><button class="btn" data-cmd="dwedit">Edit drawing</button>${it.dgroup ? '<button class="btn" data-cmd="wholedw">Show whole drawing</button>' : ''}</div>
          <div class="empty">${it.style === 'marker' ? 'Rendered in marker from the drawing’s plants and hatches. Adjust light, shadows and looseness in Drawings → Presentation.' : 'Vector line work at true pen weights. Text and dimensions keep their printed size at any scale.'}</div>`;
        break;
      }
      case 'text': h = `<div class="kv">${this.textProps(it)}${this.row('Width', `<select data-wrap><option value="auto" ${!it.w ? 'selected' : ''}>Fit text</option><option value="fixed" ${it.w ? 'selected' : ''}>Wrap at box width</option></select>`)}</div>`; break;
      case 'label': h = `<div class="kv">${this.textProps(it, false)}${this.row('Pointer', this.sel_('head', [['arrow', 'Arrow'], ['dot', 'Dot']], it.head || 'arrow'))}</div>`; break;
      case 'dim': h = `<div class="kv">${this.row('Measure', this.sel_('dir', [['aligned', 'Point to point (aligned)'], ['h', 'Horizontal distance'], ['v', 'Vertical distance']], it.dir || 'aligned'))}${this.row('Text', `<input type="text" data-prop="text" value="${esc(it.text || '<>')}" placeholder="<>" title="<> is the measured length">`)}${this.row('Size (pt)', `<input type="number" data-prop="size" data-num="1" min="4" max="72" step="0.5" value="${it.size || 8}">`)}${this.row('Ends', this.sel_('head', [['tick', 'Ticks'], ['arrow', 'Arrows']], it.head || 'tick'))}${this.row('Color', `<input type="color" data-prop="color" value="${it.color || '#222222'}">`)}</div><div class="empty">${dimIsOverridden(it.text) ? '<b>Custom text:</b> this dimension shows your text, not the measured length, so it won’t update. Put <> back in the text to measure again.' : it.a.view && it.b.view ? 'Attached to the model: it updates when the model changes.' : 'Not attached to the model. Drag an end onto a model point inside a view to attach it.'} Double-click the dimension to edit its text; <> is the measured length.</div>`; break;
      case 'rect': h = `<div class="kv">${this.row('Fill', `<div class="row"><input type="color" data-prop="fill" value="${it.fill || '#ffffff'}"><label class="check"><input type="checkbox" data-nofill ${!it.fill ? 'checked' : ''}> None</label></div>`)}${this.row('Outline', `<div class="row"><input type="color" data-prop="stroke" value="${it.stroke || '#2a2c2b'}"><label class="check"><input type="checkbox" data-nostroke ${!it.stroke ? 'checked' : ''}> None</label></div>`)}${this.row('Outline (pt)', `<input type="number" data-prop="sw" data-num="1" min="0.1" max="20" step="0.25" value="${it.sw ?? 0.75}">`)}${this.row('Corners', `<input type="range" data-prop="radius" data-num="1" min="0" max="1" step="0.02" value="${it.radius || 0}">`)}${this.row('Opacity', `<input type="range" data-prop="opacity" data-num="1" min="0.05" max="1" step="0.05" value="${it.opacity ?? 1}">`)}</div>`; break;
      case 'line': h = `<div class="kv">${this.row('Color', `<input type="color" data-prop="stroke" value="${it.stroke || '#2a2c2b'}">`)}${this.row('Weight (pt)', `<input type="number" data-prop="sw" data-num="1" min="0.1" max="20" step="0.25" value="${it.sw ?? 1}">`)}${this.row('Arrows', this.sel_('arrow', [['none', 'None'], ['end', 'At end'], ['both', 'Both ends']], it.arrow || 'none'))}</div><label class="check"><input type="checkbox" data-prop="dash" ${it.dash ? 'checked' : ''}> Dashed</label>`; break;
      case 'image': h = `<div class="kv">${this.row('Opacity', `<input type="range" data-prop="opacity" data-num="1" min="0.05" max="1" step="0.05" value="${it.opacity ?? 1}">`)}</div><div class="row"><button class="btn" data-cmd="replace">Replace image…</button></div><div class="empty">Drag a corner to resize; it keeps its proportions. Hold Shift to stretch.</div>`; break;
      case 'legend': h = `<div class="kv">${this.row('Title', `<input type="text" data-prop="title" value="${esc(it.title || '')}">`)}${this.row('Columns', `<input type="number" data-prop="cols" data-num="1" min="1" max="6" step="1" value="${it.cols || 1}">`)}${this.row('Text (pt)', `<input type="number" data-prop="size" data-num="1" min="5" max="40" step="0.5" value="${it.size || 8}">`)}</div><div class="empty">Lists every material painted in the model (${usedMaterials(this.model).length} now) and updates automatically.</div>`; break;
      case 'estimate': { h = `<div class="kv">${this.row('Title', `<input type="text" data-prop="title" value="${esc(it.title || '')}">`)}${this.row('Counts from', `<select data-prop="source">${scopes(this.model).map((o) => `<option value="${o.id}" ${(it.source || 'model') === o.id ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select>`)}${this.row('Show prices', `<select data-prop="prices" data-bool="1"><option value="1" ${it.prices !== false ? 'selected' : ''}>Yes (estimate)</option><option value="0" ${it.prices === false ? 'selected' : ''}>No (quantities only)</option></select>`)}${this.row('Text (pt)', `<input type="number" data-prop="size" data-num="1" min="5" max="30" step="0.5" value="${it.size || 7.5}">`)}</div><div class="row"><button class="btn" id="est-open">Edit prices…</button></div><div class="empty">Updates as the design changes. Prices come from your Components library, or job prices set in Estimate.</div>`; break; }
      case 'plants': { const dws = this.model.drawings || []; h = `<div class="kv">${this.row('Title', `<input type="text" data-prop="title" value="${esc(it.title || '')}">`)}${this.row('Counts from', `<select data-prop="source"><option value="all" ${!it.source || it.source === 'all' ? 'selected' : ''}>All drawings</option>${dws.map((d) => `<option value="${d.id}" ${it.source === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select>`)}${this.row('Text (pt)', `<input type="number" data-prop="size" data-num="1" min="5" max="30" step="0.5" value="${it.size || 7.5}">`)}</div><div class="empty">Counts every plant symbol on visible trace sheets and updates as you plant.</div>`; break; }
      case 'north': h = `<div class="kv">${this.row('Rotation', `<input type="range" data-prop="rot" data-num="1" min="-180" max="180" step="1" value="${it.rot || 0}">`)}</div><div class="row"><button class="btn" data-cmd="northview">Match a plan view</button></div>`; break;
      case 'scalebar': { const vs = this.page().items.filter((i) => i.type === 'view'); h = `<div class="kv">${this.row('Measures', `<select data-prop="view">${vs.map((v, i) => `<option value="${v.id}" ${it.view === v.id ? 'selected' : ''}>${esc(v.caption || `View ${i + 1}`)}${v.scale ? ' · ' + esc(scaleLabel(v.scale)) : ' (no scale)'}</option>`).join('')}</select>`)}</div>`; break; }
    }
    return h + pins + common;
  }
  bindProps(el, its) {
    const it = its.length === 1 ? its[0] : null; const page = this.page();
    const set = (fn, label = 'Edit', live = false) => { if (!live || !this._liveEdit) { this.begin(label); this._liveEdit = live; } fn(); this.done(); if (!live) this._liveEdit = false; };
    el.querySelectorAll('[data-co-link]').forEach((b) => b.onclick = () => { const r = this.coEnt(b.dataset.coLink); if (r) linkDialog(this.ui, this.app, r.e, { onDone: () => { this.render(true); this.renderPanel(); } }); });
    el.querySelectorAll('[data-co-flip]').forEach((b) => b.onclick = () => { const r = this.coEnt(b.dataset.coFlip); if (!r) return; this.app.begin('Flip section mark'); r.e.side = -(r.e.side || 1); afterDrawingChange(this.app, r.dw); });
    el.querySelectorAll('[data-co-del]').forEach((b) => b.onclick = () => { const r = this.coEnt(b.dataset.coDel); if (!r) return; this.app.begin('Delete mark'); r.dw.ents = r.dw.ents.filter((x) => x !== r.e); afterDrawingChange(this.app, r.dw); this.renderPanel(); });
    el.querySelector('[data-vtype]')?.addEventListener('change', (e) => { const v = e.target.value; set(() => { if (v) { it.vtype = v; if (!it.vnum) it.vnum = this.nextVnum(this.page(), it); } else { delete it.vtype; delete it.vnum; } }, 'Drawing type'); this.renderPanel(); });
    el.querySelector('[data-vnum]')?.addEventListener('change', (e) => { const v = e.target.value.trim(); set(() => { it.vnum = v || this.nextVnum(this.page(), it); }, 'Drawing number'); this.renderPanel(); });
    el.querySelectorAll('[data-vtype],[data-vnum]').forEach((i) => i.addEventListener('keydown', (e) => e.stopPropagation()));
    el.querySelectorAll('[data-prop]').forEach((inp) => {
      const prop = inp.dataset.prop; const num = !!inp.dataset.num;
      const val = () => (inp.type === 'checkbox' ? inp.checked : inp.dataset.bool ? inp.value === '1' : num ? +inp.value : inp.value);
      const apply = (live) => set(() => {
        it[prop] = val() === '' && (prop === 'pinX' || prop === 'pinY') ? null : val();
        if (prop === 'style' && it.type === 'text' || prop === 'style' && it.type === 'label') { for (const k of ['font', 'size', 'bold', 'caps', 'color']) delete it[k]; this._panelDirty = true; }
        if (prop === 'scale' && it.type === 'view') this._panelDirty = true;
        if (prop === 'shadows') this._panelDirty = true;
      }, 'Edit', live);
      if (inp.type === 'range' || inp.type === 'color' || (inp.type === 'text' && prop !== 'text') || inp.type === 'number') { inp.addEventListener('input', () => apply(true)); inp.addEventListener('change', () => { this._liveEdit = false; if (prop === 'style' || prop === 'shadows') this.renderPanel(); }); }
      else inp.addEventListener('change', () => { apply(false); if (prop === 'style' || prop === 'scale' || prop === 'shadows') this.renderPanel(); });
      if (prop === 'text' && inp.tagName === 'INPUT') inp.addEventListener('input', () => apply(true));
    });
    el.querySelectorAll('[data-set]').forEach((b) => b.onclick = () => { set(() => { it[b.dataset.set] = b.dataset.val; }); this.renderPanel(); });
    el.querySelector('[data-field]')?.addEventListener('change', (e) => { const f = e.target.value; e.target.value = ''; if (f) { this._keepEdit = true; this.insertField(f); setTimeout(() => { this._keepEdit = false; }, 200); } });
    el.querySelector('[data-wrap]')?.addEventListener('change', (e) => { set(() => { it.w = e.target.value === 'fixed' ? Math.max(1, this.bounds(it).w) : 0; }); });
    el.querySelector('#est-open')?.addEventListener('click', () => this.app.ui.openEstimate(it.source || 'model', () => this.render()));
    el.querySelector('[data-nofill]')?.addEventListener('change', (e) => { set(() => { it.fill = e.target.checked ? null : '#e9e4d8'; }); this.renderPanel(); });
    el.querySelector('[data-nostroke]')?.addEventListener('change', (e) => { set(() => { it.stroke = e.target.checked ? null : '#2a2c2b'; }); this.renderPanel(); });
    el.querySelector('[data-vmodel]')?.addEventListener('change', (e) => {
      const id = e.target.value; set(() => {
        it.model = id; const sc = scenesOfModel(this.app, id)[0];
        if (sc) this.linkScene(it, sc); else { it.linked = false; it.sceneId = null; delete it.crop; const pose = this.model.modelEntry(id)?.pose; if (pose) it.cam = clone(pose); }
      }, 'Change model'); this.renderPanel();
    });
    el.querySelector('[data-scene]')?.addEventListener('change', (e) => {
      const id = e.target.value; set(() => {
        if (id) { const sc = sceneOf(this.app, id); delete it.crop; it.sceneId = id; it.linked = true; it.section = sc.section ?? null; it.cam = clone(sc.cam); it.style = sc.style || it.style; it.shadows = !!sc.shadows; it.sunTime = sc.sunTime ?? it.sunTime; it.sunMonth = sc.sunMonth ?? it.sunMonth; if (!it.caption) it.caption = sc.name; }
        else this.unlink(it);
      }, 'Change scene'); this.renderPanel();
    });
    el.querySelectorAll('[data-cmd]').forEach((b) => b.onclick = () => {
      const c = b.dataset.cmd;
      if (c === 'del') this.deleteSel(); if (c === 'dup') this.duplicateSel(); if (c === 'moveto') this.moveDialog(); if (c === 'front') this.arrange(true); if (c === 'back') this.arrange(false);
      if (c === 'adjust') { this.adjust = { id: it.id }; this.render(true); }
      if (c === 'showall') { set(() => { delete it.hide; }, 'Show all objects'); this.renderPanel(); }
      if (c === 'dwcenter') set(() => this.centerDrawing(it), 'Center drawing');
      if (c === 'dwfit') { set(() => this.fitDrawingScale(it), 'Fit drawing'); this.renderPanel(); }
      if (c === 'dwedit') { this.ui.setMode('drawings', it.drawingId); if (it.dgroup) this.app.drawings.selectPart(it.dgroup); }
      if (c === 'wholedw') set(() => { delete it.dgroup; }, 'Show whole drawing');
      if (c === 'matchmodel') set(() => { it.linked = false; delete it.crop; it.model = this.model.activeModel; it.cam = clone(this.app.view._saved.pose); }, 'Use model camera');
      if (c === 'replace') { this._replace = it.id; $('file-img').value = ''; $('file-img').click(); }
      if (c === 'northview') { const v = page.items.find((x) => x.type === 'view'); if (!v) { this.ui.toast('Add a plan view to the sheet first.'); return; } const q = new THREE.Quaternion().fromArray(viewCam(this.app, v).q); const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q.clone().invert()); set(() => { it.rot = Math.round((Math.atan2(up.x, up.y) * 180) / Math.PI); }); this.renderPanel(); }
    });
    el.querySelectorAll('[data-align]').forEach((b) => b.onclick = () => this.align(b.dataset.align));
    el.querySelector('[data-drawing]')?.addEventListener('change', (e) => { set(() => { it.drawingId = e.target.value; delete it.dgroup; const d = this.model.drawings.find((x) => x.id === it.drawingId); it.hidden = []; if (d) { it.scale = d.scale || it.scale; if (!it.caption || this.model.drawings.some((x) => x.name === it.caption)) it.caption = d.name; } this.centerDrawing(it); }, 'Change drawing'); this.renderPanel(); });
    el.querySelectorAll('[data-vobj]').forEach((c) => { const row = c.closest('label'); row.addEventListener('mouseenter', () => this.flashObject(it, c.dataset.vobj)); row.addEventListener('mouseleave', () => { this.hl = null; this.render(); }); });
    el.querySelectorAll('[data-vobj]').forEach((c) => c.addEventListener('change', () => { set(() => { const s2 = new Set(it.hide || []); if (c.checked) s2.delete(c.dataset.vobj); else s2.add(c.dataset.vobj); if (s2.size) it.hide = [...s2]; else delete it.hide; }, c.checked ? 'Show in view' : 'Hide in view'); this.renderPanel(); }));
    el.querySelectorAll('[data-dwsheet]').forEach((c) => c.addEventListener('change', () => set(() => { const s2 = new Set(it.hidden || []); if (c.checked) s2.delete(c.dataset.dwsheet); else s2.add(c.dataset.dwsheet); it.hidden = [...s2]; }, 'Drawing sheets')));
    el.querySelectorAll('[data-page]').forEach((inp) => {
      const k = inp.dataset.page;
      inp.addEventListener(inp.type === 'checkbox' || inp.tagName === 'SELECT' ? 'change' : 'input', () => {
        set(() => { const before = pageSize(page); page[k] = inp.type === 'checkbox' ? inp.checked : inp.value; if (k === 'size') this.rescale(page, before); }, 'Sheet settings', inp.type === 'text' || inp.type === 'color');
        if (inp.type === 'text' || inp.type === 'color') { clearTimeout(this._pgT); this._pgT = setTimeout(() => { this._liveEdit = false; }, 800); }
        if (k === 'size') { this.fit(); this.render(true); } else if (k === 'name' || k === 'number') this.renderStripLabels();
      });
    });
    el.querySelectorAll('[data-orient]').forEach((b) => b.onclick = () => { if (page.orient === b.dataset.orient || (!page.orient && b.dataset.orient === 'landscape')) return; set(() => { const before = pageSize(page); page.orient = b.dataset.orient; this.rescale(page, before); }, 'Orientation'); this.fit(); this.render(true); });
    $('tpl-done2')?.addEventListener('click', () => this.exitTpl());
    el.querySelectorAll('input[type=text], input[type=number]').forEach((i) => i.addEventListener('keydown', (e) => e.stopPropagation()));
  }
  renderStripLabels() { this.strip.querySelectorAll('[data-pg]').forEach((el) => { const p = this.doc.pages[+el.dataset.pg]; el.querySelector('span').innerHTML = `<b>${esc(p.number)}</b> ${esc(p.name)}`; }); }

  // title block, project info and export panels
  renderSide() {
    const doc = this.doc; const key = JSON.stringify([doc.template.name, this.tplMode, doc.settings.dpi, this._libVer]) ;
    const tb = $('sheet-tb');
    if (tb.dataset.key !== key) {
      tb.dataset.key = key;
      const lib = this.library();
      tb.innerHTML = `<div class="kv">${this.row('Template', `<select id="tb-pick"><optgroup label="Starters">${Object.entries(STARTERS).map(([k, v]) => `<option value="s:${k}">${v.name}</option>`).join('')}</optgroup>${lib.length ? `<optgroup label="My templates">${lib.map((t, i) => `<option value="l:${i}">${esc(t.name)}</option>`).join('')}</optgroup>` : ''}<option value="" selected hidden>${esc(doc.template.name)}</option></select>`)}</div>
        <div class="row">${this.tplMode ? '<button class="btn primary" id="tb-edit">Done editing</button>' : '<button class="btn" id="tb-edit">Edit title block</button>'}<button class="btn" id="tb-save">Save to my templates</button></div>
        <div class="empty">One title block appears on every sheet and adapts to each paper size.</div>`;
      $('tb-pick').onchange = (e) => {
        const v = e.target.value; if (!v) return;
        const t = v.startsWith('s:') ? STARTERS[v.slice(2)] : this.library()[+v.slice(2)].tpl;
        this.begin('Change title block'); this.doc.template = instantiateTemplate(t); if (this.tplMode) this.loadTpl(); this.sel.clear(); this.done(true);
      };
      $('tb-edit').onclick = () => (this.tplMode ? this.exitTpl() : this.enterTpl());
      $('tb-save').onclick = () => this.saveToLibrary();
    }
    const info = $('sheet-info');
    if (!info.childElementCount) {
      info.innerHTML = `<div class="kv">${INFO_FIELDS.map(([k, l]) => this.row(l, `<input type="text" data-info="${k}" placeholder="${k === 'date' ? 'Today' : ''}">`)).join('')}</div><div class="empty">These fill the {Fields} in your title block and text.</div>`;
      info.querySelectorAll('[data-info]').forEach((inp) => {
        inp.addEventListener('keydown', (e) => e.stopPropagation());
        inp.addEventListener('input', () => { if (!this._infoEdit) { this.begin('Project info'); this._infoEdit = true; } this.doc.info[inp.dataset.info] = inp.value; this.ui.autosave(); this.render(); clearTimeout(this._infoT); this._infoT = setTimeout(() => { this._infoEdit = false; this.doc.pages.forEach((_, i) => this.renderThumb(i)); }, 600); });
      });
    }
    info.querySelectorAll('[data-info]').forEach((inp) => { if (document.activeElement !== inp) inp.value = doc.info[inp.dataset.info] || ''; });
    const ex = $('sheet-export');
    if (ex.dataset.dpi !== String(doc.settings.dpi)) {
      ex.dataset.dpi = doc.settings.dpi;
      ex.innerHTML = `<div class="kv">${this.row('Quality', `<select id="ex-dpi">${DPI.map(([v, l]) => `<option value="${v}" ${doc.settings.dpi === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}</div><div class="row"><button class="btn primary" id="ex-pdf">Export PDF (all sheets)</button><button class="btn" id="ex-png">PNG of this sheet</button></div>`;
      $('ex-dpi').onchange = (e) => { this.doc.settings.dpi = +e.target.value; this.ui.autosave(); };
      $('ex-pdf').onclick = () => this.exportPDF(); $('ex-png').onclick = () => this.exportPNG();
    }
  }
  library() { try { return JSON.parse(localStorage.getItem(LIB_KEY) || '[]'); } catch (e) { return []; } }
  saveToLibrary() {
    if (this.tplMode) this.saveTpl();
    this.ui.modal(`<h2>Save title block</h2><p>Saved templates are available in every project you open in this browser.</p><input type="text" id="tb-name" value="${esc(this.doc.template.name === 'Side strip' || this.doc.template.name === 'Bottom band' || this.doc.template.name === 'Corner block' ? 'My title block' : this.doc.template.name)}"><div class="row" style="justify-content:flex-end"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Save</button></div>`, (m, close) => {
      const inp = m.querySelector('#tb-name'); inp.focus(); inp.select();
      const go = () => {
        const name = inp.value.trim() || 'My title block'; const lib = this.library(); const t = clone(this.doc.template); t.name = name;
        const i = lib.findIndex((x) => x.name === name); if (i >= 0) lib[i] = { name, tpl: t }; else lib.push({ name, tpl: t });
        try { localStorage.setItem(LIB_KEY, JSON.stringify(lib)); this.doc.template.name = name; this._libVer = (this._libVer || 0) + 1; this.ui.toast(`Saved “${name}” to your templates`); this.ui.autosave(); this.renderSide(); }
        catch (e) { this.ui.toast('Couldn’t save the template here: browser storage is full or blocked. It is still saved inside this project file.', 5000); }
        close();
      };
      inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); if (e.key === 'Escape') close(); };
      m.querySelector('[data-x]').onclick = close; m.querySelector('[data-ok]').onclick = go;
    });
  }

  async exportPDF() {
    this.endEdit(); if (this.tplMode) this.saveTpl();
    try { const blob = await exportPDF(this); if (blob) deliver(this.ui, `${this.ui.docName()} sheets.pdf`, blob, 'pdf'); }
    catch (err) { console.error(err); this.ui.toast('PDF export failed: ' + err.message, 6000); }
    finally { this.cache.invalidateAll(); this.render(true); }
  }
  async exportPNG() {
    this.endEdit(); if (this.tplMode) this.saveTpl();
    try { const blob = await exportPagePNG(this, this.doc.pages.indexOf(this.page())); if (blob) deliver(this.ui, `${this.ui.docName()} - ${this.page().name}.png`, blob, 'png'); }
    catch (err) { console.error(err); this.ui.toast('PNG export failed: ' + err.message, 6000); }
    finally { this.cache.invalidateAll(); this.render(true); }
  }
}

function snap45(a, p) { const dx = p.x - a.x, dy = p.y - a.y; const L = Math.hypot(dx, dy); const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4); return { x: a.x + Math.cos(ang) * L, y: a.y + Math.sin(ang) * L }; }
function hasAlpha(g, w, h) { const d = g.getImageData(0, 0, w, h).data; for (let i = 3; i < d.length; i += 4 * 97) if (d[i] < 250) return true; return false; }
export { hash };
