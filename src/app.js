// Application controller: context, selection, events, commands.
import { sideName } from './compass.js';
import * as THREE from 'three';
import { Model } from './model.js';
import { View } from './view.js';
import { polarAngles } from './drawings/dsettings.js';
const trackAnglesFor = (ds) => polarAngles(ds).map((a) => a.deg);
import { infer } from './infer.js';
import { makeTools } from './tools.js';
import { ekey, MeshData } from './mesh.js';
import { units } from './units.js';
import { drawList, drawingBox } from './drawings/geom.js';
import { arrange } from './drawings/arrange.js';
import { interiorPoint2D } from './mesh.js';
import { dwFrame } from './dwedit.js';
import * as comps from './components.js';
import { addItem } from './library.js';
import { saveDialog } from './compPanel.js';
import { getPlant } from './drawings/plants.js';
import { toggleDevMode } from './studio/desk.js';

const V3 = THREE.Vector3;

export class App {
  constructor(ui) {
    this.ui = ui; ui.app = this;
    this.model = new Model();
    this.sel = { faces: new Set(), edges: new Set(), insts: new Set() };
    this.ctxPath = [];
    this.dwEdit = null; this.dwSel = new Set(); this.comps = comps;
    this._lock = null; this._shiftLock = null;
    this.hoverFace = null; this.hoverInst = null; this.hoverEdges = new Set();
    this.paintMat = 'pine';
    this.nav = 'mouse'; this.mode = 'model';
    this.view = new View(this, ui.viewportEl);
    this.tools = makeTools(this);
    this.toolName = 'select'; this.tool = this.tools.select;
    this.bindEvents();
  }

  // axis locks (arrow keys / Shift): the cursor takes the locked axis's color
  get lock() { return this._lock; }
  set lock(v) { if (v === this._lock) return; this._lock = v; this.ui?.lockChanged?.(); }
  get shiftLock() { return this._shiftLock; }
  set shiftLock(v) { if (v === this._shiftLock) return; this._shiftLock = v; this.ui?.lockChanged?.(); }

  // ---------- context ----------
  ctxDef() { return this.model.resolve(this.ctxPath)?.def || this.model.root; }
  ctxWorld() { return this.model.resolve(this.ctxPath)?.world || new THREE.Matrix4(); }
  ctxInv() { return this.ctxWorld().invert(); }
  ctxNode() { const k = this.ctxPath.join('/'); return this.view.nodes.find((n) => n.path.join('/') === k); }
  toLocal(p) { return p.clone().applyMatrix4(this.ctxInv()); }
  eyeLocal() { return this.toLocal(this.view.eye()); }
  inCtx(path) { return path.length >= this.ctxPath.length && path.slice(0, this.ctxPath.length).join('/') === this.ctxPath.join('/'); }

  enterContext(instId) {
    this.ctxPath = [...this.ctxPath, instId]; this.clearSel(false);
    this.view.rebuild(); this.ui.refresh(); this.ui.toast('Editing group. Click outside it or press Esc to close.');
  }
  exitContext() {
    if (!this.ctxPath.length) return;
    const id = this.ctxPath.pop(); this.clearSel(false); this.sel.insts.add(id);
    this.view.rebuild(); this.ui.refresh();
  }

  // ---------- model changes ----------
  begin(label) { this.model.checkpoint(label); }
  changed(def, quick = false) {
    if (def) this.model.touch(def); else this.model.version++;
    this.view.rebuild();
    if (!quick) { this.pruneSel(); this.ui.refresh(); this.ui.autosave(); }
  }
  reloadFromModel() {
    if (!this.model.resolve(this.ctxPath)) this.ctxPath = [];
    if (this.dwEdit && !dwFrame(this)) { this.dwEdit = null; this.dwSel = new Set(); if (this.toolName === 'dwedit') { this.toolName = 'select'; this.tool = this.tools.select; } }
    if (this.dwEdit) { const ids = new Set(dwFrame(this).editable.map((e) => e.id)); for (const id of [...this.dwSel]) if (!ids.has(id)) this.dwSel.delete(id); }
    this.ui._mpLoad = (this.ui._mpLoad || 0) + 1;
    this.model.touchAll(); this.pruneSel(); this.view.applyStyle(); this.ui.refresh();
  }
  // ---------- multiple models in one project ----------
  captureThumb() {
    try {
      const v = this.view; const was = v.offscreen; const pose = was ? v._saved.pose : v.getPose(); const style = was ? v._saved.style : v.style;
      if (!was) v.beginOffscreen();
      const c = v.renderOffscreen({ cam: pose, style, opts: { ...v.opts, textures: true }, shadows: false, W: 216, H: 136, px: 0.5 });
      if (!was) v.endOffscreen();
      const e = this.model.modelEntry(); if (e) e.thumb = c.toDataURL('image/jpeg', 0.72);
    } catch (err) { console.warn(err); }
  }
  switchModel(id) {
    if (this.tool.busy) this.tool.cancel();
    this.exitDrawing(); this.captureThumb(); this.begin('Switch model');
    const e = this.model.modelEntry(); if (e) e.pose = this.view.getPose();
    if (!this.model.switchModel(id)) { this.model.dropCheckpoint(); return; }
    this.ctxPath = []; this.clearSel(false); this.reloadFromModel();
    const to = this.model.modelEntry(); if (to && to.pose) this.view.setPose(to.pose, false); else this.view.zoomExtents();
    this.ui.autosave(); this.ui.toast(`Now editing “${to.name}”`);
  }
  newModelInProject(name) {
    this.captureThumb(); this.begin('New model');
    const id = this.model.addModel(name); const e = this.model.modelEntry(); if (e) e.pose = this.view.getPose();
    this.model.switchModel(id); this.ctxPath = []; this.clearSel(false); this.reloadFromModel(); this.view.setView('iso'); this.ui.autosave();
  }
  duplicateModel(id) {
    this.captureThumb(); this.begin('Duplicate model'); const m = this.model; const src = m.modelEntry(id);
    const geo = id === m.activeModel ? m.serializeGeo() : JSON.parse(JSON.stringify(src.geo));
    const nid = m.addModel(src.name + ' copy', geo); const e = m.modelEntry(nid); e.thumb = src.thumb; e.pose = src.pose || this.view.getPose();
    m.models.splice(m.models.indexOf(e), 1); m.models.splice(m.models.indexOf(src) + 1, 0, e);
    this.changed(null);
  }
  deleteModel(id) {
    const m = this.model; if (m.models.length < 2) return; this.begin('Delete model');
    if (id === m.activeModel) { const other = m.models.find((x) => x.id !== id); m.switchModel(other.id); this.ctxPath = []; this.clearSel(false); }
    m.models = m.models.filter((x) => x.id !== id); this.reloadFromModel(); this.ui.autosave();
  }
  // run fn with another model temporarily active (sheet views of inactive models)
  withModel(id, fn) {
    const m = this.model; if (!id || id === m.activeModel || !m.modelEntry(id)) return fn();
    const prev = m.activeModel, ver = m.version, ctx = this.ctxPath; this.ctxPath = [];
    m.switchModel(id); this.view.rebuild();
    try { return fn(); } finally { m.switchModel(prev); this.ctxPath = ctx; this.view.rebuild(); m.version = ver; }
  }
  undo() { if (this.tool.busy) this.tool.cancel(); const l = this.model.undo(); if (l != null) { this.reloadFromModel(); this.ui.toast(`Undid ${l}`); this.ui.autosave(); } }
  redo() { const l = this.model.redo(); if (l != null) { this.reloadFromModel(); this.ui.toast(`Redid ${l}`); this.ui.autosave(); } }

