// Editing a placed drawing's items (plants, lines, text…) from Models, and placing plants in Models.
import * as THREE from 'three';
import * as G from './drawings/geom.js';
import { getPlant, adoptPlant } from './drawings/plants.js';
import { COLORS } from './view.js';
import { members } from './drawings/groups.js';
import { parseLength, formatLength } from './units.js';

const V3 = THREE.Vector3;
const SNAP_PX = 10, PICK_PX = 7, GRIP_PX = 8;
const HI = '#1d6fe0', HOV = '#f59e0b', GHOST = '#1d6fe0';
const activeSheetOf = (dw) => dw.sheets.find((s) => s.id === dw.active) || dw.sheets[dw.sheets.length - 1];

// ---------- the drawing being edited: frame + helpers ----------
export function dwFrame(app) {
  const de = app.dwEdit; if (!de) return null;
  const r = app.model.resolve(de.path); if (!r) return null;
  const dw = app.model.drawingOf(r.def); if (!dw) return null;
  const inst = r.insts[r.insts.length - 1];
  const world = r.world.clone(); const inv = world.clone().invert();
  const o = new V3().setFromMatrixPosition(world); const n = new V3(0, 0, 1).transformDirection(world);
  const k = new V3().setFromMatrixColumn(world, 0).length() || 1;
  const sheets = new Map(dw.sheets.map((s) => [s.id, s])); const hid = new Set(inst.dsheets || []);
  const part = inst.dgroup ? new Set(members(dw, inst.dgroup).map((e) => e.id)) : null; // an instance showing part of the drawing
  const visible = dw.ents.filter((e) => { const s = sheets.get(e.sheet); return s && !s.hidden && !hid.has(s.id) && (!part || part.has(e.id)); });
  const editable = visible.filter((e) => !sheets.get(e.sheet).locked);
  return { def: r.def, dw, inst, world, inv, o, n, k, syms: app.model.symbols || {}, S: dw.scale || 48, visible, editable, key: de.path.join('/') };
}

// extents of what's actually shown of a placed drawing (hidden sheets left out)
const vbCache = new Map();
export function visBox(app, path) {
  const r = app.model.resolve(path); if (!r) return null; const dw = app.model.drawingOf(r.def); if (!dw) return null; const inst = r.insts[r.insts.length - 1];
  const key = r.def.version + '|' + (inst.dsheets || []).join(',') + '|' + dw.sheets.map((s) => (s.hidden ? 1 : 0)).join('') + '|' + (inst.dgroup || '');
  const part = inst.dgroup ? new Set(members(dw, inst.dgroup).map((e) => e.id)) : null;
  const c = vbCache.get(path.join('/')); if (c && c.key === key) return c.b;
  const sh = new Map(dw.sheets.map((s) => [s.id, s])); const hid = new Set(inst.dsheets || []); const syms = app.model.symbols || {};
  let b = null;
  for (const e of dw.ents) { const s = sh.get(e.sheet); if (!s || s.hidden || hid.has(s.id) || (part && !part.has(e.id)) || e.t === 'text' || e.t === 'dim' || e.t === 'leader') continue; const q = G.entBox(e, syms, dw.scale || 48); if (!isFinite(q.x0)) continue; b = b ? { x0: Math.min(b.x0, q.x0), y0: Math.min(b.y0, q.y0), x1: Math.max(b.x1, q.x1), y1: Math.max(b.y1, q.y1) } : { ...q }; }
  vbCache.set(path.join('/'), { key, b }); return b;
}

class Base {
  constructor(app) { this.app = app; this.view = app.view; }
  get model() { return this.app.model; }
  activate() { this.reset(); }
  deactivate() { this.cancel(); this.view.setPreview(); this.app.ui.marker(null); this.app.ui.tip(null); }
  reset() {} cancel() { this.reset(); }
  get busy() { return false; }
  status() { return ''; } vcbLabel() { return 'Length'; }
  move() {} click() {} down() {} up() {} dbl() {}
  key() { return false; } vcb() { return false; }
}

