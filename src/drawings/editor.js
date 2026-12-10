// Drawings mode: 2D drafting on stacked sheets of trace with an AutoCAD-style command line.
import * as G from './geom.js';
import * as GR from './groups.js';
import { splineLength } from './spline.js';
import { fillViewSheet, fillImageSheet } from '../section.js';
import { loadDS, saveDS, polarAngles, markerPath, SNAP_NAME, SNAPS, INCREMENTS, draftingDialog } from './dsettings.js';
import { renderMarker, MARKER_DEFAULTS, LIGHTS, HABITS, TEXTURES, plantChar } from './marker.js';
import { COMMANDS, BUILTINS, findCommand, notYet, suggestCommands } from './commands.js';
import { renderCanvas, paintLists, paintImages, viewXf, INK, drawingKey } from './render.js';
import { SCALES, scaleLabel } from '../sheets/doc.js';
import { sendSelection } from '../sendto.js';
import { linkDialog, goToView, resolveTarget, placeDetailView, openCallout, targetsOf } from '../callouts.js';
import { partUses, useLines } from '../partuses.js';
import { formatLength, parseLength, formatArea } from '../units.js';
import { library, libItem, catOf, fieldsFor } from '../library.js';
import { detailsDialog, money } from '../compInfo.js';
import { plantNeeds, SUN_NEEDS } from '../site.js';
const polyA = (l) => { let A = 0; for (let i = 0; i < l.length; i++) { const p = l[i], q = l[(i + 1) % l.length]; A += p.x * q.y - q.x * p.y; } return Math.abs(A) / 2; };
import { plantLib, getPlant, FORMS, plantStrokes, CATEGORIES } from './plants.js';
import { renderPlantBrowser } from './plantbrowser.js';
import { addLibraryPlant, addItem } from '../library.js';
import { renderComponentsPanel, saveDialog } from '../compPanel.js';
import { ensureSymbol, planThumb } from '../components.js';
const CATKEYS = Object.keys(CATEGORIES);
const ftLabel = (v) => (v >= 24 ? Math.round(v / 12) + '′' : formatLength(v));

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ACCENT = '#1d63ff';
const sv = (d) => `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const EYE = sv('<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/>');
const EYE_OFF = sv('<path d="M3 3l18 18"/><path d="M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6.4 0 10 6.5 10 6.5a17 17 0 0 1-3.1 3.9M6.3 6.6C3.6 8.4 2 12 2 12s3.6 6.5 10 6.5a9 9 0 0 0 4.1-1"/>');
const SNAP_ON = sv('<path d="M6 3v8a6 6 0 0 0 12 0V3"/><path d="M6 7h4M14 7h4"/>');
const SNAP_OFF = sv('<path d="M6 3v8a6 6 0 0 0 12 0V3"/><path d="M3 3l18 18"/>');
const LOCK = sv('<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>');
const UNLOCK = sv('<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 7.6-1.7"/>');
const LINEWORK = new Set(['line', 'pline', 'circle', 'arc', 'spline']);
const SNAP_PRI = { end: 0, int: 0, cen: 1, gcen: 1, quad: 1, mid: 1, ins: 1, perp: 2, tan: 2, near: 3 };
const ic = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const TOOLBAR = [
  ['Draw', [['LINE', 'L', ic('<path d="M4 20 20 4"/><circle cx="4" cy="20" r="1.4" fill="currentColor"/><circle cx="20" cy="4" r="1.4" fill="currentColor"/>')], ['PLINE', 'PL', ic('<path d="M3 18 9 7l6 9 6-11"/>')], ['SPLINE', 'SPL', ic('<path d="M3 17C6 4 10 4 12 12s6 8 9-5"/><circle cx="3" cy="17" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="21" cy="7" r="1.2" fill="currentColor"/>')], ['RECTANG', 'REC', ic('<rect x="4" y="6" width="16" height="12"/>')], ['CIRCLE', 'C', ic('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="1" fill="currentColor"/>')], ['TANCIRCLE', 'TC', ic('<path d="M3 20 21 20M3 20 15 3"/><circle cx="11.2" cy="14.3" r="5.7"/>')], ['TANLINE', 'TL', ic('<path d="M3 20h18"/><circle cx="12" cy="13" r="7"/><circle cx="12" cy="20" r="1.3" fill="currentColor"/>')], ['ARC', 'A', ic('<path d="M4 18A9 9 0 0 1 20 18"/>')], ['HATCH', 'H', ic('<rect x="4" y="4" width="16" height="16"/><path d="m4 12 8-8M4 20 20 4M12 20l8-8"/>')]]],
  ['Modify', [['MOVE', 'M', ic('<path d="M12 3v18M3 12h18"/><path d="m9 6 3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>')], ['COPY', 'CO', ic('<rect x="8" y="8" width="12" height="12" rx="1"/><path d="M16 8V4H4v12h4"/>')], ['ROTATE', 'RO', ic('<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/>')], ['MIRROR', 'MI', ic('<path d="M12 3v18" stroke-dasharray="2 2"/><path d="M9 6 3 18h6zM15 6l6 12h-6z"/>')], ['SCALE', 'SC', ic('<rect x="3.5" y="10.5" width="10" height="10"/><path d="m11 13 8-8M14 5h5v5"/>')], ['OFFSET', 'O', ic('<path d="M4 18 12 6l8 12"/><path d="M8 18l4-6 4 6" stroke-dasharray="2 2"/>')], ['TRIM', 'TR', ic('<path d="M4 12h6M14 12h6" /><path d="M12 4v16"/><path d="m8 8 8 8" stroke-width="1.2"/>')], ['EXTEND', 'EX', ic('<path d="M4 12h10" /><path d="M14 12h5" stroke-dasharray="2 2"/><path d="M20 4v16"/>')], ['FILLET', 'F', ic('<path d="M4 4v8a8 8 0 0 0 8 8h8"/>')], ['JOIN', 'J', ic('<path d="M3 17 10 10"/><path d="M14 10h7"/><circle cx="12" cy="10" r="1.6" fill="currentColor"/>')], ['ERASE', 'E', ic('<path d="m4.5 15.5 9-9 6 6-6.5 6.5H8z"/><path d="M13 19h7"/>')]]],
  ['Annotate', [['TEXT', 'T', ic('<path d="M5 6V4.5h14V6M12 4.5v15M9 19.5h6"/>')], ['DIMLINEAR', 'DLI', ic('<path d="M4 7v10M20 7v10M4 12h16"/><path d="m6 14 3-4M15 14l3-4"/>')], ['DIMALIGNED', 'DAL', ic('<path d="M4 14 14 4M10 20 20 10"/><path d="M7 17 17 7"/>')], ['LEADER', 'LE', ic('<circle cx="5" cy="19" r="1.3" fill="currentColor"/><path d="M6 18 13 9h7"/>')], ['DETAILTAG', 'DT', ic('<circle cx="7.5" cy="8" r="4.5" stroke-dasharray="2 1.6"/><path d="M11 10.8 14.6 13.6"/><circle cx="17.5" cy="16.5" r="4"/><path d="M13.5 16.5h8"/>')], ['SECTIONMARK', 'SM', ic('<path d="M4 12h16" stroke-dasharray="5 2 1.5 2"/><circle cx="4.5" cy="12" r="2.6"/><circle cx="19.5" cy="12" r="2.6"/><path d="M2 12h5M17 12h5M4.5 9.4 4.5 6M19.5 9.4V6"/>')], ['ELEVMARK', 'EM', ic('<circle cx="12" cy="12" r="4.2"/><path d="M12 3.5 15 7.8H9zM20.5 12 16.2 15V9z" fill="currentColor"/>')]]],
  ['Landscape', [['PLANT', 'PT', ic('<circle cx="12" cy="12" r="8"/><path d="M12 12l5-3M12 12l-4-5M12 12l-2 6"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>')]]],
  ['View', [['PAN', 'P', ic('<path d="M7.5 12.5V6.8a1.4 1.4 0 0 1 2.8 0v4.7V4.9a1.4 1.4 0 0 1 2.8 0v6.6V6a1.4 1.4 0 0 1 2.8 0v6.5-3a1.4 1.4 0 0 1 2.8 0V15a6 6 0 0 1-6 6h-1.4a6 6 0 0 1-4.6-2.2L4.3 15.6a1.5 1.5 0 0 1 2.3-1.9z"/>')]]],
  ['Symbols', [['GROUP', 'G', ic('<rect x="3" y="3" width="18" height="18" rx="2" stroke-dasharray="3 2"/><rect x="7" y="7" width="5" height="5"/><circle cx="15" cy="15" r="2.6"/>')], ['BLOCK', 'B', ic('<rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="3 2"/><circle cx="12" cy="12" r="4"/>')], ['INSERT', 'I', ic('<circle cx="12" cy="12" r="5"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>')]]],
];

export class Drawings {
  constructor(app) {
    window.addEventListener('plumb-img', () => { this._mk = null; this._thumbs?.clear(); if (this.app.mode === 'drawings') { this.draw(); this.renderStrip(); } });
    this.app = app; this.ui = app.ui; this.G = G; // (G for tests and the console)
    this.v = { cx: 0, cy: 0, z: 2, W: 100, H: 100 };
    this.sel = new Set(); this.pickfirst = []; this.highlight = []; this.selBuf = [];
    this.cur = null; this.req = null; this.history = []; this.typed = []; this.typedIdx = -1;
    this.mem = {}; this.ds = loadDS(); this.ortho = this.ds.ortho; this.polar = this.ds.polar; this.osnap = this.ds.osnap; this.otrack = this.ds.otrack; this.acq = []; this.parDir = null;
    this.canvas = $('draw-canvas'); this.g = this.canvas.getContext('2d'); this.area = $('draw-area');
    this.input = $('cmd-input');
    this.buildToolbar(); this.bind();
    new ResizeObserver(() => { if (this.app.mode === 'drawings') this.resize(); }).observe(this.area);
  }
  get model() { return this.app.model; }
  get syms() { if (!this.model.symbols) this.model.symbols = {}; return this.model.symbols; }
  get dw() { const list = this.model.drawings; return list.find((d) => d.id === this.dwId) || list[0]; }
  get S() { return this.dw.scale || 48; }
  get pens() { return this.model.settings.pens || null; }
  plantLib() { return plantLib(this.model); }
  currentPlant() { return getPlant(this.model, this.dw.plant || 'acer-circinatum'); }
  // the Hand, like Models: while it's on, dragging moves the view (the point you grab stays under the cursor).
  // It doesn't end a command in progress: pan, then Esc / Enter / P (or the Hand button) and carry on where you were.
  setHand(on) {
    if (!!this.hand === !!on) return; this.hand = !!on; this.panDrag = null;
    this.canvas.style.cursor = on ? 'grab' : 'default'; document.querySelectorAll('#draw-tools [data-cmd="PAN"]').forEach((b) => b.classList.toggle('on', this.hand));
    this.msg(on ? '<Pan: drag to move the view. Scroll to zoom. Esc or Enter when done.>' : '<Pan off.>'); this.draw();
  }
  // the group being edited (double-clicked open), or null for the drawing itself
  get ctx() { const d = this.dw; if (this.gctx && (!d || !GR.group(d, this.gctx))) this.gctx = null; return this.gctx || null; }
  openGroup(g) { this.cancel(true); this.gctx = g; this.sel.clear(); const r = GR.group(this.dw, g); this.msg(`<Editing ${r?.name || 'group'}. Everything else is faded. Esc, or double-click outside it, closes it.>`); this.draw(); this.refreshPanels(); }
  closeGroup() { const g = this.ctx; if (!g) return false; this.cancel(true); const r = GR.group(this.dw, g); this.gctx = r?.parent || null; this.sel = new Set(GR.members(this.dw, g).map((e) => e.id)); this.msg(`<Closed ${r?.name || 'group'}.>`); this.draw(); this.refreshPanels(); return true; }
  // select a sent part (a group), e.g. from “Open in Drawings” on a model or sheet showing it
  selectPart(g) { if (!GR.group(this.dw, g)) return; this.cancel(true); this.gctx = null; this.sel = new Set(GR.members(this.dw, g).map((e) => e.id)); this.draw(); this.refreshPanels(); }
  // a click on e selects this (e alone, or the whole group it belongs to here)
  unitIds(e) { return GR.unitIds(this.dw, e, this.ctx); }
  loose(e) { return !GR.unitGroup(this.dw, e, this.ctx); }
  activeSheet() { const d = this.dw; return d.sheets.find((s) => s.id === d.active) || d.sheets[d.sheets.length - 1]; }

  // ---------- lifecycle ----------
  ensure() {
    if (!this.model.drawings) this.model.drawings = [];
    if (!this.model.drawings.length) { this.model.drawings.push(G.newDrawing('Drawing 1')); }
    if (!this.model.drawings.find((d) => d.id === this.dwId)) this.dwId = this.model.drawings[0].id;
  }
  enter(dwId) {
    this.ensure(); if (dwId) this.dwId = dwId;
    this.resize(); if (!this._viewed?.[this.dw.id]) this.zoomExtents(true);
    this.showPrompt(); this.refreshPanels(); this.draw();
    setTimeout(() => this.input.focus(), 0);
    document.fonts?.load('400 12px "Architects Daughter"').then(() => this.draw());
  }
  exit() { this.cancel(true); this.closeTextEditor(); this.setHand(false); }
  refresh() { this.ensure(); for (const id of [...this.sel]) if (!this.dw.ents.find((e) => e.id === id)) this.sel.delete(id); this.refreshPanels(); this.draw(); }
  setDrawing(id) { this.cancel(true); this.dwId = id; this.gctx = null; this.sel.clear(); this.zoomExtents(true); this.refreshPanels(); this.draw(); }

  // ---------- view ----------
  resize() {
    const r = this.area.getBoundingClientRect(); const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.v.W = Math.max(1, r.width); this.v.H = Math.max(1, r.height); this.dpr = dpr;
    this.canvas.width = Math.round(this.v.W * dpr); this.canvas.height = Math.round(this.v.H * dpr);
    this.canvas.style.width = this.v.W + 'px'; this.canvas.style.height = this.v.H + 'px';
    this.draw();
  }
  zoomExtents(silent) {
    const b = G.drawingBox(this.dw, this.syms, this.S);
    if (!b || !isFinite(b.x0)) { this.v.cx = 30 * 12; this.v.cy = 20 * 12; this.v.z = this.v.W / (80 * 12); }
    else { const w = Math.max(24, b.x1 - b.x0), h = Math.max(24, b.y1 - b.y0); this.v.cx = (b.x0 + b.x1) / 2; this.v.cy = (b.y0 + b.y1) / 2; this.v.z = Math.min((this.v.W * 0.86) / w, (this.v.H * 0.82) / h); }
    (this._viewed ||= {})[this.dw.id] = true; if (!silent) this.draw();
  }
  toWorld(x, y) { return { x: this.v.cx + (x - this.v.W / 2) / this.v.z, y: this.v.cy - (y - this.v.H / 2) / this.v.z }; }
  toScreen(p) { return { x: this.v.W / 2 + (p.x - this.v.cx) * this.v.z, y: this.v.H / 2 - (p.y - this.v.cy) * this.v.z }; }
  zoomAt(sx, sy, f) { const w = this.toWorld(sx, sy); this.v.z = Math.max(1e-4, Math.min(400, this.v.z * f)); const w2 = this.toWorld(sx, sy); this.v.cx += w.x - w2.x; this.v.cy += w.y - w2.y; this.draw(); }
  visibleBox() { const a = this.toWorld(0, this.v.H), b = this.toWorld(this.v.W, 0); return { x0: a.x, y0: a.y, x1: b.x, y1: b.y }; }

  // ---------- entities ----------
  add(e) {
    e.id = G.eid(); if (!e.sheet) e.sheet = this.activeSheet().id; if (!e.grp && this.ctx) e.grp = this.ctx;
    // new line work takes the current pen and line type (By sheet when none is picked)
    const draws = LINEWORK.has(e.t);
    if (e.pen === undefined) e.pen = draws ? this.dw.curPen || null : null;
    if (e.lt === undefined && draws && this.dw.curLt) e.lt = this.dw.curLt;
    this.dw.ents.push(e); return e;
  }
  setCurPen(id) { this.dw.curPen = id || null; this.ui.autosave(); this.syncPenChip(); this.panelPens(true); this.msg(`<Current pen: ${id ? `${G.penById(id).name} ${this.penMM(id)} mm` : 'By sheet'}>`); }
  setCurLt(id) { this.dw.curLt = id || null; this.ui.autosave(); this.syncPenChip(); this.panelPens(true); this.msg(`<Current line type: ${id ? G.LTYPES[id].name : 'By sheet'}>`); }
  syncPenChip() {
    const b = $('pen-chip'); if (!b || !this.dw) return; const id = this.dw.curPen; const lt = this.dw.curLt;
    b.innerHTML = `<span class="pen-swatch" style="height:${Math.max(1, (id ? this.penMM(id) : this.penMM(this.activeSheet().pen || 'm')) * 3.2)}px"></span>${id ? G.penById(id).name.toUpperCase() : 'BY SHEET'}${lt ? ' · ' + G.LTYPES[lt].name.toUpperCase() : ''}`;
    b.classList.toggle('on', !!(id || lt)); b.title = `Current pen${id ? `: ${G.penById(id).name} ${this.penMM(id)} mm` : ': by sheet'}${lt ? `, ${G.LTYPES[lt].name}` : ''}. Click to change.`;
  }
  penMenu(x, y) {
    const cur = this.dw.curPen || null, lt = this.dw.curLt || null;
    this.ui.menu(x, y, [
      { label: (cur ? '\u2003' : '✓ ') + `By sheet (${G.penById(this.activeSheet().pen || 'm').name})`, run: () => this.setCurPen(null) },
      ...G.PENS.map((p) => ({ label: (cur === p.id ? '✓ ' : '\u2003') + `${p.name} ${this.penMM(p.id)} mm`, run: () => this.setCurPen(p.id) })),
      '-',
      { label: (lt ? '\u2003' : '✓ ') + 'Line type by sheet', run: () => this.setCurLt(null) },
      ...Object.entries(G.LTYPES).map(([k, l]) => ({ label: (lt === k ? '✓ ' : '\u2003') + l.name, run: () => this.setCurLt(k) })),
    ]);
  }
  remove(e) { const i = this.dw.ents.findIndex((x) => x.id === e.id); if (i >= 0) this.dw.ents.splice(i, 1); this.sel.delete(e.id); }
  replace(old, nw) { const i = this.dw.ents.findIndex((x) => x.id === old.id); nw.id = old.id; nw.sheet = old.sheet; if (i >= 0) this.dw.ents[i] = nw; }
  ent(id) { return this.dw.ents.find((e) => e.id === id); }
  // everything visible snaps and acts as a boundary; only the active (top-of-the-work) sheet is editable
  visibleEnts(editable = false) {
    const sh = new Map(this.dw.sheets.map((s) => [s.id, s])); const act = this.activeSheet().id;
    const ctx = editable ? this.ctx : null;
    return this.dw.ents.filter((e) => { const s = sh.get(e.sheet); return s && !s.hidden && (!editable || (e.sheet === act && !s.locked && (!ctx || GR.entWithin(this.dw, e, ctx)))); });
  }
  cutters() { return this.visibleEnts().filter((e) => e.t !== 'plant' && e.t !== 'image').flatMap((e) => G.prims(e, this.syms)); }
  commit(label, fn) { if (!this.cur?.begun) { this.app.begin(label); if (this.cur) this.cur.begun = true; } fn(); this.changed(); }
  changed() {
    GR.prune(this.dw);
    const def = [...this.model.defs.values()].find((d) => d.kind === 'drawing' && d.drawing === this.dw.id);
    if (def) { def.name = this.dw.name; this.model.touch(def); }
    this.ui.autosave(); this.draw(); clearTimeout(this._pt); this._pt = setTimeout(() => this.refreshPanels(), 60);
  }

  // ---------- requests made by commands ----------
  reqPoint(prompt, o = {}) { return { kind: 'point', prompt, ...o }; }
  reqSelect(prompt) { this.selBuf = []; return { kind: 'select', prompt }; }
  reqPick(prompt, o = {}) { return { kind: 'pick', prompt, ...o }; }
  reqValue(prompt, o = {}) { return { kind: 'value', prompt, ...o }; }
  reqString(prompt, o = {}) { return { kind: 'string', prompt, ...o }; }
  reqTextEdit(o) { return { kind: 'textedit', prompt: 'Type the text. Enter finishes, Shift+Enter starts a new line, Esc cancels.', ...o }; }
  sizeLabel(v) { const f = [[3 / 32, '3/32″'], [1 / 8, '1/8″'], [3 / 16, '3/16″'], [1 / 4, '1/4″'], [1 / 16, '1/16″']].find(([x]) => Math.abs(x - v) < 1e-6); return f ? f[1] : formatLength(v, 'inch'); }

  // ---------- command runner ----------
  run(name, arg) {
    this.closeTextEditor(); this.cancel(true); if (this.hand && name !== 'GRIP') this.setHand(false);
    const C = COMMANDS[name]; if (!C && name !== 'GRIP' && name !== 'EDITTEXT' && name !== 'PASTE') return;
    this.pickfirst = [...this.sel].map((id) => this.ent(id)).filter(Boolean);
    if (name !== 'GRIP') this.sel.clear();
    if (name !== 'GRIP' && name !== 'EDITTEXT') { this.lastCmd = name; this.msg(`Command: ${C ? C.label.toUpperCase() : name}`); }
    const fn = C ? C.fn : this.internal[name];
    this.cur = { name, gen: fn(this, arg), begun: false };
    this.step(undefined);
  }
  step(val) {
    const c = this.cur; if (!c) return;
    let r; try { r = c.gen.next(val); } catch (err) { console.error(err); this.msg('Error: ' + err.message); this.end(); return; }
    if (r.done || this.cur !== c) { if (this.cur === c) this.end(); return; }
    this.req = r.value; this.showPrompt();
    if (this.req.kind === 'textedit') this.openTextEditor(this.req);
    this.draw();
  }
  feed(v) { const r = this.req; if (r?.kind === 'point' && r.base && v && v.x != null && G.dist(v, r.base) > 1e-9) this.lastSeg = { end: { x: v.x, y: v.y }, deg: ((G.angOf(G.sub(v, r.base)) * 180) / Math.PI + 360) % 360 }; this.req = null; this.step(v); }
  end() { this.acq = []; this.parDir = null; this.lastSeg = null; this.cur = null; this.req = null; this.highlight = []; this.selBuf = []; this.pickfirst = []; this.showPrompt(); this.draw(); this.refreshPanels(); }
  cancel(silent = false) {
    if (!this.cur) return; const c = this.cur; this.cur = null;
    try { c.gen.return(); } catch (e) { /* ignore */ }
    if (!silent) this.msg('*Cancel*'); this.closeTextEditor(); this.end();
  }
  msg(t) { this.history.push(t); if (this.history.length > 200) this.history.shift(); this.showHistory(); }

  internal = {
    GRIP: function* (ed, { id, g }) {
      const e = ed.ent(id); if (!e) return;
      const q = yield ed.reqPoint('Specify stretch point:', { base: g.p, preview: (q) => [G.setGrip(e, g, q)], grip: true });
      if (!q || q.option) return; ed.commit('Stretch', () => ed.replace(e, G.setGrip(e, g, q)));
    },
    EDITTEXT: function* (ed, id) {
      const e = ed.ent(id); if (!e) return;
      if (e.t === 'dim') { const v = yield ed.reqString('Dimension text (use <> for the measured value, empty for automatic):', { default: e.text || '' }); if (v == null) return; ed.commit('Edit dimension', () => { const c = G.cloneEnt(e); c.text = v.trim(); ed.replace(e, c); }); return; }
      const base = e.t === 'leader' ? G.leaderText(e, ed.S) : e;
      ed.editingId = e.id;
      const t = yield ed.reqTextEdit({ p: base.p, size: e.size || 3 / 32, rot: base.rot || 0, font: e.font, align: base.align, value: e.text });
      ed.editingId = null; if (t == null) return;
      ed.commit('Edit text', () => { const c = G.cloneEnt(e); c.text = t; ed.replace(e, c); });
    },
    PASTE: function* (ed) {
      const clip = ed.clip; if (!clip?.length) return; const b = G.bboxPts(clip.flatMap((e) => { const bb = G.entBox(e, ed.syms, ed.S); return [G.P(bb.x0, bb.y0)]; })); const base = G.P(b.x0, b.y0);
      const q = yield ed.reqPoint('Specify insertion point:', { preview: (q) => clip.map((e) => G.xform(e, G.mT(q.x - base.x, q.y - base.y))) });
      if (!q || q.option) return; ed.commit('Paste', () => { const rg = GR.regrouper(ed.dw, ed.clipFrom?.dw || ed.dw, ed.ctx, ed.clipFrom?.ctx ?? null); clip.forEach((e) => ed.add({ ...rg(G.xform(e, G.mT(q.x - base.x, q.y - base.y))), id: undefined, sheet: undefined })); });
    },
  };

  // exact command or alias → run; otherwise AutoCAD-style: best autocomplete/autocorrect match
  resolveCommand(t) {
    const exact = findCommand(t); if (exact) return exact;
    const ny = notYet(t); if (ny) { this.msg(`${ny.name}: ${ny.text}`); return null; }
    const pick = this.sugg?.items?.[this.sugg.i] || suggestCommands(t, 1)[0];
    if (pick) { this.msg(`${t.toUpperCase()} → ${pick.name}`); return pick.name; }
    this.msg(`Unknown command “${t.toUpperCase()}”. Press ? or type HELP for the list.`); return null;
  }
  runNamed(name) {
    this.hideSuggest();
    if (COMMANDS[name]) { this.run(name); return; }
    switch (name) {
      case 'UNDO': this.app.undo(); return; case 'REDO': this.app.redo(); return;
      case 'ZOOM': this.zoomExtents(); return; case 'REGEN': this.draw(); this.msg('Regenerating drawing.'); return;
      case 'PAN': this.setHand(!this.hand); return;
      case 'ORTHO': this.toggle('ortho'); return; case 'OSNAP': this.settings('snap'); return; case 'POLAR': this.toggle('polar'); return; case 'DSETTINGS': this.settings('snap'); return; case 'OTRACK': this.toggle('otrack'); return;
      case 'LAYER': $('dsec-sheets')?.setAttribute('open', ''); this.msg('Trace sheets are in the panel on the right.'); return;
      case 'HELP': this.ui.help(true); return;
    }
  }
  showProps() {
    this.sel = new Set(this.pickfirst.map((e) => e.id)); this.pickfirst = [];
    $('dpanel-props')?.closest('details')?.setAttribute('open', ''); this.refreshPanels(); this.draw();
    this.msg(this.sel.size ? 'Properties are in the panel on the right.' : 'Select objects, and their properties show in the panel on the right.');
  }
  // autocomplete list above the command line, like AutoCAD's
  updateSuggest() {
    const v = this.input.value; const box = this.suggBox || (this.suggBox = Object.assign(document.createElement('div'), { className: 'cmd-suggest', id: 'cmd-suggest' }));
    if (!box.isConnected) { document.body.appendChild(box); box.addEventListener('mousedown', (e) => { const r = e.target.closest('[data-sug]'); if (!r) return; e.preventDefault(); this.input.value = ''; this.runNamed(r.dataset.sug); this.input.focus(); }); }
    const commandish = !this.cur || (this.req && ['point', 'select', 'pick'].includes(this.req.kind) && /^[_.]?[a-z]{2,}$/i.test(v.trim()) && !(this.req.options || []).some((o) => o.toLowerCase().startsWith(v.trim().toLowerCase())));
    const items = v.trim() && commandish && !/^[-\d@.,<#*'"]/.test(v.trim().replace(/^[_.]/, '')) ? suggestCommands(v) : [];
    if (!items.length) { this.hideSuggest(); return; }
    this.sugg = { items, i: 0 };
    this.paintSuggest();
  }
  paintSuggest() {
    const box = this.suggBox; const { items, i } = this.sugg; const r = this.input.getBoundingClientRect();
    box.innerHTML = items.map((it, k) => `<div class="${k === i ? 'on' : ''}" data-sug="${it.name}"><b>${it.name}</b>${it.via ? `<span class="via">${it.via}</span>` : ''}<span class="lb">${it.label}</span></div>`).join('');
    Object.assign(box.style, { left: r.left + 'px', bottom: (window.innerHeight - r.top + 4) + 'px', display: 'block' });
  }
  hideSuggest() { this.sugg = null; if (this.suggBox) this.suggBox.style.display = 'none'; }

  // typed input
  submit(text) {
    const t = text.trim(); const req = this.req;
    if (t) { this.typed.push(t); this.typedIdx = this.typed.length; }
    if (!this.cur) {
      if (!t) { if (this.lastCmd) this.run(this.lastCmd); return; }
      const name = this.resolveCommand(t);
      if (!name) return;
      this.runNamed(name); return;
    }
    // pan in the middle of a command ('P or PAN, like AutoCAD's transparent pan; plain P when no option starts with P)
    if (/^'(P|PAN)$/i.test(t) || (/^(P|PAN)$/i.test(t) && !(req?.options || []).some((o) => o.toLowerCase().startsWith(t.toLowerCase())))) { this.setHand(!this.hand); return; }
    // typing a command's full name in the middle of another command starts it (if it isn't an option of this one)
    if (req && ['point', 'select', 'pick'].includes(req.kind) && /^[_.]?[a-z]{3,}$/i.test(t) && !(req.options || []).some((o) => o.toLowerCase().startsWith(t.toLowerCase()))) {
      const nm = findCommand(t); if (nm && nm !== this.cur?.name) { this.cancel(true); this.runNamed(nm); return; }
    }
    if (!req) return;
    this.msg(`${req.prompt} ${t}`);
    const optMatch = (s) => (req.options || []).find((o) => o.toLowerCase() === s.toLowerCase()) || (req.options || []).find((o) => o.toLowerCase().startsWith(s.toLowerCase()));
    switch (req.kind) {
      case 'point': {
        if (!t) { this.feed(null); return; }
        if (/^[a-z]/i.test(t)) { const o = optMatch(t); if (o) { this.feed({ option: o }); return; } this.msg('Invalid option.'); this.showPrompt(); return; }
        if (req.noPoint) { this.showPrompt(); return; }
        const p = this.parsePoint(t, req); if (p) { if (p.value != null) this.feed(p); else this.feed(p); return; }
        this.msg('Point or option keyword required.'); this.showPrompt(); return;
      }
      case 'value': {
        if (!t) { this.feed(req.allowEmpty ? null : null); return; }
        if (/^[a-z]/i.test(t)) { const o = optMatch(t); if (o) { this.feed({ option: o }); return; } }
        const v = req.length ? parseLength(t) : req.int ? parseInt(t, 10) : parseFloat(t);
        if (v == null || !isFinite(v)) { this.msg('Requires a number.'); this.showPrompt(); return; }
        this.feed(v); return;
      }
      case 'string': this.feed(t || req.default || ''); return;
      case 'select': if (!t) { this.feed(this.selBuf.map((id) => this.ent(id)).filter(Boolean)); return; } if (t.toUpperCase() === 'ALL') { this.selBuf = this.visibleEnts(true).map((e) => e.id); this.showPrompt(); this.draw(); } return;
      case 'pick': { if (!t) { this.feed(null); return; } const o = optMatch(t); if (o) this.feed({ option: o }); return; }
    }
  }
  parsePoint(t, req) {
    const base = req.base; let rel = false; let s = t.replace(/\s+/g, '');
    if (s.startsWith('@')) { rel = true; s = s.slice(1); }
    const org = rel ? base || G.P(0, 0) : G.P(0, 0);
    if (s.includes('<')) { const [d, a] = s.split('<'); const L = parseLength(d); const ang = (parseFloat(a) * Math.PI) / 180; if (L == null || !isFinite(ang)) return null; return G.polar(rel || !base ? org : G.P(0, 0), L, ang); }
    if (s.includes(',')) { const [x, y] = s.split(','); const X = parseLength(x), Y = parseLength(y); if (X == null || Y == null) return null; return G.add(org, G.P(X, Y)); }
    const n = req.length || !req.number ? parseLength(s) : parseFloat(s);
    if (n == null || !isFinite(n)) return null;
    if (req.number) return { value: req.length ? parseLength(s) : parseFloat(s) };
    if (base && this.track) { const dir = G.sub(this.track.p, base); if (G.len(dir) > 1e-9) return G.add(base, G.mul(G.norm(dir), n)); }
    return null;
  }

  // ---------- snapping and tracking ----------
  computeTrack(raw) {
    const req = this.req; const z = this.v.z; const ap = 10 / z; const on = this.ds.snaps;
    if (!req || req.kind !== 'point') return { p: raw };
    let nearBest = null;
    if (this.osnap && !req.noSnap) {
      let best = null; const consider = (p, kind, seg) => { if (!on[kind]) return; const d = G.dist(p, raw); if (d > ap && kind !== 'perp' && kind !== 'tan') return; if (d > ap * 3) return; const sc = SNAP_PRI[kind] * 1000 + d * z; if (!best || sc < best.sc) best = { p, kind, sc, seg }; };
      const near = [];
      const nosnap = new Set(this.dw.sheets.filter((x) => x.nosnap).map((x) => x.id));
      for (const e of this.visibleEnts()) {
        if (e.id === this.editingId || nosnap.has(e.sheet)) continue;
        const b = G.entBox(e, this.syms, this.S); if (!G.boxHit(b, raw, ap * 3)) continue;
        for (const s of G.snapPts(e, this.syms)) consider(s.p, s.kind);
        for (const pr of G.prims(e, this.syms)) if (G.primDist(raw, pr) < ap * 3) near.push(pr);
      }
      const close = near.filter((pr) => G.primDist(raw, pr) < ap);
      for (let i = 0; i < close.length && i < 40; i++) for (let j = i + 1; j < close.length && j < 40; j++) for (const p of G.inter(close[i], close[j])) consider(p, 'int');
      if (req.base) for (const pr of near) {
        if (pr.k === 's') { const d = G.sub(pr.b, pr.a); const t = G.dot(G.sub(req.base, pr.a), d) / G.dot(d, d); if (t > 0 && t < 1) consider(G.lerp(pr.a, pr.b, t), 'perp'); }
        else { // tangent points from the base point
          const dc = G.dist(req.base, pr.c); if (dc > pr.r + 1e-9) { const th = Math.acos(pr.r / dc), b0 = G.angOf(G.sub(req.base, pr.c)); for (const a of [b0 + th, b0 - th]) if (G.inSweep(a, pr.a0, pr.sw)) consider(G.polar(pr.c, pr.r, a), 'tan'); }
        }
      }
      for (const pr of close) consider(G.nearestOn(pr, raw), 'near', pr);
      if (best && best.kind !== 'near') return best;
      nearBest = best;
    }
    // tracking: polar rays from the base point, alignment paths from acquired points
    const paths = [];
    if (req.base && !req.noOrtho) {
      const d = G.sub(raw, req.base);
      if (this.ortho) return { p: Math.abs(d.x) >= Math.abs(d.y) ? G.P(raw.x, req.base.y) : G.P(req.base.x, raw.y), kind: 'ortho' };
      if (G.len(d) * z > 8) {
        const last = this.lastSeg && G.dist(this.lastSeg.end, req.base) < 1e-9 ? this.lastSeg.deg : null;
        if (this.polar) for (const a of polarAngles(this.ds, last)) paths.push({ o: req.base, deg: a.deg, rel: a.rel, kind: 'polar', ray: true });
        if (on.par && this.parDir) for (const k of [0, 180]) paths.push({ o: req.base, deg: (this.parDir.deg + k) % 360, kind: 'par', ray: true });
      }
    }
    if (this.otrack && this.osnap && !req.noSnap) for (const q of this.acq) {
      const degs = this.ds.trackAll && this.polar ? polarAngles(this.ds).map((a) => a.deg) : [0, 90, 180, 270];
      for (const deg of degs) paths.push({ o: q.p, deg, kind: 'otrack', from: q.kind });
      if (on.ext) for (const deg of q.ext || []) paths.push({ o: q.p, deg, kind: 'ext', ray: true });
      if (on.perp) for (const deg of q.perp || []) if (!degs.some((a) => Math.abs(a - deg) < 1e-6)) paths.push({ o: q.p, deg, kind: 'tperp', ray: true });
    }
    if (paths.length) {
      const hits = [];
      for (const P0 of paths) {
        const u = G.P(Math.cos((P0.deg * Math.PI) / 180), Math.sin((P0.deg * Math.PI) / 180)); const v = G.sub(raw, P0.o); const t = G.dot(v, u);
        if (P0.ray && t <= 0) continue; const q = G.add(P0.o, G.mul(u, t)); const px = G.dist(q, raw) * z;
        const tol = P0.kind === 'polar' || P0.kind === 'par' ? Math.max(6, Math.tan((2.5 * Math.PI) / 180) * t * z) : 7;
        if (px < tol) hits.push({ ...P0, u, q, px, t });
      }
      if (hits.length) {
        hits.sort((a, b) => a.px - b.px);
        // two paths crossing near the cursor: snap to where they cross
        for (let i = 0; i < hits.length; i++) for (let j = i + 1; j < hits.length; j++) {
          const A = hits[i], B = hits[j]; if (A.o === B.o && A.kind === B.kind) continue; const den = G.cross(A.u, B.u); if (Math.abs(den) < 1e-6) continue;
          const s2 = G.cross(G.sub(B.o, A.o), B.u) / den; const x = G.add(A.o, G.mul(A.u, s2)); if (G.dist(x, raw) * z < 12) return { p: x, kind: 'track', paths: [A, B] };
        }
        const h = hits[0]; return { p: h.q, kind: h.kind === 'polar' ? 'polar' : 'track', ang: (h.deg * Math.PI) / 180, paths: [h] };
      }
    }
    if (nearBest) return nearBest;
    return { p: raw };
  }

  // pausing over a snap point picks it up for tracking (or a line, for Parallel)
  dwell(tr) {
    clearTimeout(this._dwT);
    const ok = tr && tr.kind && SNAP_PRI[tr.kind] != null && this.req?.kind === 'point' && this.osnap;
    if (!ok || (!(this.otrack) && !(tr.kind === 'near' && this.ds.snaps.par))) { this._dw = null; return; }
    const key = tr.kind + ':' + tr.p.x.toFixed(4) + ',' + tr.p.y.toFixed(4);
    if (this._dw?.key !== key) this._dw = { key, done: false };
    if (this._dw.done) return;
    this._dwT = setTimeout(() => { if (this._dw?.key === key && !this._dw.done) { this._dw.done = true; this.acquire(tr); } }, 450);
  }
  acquire(tr) {
    if (tr.kind === 'near') {
      if (!this.ds.snaps.par || !tr.seg || tr.seg.k !== 's') return;
      const d = G.sub(tr.seg.b, tr.seg.a); this.parDir = { deg: ((G.angOf(d) * 180) / Math.PI + 360) % 360, p: tr.p }; this.draw(); return;
    }
    if (!this.otrack) return;
    const i = this.acq.findIndex((q) => G.dist(q.p, tr.p) < 1e-6);
    if (i >= 0) { this.acq.splice(i, 1); this.draw(); return; }
    // directions of lines that end here, for Extension
    // lines through here: their extensions (from an end) and perpendiculars
    const ext = [], perp = []; const tol = 1e-6; const deg = (v) => (((G.angOf(v) * 180) / Math.PI) + 360) % 360;
    for (const e of this.visibleEnts()) {
      const b = G.entBox(e, this.syms, this.S); if (!G.boxHit(b, tr.p, 1e-3)) continue;
      for (const pr of G.prims(e, this.syms)) {
        if (pr.k === 's') {
          const L = G.dist(pr.a, pr.b); if (L < 1e-9 || G.segDist(tr.p, pr.a, pr.b) > 1e-4) continue;
          if (G.dist(pr.b, tr.p) < tol) ext.push(deg(G.sub(pr.b, pr.a))); else if (G.dist(pr.a, tr.p) < tol) ext.push(deg(G.sub(pr.a, pr.b)));
          const d = deg(G.sub(pr.b, pr.a)); for (const k of [90, 270]) perp.push((d + k) % 360);
        } else if (Math.abs(G.dist(pr.c, tr.p) - pr.r) < 1e-4) { const d = deg(G.sub(tr.p, pr.c)); perp.push(d, (d + 180) % 360); } // normal to a circle or arc
      }
    }
    this.acq.push({ p: tr.p, kind: tr.kind, ext, perp: [...new Set(perp.map((a) => Math.round(a * 1e6) / 1e6))] }); if (this.acq.length > 7) this.acq.shift();
    this.track = this.computeTrack(this.raw || tr.p); this.draw();
  }

  // anySheet: 'all' = anything visible, 'unlocked' = visible and not locked; otherwise only the active sheet
  entsFor(anySheet) { if (!anySheet) return this.visibleEnts(true); const lk = new Set(this.dw.sheets.filter((x) => x.locked).map((x) => x.id)); const v = this.visibleEnts(); return anySheet === 'unlocked' ? v.filter((e) => !lk.has(e.sheet)) : v; }
  hitEnt(raw, filter, anySheet) {
    const tol = 6 / this.v.z; const order = this.dw.sheets.map((s) => s.id).reverse(); let best = null, bd = tol;
    const ents = this.entsFor(anySheet);
    for (const sid of order) {
      for (let i = ents.length - 1; i >= 0; i--) {
        const e = ents[i]; if (e.sheet !== sid || (filter && !filter(e))) continue;
        if (!G.boxHit(G.entBox(e, this.syms, this.S), raw, tol)) continue;
        let d = G.hitDist(e, raw, this.syms, this.S); if ((e.t === 'hatch' || e.t === 'image') && d === 0) d = tol * 0.9; if (d < bd) { bd = d; best = e; }
      }
      if (best) return best;
    }
    return best;
  }
  startBox(raw, s) { this.box = { a: raw, b: raw, s0: s, mode: 'pending' }; }
  finishBox(raw, shift, alt) {
    const B = this.box; this.box = null;
    if (this.req?.kind === 'pick' && this.req.multi) { const a = B.a; const poly = [a, G.P(raw.x, a.y), raw, G.P(a.x, raw.y)]; this.pickMany(poly, shift); return; }
    const found = this.windowSelect(B.a, raw); this.applySelection(found, shift, alt); this.draw();
  }
  // a box or fence during TRIM/EXTEND: everything it crosses (always crossing, like AutoCAD)
  pickMany(poly, shift) { const req = this.req; const found = this.lassoSelect(poly, true, req.anySheet).filter((e) => !req.filter || req.filter(e)); this.feed({ many: found, poly, shift }); this.draw(); }
  // add (or with Shift remove) found objects, like AutoCAD
  // outside a command: a window or lasso replaces the selection; Shift adds to it, Option/Ctrl takes away
  applySelection(found, shift, alt) {
    { const ids = new Set(found.flatMap((en) => this.unitIds(en))); found = this.dw.ents.filter((en) => ids.has(en.id)); }
    if (this.req?.kind === 'select') { if (shift) this.selBuf = this.selBuf.filter((id) => !found.some((f) => f.id === id)); else for (const en of found) if (!this.selBuf.includes(en.id)) this.selBuf.push(en.id); this.showPrompt(); return; }
    if (alt) found.forEach((en) => this.sel.delete(en.id)); else { if (!shift) this.sel.clear(); found.forEach((en) => this.sel.add(en.id)); }
    this.refreshPanels();
  }
  // lasso: window (fully inside) or crossing (inside or touching)
  lassoSelect(poly, crossing, anySheet) {
    const bb = G.bboxPts(poly); const out = [];
    const edges = poly.map((p, i) => [p, poly[(i + 1) % poly.length]]);
    for (const e of this.entsFor(anySheet)) {
      const b = G.entBox(e, this.syms, this.S); if (b.x1 < bb.x0 || b.x0 > bb.x1 || b.y1 < bb.y0 || b.y0 > bb.y1) continue;
      const pr = G.prims(e, this.syms); const segs = [];
      for (const p of pr) { const pts = p.k === 's' ? [p.a, p.b] : G.tess(p, 0.15); for (let i = 0; i < pts.length - 1; i++) segs.push([pts[i], pts[i + 1]]); }
      let pts = segs.flat();
      if (e.t === 'text') pts = G.textCorners(e, this.S); else if (e.t === 'hatch') pts = e.loops.flat(); else if (!pts.length) pts = [G.P(b.x0, b.y0), G.P(b.x1, b.y0), G.P(b.x1, b.y1), G.P(b.x0, b.y1)];
      const inside = pts.map((p) => G.polyContains(poly, p));
      if (inside.every(Boolean)) { out.push(e); continue; }
      if (!crossing) continue;
      if (inside.some(Boolean)) { out.push(e); continue; }
      const sg = segs.length ? segs : pts.map((p, i) => [p, pts[(i + 1) % pts.length]]);
      if (sg.some(([a, c]) => edges.some(([p, q]) => G.segSeg(a, c, p, q)))) out.push(e);
    }
    return out;
  }
  windowSelect(a, b) {
    const r = { x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) };
    const crossing = b.x < a.x; const out = [];
    for (const e of this.visibleEnts(true)) {
      const bb = G.entBox(e, this.syms, this.S);
      const inside = bb.x0 >= r.x0 && bb.x1 <= r.x1 && bb.y0 >= r.y0 && bb.y1 <= r.y1;
      if (inside) { out.push(e); continue; }
      if (!crossing || bb.x1 < r.x0 || bb.x0 > r.x1 || bb.y1 < r.y0 || bb.y0 > r.y1) continue;
      const pr = G.prims(e, this.syms);
      const touches = !pr.length || pr.some((p) => { const pts = p.k === 's' ? [p.a, p.b] : G.tess(p, 0.1); for (let i = 0; i < pts.length - 1; i++) if (segRect(pts[i], pts[i + 1], r)) return true; return false; });
      if (touches) out.push(e);
    }
    return out;
  }

  // ---------- pointer ----------
  bind() {
    const c = this.canvas;
    const pos = (e) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    c.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (this.hand) { this.setHand(false); return; }
      if (!this.cur) { const s0 = pos(e); const raw = this.toWorld(s0.x, s0.y); const ent = this.hitEnt(raw); if (ent) { this.entityMenu(e, ent, raw); return; } }
      if (this.cur) { this.submit(''); this.input.value = ''; } else if (this.sel.size) { this.sel.clear(); this.draw(); this.refreshPanels(); } else if (this.lastCmd) this.run(this.lastCmd); });
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId); this.ui.closeMenus();
      const s = pos(e); const raw = this.toWorld(s.x, s.y);
      if (e.button === 1 || (e.button === 0 && (this.hand || (e.altKey && !this.cur)))) { e.preventDefault(); this.panDrag = { x: s.x, y: s.y }; if (this.hand) this.canvas.style.cursor = 'grabbing'; return; }
      if (e.button !== 0) return;
      this.down = { s, raw, t: performance.now() };
      const req = this.req;
      if (req?.kind === 'point') { const tr = this.computeTrack(raw); this.feed({ ...tr.p }); return; }
      if (req?.kind === 'pick') { if (req.multi && this.box?.mode === 'click') { this.finishBox(raw, e.shiftKey, e.altKey || e.ctrlKey); this._eatUp = true; return; } const ent = this.hitEnt(raw, (x) => (!req.filter || req.filter(x)) && (req.anySheet || this.loose(x)), req.anySheet); if (ent) this.feed({ ent, p: raw, shift: e.shiftKey }); else if (req.multi) this.startBox(raw, s); return; }
      if (req?.kind === 'select') { if (this.box?.mode === 'click') { this.finishBox(raw, e.shiftKey, e.altKey || e.ctrlKey); this._eatUp = true; return; } const ent = this.hitEnt(raw); if (ent) { const u = this.unitIds(ent); if (e.shiftKey) this.selBuf = this.selBuf.filter((id) => !u.includes(id)); else for (const id of u) if (!this.selBuf.includes(id)) this.selBuf.push(id); this.showPrompt(); this.draw(); } else this.startBox(raw, s); return; }
      if (this.cur) return;
      // second click of a window: finish it
      if (this.box?.mode === 'click') { this.finishBox(raw, e.shiftKey, e.altKey || e.ctrlKey); this._eatUp = true; return; }
      // idle: grips, selection, window
      for (const id of this.sel) { const en = this.ent(id); if (!en || !this.loose(en)) continue; for (const g of G.grips(en)) { const gs = this.toScreen(g.p); if (Math.abs(gs.x - s.x) < 6 && Math.abs(gs.y - s.y) < 6) { this.run('GRIP', { id, g }); this.gripDrag = { s }; return; } } }
      const ent = this.hitEnt(raw);
      if (ent) { const u = this.unitIds(ent); if (e.shiftKey) { if (this.sel.has(ent.id)) u.forEach((id) => this.sel.delete(id)); else u.forEach((id) => this.sel.add(id)); } else if (e.altKey || e.ctrlKey) u.forEach((id) => this.sel.delete(id)); else { this.sel.clear(); u.forEach((id) => this.sel.add(id)); } this.draw(); this.refreshPanels(); return; }
      { // a click on a line from another sheet: say why it doesn't select
        const tol = 6 / this.v.z; const other = this.visibleEnts().find((x) => x.sheet !== this.activeSheet().id && G.boxHit(G.entBox(x, this.syms, this.S), raw, tol) && G.hitDist(x, raw, this.syms, this.S) < tol && x.t !== 'hatch');
        if (other) { const nm = this.dw.sheets.find((x) => x.id === other.sheet)?.name; const m = `That's on the “${nm}” sheet. Only the active sheet is editable; click “${nm}” in Trace sheets to work on it.`; if (this._lastHint !== m) { this.msg(m); this._lastHint = m; } }
      }
      this.startBox(raw, s);
    });
    c.addEventListener('pointermove', (e) => {
      const s = pos(e); this.mouse = s;
      if (this.panDrag) { this.v.cx -= (s.x - this.panDrag.x) / this.v.z; this.v.cy += (s.y - this.panDrag.y) / this.v.z; this.panDrag = { x: s.x, y: s.y }; this.draw(); return; }
      const raw = this.toWorld(s.x, s.y); this.raw = raw;
      if (this.box) {
        const B = this.box; B.b = raw;
        // press and drag: a lasso; the first sideways move picks window (right) or crossing (left)
        if (B.mode === 'pending' && (e.buttons & 1) && Math.hypot(s.x - B.s0.x, s.y - B.s0.y) > 6) { B.mode = 'lasso'; B.cross = s.x < B.s0.x; B.path = [B.a]; }
        if (B.mode === 'lasso') { const last = this.toScreen(B.path[B.path.length - 1]); if (Math.hypot(s.x - last.x, s.y - last.y) > 3) B.path.push(raw); }
      }
      if (this.hand) { this.draw(); return; }
      this.track = this.computeTrack(raw); this.dwell(this.track);
      $('draw-coords').textContent = `${formatLength(this.track.p.x)}, ${formatLength(this.track.p.y)}`;
      this.draw();
    });
    c.addEventListener('pointerup', (e) => {
      const s = pos(e);
      if (this.panDrag) { this.panDrag = null; if (this.hand) this.canvas.style.cursor = 'grab'; return; }
      if (this.gripDrag) { const g0 = this.gripDrag.s; this.gripDrag = null; if (this.req?.grip && Math.hypot(s.x - g0.x, s.y - g0.y) > 4) this.feed({ ...this.computeTrack(this.toWorld(s.x, s.y)).p }); this.down = null; return; }
      if (this._eatUp) { this._eatUp = false; this.down = null; return; }
      if (this.box) {
        const B = this.box;
        if (B.mode === 'lasso') { this.box = null; if (this.req?.kind === 'pick' && this.req.multi) { if (B.path.length > 1) this.pickMany(B.path, e.shiftKey); } else this.applySelection(B.path.length > 2 ? this.lassoSelect(B.path, B.cross) : [], e.shiftKey, e.altKey || e.ctrlKey); }
        else if (B.mode === 'pending') { B.mode = 'click'; this.msg(this.req?.kind === 'select' ? 'Specify opposite corner:' : 'Specify opposite corner (Esc to cancel):'); }
        this.draw();
      }
      this.down = null;
    });
    c.addEventListener('dblclick', (e) => {
      if (this.cur?.name === 'GRIP' && !this.cur.begun) this.cancel(true); // the second click landed on a grip: a double-click, not a drag
      if (this.cur || this.hand) return; const s = pos(e); const ent = this.hitEnt(this.toWorld(s.x, s.y));
      // a group: open it; outside the open group: close it
      if (ent && !this.loose(ent)) { this.openGroup(GR.unitGroup(this.dw, ent, this.ctx)); return; }
      if (!ent && this.ctx) { this.closeGroup(); return; }
      if (ent?.t === 'callout') { openCallout(this.ui, this.app, ent, e.clientX, e.clientY); return; }
      if (ent && (ent.t === 'text' || ent.t === 'leader' || ent.t === 'dim')) { this.sel.clear(); this.run('EDITTEXT', ent.id); }
    });
    c.addEventListener('wheel', (e) => {
      e.preventDefault(); const s = pos(e);
      if (this.app.nav === 'trackpad' && !e.ctrlKey) { this.v.cx += e.deltaX / this.v.z; this.v.cy -= e.deltaY / this.v.z; this.draw(); return; }
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY; this.zoomAt(s.x, s.y, Math.pow(0.998, e.ctrlKey ? dy * 4 : dy));
    }, { passive: false });
    c.addEventListener('pointerleave', () => { this.mouse = null; this.draw(); });
    // command line
    const inp = this.input;
    inp.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey) return;
      e.stopPropagation();
      const k = e.key; const kind = this.req?.kind;
      if (this.hand && (k === 'Escape' || ((k === 'Enter' || k === ' ') && !inp.value))) { e.preventDefault(); this.setHand(false); return; }
      if (this.sugg && (k === 'ArrowUp' || k === 'ArrowDown')) { e.preventDefault(); const n = this.sugg.items.length; this.sugg.i = (this.sugg.i + (k === 'ArrowDown' ? 1 : n - 1)) % n; this.paintSuggest(); return; }
      if (this.sugg && k === 'Tab') { e.preventDefault(); inp.value = this.sugg.items[this.sugg.i].name; this.updateSuggest(); return; }
      if (k === 'Enter' || (k === ' ' && kind !== 'string')) { e.preventDefault(); const v = inp.value; const sg = this.sugg; inp.value = ''; this.submit(v); if (this.sugg === sg) this.hideSuggest(); return; }
      if (k === 'Escape') { e.preventDefault(); this.hideSuggest(); if (this.box) { this.box = null; this.msg('*Cancel*'); this.draw(); return; } if (inp.value) inp.value = ''; else if (this.cur) this.cancel(); else if (!this.sel.size && this.ctx) this.closeGroup(); else { this.sel.clear(); this.draw(); this.refreshPanels(); } return; }
      if (k === 'ArrowUp' || k === 'ArrowDown') { e.preventDefault(); if (!this.typed.length) return; this.typedIdx = Math.max(0, Math.min(this.typed.length, this.typedIdx + (k === 'ArrowUp' ? -1 : 1))); inp.value = this.typed[this.typedIdx] || ''; return; }
      if ((k === 'Delete' || k === 'Backspace') && !inp.value && !this.cur && this.sel.size) { e.preventDefault(); this.run('ERASE'); return; }
      if (k === 'F3' || k === 'F8' || k === 'F10' || k === 'F11') { e.preventDefault(); this.toggle({ F3: 'osnap', F8: 'ortho', F10: 'polar', F11: 'otrack' }[k]); }
    });
    inp.addEventListener('input', () => { this.updateSuggest(); if (this.req?.live) { try { this.req.show = this.req.live(inp.value); } catch { this.req.show = null; } this.draw(); } });
    inp.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== inp) this.hideSuggest(); }, 120));
    $('cmd-prompt').addEventListener('click', (e) => { const o = e.target.closest('[data-opt]'); if (o) { this.input.value = ''; this.submit(o.dataset.opt); } this.input.focus(); });
    $('pen-chip')?.addEventListener('click', (e) => { const r = e.currentTarget.getBoundingClientRect(); this.penMenu(r.left, r.top - 470); });
    document.querySelectorAll('[data-dsettings]').forEach((b) => b.addEventListener('click', () => this.settings('snap')));
    document.querySelectorAll('[data-dtoggle]').forEach((b) => { b.addEventListener('click', () => this.toggle(b.dataset.dtoggle)); b.addEventListener('contextmenu', (e) => { e.preventDefault(); this.toggleMenu(b.dataset.dtoggle, e.clientX, e.clientY); }); });
    $('draw-tools').addEventListener('click', (e) => { const b = e.target.closest('[data-cmd]'); if (!b) return; if (b.dataset.cmd === 'PAN') this.setHand(!this.hand); else this.run(b.dataset.cmd); this.input.focus(); });
  }
  toggle(k) { this[k] = !this[k]; if (k === 'ortho' && this.ortho) this.polar = false; if (k === 'polar' && this.polar) this.ortho = false; if (k === 'otrack' && !this.otrack) this.acq = []; { const nm = { osnap: 'Osnap', otrack: 'Object snap tracking', polar: 'Polar', ortho: 'Ortho' }[k]; this.msg(`<${nm} ${this[k] ? 'on' : 'off'}>`); if (!document.body.classList.contains('mode-drawings')) { this.ui.toast(`${nm} ${this[k] ? 'on' : 'off'}`, 1500); this.app?.clearTrack?.(); } } this.saveToggles(); this.syncToggles(); this.track = this.raw ? this.computeTrack(this.raw) : this.track; this.draw(); }
  saveToggles() { Object.assign(this.ds, { osnap: this.osnap, otrack: this.otrack, polar: this.polar, ortho: this.ortho }); saveDS(this.ds); }
  applyDS(d) {
    this.ds = d; this.osnap = d.osnap; this.otrack = d.otrack; this.polar = d.polar; if (this.polar) this.ortho = false; d.ortho = this.ortho;
    if (!this.otrack) this.acq = []; if (!d.snaps.par) this.parDir = null; saveDS(d); this.syncToggles();
    const n = Object.values(d.snaps).filter(Boolean).length; this.msg(`<Drafting settings: ${n} snap mode${n === 1 ? '' : 's'}, polar every ${d.inc}°${d.useExtra && d.extra.length ? ` + ${d.extra.join('°, ')}°` : ''}>`);
    this.track = this.raw ? this.computeTrack(this.raw) : this.track; this.draw();
  }
  settings(focus) { draftingDialog(this.ui, this, focus); }
  // right-click on a status button: quick picks plus the full card
  toggleMenu(k, x, y) {
    const d = this.ds; const items = [];
    if (k === 'osnap' || k === 'otrack') { for (const [id, n] of SNAPS) items.push({ label: (d.snaps[id] ? '✓ ' : '\u2003') + n, run: () => { d.snaps[id] = !d.snaps[id]; this.applyDS(d); } }); items.push('-', { label: 'Object snap settings…', run: () => this.settings('snap') }); }
    else if (k === 'polar') { for (const a of INCREMENTS) items.push({ label: (+d.inc === a ? '✓ ' : '\u2003') + a + '°', run: () => { d.inc = a; if (!this.polar) this.polar = true; this.ortho = false; d.polar = true; this.applyDS(d); } }); items.push('-', { label: 'Tracking settings…', run: () => this.settings('polar') }); }
    else items.push({ label: 'Drafting settings…', run: () => this.settings('snap') });
    this.ui.menu(x, y, items);
  }
  syncToggles() { document.querySelectorAll('[data-dtoggle]').forEach((b) => b.classList.toggle('on', !!this[b.dataset.dtoggle])); }

  onKey(e) {
    const t = e.target;
    if (t === this.input || (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable))) return;
    const mod = e.metaKey || e.ctrlKey; const k = e.key.toLowerCase();
    if (mod) {
      const map = { z: () => (e.shiftKey ? this.app.redo() : this.app.undo()), y: () => this.app.redo(), s: () => this.ui.save(), o: () => this.ui.open(),
        a: () => { this.cancel(true); this.sel = new Set(this.visibleEnts(true).map((x) => x.id)); this.draw(); this.refreshPanels(); },
        c: () => { this.clip = [...this.sel].map((id) => G.cloneEnt(this.ent(id))).filter(Boolean); this.clipFrom = { dw: this.dw, ctx: this.ctx }; if (this.clip.length) this.msg(`${this.clip.length} object(s) copied.`); },
        v: () => this.run('PASTE') };
      if (map[k]) { e.preventDefault(); map[k](); }
      return;
    }
    if (['F3', 'F8', 'F10', 'F11'].includes(e.key)) { e.preventDefault(); this.toggle({ F3: 'osnap', F8: 'ortho', F10: 'polar', F11: 'otrack' }[e.key]); return; }
    if (this.hand && (e.key === 'Escape' || e.key === 'Enter')) { e.preventDefault(); this.setHand(false); return; }
    if (e.key === 'Escape') { if (this.ui.closeMenus()) return; if (this.box) { this.box = null; this.draw(); return; } if (this.cur) this.cancel(); else if (!this.sel.size && this.ctx) this.closeGroup(); else { this.sel.clear(); this.draw(); this.refreshPanels(); } return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && !this.cur && this.sel.size) { e.preventDefault(); this.run('ERASE'); return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const v = this.input.value; this.input.value = ''; this.submit(v); this.hideSuggest(); return; }
    if (e.key.length === 1 && !e.altKey) { e.preventDefault(); this.input.focus(); this.input.value += e.key; this.updateSuggest(); }
  }

  // ---------- text editor overlay ----------
  openTextEditor(req) {
    this.closeTextEditor(true);
    const ta = document.createElement('textarea'); ta.className = 'draw-text-edit'; ta.value = req.value || '';
    const s = this.toScreen(req.p); const px = Math.max(12, req.size * this.S * this.v.z);
    Object.assign(ta.style, { left: s.x + 'px', top: s.y - px * 1.05 + 'px', fontSize: px + 'px', fontFamily: req.font === 'hand' ? '"Architects Daughter", cursive' : '"IBM Plex Sans", sans-serif', textAlign: req.align || 'left', transform: req.rot ? `rotate(${-(req.rot * 180) / Math.PI}deg)` : '', transformOrigin: `0 ${px * 1.05}px` });
    if (req.align === 'right') { ta.style.left = s.x - 240 + 'px'; }
    const done = (val) => { if (this.ta !== ta) return; this.closeTextEditor(); this.feed(val); };
    ta.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); done(ta.value); } if (e.key === 'Escape') { e.preventDefault(); done(null); } });
    ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; });
    this.area.appendChild(ta); this.ta = ta; setTimeout(() => { ta.focus(); ta.select(); }, 0);
  }
  closeTextEditor() { if (this.ta) { this.ta.remove(); this.ta = null; setTimeout(() => this.app.mode === 'drawings' && this.input.focus(), 0); } }

  // ---------- prompt + history ----------
  showPrompt() {
    const el = $('cmd-prompt'); const req = this.req;
    if (!req) { el.innerHTML = this.cur ? '' : 'Command:'; return; }
    let txt = esc(req.prompt);
    txt = txt.replace(/\[([^\]]+)\]/, (m, inner) => '[' + inner.split('/').map((o) => `<span class="opt" data-opt="${esc(o)}">${esc(o)}</span>`).join('/') + ']');
    if (req.kind === 'select') txt += ` <span class="found">${this.selBuf.length} found — Enter when done</span>`;
    el.innerHTML = txt;
  }
  showHistory() { $('cmd-history').innerHTML = this.history.slice(-3).map((h) => `<div>${esc(h)}</div>`).join(''); }

  // ---------- drawing ----------
  // marker preview: re-render when the drawing changes; while panning/zooming, stretch the last render and refresh shortly after
  drawMarker(g, dw, v, dpr) {
    const content = drawingKey(dw) + '|' + this.S + '|' + JSON.stringify(this.model.plants || []);
    const view = [v.cx, v.cy, v.z, v.W, v.H].join(',');
    const mk = this._mk;
    if (mk && mk.content === content && mk.view === view) { g.drawImage(mk.canvas, 0, 0, v.W, v.H); return; }
    if (mk && mk.content === content) {
      const o = mk.v; const s = v.z / o.z;
      g.fillStyle = '#fdfdfb'; g.fillRect(0, 0, v.W, v.H);
      g.save(); g.translate(v.W / 2 + (o.cx - v.cx) * v.z - (o.W / 2) * s, v.H / 2 - (o.cy - v.cy) * v.z - (o.H / 2) * s); g.scale(s, s); g.drawImage(mk.canvas, 0, 0, o.W, o.H); g.restore();
      clearTimeout(this._mkT); this._mkT = setTimeout(() => { this._mk.view = null; this.renderMarkerNow(dw, v, dpr, content, view); this.draw(); }, 140);
      return;
    }
    this.renderMarkerNow(dw, v, dpr, content, view); g.drawImage(this._mk.canvas, 0, 0, v.W, v.H);
  }
  renderMarkerNow(dw, v0, dpr, content) {
    const v = { ...this.v }; const c = this._mk?.canvas || document.createElement('canvas');
    c.width = Math.round(v.W * dpr); c.height = Math.round(v.H * dpr); const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const X = viewXf(v);
    try { renderMarker(g, dw, this.syms, this.S, { x: X.x, y: X.y, k: v.z }, { W: v.W, H: v.H }); } catch (err) { console.warn(err); }
    this._mk = { canvas: c, content, view: [v.cx, v.cy, v.z, v.W, v.H].join(','), v };
  }
  panelPres() {
    const el = $('dpanel-pres'); if (!el) return; const dw = this.dw; const m = { ...MARKER_DEFAULTS, ...(dw.marker || {}) }; const on = this.preview === 'marker';
    el.innerHTML = `<div class="seg" role="group" aria-label="Preview" style="width:fit-content"><button data-pv="line" class="${on ? '' : 'on'}">Line work</button><button data-pv="marker" class="${on ? 'on' : ''}">Marker plan</button></div>
      <div class="kv">${this.row('Light from', `<select id="mk-light">${Object.entries(LIGHTS).map(([k, l]) => `<option value="${k}" ${m.light === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
      ${this.row('Shadows', `<input type="range" id="mk-shadow" min="0" max="2" step="0.05" value="${m.shadow}">`)}
      ${this.row('Looseness', `<input type="range" id="mk-loose" min="0" max="2" step="0.05" value="${m.loose}">`)}
      ${this.row('Color', `<input type="range" id="mk-color" min="0.4" max="1.5" step="0.05" value="${m.color}">`)}</div>
      <div class="empty">Plants, hatches (lawn, mulch, gravel, decking…) and bold outlines drive the rendering. On a sheet, set a drawing’s Style to Marker plan to print it this way.</div>`;
    el.querySelectorAll('[data-pv]').forEach((b) => b.onclick = () => { this.preview = b.dataset.pv; this._mk = null; this.panelPres(); this.draw(); });
    const set = (k, v, live) => { if (!this._mkLive) this.app.begin('Presentation settings'); this._mkLive = live; dw.marker = { ...m, ...(dw.marker || {}), [k]: v }; if (live) this.draw(); else this.changed(); };
    $('mk-light').onchange = (e) => set('light', e.target.value);
    for (const k of ['shadow', 'loose', 'color']) { const inp = $('mk-' + k); inp.oninput = () => set(k, +inp.value, true); inp.onchange = () => set(k, +inp.value); }
  }
  draw() { if (this.app.mode !== 'drawings' || this._raf) return; this._raf = requestAnimationFrame(() => { this._raf = null; this._draw(); }); }
  // groups: an open group stays sharp while everything else fades; groups get a dashed outline when selected
  // (and the open group always), like Models
  drawGroups(g, dw, v, X) {
    if (!dw.groups?.length) return;
    const ctx = this.ctx; const box = (ents) => { let b = null; for (const e of ents) { const q = G.entBox(e, this.syms, this.S); if (!isFinite(q.x0)) continue; b = b ? { x0: Math.min(b.x0, q.x0), y0: Math.min(b.y0, q.y0), x1: Math.max(b.x1, q.x1), y1: Math.max(b.y1, q.y1) } : { ...q }; } return b; };
    const outline = (b, color, dash, label) => { if (!b) return; const a = this.toScreen(G.P(b.x0, b.y1)), c = this.toScreen(G.P(b.x1, b.y0)); const pad = 6; g.save(); g.strokeStyle = color; g.lineWidth = 1.2; g.setLineDash(dash); g.strokeRect(a.x - pad, a.y - pad, c.x - a.x + pad * 2, c.y - a.y + pad * 2); g.setLineDash([]); if (label) { g.font = '600 11px system-ui, sans-serif'; g.fillStyle = color; g.fillText(label, a.x - pad, a.y - pad - 5); } g.restore(); };
    if (ctx) {
      const sheets = new Map(dw.sheets.map((s) => [s.id, s])); const vis = dw.sheets.filter((s) => !s.hidden);
      const tint = (G.TINTS.find((t) => t.id === vis[0]?.tint) || G.TINTS.find((t) => t.id === 'white')).c;
      g.save(); g.globalAlpha = 0.62; g.fillStyle = tint; g.fillRect(0, 0, v.W, v.H); g.restore();
      const inside = dw.ents.filter((e) => GR.entWithin(dw, e, ctx) && sheets.get(e.sheet) && !sheets.get(e.sheet).hidden);
      const L = G.drawList({ sheets: dw.sheets, ents: inside }, this.syms, this.S); if (L.images?.length) paintImages(g, L.images, X, v.z); paintLists(g, L, X, v, this.S, this.pens, INK);
      outline(box(inside), '#8a6d1f', [5, 4], GR.group(dw, ctx)?.name);
    }
    // selected groups (the child groups of the open one)
    const seen = new Set(); for (const id of this.sel) { const e = this.ent(id); const u = e && GR.unitGroup(dw, e, ctx); if (u && !seen.has(u)) { seen.add(u); outline(box(GR.members(dw, u)), ACCENT, [4, 3], seen.size === 1 && this.sel.size ? GR.group(dw, u)?.name : null); } }
  }
  _draw() {
    const g = this.g, v = this.v, dpr = this.dpr || 1; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const dw = this.dw; if (!dw) return;
    if (this.preview === 'marker') this.drawMarker(g, dw, v, dpr); else renderCanvas(g, dw, this.syms, v, this.S, this.pens, {});
    const X = viewXf(v);
    if (this.preview !== 'marker') this.drawGroups(g, dw, v, X);
    // origin marker
    const o = this.toScreen(G.P(0, 0)); g.lineWidth = 1; g.strokeStyle = '#c6453a'; g.beginPath(); g.moveTo(o.x, o.y); g.lineTo(o.x + 26, o.y); g.stroke(); g.strokeStyle = '#2f8f45'; g.beginPath(); g.moveTo(o.x, o.y); g.lineTo(o.x, o.y - 26); g.stroke();
    // highlighted entities
    const hl = new Set([...this.sel, ...this.selBuf, ...this.highlight]); if (this.picking() && this.raw && !this.box) { const h = this.hitEnt(this.raw, this.req.filter, this.req.anySheet); if (h) hl.add(h.id); }
    if (hl.size) { const L = G.drawList({ sheets: dw.sheets, ents: dw.ents.filter((e) => hl.has(e.id)) }, this.syms, this.S); g.globalAlpha = 0.9; paintLists(g, L, X, v, this.S, this.pens, ACCENT); g.globalAlpha = 1; }
    // grips
    if (!this.cur) { g.fillStyle = ACCENT; for (const id of this.sel) { const e = this.ent(id); if (!e || !this.loose(e)) continue; for (const gp of G.grips(e)) { const s = this.toScreen(gp.p); g.fillRect(s.x - 4, s.y - 4, 8, 8); } } }
    // command preview
    const tr = this.track; const req = this.req;
    // a prompt that shows what it will make (updated as you type)
    if (req?.show?.length) { try { const ents = req.show.map((e) => ({ ...e, sheet: e.sheet || this.activeSheet().id })); const L = G.drawList({ sheets: dw.sheets.map((s) => ({ ...s, hidden: false })), ents }, this.syms, this.S); paintLists(g, L, X, v, this.S, this.pens, ACCENT); } catch (err) { /* incomplete */ } }
    if (req?.kind === 'point' && req.preview && tr && this.mouse) {
      try {
        const ents = req.preview(tr.p).filter(Boolean).map((e) => ({ ...e, sheet: e.sheet || this.activeSheet().id }));
        const L = G.drawList({ sheets: dw.sheets.map((s) => ({ ...s, hidden: false })), ents }, this.syms, this.S); paintLists(g, L, X, v, this.S, this.pens, ACCENT);
      } catch (err) { /* incomplete geometry while moving */ }
    }
    // tracking paths (polar, object snap tracking, extension, parallel)
    if (req?.kind === 'point' && tr && this.mouse && (tr.kind === 'ortho' || tr.paths)) {
      g.setLineDash([3, 4]); g.strokeStyle = '#2f8f45'; g.lineWidth = 1; g.beginPath();
      const segs = tr.kind === 'ortho' ? [{ o: req.base, q: tr.p, ray: true }] : tr.paths.map((P0) => ({ o: P0.o, q: tr.p, ray: true }));
      for (const sg of segs) { const a = this.toScreen(sg.o), b = this.toScreen(sg.q); const d = { x: b.x - a.x, y: b.y - a.y }; const L = Math.hypot(d.x, d.y) || 1; const ux = d.x / L, uy = d.y / L; g.moveTo(sg.ray ? a.x : a.x - ux * 4000, sg.ray ? a.y : a.y - uy * 4000); g.lineTo(b.x + ux * 4000, b.y + uy * 4000); }
      g.stroke(); g.setLineDash([]);
      if (tr.paths) {
        const s = this.toScreen(tr.p); g.strokeStyle = '#2f8f45'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(s.x - 5, s.y - 5); g.lineTo(s.x + 5, s.y + 5); g.moveTo(s.x + 5, s.y - 5); g.lineTo(s.x - 5, s.y + 5); g.stroke();
        const lbl = (P0) => { const L = G.dist(P0.o, tr.p); const deg = P0.rel != null ? P0.rel : Math.round(P0.deg * 100) / 100; const nm = P0.kind === 'polar' ? (P0.rel != null ? 'Relative polar' : 'Polar') : P0.kind === 'ext' ? 'Extension' : P0.kind === 'tperp' ? 'Perpendicular' : P0.kind === 'par' ? 'Parallel' : SNAP_NAME[P0.from] || 'Tracking'; return `${nm}: ${formatLength(L)} < ${deg}°`; };
        this.tip(tr.paths.map(lbl).join(', '), s);
      }
    }
    // points picked up for tracking, and the line picked for Parallel
    if (req?.kind === 'point' && (this.acq.length || this.parDir)) {
      g.strokeStyle = '#2f8f45'; g.lineWidth = 1.5; g.beginPath();
      for (const q of this.acq) { const s = this.toScreen(q.p); g.moveTo(s.x - 4, s.y); g.lineTo(s.x + 4, s.y); g.moveTo(s.x, s.y - 4); g.lineTo(s.x, s.y + 4); }
      if (this.parDir) { const s = this.toScreen(this.parDir.p); markerPath(g, 'par', s.x, s.y, 5); }
      g.stroke();
    }
    // window
    if (this.box?.mode === 'lasso') {
      const P = this.box.path.map((p) => this.toScreen(p)); const cross = this.box.cross; const m = this.mouse;
      g.fillStyle = cross ? 'rgba(40,160,80,.10)' : 'rgba(29,99,255,.10)'; g.strokeStyle = cross ? '#2a9a4a' : ACCENT; g.setLineDash(cross ? [5, 4] : []);
      g.beginPath(); P.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); if (m) g.lineTo(m.x, m.y); g.closePath(); g.fill(); g.stroke(); g.setLineDash([]);
    } else if (this.box && (this.box.mode === 'click' || Math.hypot(this.toScreen(this.box.a).x - this.toScreen(this.box.b).x, this.toScreen(this.box.a).y - this.toScreen(this.box.b).y) > 2)) {
      const a = this.toScreen(this.box.a), b = this.toScreen(this.box.b); const cross = b.x < a.x;
      g.fillStyle = cross ? 'rgba(40,160,80,.08)' : 'rgba(29,99,255,.08)'; g.strokeStyle = cross ? '#2a9a4a' : ACCENT; g.setLineDash(cross ? [5, 4] : []);
      g.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y)); g.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y)); g.setLineDash([]);
    }
    // snap marker
    if (req?.kind === 'point' && tr?.kind && SNAP_PRI[tr.kind] != null && this.mouse) {
      const s = this.toScreen(tr.p); g.strokeStyle = '#d98a00'; g.lineWidth = 2; const r = 6; g.beginPath(); markerPath(g, tr.kind, s.x, s.y, r);
      g.stroke(); this.tip(SNAP_NAME[tr.kind], s);
    } else if (!(req?.kind === 'point' && (tr?.paths || req.keepTip))) this.tip(null);
    // crosshair
    const drawn = !!req && !this.hand && (this.picking() || req.kind === 'point'); // otherwise the plain arrow
    if (!this.hand) { const cur = drawn ? 'none' : 'default'; if (this.canvas.style.cursor !== cur) this.canvas.style.cursor = cur; }
    if (this.mouse && !this.panDrag && drawn) {
      g.strokeStyle = '#3a3f44'; g.lineWidth = 1;
      if (this.picking()) { g.strokeRect(this.mouse.x - 4.5, this.mouse.y - 4.5, 9, 9); } // asked to select something: just the pickbox, like AutoCAD
      else {
        const s = req?.kind === 'point' && tr ? this.toScreen(tr.p) : this.mouse; const arm = 30;
        g.beginPath(); g.moveTo(s.x - arm, s.y); g.lineTo(s.x + arm, s.y); g.moveTo(s.x, s.y - arm); g.lineTo(s.x, s.y + arm); g.stroke();
      }
    }
  }
  // a prompt that wants an object, not a point
  picking() { const r = this.req; return !!(r && (r.kind === 'select' || r.kind === 'pick' || r.pickObj)); }
  tip(text, at) { const t = $('draw-tip'); if (!text) { t.hidden = true; return; } t.hidden = false; t.textContent = text; t.style.left = at.x + 14 + 'px'; t.style.top = at.y + 14 + 'px'; }

  // ---------- toolbar + panels ----------
  buildToolbar() {
    let h = '';
    for (const [grp, items] of TOOLBAR) { h += `<div class="grp">${grp}</div>`; for (const [cmd, alias, icon] of items) { const lb = (COMMANDS[cmd] || BUILTINS[cmd]).label; h += `<button class="tool${cmd === 'PAN' && this.hand ? ' on' : ''}" data-cmd="${cmd}" title="${lb}${cmd === 'PAN' ? ': drag to move the view (Esc to stop)' : ''} (${alias})" aria-label="${lb}">${icon}<kbd>${alias}</kbd></button>`; } }
    $('draw-tools').innerHTML = h;
  }
  refreshPanels() {
    if (this.app.mode !== 'drawings' || !this.model.drawings?.length) return;
    const tray = $('draw-tray'); const tt = tray ? tray.scrollTop : 0;
    this.syncToggles(); this.syncPenChip(); this.renderStrip(); this.panelDrawing(); this.panelPres(); this.panelSheets(); this.panelProps(); this.panelPlants(); this.panelSymbols(); this.panelPens();
    if (tray) tray.scrollTop = tt;
  }
  row(k, v) { return `<span class="k">${k}</span>${v}`; }
  // right-click on something: the common edits, plus Divide for lines and curves
  entityMenu(ev, ent, raw) {
    if (!this.sel.has(ent.id)) { this.sel = new Set(this.unitIds(ent)); this.draw(); this.refreshPanels(); }
    const go = (cmd) => () => { if (cmd === 'DIVIDE') { this.sel = new Set([ent.id]); this.ctxPoint = raw; } this.run(cmd); this.input.focus(); };
    const div = ['line', 'pline', 'arc', 'circle'].includes(ent.t) && this.sel.size === 1 && this.loose(ent);
    // an image here, even under other line work
    const grpHere = GR.unitGroup(this.dw, ent, this.ctx);
    const grpItems = [
      ...(grpHere ? [{ label: 'Edit group', run: () => this.openGroup(grpHere) }, { label: 'Ungroup', run: () => { this.sel = new Set(this.unitIds(ent)); this.run('UNGROUP'); } }] : []),
      ...(this.sel.size > 1 || !grpHere ? [{ label: 'Make group', key: 'G', run: () => this.run('GROUP') }] : []),
      ...(this.ctx ? [{ label: 'Close group', key: 'Esc', run: () => this.closeGroup() }] : []), '-',
      { label: 'Send to Model…', run: () => sendSelection(this.ui, this.app, 'model') }, { label: 'Send to Sheets…', run: () => sendSelection(this.ui, this.app, 'sheets') }, '-'];
    const linked = ent.t === 'callout' && targetsOf(ent).length > 0;
    const tag = ent.t === 'callout' && this.loose(ent) ? [{ label: linked ? 'Go to view' : 'Link to a view…', run: () => openCallout(this.ui, this.app, ent, ev.clientX, ev.clientY) }, ...(linked ? [{ label: 'Link to another view…', run: () => linkDialog(this.ui, this.app, ent) }] : []), ...(ent.kind === 'section' ? [{ label: 'Flip direction', run: () => this.commit('Flip section mark', () => { const c = G.cloneEnt(ent); c.side = -(ent.side || 1); this.replace(ent, c); }) }] : []), '-'] : [];
    const img = ent.t === 'image' ? ent : this.visibleEnts().filter((e) => e.t === 'image' && G.polyContains(G.imgCorners(e), raw)).at(-1);
    this.ui.menu(ev.clientX, ev.clientY, [
      ...tag,
      ...grpItems,
      ...(img ? [{ label: 'Scale image…', run: () => { this.sel = new Set([img.id]); this.pickfirst = [img]; this.run('SCALEIMAGE'); this.input.focus(); } }, '-'] : []),
      ...(div ? [{ label: 'Divide…', run: go('DIVIDE') }, '-'] : []),
      { label: 'Move', key: 'M', run: go('MOVE') }, { label: 'Copy', key: 'CO', run: go('COPY') }, { label: 'Rotate', key: 'RO', run: go('ROTATE') }, { label: 'Scale', key: 'SC', run: go('SCALE') },
      ...(div ? [{ label: 'Offset', key: 'O', run: () => { this.sel.clear(); this.run('OFFSET'); this.input.focus(); } }] : []),
      ...(this.sel.size > 1 && [...this.sel].some((id) => ['line', 'pline', 'arc'].includes(this.ent(id)?.t)) ? [{ label: 'Join', key: 'J', run: go('JOIN') }] : []),
      ...(this.sel.size === 2 && [...this.sel].every((id) => this.ent(id)?.t === 'line') ? [{ label: 'Array lines between…', key: 'AB', run: go('ARRAYBETWEEN') }] : []),
      '-', { label: 'Erase', key: 'E', run: go('ERASE') },
      ...(this.lastCmd ? ['-', { label: `Repeat ${COMMANDS[this.lastCmd]?.label || this.lastCmd}`, run: () => { this.sel.clear(); this.run(this.lastCmd); } }] : []),
    ]);
  }
  // ---------- the drawings strip (left) ----------
  renderStrip() {
    const el = $('drawing-strip'); if (!el) return; const list = this.model.drawings; this._thumbs = this._thumbs || new Map();
    el.innerHTML = list.map((d) => `<div class="pg ${d.id === this.dw.id ? 'on' : ''}" data-dw="${d.id}" title="${esc(d.name)}"><div class="thumb"><canvas width="216" height="136"></canvas></div><span>${esc(d.name)}</span></div>`).join('') + '<button class="btn pg-add" id="dw-add">+ New drawing</button>';
    el.querySelectorAll('[data-dw]').forEach((row) => {
      const d = list.find((x) => x.id === row.dataset.dw); this.paintThumb(d, row.querySelector('canvas'));
      row.onclick = () => { if (d.id !== this.dw.id) this.setDrawing(d.id); };
      row.ondblclick = () => this.prompt('Rename drawing', d.name, (v) => { this.app.begin('Rename drawing'); d.name = v; this.ui.autosave(); this.renderStrip(); this.refreshPanels(); });
      row.oncontextmenu = (e) => { e.preventDefault(); this.ui.menu(e.clientX, e.clientY, [
        { label: 'Rename…', run: () => row.ondblclick() },
        { label: 'Duplicate', run: () => this.duplicateDrawing(d) },
        { label: 'Delete…', disabled: list.length < 2, run: () => this.deleteDrawing(d) },
      ]); };
    });
    $('dw-add').onclick = () => { this.app.begin('New drawing'); const d = G.newDrawing(`Drawing ${list.length + 1}`, list.length + 1); d.scale = this.dw.scale; list.push(d); this.ui.autosave(); this.setDrawing(d.id); };
  }
  paintThumb(d, c) {
    const key = drawingKey(d); const hit = this._thumbs.get(d.id); const g = c.getContext('2d');
    if (hit && hit.key === key) { g.drawImage(hit.img, 0, 0); return; }
    const bb = G.drawingBox(d, this.syms, d.scale || 48); const W = c.width, H = c.height;
    const v = { W, H, cx: 0, cy: 0, z: 1 };
    if (bb) { v.cx = (bb.x0 + bb.x1) / 2; v.cy = (bb.y0 + bb.y1) / 2; v.z = Math.min(W / Math.max(1, bb.x1 - bb.x0), H / Math.max(1, bb.y1 - bb.y0)) * 0.86; }
    try { renderCanvas(g, d, this.syms, v, d.scale || 48, this.pens, {}); } catch (err) { g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); }
    const img = document.createElement('canvas'); img.width = W; img.height = H; img.getContext('2d').drawImage(c, 0, 0); this._thumbs.set(d.id, { key, img });
  }
  duplicateDrawing(d) {
    this.app.begin('Duplicate drawing'); const c = JSON.parse(JSON.stringify(d)); c.id = G.eid(); c.name = d.name + ' copy';
    const sm = new Map(c.sheets.map((s) => { const n = G.eid(); const o = s.id; s.id = n; return [o, n]; })); c.active = sm.get(c.active) || c.sheets[c.sheets.length - 1].id;
    for (const e of c.ents) { e.id = G.eid(); e.sheet = sm.get(e.sheet) || e.sheet; } delete c.source;
    this.model.drawings.splice(this.model.drawings.indexOf(d) + 1, 0, c); this.ui.autosave(); this.setDrawing(c.id);
  }
  deleteDrawing(d) {
    const list = this.model.drawings; if (list.length < 2) { this.ui.toast('A project keeps at least one drawing.'); return; }
    const r = partUses(this.model, d.id, null); const onSheets = r.uses.filter((u) => u.kind === 'sheet');
    this.ui.confirm(`Delete “${d.name}”?`, `Its copies placed in models are removed too${onSheets.length ? `, and so ${onSheets.length === 1 ? 'is the sheet view' : `are the ${onSheets.length} sheet views`} showing it (${onSheets.map((u) => u.label).join('; ')})` : ''}${r.marks ? `. ${r.marks} mark${r.marks > 1 ? 's' : ''} pointing to ${onSheets.length === 1 ? 'it' : 'them'} will show ?` : ''}. You can undo this.`, 'Delete drawing', () => {
      this.app.begin('Delete drawing'); const id = d.id; list.splice(list.indexOf(d), 1);
      for (const u of onSheets) u.page.items = u.page.items.filter((x) => x !== u.it);
      const def = [...this.model.defs.values()].find((x) => x.kind === 'drawing' && x.drawing === id);
      if (def) { const strip = (x) => { x.insts = x.insts.filter((i) => i.def !== def.id); x.insts.forEach((i) => strip(this.model.def(i.def))); }; strip(this.model.root); this.model.defs.delete(def.id); this.model.version++; }
      for (const m of this.model.models) if (m.geo) { const gone = new Set(m.geo.defs.filter((x) => x.kind === 'drawing' && x.drawing === id).map((x) => x.id)); if (gone.size) { m.geo.defs = m.geo.defs.filter((x) => !gone.has(x.id)); for (const x of m.geo.defs) x.insts = x.insts.filter((i) => !gone.has(i.def)); } }
      this.ui.autosave(); this.setDrawing((list.find((x) => x.id === this.dwId) || list[0]).id);
    });
  }
  panelDrawing() {
    const el = $('dpanel-drawing'); const dw = this.dw; const list = this.model.drawings;
    const sc = SCALES.filter((s) => s.v !== 0); const custom = !sc.some((s) => s.v === dw.scale);
    el.innerHTML = `<div class="kv">${this.row('Name', `<input type="text" id="dw-name" value="${esc(dw.name)}">`)}
      ${this.row('Print scale', `<select id="dw-scale">${sc.map((s) => (s.group ? `<optgroup label="${s.group}">` : `<option value="${s.v}" ${dw.scale === s.v ? 'selected' : ''}>${esc(s.label)}</option>`)).join('')}${custom ? `<option value="${dw.scale}" selected>${esc(scaleLabel(dw.scale))}</option>` : ''}<option value="custom">Custom…</option></select>`)}
      ${this.row('Text size', `<select id="dw-tsize">${G.TEXT_SIZES.map((t) => `<option value="${t.v}" ${Math.abs(dw.textSize - t.v) < 1e-6 ? 'selected' : ''}>${t.label}</option>`).join('')}</select>`)}
      ${this.row('Lettering', `<select id="dw-font"><option value="sans" ${dw.font !== 'hand' ? 'selected' : ''}>Sans</option><option value="hand" ${dw.font === 'hand' ? 'selected' : ''}>Hand lettering</option></select>`)}</div>
      <div class="row"><button class="btn" id="dw-ext">Zoom extents</button>${dw.sheets.some((x) => x.gen === 'view' || x.gen === 'image') ? '<button class="btn" id="dw-refresh" title="Re-trace the model views on their sheets">Refresh views</button>' : ''}</div>
      <div class="empty">Drawn at 1:1. Text, dimensions and pen weights are set as they print at the print scale.</div>`;
    const nm = $('dw-name'); nm.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') nm.blur(); }; nm.onchange = () => { const v = nm.value.trim(); if (!v) return; this.app.begin('Rename drawing'); dw.name = v; this.changed(); this.renderStrip(); };
    $('dw-scale').onchange = (e) => {
      const v = e.target.value;
      const apply = (n) => { this.app.begin('Print scale'); dw.scale = n; this.changed(); this.refreshPanels(); };
      if (v === 'custom') { this.ui.modal(`<h2>Custom print scale</h2><p>Type 1″ = 25′ or 1:250.</p><input type="text" id="sc-in" value=""><div class="row" style="justify-content:flex-end"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Use scale</button></div>`, (m, close) => {
        const inp = m.querySelector('#sc-in'); inp.focus();
        const go = () => { const t = inp.value.trim(); let n = null; let mm = t.match(/^1\s*:\s*([\d.]+)$/); if (mm) n = +mm[1]; else { mm = t.split('='); if (mm.length === 2) { const a = parseLength(mm[0]), b = parseLength(mm[1]); if (a > 0 && b > 0) n = b / a; } } if (n > 0) { close(); apply(n); } else this.ui.toast('Type a scale like 1″ = 25′ or 1:250.'); };
        inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); if (e.key === 'Escape') close(); };
        m.querySelector('[data-x]').onclick = () => { close(); this.refreshPanels(); }; m.querySelector('[data-ok]').onclick = go;
      }); return; }
      apply(+v);
    };
    $('dw-tsize').onchange = (e) => { dw.textSize = +e.target.value; this.ui.autosave(); };
    $('dw-font').onchange = (e) => { dw.font = e.target.value; this.ui.autosave(); };
    $('dw-ext').onclick = () => this.zoomExtents();
    $('dw-refresh')?.addEventListener('click', () => {
      this.app.begin('Refresh views'); let n = 0;
      try { for (const sh of dw.sheets) { if (sh.gen === 'view') n += fillViewSheet(this.app, dw, sh); if (sh.gen === 'image') fillImageSheet(this.app, dw, sh); } } catch (err) { console.error(err); }
      this.changed(); this.refreshPanels(); this.ui.toast(`Views re-traced from the model (${n} lines). Your own sheets were kept.`);
    });
  }
  prompt(title, value, fn) {
    this.ui.modal(`<h2>${esc(title)}</h2><input type="text" id="pr-in" value="${esc(value)}"><div class="row" style="justify-content:flex-end"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>OK</button></div>`, (m, close) => {
      const inp = m.querySelector('#pr-in'); inp.focus(); inp.select();
      const go = () => { const v = inp.value.trim(); close(); if (v) fn(v); };
      inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); if (e.key === 'Escape') close(); };
      m.querySelector('[data-x]').onclick = close; m.querySelector('[data-ok]').onclick = go;
    });
  }
  // move everything on the picked sheets onto one, keeping how each line looks
  mergeSheets(ids) {
    const dw = this.dw; const set = new Set(ids); const list = dw.sheets.filter((x) => set.has(x.id)); if (list.length < 2) return;
    const into = set.has(dw.active) ? dw.sheets.find((x) => x.id === dw.active) : list[list.length - 1];
    this.app.begin('Merge sheets');
    const by = new Map(list.map((x) => [x.id, x]));
    for (const e of dw.ents) {
      const src = by.get(e.sheet); if (!src || src === into) continue;
      if (e.pen == null && (src.pen || 'm') !== (into.pen || 'm')) e.pen = src.pen || 'm';
      if (e.lt == null && (src.lt || 'solid') !== (into.lt || 'solid')) e.lt = src.lt || 'solid';
      if (src.hidden && !into.hidden) e._wasHidden = true;
      e.sheet = into.id;
    }
    const hiddenN = dw.ents.filter((e) => e._wasHidden).length; for (const e of dw.ents) delete e._wasHidden;
    dw.sheets = dw.sheets.filter((x) => x === into || !set.has(x.id)); dw.active = into.id;
    this.sheetPick.ids.clear(); this.changed(); this.refreshPanels();
    this.msg(`Merged ${list.length} sheets into “${into.name}”.${hiddenN ? ` ${hiddenN} object${hiddenN > 1 ? 's' : ''} from hidden sheets are now showing.` : ''}`);
    this.ui.toast(`Merged ${list.length} sheets into “${into.name}”.`);
  }
  panelSheets() {
    const el = $('dpanel-sheets'); const dw = this.dw; const act = this.activeSheet();
    // sheets picked together (Shift / ⌘-click) for merging, hiding or deleting
    if (!this.sheetPick || this.sheetPick.dw !== dw.id) this.sheetPick = { dw: dw.id, ids: new Set() };
    const pick = this.sheetPick.ids; for (const id of [...pick]) if (!dw.sheets.some((x) => x.id === id)) pick.delete(id); pick.add(act.id);
    const tint = (s) => (G.TINTS.find((t) => t.id === s.tint) || G.TINTS.find((t) => t.id === 'white'));
    const rows = [...dw.sheets].reverse().map((s) => {
      const n = dw.ents.filter((e) => e.sheet === s.id).length;
      return `<div class="trace ${s.id === act.id ? 'on' : ''} ${s.hidden ? 'off' : ''} ${pick.size > 1 && pick.has(s.id) ? 'picked' : ''}" data-sheet="${s.id}" draggable="true">
        <span class="grip" aria-hidden="true">⋮⋮</span><button class="tint${s.tint === 'clear' ? ' clear' : ''}" data-tint="${s.id}" style="background:${tint(s).c}" title="${tint(s).name}: click for ${s.tint === 'white' ? 'yellow' : s.tint === 'canary' ? 'clear' : 'white'}" aria-label="Change the sheet color"></button>
        <span class="nm">${esc(s.name)}</span><span class="ct">${n}</span>
        <button class="ib" data-eye="${s.id}" title="${s.hidden ? 'Show' : 'Hide'} this sheet" aria-label="${s.hidden ? 'Show' : 'Hide'}">${s.hidden ? EYE_OFF : EYE}</button>
        <button class="ib ${s.nosnap ? '' : 'snapping'}" data-snap="${s.id}" title="${s.nosnap ? 'Object snap is off for this sheet: click to turn on' : 'Object snap is on for this sheet: click to turn off'}" aria-label="Object snap ${s.nosnap ? 'off' : 'on'}">${s.nosnap ? SNAP_OFF : SNAP_ON}</button>
        <button class="ib ${s.locked ? 'locked' : ''}" data-lock="${s.id}" title="${s.locked ? 'Unlock' : 'Lock (still snappable)'}" aria-label="${s.locked ? 'Unlock' : 'Lock'}">${s.locked ? LOCK : UNLOCK}</button></div>`;
    }).join('');
    el.innerHTML = `<div class="trace-stack">${rows}</div>
      <div class="kv">${this.row('Default pen', `<select id="sh-pen">${G.PENS.map((p) => `<option value="${p.id}" ${act.pen === p.id ? 'selected' : ''}>${p.name} ${this.penMM(p.id)} mm</option>`).join('')}</select>`)}
      ${this.row('Line type', `<select id="sh-lt">${Object.entries(G.LTYPES).map(([k, l]) => `<option value="${k}" ${(act.lt || 'solid') === k ? 'selected' : ''}>${l.name}</option>`).join('')}</select>`)}</div>
      <div class="row"><button class="btn primary" id="sh-new">+ New sheet over</button><button class="btn" id="sh-ren">Rename</button><button class="btn" id="sh-del">Delete</button></div>
      <div class="empty">You draw and edit only on the highlighted sheet. Other sheets show through the trace and still snap (turn snapping off per sheet with the magnet). Drag a sheet up or down to restack it. Shift- or ⌘-click to pick several, then right-click to merge them. Type SLIDE to shift a whole sheet.</div>`;
    el.querySelectorAll('[data-sheet]').forEach((r) => r.onclick = (e) => {
      const id = r.dataset.sheet; const s = dw.sheets.find((x) => x.id === id);
      if (e.target.closest('[data-eye]')) { this.app.begin(s.hidden ? 'Show sheet' : 'Hide sheet'); s.hidden = !s.hidden; this.changed(); this.refreshPanels(); return; }
      if (e.target.closest('[data-snap]')) { s.nosnap = !s.nosnap; this.ui.autosave(); this.msg(`<Object snap ${s.nosnap ? 'off' : 'on'} for “${s.name}”>`); this.refreshPanels(); this.draw(); return; }
      if (e.target.closest('[data-lock]')) { s.locked = !s.locked; this.ui.autosave(); this.refreshPanels(); return; }
      if (e.target.closest('[data-tint]')) { this.app.begin('Sheet color'); s.tint = s.tint === 'white' ? 'canary' : s.tint === 'canary' ? 'clear' : 'white'; this.changed(); this.refreshPanels(); return; }
      if (e.metaKey || e.ctrlKey) { if (pick.has(id) && id !== act.id) pick.delete(id); else pick.add(id); this.refreshPanels(); return; }
      if (e.shiftKey) { const shown = [...dw.sheets].reverse().map((x) => x.id); const a = shown.indexOf(act.id), b = shown.indexOf(id); for (let i = Math.min(a, b); i <= Math.max(a, b); i++) pick.add(shown[i]); this.refreshPanels(); return; }
      pick.clear();
      dw.active = id; if (s.hidden) s.hidden = false; this._lastHint = null;
      for (const sid of [...this.sel]) if (this.ent(sid)?.sheet !== id) this.sel.delete(sid);
      this.refreshPanels(); this.draw();
    });
    el.querySelectorAll('[data-sheet]').forEach((r) => r.oncontextmenu = (e) => {
      e.preventDefault(); const id = r.dataset.sheet;
      if (!pick.has(id)) { pick.clear(); dw.active = id; this.refreshPanels(); }
      const ids = [...pick]; const many = ids.length > 1; const list = dw.sheets.filter((x) => pick.has(x.id)); const anyShown = list.some((x) => !x.hidden);
      this.ui.menu(e.clientX, e.clientY, [
        { label: many ? `Merge ${ids.length} sheets` : 'Merge sheets (Shift- or ⌘-click to pick more)', disabled: !many, run: () => this.mergeSheets(ids) },
        '-',
        { label: anyShown ? (many ? `Hide ${ids.length} sheets` : 'Hide') : (many ? `Show ${ids.length} sheets` : 'Show'), run: () => { this.app.begin(anyShown ? 'Hide sheets' : 'Show sheets'); for (const x of list) x.hidden = anyShown; this.changed(); this.refreshPanels(); } },
        { label: 'Rename…', disabled: many, run: () => { const sh = list[0]; this.prompt('Rename sheet', sh.name, (v) => { sh.name = v; this.ui.autosave(); this.refreshPanels(); }); } },
        { label: many ? `Delete ${ids.length} sheets…` : 'Delete…', disabled: ids.length >= dw.sheets.length, run: () => {
          const n = dw.ents.filter((x) => pick.has(x.sheet)).length;
          this.ui.confirm(many ? `Delete ${ids.length} sheets?` : `Delete the “${list[0].name}” sheet?`, n ? `${n} object${n > 1 ? 's are' : ' is'} deleted with ${many ? 'them' : 'it'}. You can undo this.` : 'Nothing is drawn on them.', 'Delete', () => {
            this.app.begin('Delete sheets'); dw.ents = dw.ents.filter((x) => !pick.has(x.sheet)); dw.sheets = dw.sheets.filter((x) => !pick.has(x.id)); dw.active = dw.sheets[dw.sheets.length - 1].id; pick.clear(); this.changed(); this.refreshPanels();
          });
        } },
      ]);
    });
    el.querySelectorAll('[data-sheet] .nm').forEach((n) => n.ondblclick = () => { const s = dw.sheets.find((x) => x.id === n.parentElement.dataset.sheet); this.prompt('Rename sheet', s.name, (v) => { s.name = v; this.ui.autosave(); this.refreshPanels(); }); });
    $('sh-pen').onchange = (e) => { this.app.begin('Sheet pen'); act.pen = e.target.value; this.changed(); };
    $('sh-lt').onchange = (e) => { this.app.begin('Sheet line type'); act.lt = e.target.value; this.changed(); };
    $('sh-new').onclick = () => { this.app.begin('New sheet'); const s = { id: G.eid(), name: `Trace ${dw.sheets.length + 1}`, tint: 'canary', pen: 'm', lt: 'solid' }; dw.sheets.push(s); dw.active = s.id; this.changed(); this.refreshPanels(); };
    // drag to restack (the list shows the top sheet first)
    let dragId = null; const stack = el.querySelector('.trace-stack');
    const clearMarks = () => stack.querySelectorAll('.drop-above,.drop-below').forEach((r) => r.classList.remove('drop-above', 'drop-below'));
    stack.querySelectorAll('[data-sheet]').forEach((r) => {
      r.addEventListener('dragstart', (e) => { dragId = r.dataset.sheet; r.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', dragId); } catch {} });
      r.addEventListener('dragend', () => { dragId = null; r.classList.remove('dragging'); clearMarks(); });
      r.addEventListener('dragover', (e) => { if (!dragId) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; const b = r.getBoundingClientRect(); const above = e.clientY < b.top + b.height / 2; clearMarks(); if (r.dataset.sheet !== dragId) r.classList.add(above ? 'drop-above' : 'drop-below'); });
      r.addEventListener('drop', (e) => {
        e.preventDefault(); if (!dragId || r.dataset.sheet === dragId) return clearMarks();
        const b = r.getBoundingClientRect(); const above = e.clientY < b.top + b.height / 2;
        const shown = [...dw.sheets].reverse(); const from = shown.findIndex((x) => x.id === dragId); const moved = shown.splice(from, 1)[0];
        let to = shown.findIndex((x) => x.id === r.dataset.sheet); if (!above) to += 1; shown.splice(to, 0, moved);
        this.app.begin('Reorder sheets'); dw.sheets = shown.reverse(); clearMarks(); this.changed(); this.refreshPanels();
      });
    });
    $('sh-ren').onclick = () => this.prompt('Rename sheet', act.name, (v) => { act.name = v; this.ui.autosave(); this.refreshPanels(); });
    $('sh-del').onclick = () => {
      if (dw.sheets.length < 2) { this.ui.toast('A drawing keeps at least one sheet.'); return; }
      const n = dw.ents.filter((e) => e.sheet === act.id).length;
      this.ui.confirm(`Delete the “${act.name}” sheet?`, n ? `Its ${n} object${n > 1 ? 's are' : ' is'} deleted with it. You can undo this.` : 'It is empty.', 'Delete sheet', () => { this.app.begin('Delete sheet'); dw.ents = dw.ents.filter((e) => e.sheet !== act.id); dw.sheets.splice(dw.sheets.indexOf(act), 1); dw.active = dw.sheets[dw.sheets.length - 1].id; this.changed(); this.refreshPanels(); });
    };
  }
  penMM(id) { const p = this.pens; return p && p[id] != null ? p[id] : G.penById(id).mm; }
  // ---------- Entity Info: what's selected, measured; its sheet, pen and type; tags and notes ----------
  entityFacts(e) {
    const F = []; const L = (k, v) => F.push([k, v]); const deg = (r) => `${(+((G.normAng(r) * 180) / Math.PI).toFixed(2))}°`; const pt = (p) => `${formatLength(p.x)}, ${formatLength(p.y)}`;
    const loopArea = (l) => { let A = 0; for (let i = 0; i < l.length; i++) { const p = l[i], q = l[(i + 1) % l.length]; A += p.x * q.y - q.x * p.y; } return Math.abs(A) / 2; };
    const perim = (pts, closed) => { let s = 0; for (let i = 0; i < (closed ? pts.length : pts.length - 1); i++) s += G.dist(pts[i], pts[(i + 1) % pts.length]); return s; };
    const rate = (key, fb) => { const r = this.model.settings?.rates?.[key]; return r != null && r !== '' ? +r : fb != null && fb !== '' ? +fb : null; };
    switch (e.t) {
      case 'line': { const d = G.sub(e.b, e.a); L('Type', 'Line'); L('Length', formatLength(G.len(d))); L('Angle', deg(G.angOf(d))); L('Δ X / Δ Y', `${formatLength(Math.abs(d.x))} / ${formatLength(Math.abs(d.y))}`); L('Start', pt(e.a)); L('End', pt(e.b)); break; }
      case 'pline': L('Type', e.closed ? 'Closed polyline' : 'Polyline'); L(e.closed ? 'Perimeter' : 'Length', formatLength(perim(e.pts, e.closed))); if (e.closed) L('Area', formatArea(loopArea(e.pts))); L('Vertices', String(e.pts.length - (e.soft?.length || 0)) + (e.soft?.length ? ' (+ curve points)' : '')); break;
      case 'circle': L('Type', 'Circle'); L('Diameter', formatLength(e.r * 2)); L('Radius', formatLength(e.r)); L('Circumference', formatLength(2 * Math.PI * e.r)); L('Area', formatArea(Math.PI * e.r * e.r)); L('Center', pt(e.c)); break;
      case 'arc': { const sw = G.normAng(e.a1 - e.a0) || Math.PI * 2; L('Type', 'Arc'); L('Radius', formatLength(e.r)); L('Arc length', formatLength(e.r * sw)); L('Included angle', `${(+((sw * 180) / Math.PI).toFixed(2))}°`); L('Chord', formatLength(2 * e.r * Math.sin(sw / 2))); L('Center', pt(e.c)); break; }
      case 'hatch': {
        const A = Math.max(0, loopArea(e.loops[0] || []) - e.loops.slice(1).reduce((t, l) => t + loopArea(l), 0));
        L('Type', 'Hatch'); L('Material', (G.HATCHES[e.pat] || e.pat) + (e.pat === 'solid' && e.color ? ` (${e.color})` : '')); L('Area', formatArea(A)); L('Perimeter', formatLength(e.loops.reduce((t, l) => t + perim(l, true), 0)));
        if (e.loops.length > 1) L('Holes', String(e.loops.length - 1));
        const r = rate('hatch:' + e.pat + (e.pat === 'solid' ? ':' + (e.color || '') : '')); if (r != null) L('Est. cost', money(r * (A / 144)));
        break;
      }
      case 'text': L('Type', 'Text'); L('Lines', String(G.textLines(e).length)); L('Printed size', `${(+(e.size * 72).toFixed(1))} pt`); L('Real height', formatLength(e.size * this.S)); L('Rotation', deg(e.rot || 0)); break;
      case 'dim': { const g = G.dimGeom(e, this.S); L('Type', { h: 'Horizontal dimension', v: 'Vertical dimension' }[e.kind] || 'Aligned dimension'); L('Measures', formatLength(g.val)); if (e.text) L('Text', esc(e.text)); break; }
      case 'spline': L('Type', `Spline (${e.method === 'cv' ? 'control vertices' : 'fit points'}${e.closed ? ', closed' : ''})`); L('Points', String(e.pts.length)); L('Length', formatLength(splineLength(e))); break;
      case 'leader': L('Type', 'Leader'); if (e.text) L('Text', esc(e.text).replace(/\n/g, ' / ')); break;
      case 'callout': {
        const name = { section: 'Section mark', elevation: 'Elevation mark' }[e.kind] || 'Detail tag'; L('Type', name);
        const show = (id) => { const t = resolveTarget(this.model, id); return id ? (t ? `${esc(t.num)} / ${esc(t.sheet)}` : 'a deleted view') : 'nothing yet (?)'; };
        if (e.kind === 'elevation') L('Points to', (e.arrows || []).map((a) => show(a.target)).join(', ') || 'nothing yet'); else L('Points to', e.target ? show(e.target) : 'Nothing yet (shows ?)');
        if (e.kind === 'section') L('Cut length', formatLength(G.dist(e.p1, e.p2))); else if (e.kind === 'elevation') L('Directions', String((e.arrows || []).length)); else L('Area', `${formatLength(e.r * 2)} across`); break; }
      case 'plant': {
        const pl = getPlant(this.model, e.plant); const info = library.plantInfo[pl?.id] || {};
        L('Type', 'Plant'); L('Definition', `${esc(pl?.common || pl?.name || e.plant)}${pl?.bot ? ` <i>${esc(pl.bot)}</i>` : ''}`);
        L('Copies', `${this.dw.ents.filter((x) => x.t === 'plant' && x.plant === e.plant).length} in this drawing`);
        L('Canopy', formatLength(e.d || pl?.d || 0) + (e.d && pl?.d && Math.abs(e.d - pl.d) > 0.5 ? ` (mature ${formatLength(pl.d)})` : '')); if (pl?.h) L('Height', formatLength(pl.h * (e.d && pl.d ? e.d / pl.d : 1)));
        const n = plantNeeds(pl || {}, info); L('Sun', SUN_NEEDS[n.sun] || '—'); if (n.zmin) L('Hardy to', `zone ${n.zmin % 1 ? Math.floor(n.zmin) + 'b' : n.zmin + 'a'}`);
        for (const [k, lab] of [['container', 'Size'], ['supplier', 'Supplier']]) if (info[k]) L(lab, esc(info[k]));
        const r = rate('plant:' + pl?.id, info.cost); if (r != null) L('Cost', money(r));
        break;
      }
      case 'insert': {
        const sym = this.syms[e.sym]; const m = e.m; const sx = Math.hypot(m.a, m.b), sy = (m.a * m.d - m.b * m.c) / (sx || 1);
        let copies = 0; for (const d of this.model.drawings || []) copies += d.ents.filter((x) => x.t === 'insert' && x.sym === e.sym).length;
        L('Type', 'Symbol'); L('Definition', esc(sym?.name || '?')); L('Copies', `${copies} in the project${copies > this.dw.ents.filter((x) => x.t === 'insert' && x.sym === e.sym).length ? ` (${this.dw.ents.filter((x) => x.t === 'insert' && x.sym === e.sym).length} here)` : ''}`);
        L('Insertion point', pt({ x: m.e, y: m.f })); L('Rotation', deg(Math.atan2(m.b, m.a))); if (Math.abs(sx - 1) > 1e-6 || Math.abs(sy - 1) > 1e-6) L('Scale', Math.abs(sx - Math.abs(sy)) < 1e-6 ? `${+sx.toFixed(3)}${sy < 0 ? ' (mirrored)' : ''}` : `${+sx.toFixed(3)} × ${+sy.toFixed(3)}`);
        const b = G.entBox(e, this.syms, this.S); if (isFinite(b.x0)) L('Size', `${formatLength(b.x1 - b.x0)} × ${formatLength(b.y1 - b.y0)}`);
        const it = sym?.lib ? libItem(sym.lib) : null;
        if (it) { L('Category', esc(catOf(it.cat)?.name || 'Object')); for (const f of fieldsFor(it.cat || 'other')) { const v = it.info?.[f.id]; if (v == null || v === '' || v === false) continue; L(esc(f.label), f.type === 'currency' ? money(v) : f.type === 'checkbox' ? 'Yes' : esc(String(v))); } }
        else if (sym?.model3d) L('3D', 'Grows a 3D object in models');
        break;
      }
      case 'image': L('Type', 'Image'); L('Size', `${formatLength(e.w)} × ${formatLength(e.h)}`); break;
      default: L('Type', e.t);
    }
    return F;
  }
  panelProps() {
    const el = $('dpanel-props'); const dw = this.dw; const ents = [...this.sel].map((id) => this.ent(id)).filter(Boolean);
    $('dsec-props-title').textContent = ents.length === 1 ? 'Entity Info' : ents.length ? `Entity Info · ${ents.length} selected` : 'Entity Info';
    if (!ents.length) {
      const H = dw.hatch;
      el.innerHTML = `<div class="empty">Nothing selected. Click something to see its size, area, pen, notes and more.</div><div class="matgroup">New hatches</div><div class="kv">${this.row('Pattern', `<select id="h-pat">${Object.entries(G.HATCHES).map(([k, v]) => `<option value="${k}" ${H.pat === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`)}${this.row('Pattern scale', `<input type="number" id="h-sc" min="0.1" step="0.1" value="${H.sc}">`)}${this.row('Angle', `<input type="number" id="h-ang" step="15" value="${H.ang}">`)}</div>`;
      $('h-pat').onchange = (e) => { H.pat = e.target.value; this.ui.autosave(); };
      $('h-sc').onchange = (e) => { H.sc = Math.max(0.05, +e.target.value || 1); this.ui.autosave(); };
      $('h-ang').onchange = (e) => { H.ang = +e.target.value || 0; this.ui.autosave(); };
      el.querySelectorAll('input').forEach((i) => i.addEventListener('keydown', (e) => e.stopPropagation()));
      return;
    }
    const same = (k) => { const v = ents[0][k] ?? null; return ents.every((e) => (e[k] ?? null) === v) ? v : '__mixed'; };
    const pen = same('pen'), lt = same('lt'), sh = same('sheet');
    const texty = ents.every((e) => ['text', 'dim', 'leader'].includes(e.t)); const hatches = ents.every((e) => e.t === 'hatch');
    // facts: one object in detail, or totals for several
    let facts;
    if (ents.length === 1) facts = this.entityFacts(ents[0]);
    else {
      const by = {}; for (const e of ents) by[e.t] = (by[e.t] || 0) + 1;
      const NM = { line: 'line', pline: 'polyline', circle: 'circle', arc: 'arc', hatch: 'hatch', text: 'text', dim: 'dimension', leader: 'leader', plant: 'plant', insert: 'symbol', image: 'image' };
      const pl = (w, n) => (n === 1 ? w : w === 'text' ? 'texts' : /(s|sh|ch|x)$/.test(w) ? w + 'es' : w + 's');
      facts = [['Selected', Object.entries(by).map(([k, n]) => `${n} ${pl(NM[k] || k, n)}`).join(', ')]];
      let len = 0, area = 0, nA = 0;
      for (const e of ents) {
        if (e.t === 'line') len += G.dist(e.a, e.b);
        else if (e.t === 'pline') { for (let i = 0; i < (e.closed ? e.pts.length : e.pts.length - 1); i++) len += G.dist(e.pts[i], e.pts[(i + 1) % e.pts.length]); }
        else if (e.t === 'arc') len += e.r * (G.normAng(e.a1 - e.a0) || Math.PI * 2);
        else if (e.t === 'circle') len += 2 * Math.PI * e.r;
        const A = this.entityFacts(e).find(([k]) => k === 'Area'); if (A && (e.t === 'hatch' || e.t === 'circle' || e.t === 'pline')) { nA++; area += e.t === 'circle' ? Math.PI * e.r * e.r : e.t === 'hatch' ? Math.max(0, polyA(e.loops[0] || []) - e.loops.slice(1).reduce((t, l) => t + polyA(l), 0)) : polyA(e.pts); }
      }
      if (len > 0) facts.push(['Total length', formatLength(len)]);
      if (nA) facts.push([`Total area (${nA} shape${nA > 1 ? 's' : ''})`, formatArea(area)]);
      const plants = ents.filter((e) => e.t === 'plant'); if (plants.length) { const kinds = new Set(plants.map((p) => p.plant)); facts.push(['Plants', `${plants.length} (${kinds.size} kind${kinds.size > 1 ? 's' : ''})`]); }
    }
    // one group selected: its name (renamable), and ways in and apart
    const us = GR.units(dw, ents, this.ctx); const oneGroup = us.length === 1 && us[0].group ? GR.group(dw, us[0].group) : null;
    if (oneGroup) { $('dsec-props-title').textContent = 'Group'; facts.unshift(['Objects', String(ents.length)]); }
    const tags = (() => { const lists = ents.map((e) => e.tags || []); return lists[0].filter((t) => lists.every((l) => l.includes(t))); })();
    const notes = same('notes');
    const penMM = (id) => `${this.penMM(id)} mm`;
    const effPen = ents.length === 1 ? ents[0].pen || dw.sheets.find((x) => x.id === ents[0].sheet)?.pen || 'm' : null;
    let h = `<div class="kv ei-facts">${facts.map(([k, v]) => this.row(esc(k), `<span class="v">${v}</span>`)).join('')}${effPen && !['text', 'plant', 'image', 'hatch'].includes(ents[0].t) ? this.row('Line weight', `<span class="v">${esc(G.penById(effPen).name)} · ${penMM(effPen)}${ents[0].pen ? '' : ' (by sheet)'}</span>`) : ''}</div>
      <div class="matgroup">Properties</div>
      <div class="kv">${this.row('Sheet', `<select id="p-sheet">${sh === '__mixed' ? '<option selected>Mixed</option>' : ''}${[...dw.sheets].reverse().map((s) => `<option value="${s.id}" ${sh === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>`)}
      ${this.row('Pen', `<select id="p-pen">${pen === '__mixed' ? '<option selected>Mixed</option>' : ''}<option value="" ${pen === null ? 'selected' : ''}>By sheet</option>${G.PENS.map((p) => `<option value="${p.id}" ${pen === p.id ? 'selected' : ''}>${p.name} ${this.penMM(p.id)} mm</option>`).join('')}</select>`)}
      ${!texty && !hatches ? this.row('Line type', `<select id="p-lt">${lt === '__mixed' ? '<option selected>Mixed</option>' : ''}<option value="" ${lt === null ? 'selected' : ''}>By sheet</option>${Object.entries(G.LTYPES).map(([k, l]) => `<option value="${k}" ${lt === k ? 'selected' : ''}>${l.name}</option>`).join('')}</select>`) : ''}`;
    if (texty) { const sz = same('size'); h += this.row('Printed size', `<select id="p-size">${sz === '__mixed' ? '<option selected>Mixed</option>' : ''}${G.TEXT_SIZES.map((t) => `<option value="${t.v}" ${sz != null && Math.abs(sz - t.v) < 1e-6 ? 'selected' : ''}>${t.label}</option>`).join('')}</select>`) + this.row('Lettering', `<select id="p-font"><option value="sans" ${same('font') !== 'hand' ? 'selected' : ''}>Sans</option><option value="hand" ${same('font') === 'hand' ? 'selected' : ''}>Hand</option></select>`); }
    if (hatches) { const e0 = ents[0]; h += this.row('Pattern', `<select id="p-pat">${Object.entries(G.HATCHES).map(([k, v]) => `<option value="${k}" ${e0.pat === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`) + this.row('Pattern scale', `<input type="number" id="p-sc" min="0.1" step="0.1" value="${e0.sc || 1}">`) + this.row('Angle', `<input type="number" id="p-ang" step="15" value="${e0.ang || 0}">`); }
    const plants = ents.every((e) => e.t === 'plant');
    if (plants) { const pid = same('plant'); h += this.row('Plant', `<select id="p-plant">${pid === '__mixed' ? '<option selected>Mixed</option>' : ''}${this.plantLib().map((pl) => `<option value="${pl.id}" ${pid === pl.id ? 'selected' : ''}>${esc(pl.name)}</option>`).join('')}</select>`) + this.row('Canopy', `<input type="text" id="p-canopy" value="${ents.length === 1 && ents[0].d ? esc(formatLength(ents[0].d)) : ''}" placeholder="Mature size">`); }
    h += this.row('Tags', `<div class="ei-tags">${tags.map((t) => `<span class="chip">${esc(t)}<button data-untag="${esc(t)}" aria-label="Remove tag ${esc(t)}">×</button></span>`).join('')}<input type="text" id="p-tag" placeholder="${tags.length ? 'Add…' : 'e.g. phase 1, existing'}" list="p-taglist"><datalist id="p-taglist">${[...new Set((this.model.drawings || []).flatMap((d) => d.ents.flatMap((x) => x.tags || [])))].filter((t) => !tags.includes(t)).map((t) => `<option value="${esc(t)}">`).join('')}</datalist></div>`);
    h += `</div><textarea id="p-notes" rows="2" placeholder="${notes === '__mixed' ? 'Different notes on each — typing replaces them all' : 'Notes'}">${notes && notes !== '__mixed' ? esc(notes) : ''}</textarea>`;
    const ins = ents.length === 1 && ents[0].t === 'insert' ? this.syms[ents[0].sym] : null; const plantOne = ents.length === 1 && ents[0].t === 'plant';
    h += `<div class="row">${ins?.lib && libItem(ins.lib) ? '<button class="btn" id="p-details">Details…</button>' : ''}${plantOne ? '<button class="btn" id="p-pdetails">Plant details…</button>' : ''}${ents.length > 1 && tags.length === 0 ? '' : ''}<button class="btn" id="p-similar" title="Select every object like this on visible sheets">Select similar</button><button class="btn" id="p-front">To top of sheet</button><button class="btn" id="p-del">Erase</button></div>`;
    const gUses = oneGroup ? partUses(this.model, dw.id, [oneGroup.id]) : null;
    if (oneGroup) h = `<div class="kv">${this.row('Name', `<input type="text" id="p-gname" value="${esc(oneGroup.name)}">`)}${gUses.uses.length ? this.row('Used in', `<span class="v">${useLines(gUses).map((l, i) => `<a href="#" class="linkbtn" data-guse="${i}" style="padding:0;display:block">${esc(l)}</a>`).join('')}${gUses.marks ? `<span style="display:block;color:var(--muted)">${gUses.marks} mark${gUses.marks > 1 ? 's' : ''} point there</span>` : ''}</span>`) : ''}</div><div class="row" style="gap:6px;margin:4px 0 10px"><button class="btn" id="p-gedit">Edit group</button><button class="btn" id="p-gun">Ungroup</button></div>` + h;
    const tagSel = ents.length === 1 && ents[0].t === 'callout' ? ents[0] : null;
    const tagLinked = tagSel && targetsOf(tagSel).length > 0;
    if (tagSel) h = `<div class="row" style="gap:6px;margin:4px 0 10px">${tagLinked ? '<button class="btn" id="p-tgo">Go to view</button>' : ''}<button class="btn" id="p-tlink">${tagLinked ? 'Link to another view…' : 'Link to a view…'}</button></div>` + h;
    el.innerHTML = h;
    if (tagSel) { const go = $('p-tgo'); if (go) go.onclick = (ev) => openCallout(this.ui, this.app, tagSel, ev.clientX, ev.clientY); $('p-tlink').onclick = () => linkDialog(this.ui, this.app, tagSel); }
    if (oneGroup) {
      const nm = $('p-gname'); nm.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') nm.blur(); };
      nm.onchange = () => { const v = nm.value.trim(); if (!v) return; this.app.begin('Rename group'); oneGroup.name = v; this.changed(); this.draw(); };
      $('p-gedit').onclick = () => this.openGroup(oneGroup.id); $('p-gun').onclick = () => this.run('UNGROUP');
      el.querySelectorAll('[data-guse]').forEach((a) => a.onclick = (ev) => { ev.preventDefault(); const sheets = gUses.uses.filter((u) => u.kind === 'sheet'); const lines = useLines(gUses); const i = +a.dataset.guse;
        if (i < sheets.length) { goToView(this.ui, this.app, sheets[i].it.id); return; }
        const u = gUses.uses.find((x) => x.kind === 'model' && lines[i].startsWith(x.label)); if (!u) return;
        this.ui.setMode('model'); if (!u.live && u.entry) this.app.switchModel(u.entry.id);
        const inst = this.app.model.root.insts.find((x) => x.id === u.inst.id); if (inst) { this.app.clearSel(false); this.app.selItem({ type: 'inst', id: inst.id }); this.app.selChanged(); } });
    }
    const set = (label, fn) => { this.app.begin(label); for (const e of ents) fn(e); this.changed(); };
    $('p-sheet').onchange = (e) => { const to = e.target.value; const nm = dw.sheets.find((x) => x.id === to)?.name; const n = this.sel.size; set('Move to sheet', (x) => { x.sheet = to; }); if (to !== this.activeSheet().id) { this.sel.clear(); this.msg(`${n} object(s) moved to “${nm}”.`); this.draw(); this.refreshPanels(); } };
    $('p-pen').onchange = (e) => set('Pen', (x) => { x.pen = e.target.value || null; });
    $('p-lt')?.addEventListener('change', (e) => set('Line type', (x) => { x.lt = e.target.value || null; }));
    $('p-size')?.addEventListener('change', (e) => set('Text size', (x) => { x.size = +e.target.value; }));
    $('p-font')?.addEventListener('change', (e) => set('Lettering', (x) => { x.font = e.target.value; }));
    $('p-pat')?.addEventListener('change', (e) => set('Hatch pattern', (x) => { x.pat = e.target.value; }));
    $('p-sc')?.addEventListener('change', (e) => set('Hatch scale', (x) => { x.sc = Math.max(0.05, +e.target.value || 1); }));
    $('p-ang')?.addEventListener('change', (e) => set('Hatch angle', (x) => { x.ang = +e.target.value || 0; }));
    $('p-plant')?.addEventListener('change', (e) => set('Change plant', (x) => { x.plant = e.target.value; }));
    $('p-canopy')?.addEventListener('change', (e) => { const v = e.target.value.trim() ? parseLength(e.target.value) : null; if (e.target.value.trim() && !(v > 0)) { this.ui.toast('Type a size like 12\' or 30".'); return; } set('Canopy size', (x) => { x.d = v || null; }); });
    const tagIn = $('p-tag');
    const addTag = () => { const v = tagIn.value.split(',').map((t) => t.trim()).filter(Boolean); if (!v.length) return; set('Tag', (x) => { x.tags = [...new Set([...(x.tags || []), ...v])]; }); this.refreshPanels(); setTimeout(() => $('p-tag')?.focus(), 0); };
    tagIn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag(); } });
    tagIn.addEventListener('change', () => { if (tagIn.value.trim()) addTag(); });
    el.querySelectorAll('[data-untag]').forEach((b) => b.onclick = () => { const t = b.dataset.untag; set('Remove tag', (x) => { x.tags = (x.tags || []).filter((y) => y !== t); if (!x.tags.length) delete x.tags; }); this.refreshPanels(); });
    const nt = $('p-notes'); nt.addEventListener('keydown', (e) => e.stopPropagation());
    nt.onchange = () => { const v = nt.value.trim(); set('Notes', (x) => { if (v) x.notes = v; else delete x.notes; }); };
    $('p-details')?.addEventListener('click', () => detailsDialog(this.ui, { item: libItem(ins.lib) }, () => this.refreshPanels()));
    $('p-pdetails')?.addEventListener('click', () => { const pl = getPlant(this.model, ents[0].plant); if (pl) detailsDialog(this.ui, { plant: pl }, () => this.refreshPanels()); });
    $('p-similar').onclick = () => {
      const e0 = ents[0]; const key = (x) => (x.t === 'plant' ? 'p:' + x.plant : x.t === 'insert' ? 's:' + x.sym : x.t === 'hatch' ? 'h:' + x.pat + (x.color || '') : x.t + ':' + (x.pen || '') + ':' + (x.lt || '') + ':' + x.sheet);
      const keys = new Set(ents.map(key)); const found = this.visibleEnts(true).filter((x) => keys.has(key(x)));
      this.sel = new Set(found.map((x) => x.id)); this.msg(`${found.length} similar object${found.length === 1 ? '' : 's'} selected.`); void e0; this.draw(); this.refreshPanels();
    };
    $('p-front').onclick = () => set('Bring forward', (x) => { const i = dw.ents.indexOf(x); dw.ents.splice(i, 1); dw.ents.push(x); });
    $('p-del').onclick = () => this.run('ERASE');
    el.querySelectorAll('input').forEach((i) => i.addEventListener('keydown', (e) => e.stopPropagation()));
  }
  panelPlants() {
    const el = $('dpanel-plants'); if (!el) return;
    this.cst = this.cst || { tab: 'plants', q: '', cat: '' };
    const syms = Object.values(this.syms).filter((x) => !x.lib);
    renderComponentsPanel(el, { space: 'drawings', st: this.cst, ui: this.ui, keep: (this._cpKeep = this._cpKeep || { scroll: 0 }),
      renderPlants: (host) => this.panelPlantList(host),
      onItem: (item) => { const id = ensureSymbol(this.model, item); this.run('INSERT', id); this.input.focus(); },
      project: syms.map((x) => { const n = this.model.drawings.reduce((a, d) => a + d.ents.filter((e) => e.t === 'insert' && e.sym === x.id).length, 0); return { key: x.id, name: x.name, sub: `${n} placed`, sym: x, thumb: planThumb(x.ents) }; }),
      onProject: (p) => { this.run('INSERT', p.sym.id); this.input.focus(); },
      onAddToLib: (p) => saveDialog(this.ui, p.sym.name, 'symbol', (name, cat) => {
        const ents = p.sym.ents.map((e) => { const c = JSON.parse(JSON.stringify(e)); delete c.sheet; return c; }); const bb = G.bboxPts(ents.flatMap((e) => { const b = G.entBox(e, this.syms, this.S); return [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y1 }]; }));
        const item = addItem({ id: 'c' + Date.now().toString(36), name, cat, created: Date.now(), plan: ents, model: null, size: { w: bb.x1 - bb.x0, d: bb.y1 - bb.y0, h: 0 }, thumb: planThumb(ents) });
        p.sym.lib = item.id; this.ui.toast(`Added “${name}” to Components.`);
      }, planThumb(p.sym.ents, 180, 126)),
      footer: `<div class="row"><button class="btn" data-cp-import>Import…</button><button class="btn" data-cp-export>Export…</button></div><div class="empty">Objects saved from Models come with a plan symbol. Symbols you make here with BLOCK show under “Only in this project”; right-click one to add it to the library.</div>`,
    });
  }
  panelPlantList(host) {
    const cur = this.currentPlant(); const st = this.pb || (this.pb = { q: '', cat: '', natives: false, hideInv: false });
    const counts = {}; for (const e of this.dw.ents) if (e.t === 'plant') counts[e.plant] = (counts[e.plant] || 0) + 1;
    this._pbKeep = this._pbKeep || { scroll: 0 };
    renderPlantBrowser(host, { ui: this.ui, model: this.model, cur, st, counts, keep: this._pbKeep, autosave: () => this.ui.autosave(),
      extra: `<div class="row"><button class="btn primary" id="pl-place">Place</button><button class="btn" id="pl-add">Add a plant…</button>${cur.custom ? '<button class="btn" id="pl-edit">Edit…</button>' : '<button class="btn" id="pl-copy" title="Make an editable copy in My plants">Customize…</button>'}</div>
      <label class="check"><input type="checkbox" id="pl-tags" ${this.dw.plantTags ? 'checked' : ''}> Show plant codes on the plan</label>`,
      onPick: (id) => {
        const tray = $('draw-tray'); const trayTop = tray ? tray.scrollTop : 0;
        this.dw.plant = id; this.ui.autosave(); this.panelPlants(); if (tray) tray.scrollTop = trayTop;
        if (this.cur && this.cur.name === 'PLANT') this.run('PLANT'); // restart so the prompt and the next click use the new plant
      },
      onDbl: () => this.run('PLANT') });
    $('pl-place').onclick = () => { this.run('PLANT'); this.input.focus(); };
    $('pl-tags').onchange = (e) => { this.app.begin('Plant codes'); this.dw.plantTags = e.target.checked; this.changed(); };
    $('pl-add').onclick = () => this.plantDialog(null);
    $('pl-edit')?.addEventListener('click', () => this.plantDialog(cur));
    $('pl-copy')?.addEventListener('click', () => this.plantDialog({ ...cur, id: null, custom: true, char: { ...(cur.char || {}) } }, true));
  }
  plantDialog(pl) {
    const v = pl || { name: '', bot: '', code: '', type: 'Shrub', form: 'shrub', d: 48, h: 48, color: '#5f7a3f' }; const ch = plantChar(v);
    const editing = !!(pl && pl.id);
    this.ui.modal(`<h2>${editing ? 'Edit plant' : pl ? 'Customize a copy' : 'Add a plant'}</h2><div class="kv">
      ${this.row('Common name', `<input type="text" id="pd-name" value="${esc(v.name)}" placeholder="e.g. Western redbud">`)}
      ${this.row('Botanical', `<input type="text" id="pd-bot" value="${esc(v.bot)}" placeholder="e.g. Cercis occidentalis">`)}
      ${this.row('Code', `<input type="text" id="pd-code" value="${esc(v.code)}" placeholder="e.g. CER OCC">`)}
      ${this.row('Form', `<select id="pd-form">${Object.entries(FORMS).map(([k, l]) => `<option value="${k}" ${v.form === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
      ${this.row('Canopy', `<input type="text" id="pd-d" value="${esc(formatLength(v.d))}">`)}
      ${this.row('Height', `<input type="text" id="pd-h" value="${esc(formatLength(v.h))}">`)}
      ${this.row('Category', `<select id="pd-cat">${Object.entries(CATEGORIES).map(([k, l]) => `<option value="${k}" ${(v.cat || 'SD') === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
      ${this.row('Native', `<select id="pd-native"><option value="">Not native</option><option value="pnw" ${v.native === 'pnw' ? 'selected' : ''}>Pacific Northwest native</option><option value="wv" ${v.native === 'wv' ? 'selected' : ''}>Willamette Valley native</option></select>`)}
      ${this.row('Foliage color', `<input type="color" id="pd-color" value="${v.color}">`)}</div>
      <div class="matgroup">Character (how it reads in plan renderings)</div><div class="kv">
      ${this.row('Habit', `<select id="pd-habit">${Object.entries(HABITS).map(([k, l]) => `<option value="${k}" ${ch.habit === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
      ${this.row('Texture', `<select id="pd-tex">${Object.entries(TEXTURES).map(([k, l]) => `<option value="${k}" ${ch.tex === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
      ${this.row('Stems', `<input type="number" id="pd-stems" min="1" max="9" step="1" value="${ch.stems || 1}">`)}
      ${this.row('', `<div class="row"><label class="check"><input type="checkbox" id="pd-open" ${ch.open ? 'checked' : ''}> Open canopy</label><label class="check"><input type="checkbox" id="pd-ever" ${ch.evergreen ? 'checked' : ''}> Evergreen</label></div>`)}
      ${this.row('Flowers', `<div class="row"><input type="color" id="pd-bloom" value="${v.bloom || '#d9739b'}"><label class="check"><input type="checkbox" id="pd-hasbloom" ${v.bloom ? 'checked' : ''}> Show bloom</label></div>`)}</div>
      <div class="row" style="justify-content:flex-end"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>${editing ? 'Save' : 'Add plant'}</button></div>`, (m, close) => {
      m.querySelectorAll('input').forEach((i) => i.addEventListener('keydown', (e) => e.stopPropagation()));
      m.querySelector('#pd-name').focus();
      m.querySelector('#pd-form').onchange = (e) => { const d = plantChar({ form: e.target.value }); m.querySelector('#pd-habit').value = d.habit; m.querySelector('#pd-tex').value = d.tex; m.querySelector('#pd-open').checked = !!d.open; m.querySelector('#pd-ever').checked = !!d.evergreen; };
      m.querySelector('[data-x]').onclick = close;
      m.querySelector('[data-ok]').onclick = () => {
        const name = m.querySelector('#pd-name').value.trim(); const d = parseLength(m.querySelector('#pd-d').value), h = parseLength(m.querySelector('#pd-h').value);
        if (!name || !(d > 0) || !(h > 0)) { this.ui.toast('Give the plant a name, a canopy size and a height.'); return; }
        const form = m.querySelector('#pd-form').value; const code = m.querySelector('#pd-code').value.trim() || name.split(/\s+/).map((w) => w.slice(0, 3).toUpperCase()).slice(0, 2).join(' ');
        const rec = { id: editing ? pl.id : 'cp' + Date.now().toString(36), cat: m.querySelector('#pd-cat').value, native: m.querySelector('#pd-native').value, invasive: v.invasive || '', note: v.note || '', common: v.common, code, name, bot: m.querySelector('#pd-bot').value.trim(), type: FORMS[form].split(' ').pop(), form, d, h, color: m.querySelector('#pd-color').value, custom: true,
          char: { habit: m.querySelector('#pd-habit').value, tex: m.querySelector('#pd-tex').value, stems: Math.max(1, Math.min(9, +m.querySelector('#pd-stems').value || 1)), open: m.querySelector('#pd-open').checked, evergreen: m.querySelector('#pd-ever').checked, bloomAmt: v.char?.bloomAmt },
          bloom: m.querySelector('#pd-hasbloom').checked ? m.querySelector('#pd-bloom').value : null };
        this.app.begin(editing ? 'Edit plant' : 'Add plant'); const list = this.model.plants || (this.model.plants = []); const i = list.findIndex((x) => x.id === rec.id); if (i >= 0) list[i] = rec; else list.push(rec); addLibraryPlant(rec);
        this.dw.plant = rec.id; close(); this.changed(); this.refreshPanels();
      };
    });
  }
  panelSymbols() { /* symbols live in the Components panel now */ }
  panelPens(force) {
    const el = $('dpanel-pens'); if (!force && el.dataset.built === '1' && el.contains(document.activeElement)) return; el.dataset.built = '1';
    const cur = this.dw.curPen || null, lt = this.dw.curLt || null; const sheetPen = this.activeSheet().pen || 'm';
    el.innerHTML = `<div class="matgroup">Draw with</div>
      <div class="pen-list">
        <button class="pen-pick ${!cur ? 'on' : ''}" data-use=""><span class="pen-swatch" style="height:${Math.max(1, this.penMM(sheetPen) * 3.2)}px"></span><span class="nm">By sheet</span><span class="k">${esc(G.penById(sheetPen).name)} on “${esc(this.activeSheet().name)}”</span></button>
        ${G.PENS.map((p) => `<div class="pen-pick ${cur === p.id ? 'on' : ''}" data-use="${p.id}" role="button" tabindex="0"><span class="pen-swatch" style="height:${Math.max(1, this.penMM(p.id) * 3.2)}px"></span><span class="nm">${p.name}</span><span class="row" style="flex-wrap:nowrap"><input type="number" data-pen="${p.id}" min="0.05" max="3" step="0.01" value="${this.penMM(p.id)}" aria-label="${p.name} width in mm"><span class="k">mm</span></span></div>`).join('')}
      </div>
      <div class="kv">${this.row('Line type', `<select id="pen-lt"><option value="" ${!lt ? 'selected' : ''}>By sheet</option>${Object.entries(G.LTYPES).map(([k, l]) => `<option value="${k}" ${lt === k ? 'selected' : ''}>${l.name}</option>`).join('')}</select>`)}</div>
      <div class="empty">Click a pen to draw new lines, polylines, circles and arcs with it (also from the pen button in the status bar). “By sheet” uses each sheet’s default pen. Widths are printed widths for the whole project and stay the same at every print scale.${this.sel.size ? ' <a href="#" id="pen-apply">Apply to the selection</a>' : ''}</div>`;
    el.querySelectorAll('[data-use]').forEach((r) => r.addEventListener('click', (e) => { if (e.target.closest('input')) return; this.setCurPen(r.dataset.use || null); }));
    el.querySelectorAll('[data-pen]').forEach((i) => { i.addEventListener('keydown', (e) => e.stopPropagation()); i.onchange = () => { const v = +i.value; if (!(v > 0)) return; this.app.begin('Pen width'); const s = this.model.settings; s.pens = { ...(s.pens || {}), [i.dataset.pen]: v }; this.changed(); el.dataset.built = ''; this.panelPens(true); this.syncPenChip(); }; });
    $('pen-lt').onchange = (e) => this.setCurLt(e.target.value || null);
    $('pen-apply')?.addEventListener('click', (e) => { e.preventDefault(); this.app.begin('Pen'); for (const id of this.sel) { const x = this.ent(id); if (x) { x.pen = this.dw.curPen || null; if (LINEWORK.has(x.t)) x.lt = this.dw.curLt || null; } } this.changed(); });
  }
}

function segRect(a, b, r) {
  if ((a.x >= r.x0 && a.x <= r.x1 && a.y >= r.y0 && a.y <= r.y1) || (b.x >= r.x0 && b.x <= r.x1 && b.y >= r.y0 && b.y <= r.y1)) return true;
  const c = [G.P(r.x0, r.y0), G.P(r.x1, r.y0), G.P(r.x1, r.y1), G.P(r.x0, r.y1)];
  for (let i = 0; i < 4; i++) if (G.segSeg(a, b, c[i], c[(i + 1) % 4])) return true;
  return false;
}
export { INK };