  // ---------- selection ----------
  selCount() { return this.sel.faces.size + this.sel.edges.size + this.sel.insts.size; }
  clearSel(notify = true) { this.sel = { faces: new Set(), edges: new Set(), insts: new Set() }; if (notify) this.selChanged(); }
  selItem(it, mode = 'add') {
    const set = it.type === 'face' ? this.sel.faces : it.type === 'edge' ? this.sel.edges : this.sel.insts;
    const id = it.type === 'edge' ? it.key : it.id;
    if (mode === 'remove' || (mode === 'toggle' && set.has(id))) set.delete(id); else set.add(id);
  }
  selChanged() { this.view.invalidate(true); this.ui.refresh(); }
  pruneSel() {
    const d = this.ctxDef();
    for (const f of [...this.sel.faces]) if (!d.mesh.f.has(f)) this.sel.faces.delete(f);
    for (const k of [...this.sel.edges]) if (!d.mesh.e.has(k)) this.sel.edges.delete(k);
    for (const i of [...this.sel.insts]) if (!d.insts.some((x) => x.id === i)) this.sel.insts.delete(i);
  }
  selectAll() {
    const d = this.ctxDef(); this.clearSel(false);
    d.mesh.f.forEach((_, k) => this.sel.faces.add(k)); d.mesh.e.forEach((_, k) => this.sel.edges.add(k)); d.insts.forEach((i) => !i.hidden && this.sel.insts.add(i.id));
    this.selChanged();
  }
  selectConnected(it) {
    const mesh = this.ctxDef().mesh; if (it.type === 'inst') return;
    const ve = mesh.vertEdges(); const seen = new Set(); const stack = [];
    if (it.type === 'face') mesh.loops(mesh.f.get(it.id)).flat().forEach((v) => stack.push(v));
    else { const e = mesh.e.get(it.key); stack.push(e.a, e.b); }
    while (stack.length) { const v = stack.pop(); if (seen.has(v)) continue; seen.add(v); for (const k of ve.get(v) || []) { const e = mesh.e.get(k); stack.push(e.a, e.b); } }
    this.clearSel(false);
    for (const [k, e] of mesh.e) if (seen.has(e.a)) this.sel.edges.add(k);
    for (const [fid, f] of mesh.f) if (seen.has(f.outer[0])) this.sel.faces.add(fid);
    this.selChanged();
  }

  // ---------- picking ----------
  pickCtxFace(x, y, filterFid = null) {
    const key = this.ctxPath.join('/');
    const h = this.view.pickFace(x, y, (node) => this.inCtx(node.path));
    if (!h || h.node.path.join('/') !== key) return null;
    if (filterFid && !filterFid(h.fid)) return null;
    return h;
  }
  pickEntity(x, y) {
    const ctx = this.ctxPath; const key = ctx.join('/');
    const face = this.view.pickFace(x, y, (node) => this.inCtx(node.path));
    const edge = this.view.pickEdge(x, y, 6, (e) => this.inCtx(e.node.path)) || this.view.pickEdge(x, y, 10, (e) => e.drawing && this.inCtx(e.node.path));
    const toItem = (path, item) => (path.length > ctx.length ? { type: 'inst', id: path[ctx.length] } : item);
    // plants grown from a drawing select that drawing (unless something solid is in front)
    const pl = this.view.pickPlant(x, y, (node) => this.inCtx(node.path) && node.path.length > ctx.length);
    if (pl && (!face || pl.t <= face.distance + 1) && (!edge || edge.node === pl.node || this.view.depth(pl.point) <= this.view.depth(edge.point))) return toItem(pl.node.path, null);
    if (edge && (!face || this.view.depth(edge.point) <= this.view.depth(face.point) + Math.max(0.1, face.distance * 0.01))) return toItem(edge.node.path, { type: 'edge', key: edge.key });
    if (face) return toItem(face.node.path, { type: 'face', id: face.fid });
    return null;
  }
  // the dimension whose text is under the cursor
  pickDim(x, y) {
    let best = null, bd = 28;
    for (const { d, mid } of this.view.dimMids || []) { if (!this.model.dims.includes(d)) continue; const p = this.view.toScreen(mid); const k = Math.hypot(p.x - x, p.y - y); if (k < bd) { bd = k; best = d; } }
    return best;
  }
  // in a shared model a reviewer can only remove the dimensions and guides they made, not the designer's
  canRemoveAnno(kind, x) { return !this.viewer || !this.viewerPublished?.(kind, x); }
  deleteDim(d) { if (!this.canRemoveAnno('dim', d)) return; this.begin('Delete Dimension'); this.model.dims = this.model.dims.filter((x) => x !== d); this.changed(null); }
  deleteGuide(g) { if (!this.canRemoveAnno('guide', g)) return; this.begin('Delete Guide'); this.model.guides = this.model.guides.filter((x) => x !== g); this.changed(null); }
  deleteMyMeasurements() {
    this.begin('Delete My Measurements');
    this.model.dims = this.model.dims.filter((d) => !this.canRemoveAnno('dim', d)); this.model.guides = this.model.guides.filter((g) => !this.canRemoveAnno('guide', g)); this.changed(null);
  }
  pickGuide(x, y) {
    const ray = this.view.ray(x, y).ray;
    for (const g of this.model.guides) {
      let p;
      if (g.type === 'line') { const d1 = g.d, d2 = ray.direction, r = g.p.clone().sub(ray.origin); const b = d1.dot(d2), c = d1.dot(r), f = d2.dot(r); const den = 1 - b * b; if (Math.abs(den) < 1e-9) continue; p = g.p.clone().addScaledVector(d1, (b * f - c) / den); }
      else p = g.p;
      const s = this.view.toScreen(p); if (Math.hypot(s.x - x, s.y - y) < 6) return g;
    }
    return null;
  }
  hoverEntity(e) {
    const it = this.pickEntity(e.x, e.y);
    const hf = it?.type === 'face' ? it.id : null, hi = it?.type === 'inst' ? it.id : null;
    const he = it?.type === 'edge' ? new Set([it.key]) : new Set();
    if (hf === this.hoverFace && hi === this.hoverInst && [...he].join() === [...this.hoverEdges].join()) return;
    this.hoverFace = hf; this.hoverInst = hi; this.hoverEdges = he;
    this.view.invalidate(true);
  }
  setHoverFace(fid) { if (fid === this.hoverFace) return; this.hoverFace = fid; this.view.updateSelection(); this.view.invalidate(); }
  clearHover() { this.hoverFace = null; this.hoverInst = null; this.hoverEdges = new Set(); this.view.invalidate(true); }