export class DwEditTool extends Base {
  constructor(app) { super(app); this.sub = 'select'; }
  setSub(s) { this.cancel(); this.sub = s; this.app.ui.status(); if (this.app.mouse) this.move(this.app.mouse); }
  reset() { this.press = null; this.drag = null; this.pts = []; this.erasing = null; this.view.setPreview(); this.app.ui.selBox(null); this.app.ui.tip(null); this.app.ui.marker(null); }
  get busy() { return !!(this.drag || this.pts.length || this.erasing); }
  get f() { return this._f && this._fv === this.model.version ? this._f : (this._fv = this.model.version, this._f = dwFrame(this.app)); }
  get sel() { return this.app.dwSel; }
  selEnts() { const f = this.f; return f ? f.editable.filter((e) => this.sel.has(e.id)) : []; }

  // ----- geometry helpers -----
  W(q, z = 0) { return new V3(q.x, q.y, z).applyMatrix4(this.f.world); }
  scr(q) { return this.view.toScreen(this.W(q)); }
  planeAt(x, y) {
    const f = this.f; const ray = this.view.ray(x, y).ray; const out = new V3();
    if (!ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(f.n, f.o), out)) return null;
    const l = out.clone().applyMatrix4(f.inv); return { x: l.x, y: l.y, w: out };
  }
  tolAt(q) { return (this.view.pixelWorld(q.w || this.W(q)) * PICK_PX) / this.f.k; }
  snapList() {
    const f = this.f; const key = f.def.version + '|' + f.visible.length;
    if (this._snapKey !== key) {
      this._snapKey = key; this._snaps = [];
      for (const e of f.visible) { if (e.t === 'plant') this._snaps.push({ p: e.p, kind: 'cen', id: e.id }); else if (e.t !== 'hatch' && e.t !== 'image') for (const s of G.snapPts(e, f.syms)) this._snaps.push({ ...s, id: e.id }); }
    }
    return this._snaps;
  }
  // snapped point in drawing coordinates; skip: set of entity ids not to snap to
  snap(e, skip = null) {
    const raw = this.planeAt(e.x, e.y); if (!raw) return null;
    let best = null, bd = SNAP_PX;
    for (const s of this.snapList()) {
      if (skip && skip.has(s.id)) continue;
      const sp = this.scr(s.p); if (sp.behind) continue;
      const d = Math.hypot(sp.x - e.x, sp.y - e.y); if (d < bd) { bd = d; best = s; }
    }
    if (best) { this.app.ui.marker({ type: best.kind === 'mid' ? 'midpoint' : 'endpoint', p: this.W(best.p), color: best.kind === 'mid' ? '#06b6d4' : '#16a34a', label: { end: 'Endpoint', mid: 'Midpoint', cen: 'Center', quad: 'Quadrant', ins: 'Insertion' }[best.kind] }); return { x: best.p.x, y: best.p.y, snapped: true }; }
    this.app.ui.marker(null); return { x: raw.x, y: raw.y, w: raw.w };
  }
  nodeOf() { const key = this.f.key; return this.view.nodes.find((n) => n.path.join('/') === key); }
  // entity under the cursor (plants by their 3D body, everything else on the drawing plane)
  pick(x, y) {
    const f = this.f; if (!f) return null; const ids = new Map(f.editable.map((e) => [e.id, e]));
    const node = this.nodeOf();
    const pp = this.view.pickPlant(x, y, (n) => n === node);
    if (pp && ids.has(pp.id)) return ids.get(pp.id);
    const depth = f.key.split('/').length;
    const fh = this.view.pickFace(x, y, (n) => n.path.length > depth && n.path.slice(0, depth).join('/') === f.key);
    if (fh) { const id = String(fh.node.path[depth]).slice(1); if (ids.has(id)) return ids.get(id); }
    const q = this.planeAt(x, y); if (!q) return null; const tol = this.tolAt(q);
    let best = null, bd = tol, hatch = null;
    for (let i = f.editable.length - 1; i >= 0; i--) {
      const e = f.editable[i]; if (!G.boxHit(G.entBox(e, f.syms, f.S), q, tol)) continue;
      const d = G.hitDist(e, q, f.syms, f.S);
      if (e.t === 'hatch') { if (d <= tol && !hatch) hatch = e; continue; }
      if (d < bd) { bd = d; best = e; }
    }
    return best || hatch;
  }
  gripAt(x, y) {
    const ents = this.selEnts(); if (!ents.length || ents.length > 12) return null;
    for (const e of ents) for (const g of G.grips(e)) { const s = this.scr(g.p); if (!s.behind && Math.hypot(s.x - x, s.y - y) < GRIP_PX) return { e, g }; }
    return null;
  }

  // ----- drawing helpers -----
  strokeSegs(ents, color, width = 2.4, z = 0.2) {
    const f = this.f; const segs = [];
    const L = G.drawList({ sheets: f.dw.sheets.map((s) => ({ ...s, hidden: false })), ents }, f.syms, f.S);
    for (const s of L.strokes) for (let i = 0; i < s.pts.length - 1; i++) segs.push({ a: this.W(s.pts[i], z), b: this.W(s.pts[i + 1], z), color, width });
    for (const p of L.plants) { // a cage around the 3D plant
      const n = 28, r = p.d / 2, h = p.h * 1.02; const ring = (zz) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; segs.push({ a: this.W({ x: p.p.x + Math.cos(a) * r, y: p.p.y + Math.sin(a) * r }, zz), b: this.W({ x: p.p.x + Math.cos(b) * r, y: p.p.y + Math.sin(b) * r }, zz), color, width: width * 0.6 }); } };
      ring(z); ring(h); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; const q = { x: p.p.x + Math.cos(a) * r, y: p.p.y + Math.sin(a) * r }; segs.push({ a: this.W(q, z), b: this.W(q, h), color, width: width * 0.5 }); }
    }
    return segs;
  }
  // overlay drawn by View.updateSelection: selection, hover, grips, frame
  highlight(view) {
    const f = this.f; if (!f) return;
    const toPos = (segs) => segs.flatMap((s) => [...s.a.toArray(), ...s.b.toArray()]);
    const sel = this.selEnts();
    if (sel.length) view.addLines(toPos(this.strokeSegs(sel, HI)), null, 2.2, 1, HI, view.selG);
    const hov = this.hover && !this.sel.has(this.hover) ? f.editable.find((e) => e.id === this.hover) : null;
    if (hov) view.addLines(toPos(this.strokeSegs([hov], HOV)), null, 2, 1, HOV, view.selG);
    // grips
    if (sel.length && sel.length <= 12 && this.sub === 'select') {
      const pos = [];
      for (const e of sel) for (const g of G.grips(e)) { const c = this.W(g.p, 0.3); const s = view.pixelWorld(c) * 4; const u = new V3(1, 0, 0).transformDirection(f.world).multiplyScalar(s), v = new V3(0, 1, 0).transformDirection(f.world).multiplyScalar(s); const k = [c.clone().add(u).add(v), c.clone().sub(u).add(v), c.clone().sub(u).sub(v), c.clone().add(u).sub(v)]; for (let i = 0; i < 4; i++) pos.push(...k[i].toArray(), ...k[(i + 1) % 4].toArray()); }
      view.addLines(pos, null, 1.6, 1, HI, view.selG, false);
    }
    // the drawing's frame, so it's clear what's being edited
    const b = visBox(this.app, this.app.dwEdit.path);
    if (b) { const g = 12; const c = [[b.x0 - g, b.y0 - g], [b.x1 + g, b.y0 - g], [b.x1 + g, b.y1 + g], [b.x0 - g, b.y1 + g]].map(([x, y]) => this.W({ x, y }, 0.1)); const pos = []; for (let i = 0; i < 4; i++) pos.push(...c[i].toArray(), ...c[(i + 1) % 4].toArray()); view.addLines(pos, null, 1, 0.6, '#555', view.selG); }
  }
  setHover(id) { if (id !== this.hover) { this.hover = id; this.view.invalidate(true); } }
  ghost(ents, m, extra = []) {
    const moved = ents.map((e) => G.xform(e, m));
    this.view.setPreview([...this.strokeSegs(moved, GHOST, 2), ...extra]);
  }
  line(a, b, color = '#555') { return { a: this.W(a, 0.3), b: this.W(b, 0.3), color, width: 1.2, dash: true }; }
  apply(label, fn) {
    const f = this.f; this.app.begin(label);
    fn(f.dw); this.app.changed(f.def);
  }
  replace(map) { this.apply(this._label || 'Edit', (dw) => { dw.ents = dw.ents.map((e) => (map.has(e.id) ? map.get(e.id) : e)); }); }
  transformSel(label, m) { const ents = this.selEnts(); if (!ents.length) return; this._label = label; this.replace(new Map(ents.map((e) => [e.id, G.xform(e, m)]))); }
  eraseIds(ids) { if (!ids.size) return; this.apply('Erase', (dw) => { dw.ents = dw.ents.filter((e) => !ids.has(e.id)); }); for (const id of ids) this.sel.delete(id); this.app.ui.refresh(); }
  eraseSel() { this.eraseIds(new Set(this.selEnts().map((e) => e.id))); }
  selectAll() { this.app.dwSel = new Set(this.f.editable.map((e) => e.id)); this.selChanged(); }
  selChanged() { this.view.invalidate(true); this.app.ui.refresh(); }

  status() {
    const n = this.sel.size;
    switch (this.sub) {
      case 'move': return !this.pts.length ? (n ? 'Move: click the base point.' : 'Move: click a plant or line to move it.') : 'Click the new location, or type a distance and press Enter. Hold Shift to keep it straight.';
      case 'rotate': return !this.pts.length ? (n ? 'Rotate: click the center of rotation.' : 'Rotate: click an item to rotate.') : this.pts.length === 1 ? 'Click a reference point, or type an angle in degrees.' : 'Click to set the angle (snaps every 15°), or type it.';
      case 'scale': return !this.pts.length ? (n ? 'Scale: click the base point.' : 'Scale: click an item to scale.') : this.pts.length === 1 ? 'Click a reference point, or type a factor (0.5, 2…).' : 'Click to set the new size, or type a factor.';
      case 'eraser': return 'Click items to erase them, or drag across several. Esc to stop.';
    }
    return `Editing the drawing. Click to select, drag to move, drag a grip to reshape or resize. Shift adds to the selection. ${n && this.selEnts().every((e) => e.t === 'plant') ? 'Type a spread to resize the plants. ' : ''}Esc or click away to finish.`;
  }
  vcbLabel() { return this.sub === 'rotate' ? 'Angle' : this.sub === 'scale' ? 'Scale' : this.sub === 'select' && this.sel.size && this.selEnts().every((e) => e.t === 'plant') ? 'Spread' : 'Distance'; }

  // ----- pointer -----
  down(e) {
    if (!this.f) return;
    if (this.sub !== 'select' && this.sub !== 'eraser') return;
    if (this.sub === 'eraser') { this.erasing = new Set(); const h = this.pick(e.x, e.y); if (h) this.erasing.add(h.id); this.showErase(); return; }
    const grip = this.gripAt(e.x, e.y);
    const hit = grip ? grip.e : this.pick(e.x, e.y);
    this.press = { x: e.x, y: e.y, hit, grip, add: e.shiftKey || e.altKey || e.ctrlKey || e.metaKey, at: this.planeAt(e.x, e.y) };
  }
  move(e) {
    if (!this.f) return;
    if (this.erasing) { const h = this.pick(e.x, e.y); if (h && !this.erasing.has(h.id)) { this.erasing.add(h.id); this.showErase(); } return; }
    if (this.press && !this.drag && Math.hypot(e.x - this.press.x, e.y - this.press.y) > 4) {
      const P = this.press;
      if (P.grip) this.drag = { kind: 'grip', e: P.grip.e, g: P.grip.g };
      else if (P.hit) {
        if (!this.sel.has(P.hit.id)) { if (!P.add) this.app.dwSel = new Set(); this.sel.add(P.hit.id); this.selChanged(); }
        // grab a plant by its center, a line by the nearest snap point
        let base = P.at ? { x: P.at.x, y: P.at.y } : null;
        if (P.hit.t === 'plant') base = { ...P.hit.p };
        else if (base) { let bd = Infinity; for (const s of G.snapPts(P.hit, this.f.syms)) { const sp = this.scr(s.p); const d = Math.hypot(sp.x - P.x, sp.y - P.y); if (d < 14 && d < bd) { bd = d; base = { ...s.p }; } } }
        this.drag = { kind: 'move', base };
      } else this.drag = { kind: 'box' };
    }
    const D = this.drag;
    if (!D) {
      if (this.sub === 'select') { const g = this.gripAt(e.x, e.y); this.app.ui.viewportEl.style.cursor = g ? 'move' : ''; const h = g ? null : this.pick(e.x, e.y); this.setHover(h ? h.id : null); }
      else this.opMove(e);
      return;
    }
    if (D.kind === 'box') { this.app.ui.selBox(this.press, e); return; }
    const ids = new Set(this.sel); if (D.kind === 'grip') ids.clear(), ids.add(D.e.id);
    const q = this.snap(e, ids); if (!q) return;
    if (D.kind === 'grip') {
      const ne = G.setGrip(D.e, D.g, q); D.result = ne;
      this.view.setPreview(this.strokeSegs([ne], GHOST, 2));
      if (D.e.t === 'plant' && D.g.k === 'r') { this.app.ui.vcbShow(formatLength(ne.d)); this.app.ui.tip(`Spread ${formatLength(ne.d)}`, e); }
      return;
    }
    if (!D.base) return;
    let d = { x: q.x - D.base.x, y: q.y - D.base.y }; if (e.shiftKey) d = Math.abs(d.x) > Math.abs(d.y) ? { x: d.x, y: 0 } : { x: 0, y: d.y };
    D.m = G.mT(d.x, d.y); this.ghost(this.selEnts(), D.m, [this.line(D.base, G.add(D.base, d))]);
    this.app.ui.vcbShow(formatLength(Math.hypot(d.x, d.y)));
  }
  up(e) {
    if (!this.f) { this.reset(); return; }
    if (this.erasing) { const ids = this.erasing; this.erasing = null; this.view.setPreview(); this.eraseIds(ids); return; }
    const P = this.press, D = this.drag; this.press = null; this.drag = null;
    if (!P) return;
    if (D) {
      this.view.setPreview(); this.app.ui.selBox(null); this.app.ui.marker(null); this.app.ui.tip(null);
      if (D.kind === 'box') {
        const items = this.boxSelect(P, e, e.x < P.x);
        if (!P.add) this.app.dwSel = new Set(); for (const id of items) { if (e.shiftKey && this.sel.has(id)) this.sel.delete(id); else this.sel.add(id); } this.selChanged();
      } else if (D.kind === 'grip' && D.result) { this._label = D.e.t === 'plant' && D.g.k === 'r' ? 'Resize plant' : 'Edit'; this.replace(new Map([[D.e.id, D.result]])); }
      else if (D.kind === 'move' && D.m) this.transformSel('Move', D.m);
      this.app.ui.status(); return;
    }
    // a click
    if (this.sub !== 'select') return;
    const h = P.hit;
    if (!h) { if (P.add) return; if (this.sel.size) { this.app.dwSel = new Set(); this.selChanged(); } else this.app.exitDrawing(); return; }
    if (e.shiftKey && this.sel.has(h.id)) this.sel.delete(h.id); else { if (!P.add) this.app.dwSel = new Set(); this.sel.add(h.id); }
    this.selChanged(); this.app.ui.status();
  }
  dbl(e) { if (this.sub === 'select' && !this.pick(e.x, e.y) && !this.sel.size) this.app.exitDrawing(); }
  boxSelect(a, b, crossing) {
    const f = this.f; const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
    const inR = (q) => { const s = this.scr(q); return !s.behind && s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1; };
    const out = [];
    for (const e of f.editable) {
      const bb = G.entBox(e, f.syms, f.S); const c = [{ x: bb.x0, y: bb.y0 }, { x: bb.x1, y: bb.y0 }, { x: bb.x1, y: bb.y1 }, { x: bb.x0, y: bb.y1 }];
      const pts = e.t === 'line' ? [e.a, e.b] : e.t === 'pline' ? e.pts : e.t === 'plant' ? [e.p] : c;
      if (crossing ? pts.some(inR) || c.some(inR) : pts.every(inR) && (e.t === 'plant' || c.every(inR))) out.push(e.id);
    }
    return out;
  }
  showErase() { const f = this.f; this.view.setPreview(this.strokeSegs(f.editable.filter((e) => this.erasing.has(e.id)), '#dc2626', 2.4)); }

  // ----- move / rotate / scale as click sequences -----
  ensureSel(e) {
    if (this.sel.size) return true;
    const h = this.pick(e.x, e.y); if (!h) return false;
    this.app.dwSel = new Set([h.id]); this.selChanged(); return true;
  }
  opMatrix(q, shift) {
    const [a, b] = this.pts;
    if (this.sub === 'move') { let d = { x: q.x - a.x, y: q.y - a.y }; if (shift) d = Math.abs(d.x) > Math.abs(d.y) ? { x: d.x, y: 0 } : { x: 0, y: d.y }; return { m: G.mT(d.x, d.y), to: G.add(a, d), val: Math.hypot(d.x, d.y) }; }
    if (this.sub === 'rotate') {
      if (!b) return null;
      let ang = G.angOf(G.sub(q, a)) - G.angOf(G.sub(b, a)); const deg = (ang * 180) / Math.PI; const sn = Math.round(deg / 15) * 15; if (Math.abs(deg - sn) < 3) ang = (sn * Math.PI) / 180;
      return { m: G.mR(ang, a.x, a.y), val: ang };
    }
    if (this.sub === 'scale') { if (!b) return null; const r = G.dist(b, a); if (r < 1e-6) return null; const k = Math.max(0.01, G.dist(q, a) / r); return { m: G.mS(k, a.x, a.y), val: k }; }
    return null;
  }
  opMove(e) {
    const hov = this.sel.size ? null : this.pick(e.x, e.y); this.setHover(hov ? hov.id : null);
    if (this.sub === 'eraser' || !this.pts.length) { if (this.sub !== 'eraser' && this.sel.size) this.snap(e, this.sel); return; }
    const q = this.snap(e, this.sub === 'move' ? this.sel : null); if (!q) return;
    const r = this.opMatrix(q, e.shiftKey); const a = this.pts[0];
    if (!r) { this.view.setPreview([this.line(a, q)]); return; }
    this.cur = r; this.ghost(this.selEnts(), r.m, [this.line(a, this.sub === 'move' ? r.to : q)].concat(this.pts[1] ? [this.line(a, this.pts[1], '#999')] : []));
    if (this.sub === 'rotate') { const deg = (r.val * 180) / Math.PI; this.app.ui.vcbShow(deg.toFixed(1) + '°'); this.app.ui.tip(`${deg.toFixed(1)}°`, e); }
    else if (this.sub === 'scale') { this.app.ui.vcbShow(r.val.toFixed(2)); this.app.ui.tip(`× ${r.val.toFixed(2)}`, e); }
    else this.app.ui.vcbShow(formatLength(r.val));
  }
  click(e) {
    if (!this.f || this.sub === 'select' || this.sub === 'eraser') return;
    if (!this.pts.length && !this.sel.size) { this.ensureSel(e); this.app.ui.status(); return; }
    const q = this.snap(e, this.sub === 'move' && this.pts.length ? this.sel : null); if (!q) return;
    const need = this.sub === 'move' ? 2 : 3;
    if (this.pts.length < need - 1) { this.pts.push({ x: q.x, y: q.y }); this.app.ui.status(); return; }
    const r = this.opMatrix(q, e.shiftKey); if (!r) return;
    this.finishOp(r.m);
  }
  finishOp(m) {
    const label = { move: 'Move', rotate: 'Rotate', scale: 'Scale' }[this.sub];
    this.transformSel(label, m); this.pts = []; this.view.setPreview(); this.app.ui.tip(null); this.app.ui.marker(null); this.app.ui.status();
  }
  vcb(t) {
    if (!this.f) return false;
    if (this.sub === 'select') {
      const ents = this.selEnts(); if (!ents.length || !ents.every((e) => e.t === 'plant')) return false;
      const L = parseLength(t); if (!L || L <= 0) return false;
      this._label = 'Resize plants'; this.replace(new Map(ents.map((e) => [e.id, { ...G.cloneEnt(e), d: L }]))); return true;
    }
    if (!this.pts.length) return false;
    const a = this.pts[0];
    if (this.sub === 'move') {
      const L = parseLength(t); if (L == null || !this.cur) return false; const to = this.cur.to; const d = G.sub(to, a); const l = G.len(d); if (l < 1e-9) return false;
      const u = G.mul(d, L / l); this.finishOp(G.mT(u.x, u.y)); return true;
    }
    if (this.sub === 'rotate') { const deg = parseFloat(t); if (!isFinite(deg)) return false; this.finishOp(G.mR((deg * Math.PI) / 180, a.x, a.y)); return true; }
    if (this.sub === 'scale') { const k = parseFloat(t); if (!isFinite(k) || k <= 0) return false; this.finishOp(G.mS(k, a.x, a.y)); return true; }
    return false;
  }
  key(e) {
    if (e.key === 'Escape') {
      if (this.busy) { this.reset(); return true; }
      if (this.sub !== 'select') { this.app.setTool('select'); return true; }
      if (this.sel.size) { this.app.dwSel = new Set(); this.selChanged(); return true; }
      this.app.exitDrawing(); return true;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault?.(); this.eraseSel(); return true; }
    return false;
  }
}

// ---------- Plant tool (Models): drops a plant into the drawing under the cursor, or into the model ----------
export class PlantTool extends Base {
  reset() { this.view.setPreview(); this.app.ui.tip(null); }
  cur() { return getPlant(this.model, this.model.settings.plant || 'acer-circinatum'); }
  status() { const pl = this.cur(); return `Click to place ${pl.name}${this.d ? ` at ${formatLength(this.d)}` : ''}. On a placed drawing it joins that drawing (and its plan); elsewhere it’s placed in the model. Type a spread and press Enter to change the size.`; }
  vcbLabel() { return 'Spread'; }
  vcb(t) { const L = parseLength(t); if (!L || L <= 0) return false; this.d = L; this.app.ui.toast(`New plants will be ${formatLength(L)} across`); return true; }
  target(e) {
    const app = this.app; const inf = app.infer(e); const p = inf.p.clone();
    const into = (node, M) => { const r = app.model.resolve(node ? node.path : app.dwEdit.path); return r ? { path: node ? node.path : app.dwEdit.path, def: r.def, dw: app.model.drawingOf(r.def), world: M || r.world, grp: r.insts[r.insts.length - 1]?.dgroup || null } : null; };
    if (app.dwEdit) { const t = into(null); if (t) return { inf, p, dw: t }; }
    if (this.model.settings.plantInto !== 'model') {
      let best = null;
      for (const n of this.view.nodes) {
        if (!n.drawing || n.faded || !app.inCtx(n.path)) continue;
        const l = p.clone().applyMatrix4(n.world.clone().invert()); if (Math.abs(l.z) > 3) continue;
        const b = visBox(app, n.path); if (!b || l.x < b.x0 - 12 || l.x > b.x1 + 12 || l.y < b.y0 - 12 || l.y > b.y1 + 12) continue;
        const area = (b.x1 - b.x0) * (b.y1 - b.y0); if (!best || area < best.area) best = { n, area };
      }
      if (best) { const t = into(best.n, best.n.world); if (t && t.dw) return { inf, p, dw: t }; }
    }
    return { inf, p, dw: null };
  }
  move(e) {
    const t = this.target(e); const pl = this.cur(); const d = this.d || pl.d; const h = pl.h * (d / pl.d);
    this.app.ui.marker(t.inf.type === 'ground' || t.inf.type === 'face' ? null : t.inf);
    let M, c;
    if (t.dw) { M = t.dw.world; c = t.p.clone().applyMatrix4(M.clone().invert()); c.z = 0; } else { M = new THREE.Matrix4(); c = t.p; }
    const col = t.dw ? '#15803d' : '#1d6fe0'; const segs = []; const n = 32;
    const P = (x, y, z) => new V3(c.x + x, c.y + y, c.z + z).applyMatrix4(M);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; segs.push({ a: P(Math.cos(a) * d / 2, Math.sin(a) * d / 2, 0.3), b: P(Math.cos(b) * d / 2, Math.sin(b) * d / 2, 0.3), color: col, width: 2 }); }
    segs.push({ a: P(0, 0, 0), b: P(0, 0, h), color: col, width: 1.4, dash: true });
    this.view.setPreview(segs);
    this.app.ui.tip(t.dw ? `${pl.name} → ${t.dw.dw.name}` : `${pl.name} → model`, e);
  }
  click(e) {
    const app = this.app; const t = this.target(e); const pl = this.cur();
    adoptPlant(app.model, pl.id);
    if (t.dw) {
      const l = t.p.clone().applyMatrix4(t.dw.world.clone().invert()); const dw = t.dw.dw; const sh = activeSheetOf(dw);
      app.begin('Plant');
      dw.ents.push({ id: G.eid(), t: 'plant', plant: pl.id, p: { x: l.x, y: l.y }, rot: Math.random() * Math.PI * 2, d: this.d || null, sheet: sh.id, pen: null, ...(t.dw.grp ? { grp: t.dw.grp } : {}) });
      app.changed(t.dw.def);
    } else {
      app.begin('Plant');
      const def = app.model.plantDef(pl.id, pl.name); const k = (this.d || pl.d) / pl.d;
      const lp = app.toLocal(t.p);
      const m = new THREE.Matrix4().makeTranslation(lp.x, lp.y, lp.z).multiply(new THREE.Matrix4().makeRotationZ(Math.random() * Math.PI * 2)).multiply(new THREE.Matrix4().makeScale(k, k, k));
      const inst = app.model.newInst(def.id, m); app.ctxDef().insts.push(inst);
      app.changed(app.ctxDef());
    }
    if (app.mouse) this.move(app.mouse);
  }
  key(e) { if (e.key === 'Escape') { this.app.setTool('select'); return true; } return false; }
}