  boxSelect(a, b, crossing) {
    const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
    return this.regionSelect([{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], crossing);
  }
  // window (fully inside) or crossing (inside or touching) selection by a screen polygon: a rectangle or a lasso
  regionSelect(poly, crossing) {
    const V = this.view; const n = poly.length;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of poly) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const inPoly = (x, y) => { if (x < x0 || x > x1 || y < y0 || y > y1) return false; let ins = false; for (let i = 0, j = n - 1; i < n; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) ins = !ins; } return ins; };
    const inR = (p) => { const s = V.toScreen(p); return !s.behind && inPoly(s.x, s.y); };
    const cr = (ax, ay, bx, by, cx2, cy2) => (bx - ax) * (cy2 - ay) - (by - ay) * (cx2 - ax);
    const segSeg = (a, b, c, d) => { const d1 = cr(c.x, c.y, d.x, d.y, a.x, a.y), d2 = cr(c.x, c.y, d.x, d.y, b.x, b.y), d3 = cr(a.x, a.y, b.x, b.y, c.x, c.y), d4 = cr(a.x, a.y, b.x, b.y, d.x, d.y); return d1 * d2 < 0 && d3 * d4 < 0; };
    // does a 3D segment cross the region on screen?
    const segHit = (A, B) => {
      const sa = V.toScreen(A), sb = V.toScreen(B); if (sa.behind || sb.behind) return !sa.behind ? inR(A) : !sb.behind ? inR(B) : false;
      if (Math.max(sa.x, sb.x) < x0 || Math.min(sa.x, sb.x) > x1 || Math.max(sa.y, sb.y) < y0 || Math.min(sa.y, sb.y) > y1) return false;
      if (inPoly(sa.x, sa.y) || inPoly(sb.x, sb.y)) return true;
      for (let i = 0; i < n; i++) if (segSeg(sa, sb, poly[i], poly[(i + 1) % n])) return true;
      return false;
    };
    let cx = 0, cy = 0; for (const p of poly) { cx += p.x / n; cy += p.y / n; } if (!inPoly(cx, cy)) { cx = NaN; cy = NaN; }
    const out = []; const def = this.ctxDef(); const W = this.ctxWorld(); const mesh = def.mesh;
    const wp = (id) => mesh.P(id).clone().applyMatrix4(W);
    const ctxLen = this.ctxPath.length; const ctxKey = this.ctxPath.join('/');
    // crossing: an object counts if any of its edges crosses the box, or the box sits on one of its faces
    const centerHit = crossing && isFinite(cx) ? V.pickFace(cx, cy, (nd) => this.inCtx(nd.path)) : null;
    const centerInst = centerHit && centerHit.node.path.length > ctxLen ? centerHit.node.path[ctxLen] : null;
    const centerFace = centerHit && centerHit.node.path.join('/') === ctxKey ? centerHit.fid : null;
    for (const [fid, f] of mesh.f) {
      if (!crossing) { if (f.outer.map(wp).every(inR)) out.push({ type: 'face', id: fid }); continue; }
      let hit = fid === centerFace;
      if (!hit) for (const L of mesh.loops(f)) { for (let i = 0; i < L.length && !hit; i++) hit = segHit(wp(L[i]), wp(L[(i + 1) % L.length])); if (hit) break; }
      if (hit) out.push({ type: 'face', id: fid });
    }
    for (const [k, e] of mesh.e) { const A = wp(e.a), B = wp(e.b); if (crossing ? segHit(A, B) : inR(A) && inR(B)) out.push({ type: 'edge', key: k }); }
    let instEdges = null;
    if (crossing) { instEdges = new Map(); for (const e of V.worldEdges) { const pth = e.node.path; if (pth.length <= ctxLen || (ctxLen && pth.slice(0, ctxLen).join('/') !== ctxKey)) continue; const id = pth[ctxLen]; if (!instEdges.has(id)) instEdges.set(id, []); instEdges.get(id).push(e); } }
    for (const inst of def.insts) {
      if (inst.hidden) continue;
      const bb = this.instLocalBox(inst); if (bb.isEmpty()) continue;
      const M = W.clone().multiply(inst.m); const c = [];
      for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) c.push(new V3(x, y, z).applyMatrix4(M));
      if (!crossing) { if (c.every(inR)) out.push({ type: 'inst', id: inst.id }); continue; }
      let hit = inst.id === centerInst || c.some(inR);
      const es = instEdges.get(inst.id);
      if (!hit && es && es.length) hit = es.some((e) => segHit(e.A, e.B));
      if (!hit && (!es || !es.length)) hit = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]].some(([i, j]) => segHit(c[i], c[j])); // plants and other edge-less objects
      if (hit) out.push({ type: 'inst', id: inst.id });
    }
    return out;
  }

  instLocalBox(inst) {
    const d = this.model.def(inst.def);
    if (d.kind === 'plant') { const pl = getPlant(this.model, d.plant); return new THREE.Box3(new V3(-pl.d / 2, -pl.d / 2, 0), new V3(pl.d / 2, pl.d / 2, pl.h)); }
    if (d.kind === 'drawing') { const dw = this.model.drawingOf(d); const bb = dw && drawingBox(dw, this.model.symbols || {}, dw.scale); return bb ? new THREE.Box3(new V3(bb.x0, bb.y0, 0), new V3(bb.x1, bb.y1, 0)) : new THREE.Box3(); }
    const b = d.mesh.bbox();
    for (const c of d.insts) { if (c.hidden) continue; const cb = this.instLocalBox(c); if (!cb.isEmpty()) b.union(cb.applyMatrix4(c.m)); }
    return b;
  }
  selWorldBox() {
    const b = new THREE.Box3(); const def = this.ctxDef(); const W = this.ctxWorld();
    for (const v of def.mesh.vertsOf({ faces: this.sel.faces, edges: this.sel.edges })) b.expandByPoint(def.mesh.P(v).clone().applyMatrix4(W));
    for (const inst of def.insts) if (this.sel.insts.has(inst.id)) { const bb = this.instLocalBox(inst); if (!bb.isEmpty()) b.union(bb.applyMatrix4(W.clone().multiply(inst.m))); }
    return b;
  }

  // ---------- inference ----------
  infer(e, opts = {}) {
    const lock = opts.noLock ? null : opts.lock || (opts.from ? (this.shiftLock || this.lock) : null);
    const ds = this.drawings?.ds; const tracking = ds && ds.otrack !== false && ds.osnap !== false && this.acq?.length;
    const inside = this.ctxPath.length ? (node) => !!node.path && this.inCtx(node.path) : null;
    const r = infer(this.view, this.model, e.x, e.y, { ...opts, inside, lock, osnap: ds ? ds.osnap !== false : true, snaps: ds?.snaps, track: tracking ? this.acq : null, trackAngles: tracking && ds.trackAll && ds.polar !== false ? trackAnglesFor(ds) : null, polar: ds && ds.polar !== false && !opts.noPolar ? trackAnglesFor(ds) : null });
    this.lastInf = r;
    this.drawTrack(r);
    return r;
  }
  // ---------- object snap tracking (pause on a point to pick it up) ----------
  trackable() { return !['select', 'orbit', 'pan', 'zoom', 'paint', 'eraser', 'section'].includes(this.toolName) && this.drawings?.ds?.otrack !== false && this.drawings?.ds?.osnap !== false; }
  dwellTrack() {
    clearTimeout(this._acqT); const inf = this.lastInf;
    if (!this.trackable() || !inf || !['endpoint', 'midpoint', 'intersection', 'center', 'guidept', 'origin'].includes(inf.type)) { this._acqKey = null; return; }
    const key = inf.type + ':' + inf.p.toArray().map((n) => n.toFixed(4)).join(',');
    if (this._acqKey !== key) this._acqKey = key; else if (this._acqDone === key) return;
    this._acqT = setTimeout(() => { if (this._acqKey !== key) return; this._acqDone = key; this.acquire(inf); }, 450);
  }
  acquire(inf) {
    this.acq = this.acq || [];
    const i = this.acq.findIndex((q) => q.p.distanceTo(inf.p) < 1e-6);
    if (i >= 0) this.acq.splice(i, 1);
    else {
      const ext = []; for (const e of this.view.worldEdges) { if (e.soft) continue; if (e.B.distanceTo(inf.p) < 1e-6) ext.push(e.B.clone().sub(e.A).normalize()); else if (e.A.distanceTo(inf.p) < 1e-6) ext.push(e.A.clone().sub(e.B).normalize()); }
      this.acq.push({ p: inf.p.clone(), label: (inf.label || inf.type).toLowerCase(), ext: inf.type === 'endpoint' ? ext.slice(0, 6) : [] }); if (this.acq.length > 7) this.acq.shift();
    }
    if (this.mouse) this.tool.move(this.mouse); else this.drawTrack(this.lastInf);
  }
  clearTrack() { if (this.acq?.length) { this.acq = []; this.drawTrack(null); } }
  drawTrack(inf) {
    const V = this.view; const segs = [];
    for (const q of this.acq || []) { const k = V.pixelWorld(q.p) * 5; for (const ax of ['x', 'y', 'z']) { const r = new V3(); r[ax] = k; segs.push({ a: q.p.clone().sub(r), b: q.p.clone().add(r), color: '#2f8f45', width: 2 }); } }
    if (inf?.type === 'track') for (const P of inf.paths) { const far = inf.p.clone().sub(P.o); const L = far.length(); if (L < 1e-9) continue; segs.push({ a: P.o, b: inf.p.clone().addScaledVector(far.normalize(), V.pixelWorld(inf.p) * 400), color: P.color || '#2f8f45', width: 1, dash: true }); }
    V.setTrack(segs);
  }

  // ---------- tools ----------
  setTool(name) {
    if (!this.tools[name]) return;
    if (this.viewer && !['select', 'orbit', 'pan', 'zoom', 'tape', 'dimension', 'comment'].includes(name)) return; // a shared model can't be changed
    this.clearTrack();
    if (this.dwEdit) {
      const sub = { select: 'select', move: 'move', rotate: 'rotate', scale: 'scale', eraser: 'eraser', dwedit: 'select' }[name];
      if (sub) {
        if (this.toolName !== 'dwedit') { this.tool.deactivate(); this.toolName = 'dwedit'; this.tool = this.tools.dwedit; this.tool.activate(); }
        this.tool.setSub(sub); this.lock = null; this.ui.toolChanged(name); return;
      }
      if (!['plant', 'libplace', 'orbit', 'pan', 'zoom'].includes(name)) this.exitDrawing();
    }
    this.tool.deactivate();
    this.toolName = name; this.tool = this.tools[name];
    this.tool.activate();
    this.lock = null;
    this.ui.toolChanged(name);
  }
  setPaint(id) { this.paintMat = id; this.ui.refresh(); if (this.toolName !== 'paint') this.setTool('paint'); else this.ui.status(); }

  // ---------- commands ----------
  deleteSelection() {
    if (!this.selCount()) return;
    this.begin('Erase'); const def = this.ctxDef();
    for (const fid of this.sel.faces) def.mesh.deleteFace(fid);
    for (const k of this.sel.edges) if (def.mesh.e.has(k)) def.mesh.deleteEdge(k); // a line across a face: the two halves merge back (like SketchUp)
    def.insts = def.insts.filter((i) => !this.sel.insts.has(i.id));
    def.mesh.removeOrphans();
    this.clearSel(false); this.changed(def);
  }

  makeGroup(kind = 'group', name = null) {
    if (!this.selCount()) { this.ui.toast('Select something to group first.'); return null; }
    this.begin(kind === 'group' ? 'Make Group' : 'Make Component');
    const def = this.ctxDef(); const m = this.model;
    const count = [...m.defs.values()].filter((d) => d.kind === 'component').length;
    const nd = m.newDef(kind, name || (kind === 'group' ? 'Group' : `Component ${count + 1}`));
    // faces bring their edges along
    const faces = [...this.sel.faces]; const edges = new Set(this.sel.edges);
    for (const fid of faces) { const f = def.mesh.f.get(fid); def.mesh.loops(f).forEach((L) => L.forEach((a, i) => edges.add(ekey(a, L[(i + 1) % L.length])))); }
    def.mesh.copyInto(nd.mesh, { faces, edges: [...edges] });
    def.mesh.removeSelection({ faces, edges: [...edges] });
    nd.insts = def.insts.filter((i) => this.sel.insts.has(i.id));
    def.insts = def.insts.filter((i) => !this.sel.insts.has(i.id));
    // put the axes at the lower corner of the bounding box
    const bb = nd.mesh.bbox(); for (const c of nd.insts) { const cb = this.instLocalBox(c); if (!cb.isEmpty()) bb.union(cb.applyMatrix4(c.m)); }
    const o = bb.isEmpty() ? new V3() : bb.min.clone();
    const T = new THREE.Matrix4().makeTranslation(-o.x, -o.y, -o.z);
    nd.mesh.transformVerts([...nd.mesh.v.keys()], T);
    nd.insts.forEach((c) => c.m.premultiply(T));
    const inst = m.newInst(nd.id, new THREE.Matrix4().makeTranslation(o.x, o.y, o.z));
    def.insts.push(inst);
    this.clearSel(false); this.sel.insts.add(inst.id);
    m.touch(nd); this.changed(def);
    return inst;
  }

  explode() {
    const def = this.ctxDef(); const ids = [...this.sel.insts]; if (!ids.length) return;
    this.begin('Explode'); const newSel = { faces: new Set(), edges: new Set(), insts: new Set() };
    for (const id of ids) {
      const inst = def.insts.find((i) => i.id === id); if (!inst) continue;
      const d = this.model.def(inst.def); if (d.kind === 'drawing') { this.ui.toast('Drawings can’t be exploded. Use Imprint to turn their lines into model edges.'); continue; }
      if (d.kind === 'plant') continue;
      const shared = d.kind === 'component' && this.model.instCount(d.id) > 1;
      const r = d.mesh.copyInto(def.mesh, { faces: [...d.mesh.f.keys()], edges: [...d.mesh.e.keys()] }, inst.m);
      for (const fid of r.faces) { const f = def.mesh.f.get(fid); if (f && f.mat == null && inst.mat) f.mat = inst.mat; }
      def.mesh.weld([...r.map.values()]);
      r.faces.forEach((f) => def.mesh.f.has(f) && newSel.faces.add(f)); r.edges.forEach((k) => def.mesh.e.has(k) && newSel.edges.add(k));
      for (const c of d.insts) { const nc = shared ? this.model.cloneInst(c) : c; nc.m = inst.m.clone().multiply(c.m); def.insts.push(nc); newSel.insts.add(nc.id); }
      def.insts = def.insts.filter((i) => i !== inst);
    }
    this.sel = newSel; this.changed(def);
  }

  reverseFaces() {
    const def = this.ctxDef(); if (!this.sel.faces.size) return;
    this.begin('Reverse Faces');
    for (const fid of this.sel.faces) { const f = def.mesh.f.get(fid); f.outer.reverse(); f.holes.forEach((h) => h.reverse()); }
    this.changed(def);
  }
  soften(on) {
    const def = this.ctxDef(); if (!this.sel.edges.size) return;
    this.begin(on ? 'Soften' : 'Unsoften');
    for (const k of this.sel.edges) { const e = def.mesh.e.get(k); if (e) e.soft = on; }
    this.changed(def);
  }
  hideSelection() {
    const def = this.ctxDef(); if (!this.sel.insts.size) { this.ui.toast('Only groups and components can be hidden.'); return; }
    this.begin('Hide'); def.insts.forEach((i) => { if (this.sel.insts.has(i.id)) i.hidden = true; }); this.clearSel(false); this.changed(null);
  }
  unhideAll() { this.begin('Unhide All'); this.model.walk(() => {}); const un = (d) => d.insts.forEach((i) => { i.hidden = false; un(this.model.def(i.def)); }); un(this.model.root); this.changed(null); }
  deleteGuides() { if (!this.model.guides.length) return; this.begin('Delete Guides'); this.model.guides = []; this.changed(null); }
  makeUnique() {
    const def = this.ctxDef(); const ids = [...this.sel.insts]; if (!ids.length) return;
    this.begin('Make Unique');
    // copies of the same component stay together: they all move to one new definition, split off from the rest
    const made = new Map(); const names = new Set([...this.model.defs.values()].map((d) => d.name));
    for (const id of ids) {
      const inst = def.insts.find((i) => i.id === id); if (!inst) continue; const d = this.model.def(inst.def);
      if (d.kind !== 'component' && d.kind !== 'group') continue;
      if (!made.has(d.id)) {
        let name = d.name + ' (copy)'; for (let k = 2; names.has(name); k++) name = `${d.name} (copy ${k})`; names.add(name);
        const nd = this.model.newDef(d.kind, name); nd.mesh = d.mesh.clone(); nd.insts = d.insts.map((c) => this.model.cloneInst(c)); made.set(d.id, nd);
      }
      inst.def = made.get(d.id).id;
    }
    this.changed(null);
    if (made.size) this.ui.toast(made.size === 1 ? `Made “${[...made.values()][0].name}”: the selected copies stay linked to each other.` : `Made ${made.size} new components; copies that matched stay linked.`, 3500);
  }

  // copy/paste inside the app
  copySel(cut = false) {
    if (!this.selCount()) return;
    const def = this.ctxDef(); const W = this.ctxWorld();
    const mesh = new MeshData();
    const faces = [...this.sel.faces]; const edges = new Set(this.sel.edges);
    for (const fid of faces) { const f = def.mesh.f.get(fid); def.mesh.loops(f).forEach((L) => L.forEach((a, i) => edges.add(ekey(a, L[(i + 1) % L.length])))); }
    def.mesh.copyInto(mesh, { faces, edges: [...edges] }, W);
    const insts = def.insts.filter((i) => this.sel.insts.has(i.id)).map((i) => { const c = this.model.cloneInst(i); c.m = W.clone().multiply(i.m); return c; });
    this.clipboard = { mesh, insts, box: this.selWorldBox() };
    if (cut) this.deleteSelection(); else this.ui.toast('Copied');
  }
  paste() {
    const cb = this.clipboard; if (!cb) return;
    const def = this.ctxDef(); const inv = this.ctxInv();
    this.begin('Paste');
    const r = cb.mesh.copyInto(def.mesh, { faces: [...cb.mesh.f.keys()], edges: [...cb.mesh.e.keys()] }, inv);
    this.clearSel(false);
    r.faces.forEach((f) => this.sel.faces.add(f)); r.edges.forEach((k) => this.sel.edges.add(k));
    for (const i of cb.insts) { const c = this.model.cloneInst(i); c.m = inv.clone().multiply(i.m); def.insts.push(c); this.sel.insts.add(c.id); }
    this.changed(def);
    this.model.dropCheckpoint();
    // attach to the cursor: start a move from the bounding box corner
    this.setTool('move');
    const mv = this.tools.move; mv.startWithBase(cb.box.isEmpty() ? new V3() : cb.box.min.clone());
    this.model.undoStack[this.model.undoStack.length - 1].label = 'Paste';
  }

  // ---------- Components library ----------
  placeLibItem(item) { if (this.mode !== 'model') this.ui.setMode('model'); this.setTool('libplace'); this.tools.libplace.start(item); }
  saveSelectionToLibrary() {
    if (this.dwEdit) { this.ui.toast('Finish editing the drawing first.'); return; }
    const def = this.ctxDef(); let inst = null;
    if (this.sel.insts.size === 1 && !this.sel.faces.size && !this.sel.edges.size) { inst = def.insts.find((i) => this.sel.insts.has(i.id)); const k = this.model.def(inst.def).kind; if (k !== 'component' && k !== 'group') inst = null; }
    if (!inst && !this.selCount()) { this.ui.toast('Select what you’d like to save: a group, a component, or some geometry.'); return; }
    const save = (target, made) => {
      const d = this.model.def(target.def); let preview = '';
      try { preview = comps.planThumb(comps.planEnts(this.model, d, new THREE.Matrix4()), 180, 126); } catch (e) { /* preview only */ }
      saveDialog(this.ui, /^(Group|Component \d+)$/.test(d.name) ? '' : d.name, 'furniture', (name, cat) => {
        if (made || /^(Group|Component \d+)$/.test(d.name)) { d.name = name; }
        const item = comps.itemFromInstance(this, target, name, cat); addItem(item);
        this.ui.toast(`Saved “${name}” to Components. It’s under Objects in Models and Drawings, in every project.`, 4500); this.ui.refresh();
      }, preview);
    };
    if (inst) save(inst, false);
    else { const made = this.makeGroup('component'); if (made) save(made, true); }
  }
  // ---------- editing a placed drawing's items in place ----------
  enterDrawing(instId, at = null) {
    if (this.tool.busy) this.tool.cancel();
    const path = [...this.ctxPath, instId];
    this.dwEdit = { path }; this.dwSel = new Set(); this.clearSel(false);
    this.view.rebuild(); this.setTool('select');
    const f = dwFrame(this); if (!f) { this.dwEdit = null; this.view.rebuild(); return; }
    if (at) { const h = this.tools.dwedit.pick(at.x, at.y); if (h) this.dwSel.add(h.id); }
    this.view.invalidate(true); this.ui.refresh();
    this.ui.toast(`Editing “${f.dw.name}”. Click plants or lines to select, drag to move. Esc or click away when done.`, 4000);
  }
  exitDrawing() {
    if (!this.dwEdit) return;
    const id = this.dwEdit.path[this.dwEdit.path.length - 1];
    this.tools.dwedit.cancel(); this.dwEdit = null; this.dwSel = new Set();
    this.clearSel(false); if (this.ctxDef().insts.some((i) => i.id === id)) this.sel.insts.add(id);
    this.view.rebuild(); this.setTool('select'); this.ui.refresh();
  }
  // ---------- drawings in the model ----------
  startPlaceDrawing(drawId) { this.setTool('placedrawing'); this.tools.placedrawing.start(drawId); }
  imprint(instId) {
    const def = this.ctxDef(); const inst = def.insts.find((i) => i.id === instId); if (!inst) return;
    const dd = this.model.def(inst.def); const dw = this.model.drawingOf(dd); if (!dw) return;
    const L = drawList(dw, this.model.symbols || {}, dw.scale || 48, { hidden: inst.dsheets || [], noAnno: true });
    const strokes = L.strokes.filter((s) => !s.anno && !s.plant); if (!strokes.length) { this.ui.toast('That drawing has no visible line work to imprint.'); return; }
    this.begin('Imprint drawing');
    const mesh = def.mesh; const M = inst.m; const Mi = M.clone().invert();
    const n = new V3().setFromMatrixColumn(M, 2).normalize();
    const toD = (p) => p.clone().applyMatrix4(Mi); const to3 = (p) => new V3(p.x, p.y, 0).applyMatrix4(M);
    const tol = 0.01;
    // existing coplanar geometry joins the arrangement so faces split and keep their materials
    const onPlane = (id) => Math.abs(toD(mesh.P(id)).z) < tol;
    const segs = []; let curve = Math.floor(Math.random() * 1e6) + 5e6;
    for (const s of strokes) { const tag = s.curve ? curve++ : 0; for (let i = 0; i < s.pts.length - 1; i++) segs.push({ a: s.pts[i], b: s.pts[i + 1], tag }); }
    for (const e of mesh.e.values()) if (onPlane(e.a) && onPlane(e.b)) { const a = toD(mesh.P(e.a)), b = toD(mesh.P(e.b)); segs.push({ a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, tag: e.curve || 0, soft: e.soft }); }
    const regions = [...mesh.f].filter(([, f]) => mesh.loops(f).every((l) => l.every(onPlane)) && Math.abs(mesh.faceNormal(f).dot(n)) > 0.999);
    const arr = arrange(segs);
    const ids = arr.verts.map((p) => mesh.addPoint(to3(p)));
    for (const e of arr.edges) { const k = mesh._setEdge(ids[e.a], ids[e.b], { curve: e.tag || 0 }); }
    const made = [];
    const plain = (f) => ({ outer: f.outer.map((i) => new THREE.Vector2(arr.verts[i].x, arr.verts[i].y)), holes: f.holes.map((h) => h.map((i) => new THREE.Vector2(arr.verts[i].x, arr.verts[i].y))) });
    const props = arr.faces.map((f) => {
      const q = plain(f); const ip = interiorPoint2D(q.outer, q.holes); const p3 = to3(ip);
      const reg = regions.find(([, rf]) => mesh.pointInFace(p3, rf));
      return reg ? { mat: reg[1].mat, back: reg[1].back, flip: mesh.faceNormal(reg[1]).dot(n) < 0 } : { mat: null, back: null, flip: false };
    });
    for (const [fid] of regions) mesh.f.delete(fid);
    arr.faces.forEach((f, i) => {
      const pr = props[i]; let outer = f.outer.map((k) => ids[k]), holes = f.holes.map((h) => h.map((k) => ids[k]));
      if (pr.flip) { outer = outer.reverse(); holes = holes.map((h) => h.reverse()); }
      const id = mesh.addFaceRaw(outer, holes, { mat: pr.mat, back: pr.back }); if (id) made.push(id);
    });
    mesh.removeOrphans();
    inst.fade = Math.max(inst.fade || 0, 0.6);
    this.changed(def);
    this.ui.toast(`Imprinted ${strokes.length} lines and made ${made.length} faces. The drawing stays as a faded guide.`, 4500);
  }

  newModel() { this.model.reset(); this.ctxPath = []; this.clearSel(false); this.reloadFromModel(); this.view.setView('iso'); }

  // ---------- events ----------
  bindEvents() {
    const el = this.view.renderer.domElement;
    const pos = (e) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, shiftKey: e.shiftKey, altKey: e.altKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, button: e.button }; };
    let navDrag = null, down = null;
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); if (this.tool.busy) return; const p = pos(e); if (!this.dwEdit) { const dim = this.pickDim(p.x, p.y); const guide = dim ? null : this.pickGuide(p.x, p.y); if (dim || guide) { this.ui.annoMenu(e.clientX, e.clientY, dim, guide); return; } } const it = this.pickEntity(p.x, p.y); if (it && !this.isSelected(it)) { this.clearSel(false); this.selItem(it); this.selChanged(); } this.ui.contextMenu(e.clientX, e.clientY, it, p); });
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId); this.ui.closeMenus();
      const p = pos(e);
      if (e.button === 1) { e.preventDefault(); navDrag = { last: p, pivot: this.view.pointUnder(p.x, p.y).clone(), pan: e.shiftKey }; this.ui.viewportEl.classList.toggle('panning', e.shiftKey); this.ui.viewportEl.classList.toggle('orbiting', !e.shiftKey); return; }
      if (e.button !== 0) return;
      down = { x: p.x, y: p.y, t: performance.now() };
      this.tool.down(p);
      this.wasBusy = this.tool.busy; this.tool.click(p); this.ui.status();
    });
    el.addEventListener('pointermove', (e) => {
      const p = pos(e); this.mouse = p;
      if (navDrag) {
        if (navDrag.pan || e.shiftKey) { if (!navDrag.grab) navDrag.grab = navDrag.pan ? navDrag.pivot : this.view.pointUnder(p.x, p.y).clone(); this.view.grabPan(navDrag.grab, p.x, p.y); } // the grabbed point stays under the cursor
        else { navDrag.grab = null; this.view.orbit(p.x - navDrag.last.x, p.y - navDrag.last.y, navDrag.pivot); }
        navDrag.last = p; this.tool.move(p); return;
      }
      if (this.shiftDown && !this.shiftLock && this.lastInf?.type === 'axis' && this.lastInf.axis) this.shiftLock = this.lastInf.axis;
      this.tool.move(p); this.dwellTrack();
      // a finished operation drops the picked-up points, like the end of a command in AutoCAD
      if (this._wasBusy && !this.tool.busy) this.clearTrack(); this._wasBusy = this.tool.busy;
    });
    el.addEventListener('pointerup', (e) => {
      const p = pos(e);
      if (navDrag) { navDrag = null; this.ui.viewportEl.classList.remove('orbiting', 'panning'); return; }
      if (e.button !== 0) return;
      this.tool.up(p);
      // press-drag-release counts as two clicks for drawing tools
      if (down && this.wasBusy === false && this.tool.busy && Math.hypot(p.x - down.x, p.y - down.y) > 10) { this.tool.click(p); this.ui.status(); }
      down = null; this.wasBusy = null;
    });
    el.addEventListener('dblclick', (e) => { this.tool.dbl(pos(e)); });
    el.addEventListener('wheel', (e) => {
      e.preventDefault(); const p = pos(e);
      if (this.nav === 'trackpad' && !e.ctrlKey) {
        if (e.shiftKey) this.view.pan(-e.deltaX, -e.deltaY);
        else { if (!this._wheelPivot || performance.now() - this._wheelT > 300) this._wheelPivot = this.view.pointUnder(p.x, p.y); this._wheelT = performance.now(); this.view.orbit(-e.deltaX, -e.deltaY, this._wheelPivot); }
      } else {
        const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
        this.view.zoomAt(p.x, p.y, Math.pow(1.0018, e.ctrlKey ? dy * 4 : dy));
      }
      if (this.mouse) this.tool.move(this.mouse);
    }, { passive: false });
    el.addEventListener('pointerleave', () => this.ui.marker(null));

    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('keyup', (e) => {
      if (e.key === 'Shift') { this.shiftDown = false; if (this.shiftLock) { this.shiftLock = null; if (this.mouse) this.tool.move(this.mouse); } }
      if (['Shift', 'Alt', 'Control', 'Meta'].includes(e.key) && this.tool.modKey && this.mode === 'model') this.tool.modKey(e);
    });
  }
  isSelected(it) { return it.type === 'face' ? this.sel.faces.has(it.id) : it.type === 'edge' ? this.sel.edges.has(it.key) : this.sel.insts.has(it.id); }

  onKey(e) {
    if (e.code === 'KeyD' && e.altKey && (e.metaKey || e.ctrlKey)) { e.preventDefault(); toggleDevMode(this.ui); return; } // developer mode (sample desk tasks)
    if (this.mode === 'project') { // the desk: no model shortcuts here (undo would change the model unseen)
      const t = e.target; if (t && /INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
      const k = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && k === 's') { e.preventDefault(); this.ui.save(); } else if ((e.metaKey || e.ctrlKey) && k === 'o') { e.preventDefault(); this.ui.open(); } else if (e.key === '?') this.ui.help(true);
      return;
    }
    if (this.mode === 'sheets') { this.sheets.onKey(e); return; }
    if (this.mode === 'drawings') { this.drawings.onKey(e); return; }
    if (['F3', 'F10', 'F11'].includes(e.key) && !(e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) { e.preventDefault(); this.drawings.toggle({ F3: 'osnap', F10: 'polar', F11: 'otrack' }[e.key]); return; }
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable) && t.id !== 'vcb-input') return;
    const mod = e.metaKey || e.ctrlKey;
    // a shared-model viewer: only looking around, measuring and commenting
    if (this.viewer) {
      if (mod && !/^(z|y|a)$/i.test(e.key) && !/^Digit[1-7]$/.test(e.code || '') && !/^[1-7]$/.test(e.key)) return;
      if (!mod && (e.key === 'Delete' || e.key === 'Backspace') && !this.ui.vcbBuffer) { e.preventDefault(); return; }
      if (!mod && /^[a-zA-Z]$/.test(e.key) && !this.ui.vcbBuffer) { const k = { t: 'tape', d: 'dimension', o: 'orbit', h: 'pan', z: 'zoom', n: 'comment' }[e.key]; if (e.key === 'Z') { this.view.zoomExtents(); return; } if (k) { e.preventDefault(); this.setTool(k); } return; }
    }
    if (mod) {
      const k = e.key.toLowerCase();
      const map = { z: () => (e.shiftKey ? this.redo() : this.undo()), y: () => this.redo(), a: () => (this.dwEdit ? this.tools.dwedit.selectAll() : this.selectAll()), c: () => this.copySel(), x: () => this.copySel(true), v: () => this.paste(), s: () => this.ui.save(), o: () => this.ui.open(), g: () => this.makeGroup(e.shiftKey ? 'component' : 'group') };
      // ⌘1–⌘7: standard views, in toolbar order (Iso, Top, Front, Right, Back, Left), then Bottom
      const VIEWS = { 1: 'iso', 2: 'top', 3: 'front', 4: 'right', 5: 'back', 6: 'left', 7: 'bottom' };
      const vk = /^Digit([1-7])$/.exec(e.code || '')?.[1] || (/^[1-7]$/.test(e.key) ? e.key : null);
      if (vk && !e.shiftKey && !e.altKey) { e.preventDefault(); this.view.setView(VIEWS[vk]); { const side = sideName(this.model.settings, VIEWS[vk]); const nm = VIEWS[vk][0].toUpperCase() + VIEWS[vk].slice(1); this.ui.toast?.(side ? `${side} (${nm})` : `${nm} view`, 900); } return; }
      if (map[k]) { e.preventDefault(); map[k](); return; }
      if (e.key === 'Control' || e.key === 'Meta') this.tool.key(e);
      return;
    }
    if (['Shift', 'Alt'].includes(e.key) && this.tool.modKey) this.tool.modKey(e);
    if (e.key === 'Shift') { this.shiftDown = true; if (this.lastInf?.type === 'axis' && this.lastInf.axis && !this.lock) { this.shiftLock = this.lastInf.axis; } return; }
    const vcb = this.ui.vcbBuffer;
    // right after a copy, x / X starts an array ("x20"), like typing "20x"
    const arrayStart = !vcb && (e.key === 'x' || e.key === 'X') && this.tool.last?.copy && !this.tool.busy;
    const vcbChar = /^[0-9.,;\-'"\/*<>\[\]]$/.test(e.key) || arrayStart || (vcb && (/^[a-zA-Z ]$/.test(e.key)));
    if (vcbChar && e.key.length === 1) { e.preventDefault(); this.ui.vcbType(e.key); return; }
    if (e.key === 'Enter') {
      if (vcb) { e.preventDefault(); this.ui.vcbSubmit(); return; }
      // Enter opens the selected group, component or placed drawing for editing
      if (!this.tool.busy && !this.dwEdit && this.sel.insts.size === 1 && !this.sel.faces.size && !this.sel.edges.size) {
        const id = [...this.sel.insts][0]; const inst = this.ctxDef().insts.find((i) => i.id === id); const d = inst && this.model.def(inst.def);
        if (d && (d.kind === 'group' || d.kind === 'component')) { e.preventDefault(); if (this.toolName !== 'select') this.setTool('select'); this.enterContext(id); }
        else if (d && d.kind === 'drawing') { e.preventDefault(); this.enterDrawing(id); }
      }
      return;
    }
    if (e.key === 'Backspace' && vcb) { e.preventDefault(); this.ui.vcbBack(); return; }
    if (e.key === 'Escape') {
      if (vcb) { this.ui.vcbClear(); return; }
      if (this.acq?.length && !this.tool.busy) { this.clearTrack(); }
      if (this.ui.closeMenus()) return;
      if (this.dwEdit && this.toolName !== 'dwedit') { if (this.tool.key(e)) { this.ui.status(); return; } this.setTool('select'); return; }
      if (this.tool.key(e)) { this.ui.status(); return; }
      if (this.toolName !== 'select') { this.setTool('select'); return; }
      if (this.selCount()) { this.clearSel(); return; }
      if (this.ctxPath.length) this.exitContext();
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (this.dwEdit) this.tools.dwedit.eraseSel(); else this.deleteSelection(); return; }
    const arrows = { ArrowRight: 'x', ArrowLeft: 'y', ArrowUp: 'z' };
    if (arrows[e.key]) { e.preventDefault(); this.lock = this.lock === arrows[e.key] ? null : arrows[e.key]; this.ui.toast(this.lock ? `Locked to ${{ x: 'red', y: 'green', z: 'blue' }[this.lock]} axis` : 'Axis lock off'); if (this.mouse) this.tool.move(this.mouse); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); this.lock = null; return; }
    if (this.tool.key(e)) { this.ui.status(); return; }
    if (e.key === 'Alt') return;
    const keys = { ' ': 'select', k: 'plant', e: 'eraser', b: 'paint', l: 'line', a: 'arc', r: 'rect', c: 'circle', p: 'pushpull', f: 'offset', m: 'move', q: 'rotate', s: 'scale', t: 'tape', d: 'dimension', o: 'orbit', h: 'pan', z: 'zoom' };
    if (e.key === 'Z') { this.view.zoomExtents(); return; }
    if (e.key === 'g') { e.preventDefault(); this.makeGroup('group'); return; }
    if (e.key === 'G') { e.preventDefault(); this.ui.promptComponent(); return; }
    if (e.key === '?') { e.preventDefault(); this.ui.help(true); return; }
    const k = keys[e.key];
    if (k) { e.preventDefault(); this.setTool(k); }
  }
}