// ---------- placing a library object in Models: into the drawing under the cursor (as its plan symbol), or as a 3D component ----------
export class LibPlaceTool extends PlantTool {
  start(item) { this.item = item; this.rot = 0; this.app.ui.status(); }
  status() { const it = this.item; if (!it) return ''; return `Click to place ${it.name}. ${it.model ? 'On a placed drawing it joins the drawing as a plan symbol (still 3D here); elsewhere it’s a 3D component.' : 'It’s a 2D symbol, so click on a placed drawing.'} Type an angle and press Enter to rotate. Esc to stop.`; }
  vcbLabel() { return 'Angle'; }
  vcb(t) { const a = parseFloat(t); if (!isFinite(a)) return false; this.rot = (a * Math.PI) / 180; if (this.app.mouse) this.move(this.app.mouse); return true; }
  move(e) {
    const it = this.item; if (!it) return; const t = this.target(e);
    this.app.ui.marker(t.inf.type === 'ground' || t.inf.type === 'face' ? null : t.inf);
    let M, c; if (t.dw) { M = t.dw.world; c = t.p.clone().applyMatrix4(M.clone().invert()); c.z = 0; } else { M = new THREE.Matrix4(); c = t.p; }
    const ok = !!(t.dw || it.model); const col = !ok ? '#dc2626' : t.dw ? '#15803d' : '#1d6fe0';
    const m2 = G.mMul(G.mT(c.x, c.y), G.mR(this.rot));
    const L = G.drawList({ sheets: [{ id: 's' }], ents: (it.plan || []).map((e) => ({ ...G.xform(e, m2), sheet: 's' })) }, {}, 48);
    const segs = [];
    for (const s of L.strokes) for (let i = 0; i < s.pts.length - 1; i++) segs.push({ a: new V3(s.pts[i].x, s.pts[i].y, c.z + 0.3).applyMatrix4(M), b: new V3(s.pts[i + 1].x, s.pts[i + 1].y, c.z + 0.3).applyMatrix4(M), color: col, width: 1.6 });
    if (it.size) segs.push({ a: new V3(c.x, c.y, c.z).applyMatrix4(M), b: new V3(c.x, c.y, c.z + it.size.h).applyMatrix4(M), color: col, width: 1.2, dash: true });
    this.view.setPreview(segs);
    this.app.ui.tip(!ok ? 'Place 2D symbols on a drawing' : t.dw ? `${it.name} → ${t.dw.dw.name}` : `${it.name} → model`, e);
  }
  click(e) {
    const app = this.app; const it = this.item; if (!it) return; const t = this.target(e);
    if (t.dw) {
      const l = t.p.clone().applyMatrix4(t.dw.world.clone().invert()); const dw = t.dw.dw; const sh = activeSheetOf(dw);
      app.begin('Insert ' + it.name);
      const sym = this.app.comps.ensureSymbol(app.model, it);
      dw.ents.push({ id: G.eid(), t: 'insert', sym, m: G.mMul(G.mT(l.x, l.y), G.mR(this.rot)), sheet: sh.id, pen: null, ...(t.dw.grp ? { grp: t.dw.grp } : {}) });
      app.changed(t.dw.def);
    } else {
      if (!it.model) { app.ui.toast('That’s a 2D symbol. Place it on a drawing (or in Drawings).'); return; }
      app.begin('Place ' + it.name);
      const def = this.app.comps.ensureCompDef(app.model, this.app.comps.itemSrc(it));
      const lp = app.toLocal(t.p);
      const m = new THREE.Matrix4().makeTranslation(lp.x, lp.y, lp.z).multiply(new THREE.Matrix4().makeRotationZ(this.rot));
      app.ctxDef().insts.push(app.model.newInst(def.id, m)); app.changed(app.ctxDef());
    }
    if (app.mouse) this.move(app.mouse);
  }
}
