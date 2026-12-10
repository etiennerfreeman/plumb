// Modeling tools. Each tool receives pointer events in viewport pixels (e.x, e.y).
import * as THREE from 'three';
import { AXIS, COLORS, closestOnLineToRay } from './view.js';
import { axisInfo } from './infer.js';
import { parseLength, formatLength } from './units.js';
import { basisFor, circlePoints, ekey, pip2D } from './mesh.js';
import { DwEditTool, PlantTool, LibPlaceTool } from './dwedit.js';
import * as DG from './drawings/geom.js';

const V3 = THREE.Vector3;
const POINTY = new Set(['endpoint', 'midpoint', 'edge', 'guidept', 'origin', 'guide', 'intersection', 'apparent', 'center', 'perpendicular', 'track']);
let curveId = Math.floor(Math.random() * 1e6) + 1;

class Tool {
  constructor(app) { this.app = app; this.view = app.view; }
  get model() { return this.app.model; }
  activate() { this.reset(); }
  deactivate() { this.cancel(); this.view.setPreview(); this.app.ui.marker(null); this.app.clearHover(); }
  reset() {}
  cancel() { this.reset(); }
  get busy() { return false; }
  status() { return ''; }
  vcbLabel() { return 'Length'; }
  move() {} click() {} down() {} up() {} dbl() {}
  key() { return false; }
  vcb() { return false; }
}

function planeBasis(n) {
  if (Math.abs(n.z) > 0.99) { const u = new V3(1, 0, 0); return { u, v: n.clone().cross(u).normalize() }; }
  const u = new V3(0, 0, 1).cross(n).normalize(); return { u, v: n.clone().cross(u).normalize() };
}
function rayPlane(view, e, n, p) {
  const ray = view.ray(e.x, e.y).ray; const out = new V3();
  const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(n, p);
  if (Math.abs(ray.direction.dot(n)) < 1e-4) return null;
  return ray.intersectPlane(pl, out) ? out : null;
}
// point on drawing plane: snapped points are projected onto it, otherwise ray-plane intersection
function planePoint(app, e, n, p0, opts = {}) {
  const inf = app.infer(e, { from: p0, plane: { n, p: p0 }, ...opts });
  let p;
  if (POINTY.has(inf.type) || inf.type === 'axis') p = inf.p.clone().sub(n.clone().multiplyScalar(inf.p.clone().sub(p0).dot(n)));
  else p = rayPlane(app.view, e, n, p0) || inf.p.clone();
  return { p, inf };
}
function planeNormalFor(app, inf) {
  if (app.lock) return axisInfo(app.lock).d.clone();
  if (inf.type === 'face' && inf.normal) return inf.normal.clone();
  if (inf.hit && (inf.type === 'endpoint' || inf.type === 'edge' || inf.type === 'midpoint') && inf.hit.point.distanceTo(inf.p) < app.view.pixelWorld(inf.p) * 14) return inf.hit.normal.clone();
  return AXIS.z.clone();
}
// on a face that is turned away from the axes, a rectangle lines up with the face's own edges
// (the straight edge nearest the first click), like SketchUp. Faces already square to the axes keep the usual basis.
function faceBasis(app, inf, n) {
  const h = inf.hit; if (app.lock || !h || !h.node?.def?.mesh || Math.abs(h.normal.dot(n)) < 0.9999) return null;
  const mesh = h.node.def.mesh; const f = mesh.f.get(h.fid); if (!f) return null;
  const P = (id) => mesh.v.get(id).clone().applyMatrix4(h.node.world);
  let best = null, bd = Infinity;
  for (const L of mesh.loops(f)) for (let i = 0; i < L.length; i++) {
    const ia = L[i], ib = L[(i + 1) % L.length]; const ed = mesh.e.get(ekey(ia, ib)); if (ed && ed.curve) continue; // not the sides of a circle
    const a = P(ia), b = P(ib); const d = b.clone().sub(a); d.addScaledVector(n, -d.dot(n)); const len = d.length(); if (len < 1e-6) continue;
    const t = Math.max(0, Math.min(1, inf.p.clone().sub(a).dot(d) / (len * len))); const dist = a.clone().addScaledVector(d, t).distanceTo(inf.p);
    if (dist < bd) { bd = dist; best = d.divideScalar(len); }
  }
  if (!best) return null;
  const def = planeBasis(n); if (Math.abs(best.dot(def.u)) > 0.99999 || Math.abs(best.dot(def.v)) > 0.99999) return null;
  return { u: best, v: n.clone().cross(best).normalize() };
}
function polySegs(pts, closed, color = '#111', width = 2) {
  const s = [];
  for (let i = 0; i < (closed ? pts.length : pts.length - 1); i++) s.push({ a: pts[i], b: pts[(i + 1) % pts.length], color, width });
  return s;
}
// a small screen-sized diamond marking a point in 3D
function nodeSegs(view, p, color, px = 5) {
  const cam = view.camera; const k = view.pixelWorld(p) * px;
  const r = new V3().setFromMatrixColumn(cam.matrixWorld, 0).multiplyScalar(k), u = new V3().setFromMatrixColumn(cam.matrixWorld, 1).multiplyScalar(k);
  const q = [p.clone().add(u), p.clone().add(r), p.clone().sub(u), p.clone().sub(r)]; const out = [];
  for (let i = 0; i < 4; i++) out.push({ a: q[i], b: q[(i + 1) % 4], color, width: 2.2, top: true });
  return out;
}
// grab-point colors and labels: green on a corner/endpoint, cyan on a midpoint, blue on a face
function grabColor(inf) { return !inf ? '#9aa0a6' : inf.type === 'endpoint' || inf.type === 'origin' || inf.type === 'intersection' ? '#16a34a' : inf.type === 'center' ? '#d98a00' : inf.type === 'perpendicular' ? '#c026d3' : inf.type === 'apparent' ? '#7c8a1f' : inf.type === 'midpoint' ? '#0891b2' : inf.type === 'face' ? '#1d63ff' : inf.type === 'edge' ? '#c026d3' : '#6b7280'; }
function grabMarker(inf) { if (!inf) return null; if (inf.type === 'face') return { ...inf, color: '#1d63ff', label: inf.label || 'On face' }; return inf; }
// loose edges by position (vertex ids can change when they weld onto existing geometry)
function edgePositions(mesh, keys) { const out = []; for (const k of keys) { const e = mesh.e.get(k); if (e) out.push([mesh.P(e.a).clone(), mesh.P(e.b).clone()]); } return out; }
function edgesAt(mesh, pairs) { const out = []; for (const [a, b] of pairs) { const va = mesh.findVert(a), vb = mesh.findVert(b); if (va && vb && va !== vb && mesh.e.has(ekey(va, vb))) out.push(ekey(va, vb)); } return out; }
function weldIntegrate(mesh, keys, hint) {
  const pairs = edgePositions(mesh, keys);
  mesh.weld([...new Set(keys.flatMap((k) => { const e = mesh.e.get(k); return e ? [e.a, e.b] : []; }))]);
  mesh.integrate(edgesAt(mesh, pairs), hint);
}
const splitVals = (t) => t.split(/[,;]/).map((s) => s.trim());

// ============ Select ============
class SelectTool extends Tool {
  // like AutoCAD: click empty space, then click again for a rectangle (left→right window, right→left crossing);
  // press and drag for a lasso (start right for a window lasso, left for a crossing lasso).
  // A click or window replaces the selection; Shift adds (a Shift-click on something selected removes it); Option/Ctrl takes away.
  reset() { this.start = null; this.mode = null; this.path = null; this.cross = false; this.app.ui.selBox(null); this.app.ui.selLasso(null); }
  get busy() { return this.mode === 'click'; }
  status() { return this.mode === 'click' ? 'Click the opposite corner (left to right: window, right to left: crossing). Esc cancels.' : 'Click to select (Shift adds, Option/Ctrl removes). Click empty space twice for a window, or press and drag for a lasso. Double-click a group to edit it.'; }
  down(e) {
    if (this.mode === 'click') { this.finishRect(e); this.eatUp = true; return; }
    this.start = { x: e.x, y: e.y }; this.mode = 'pending'; this.onEmpty = !this.app.pickEntity(e.x, e.y);
  }
  move(e) {
    if (this.mode === 'click') { this.app.ui.selBox(this.start, e); return; }
    if (this.mode === 'pending' && (Math.abs(e.x - this.start.x) > 5 || Math.abs(e.y - this.start.y) > 5)) { this.mode = 'lasso'; this.cross = e.x < this.start.x; this.path = [this.start]; }
    if (this.mode === 'lasso') { const l = this.path[this.path.length - 1]; if (Math.hypot(e.x - l.x, e.y - l.y) > 3) this.path.push({ x: e.x, y: e.y }); this.app.ui.selLasso([...this.path, { x: e.x, y: e.y }], this.cross); return; }
    if (!this.start) this.app.hoverEntity(e);
  }
  apply(items, e) {
    const app = this.app;
    const rem = e.altKey || e.ctrlKey; if (!rem && !e.shiftKey) app.clearSel(false);
    for (const it of items) app.selItem(it, rem ? 'remove' : 'add');
    app.selChanged();
  }
  finishRect(e) {
    const app = this.app; const a = this.start; const small = Math.abs(e.x - a.x) < 4 && Math.abs(e.y - a.y) < 4;
    const items = small ? [] : app.boxSelect(a, e, e.x < a.x);
    this.reset();
    if (small) { if (app.selCount() === 0 && app.ctxPath.length) app.exitContext(); else app.clearSel(); } // two clicks in one spot: like clicking away
    else this.apply(items, e);
    app.ui.status();
  }
  up(e) {
    const app = this.app;
    if (this.eatUp) { this.eatUp = false; return; }
    if (this.mode === 'lasso') { const pts = this.path.length > 2 ? this.path : null; const cross = this.cross; this.reset(); if (pts) this.apply(app.regionSelect(pts, cross), e); return; }
    if (this.mode !== 'pending') return;
    const rem = e.altKey || e.ctrlKey, toggle = e.shiftKey;
    const now = performance.now();
    this.clicks = now - (this.lastT || 0) < 380 ? (this.clicks || 1) + 1 : 1; this.lastT = now;
    const it = app.pickEntity(e.x, e.y);
    if (!it) { this.mode = 'click'; app.ui.selBox(this.start, e); app.ui.status(); return; } // empty space: start a window
    this.reset();
    if (this.clicks === 3) { app.selectConnected(it); return; }
    if (!rem && !toggle) app.clearSel(false); app.selItem(it, toggle ? 'toggle' : rem ? 'remove' : 'add'); app.selChanged();
  }
  key(e) { if (e.key === 'Escape' && this.mode) { this.reset(); this.app.ui.status(); return true; } return false; }
  dbl(e) {
    const app = this.app; const it = app.pickEntity(e.x, e.y); if (!it) return;
    if (it.type === 'inst') {
      const d = app.model.def(app.ctxDef().insts.find((i) => i.id === it.id)?.def);
      if (d?.kind === 'drawing') { app.enterDrawing(it.id, e); return; }
      if (d?.kind === 'plant') return;
      app.enterContext(it.id); return;
    }
    const mesh = app.ctxDef().mesh;
    if (it.type === 'face') {
      const f = mesh.f.get(it.id); app.clearSel(false); app.sel.faces.add(it.id);
      for (const L of mesh.loops(f)) L.forEach((a, i) => app.sel.edges.add(ekey(a, L[(i + 1) % L.length])));
    } else if (it.type === 'edge') {
      app.clearSel(false); app.sel.edges.add(it.key);
      for (const fid of mesh.edgeFaces().get(it.key) || []) app.sel.faces.add(fid);
    }
    app.selChanged();
  }
}

// ============ Line ============
class LineTool extends Tool {
  reset() { this.start = null; this.inf = null; this.view.setPreview(); }
  get busy() { return !!this.start; }
  status() { return this.start ? 'Click the end point, or type a length and press Enter. Arrow keys lock an axis. Esc to stop.' : 'Click to start a line. Lines that close a loop make a face.'; }
  move(e) {
    const inf = this.inf = this.app.infer(e, { from: this.start });
    this.app.ui.marker(inf);
    if (this.start) {
      const col = inf.type === 'axis' ? inf.color : '#111';
      this.view.setPreview([{ a: this.start, b: inf.p, color: col, width: 2 }]);
      this.app.ui.vcbShow(formatLength(this.start.distanceTo(inf.p)));
    }
  }
  click(e) {
    const inf = this.app.infer(e, { from: this.start });
    if (!this.start) { this.start = inf.p.clone(); return; }
    this.commit(inf.p);
  }
  commit(p) {
    if (p.distanceTo(this.start) < 1e-3) return;
    const app = this.app; app.begin('Line');
    const def = app.ctxDef(); const m = def.mesh;
    const a = m.addPoint(app.toLocal(this.start)), b = m.addPoint(app.toLocal(p));
    const keys = m.addEdge(a, b);
    const made = m.heal(keys, app.eyeLocal());
    app.changed(def);
    this.start = made.length ? null : p.clone();
    this.view.setPreview();
  }
  vcb(t) {
    if (!this.start || !this.inf) return false;
    const L = parseLength(t); if (L == null) return false;
    const d = this.inf.p.clone().sub(this.start); if (d.lengthSq() < 1e-9) return false;
    this.commit(this.start.clone().addScaledVector(d.normalize(), L)); return true;
  }
  key(e) { if (e.key === 'Escape' && this.start) { this.reset(); return true; } return false; }
}

// ============ Rectangle ============
class RectTool extends Tool {
  reset() { this.c1 = null; this.view.setPreview(); }
  get busy() { return !!this.c1; }
  status() { return this.c1 ? 'Click the opposite corner, or type width, depth (e.g. 8\',4\') and press Enter. Arrow keys put it in a plane: → red, ← green, ↑ blue (again to release).' : 'Click the first corner. Draws on the face under the cursor, or the ground. Arrow keys pick a plane.'; }
  vcbLabel() { return 'Dimensions'; }
  corners(p) {
    const d = p.clone().sub(this.c1); const du = d.dot(this.u), dv = d.dot(this.v);
    this.du = du; this.dv = dv;
    return [this.c1.clone(), this.c1.clone().addScaledVector(this.u, du), this.c1.clone().addScaledVector(this.u, du).addScaledVector(this.v, dv), this.c1.clone().addScaledVector(this.v, dv)];
  }
  setPlane(n, b) { this.n = n.clone().normalize(); const B = b || planeBasis(this.n); this.u = B.u; this.v = B.v; }
  // which plane the rectangle lies in, decided as the cursor moves:
  //  - an arrow-key lock wins (its axis is the rectangle's normal), and can be pressed at any time
  //  - started on a corner or edge (not inside a face): it follows whichever face the cursor is over that passes
  //    through the first corner, so a rectangle started on a box's top corner goes down the side when you move there
  //  - otherwise the face (or ground) it was started on
  plane(e) {
    const app = this.app;
    if (app.lock) { if (this._lockN !== app.lock) { this._lockN = app.lock; this.setPlane(axisInfo(app.lock).d); } return; }
    if (this._lockN) { this._lockN = null; this.setPlane(this.n0, this.b0); }
    if (!this.floating) return;
    const inf = app.infer(e); const h = inf.hit;
    if (h?.normal && Math.abs(this.c1.clone().sub(h.point).dot(h.normal)) < Math.max(1e-3, app.view.pixelWorld(this.c1) * 3)) {
      const n = h.normal.clone().normalize(); if (!this.n || Math.abs(n.dot(this.n)) < 0.9999) this.setPlane(n, faceBasis(app, { ...inf, p: this.c1 }, n));
    }
  }
  move(e) {
    if (!this.c1) { const inf = this.app.infer(e); this.app.ui.marker(inf); return; }
    this.plane(e);
    const { p, inf } = planePoint(this.app, e, this.n, this.c1, { noLock: !!this.app.lock }) /* an arrow key picks the plane here, not an axis line */;
    this.app.ui.marker(inf);
    const c = this.corners(p);
    const sq = Math.abs(Math.abs(this.du) - Math.abs(this.dv)) < Math.max(Math.abs(this.du), Math.abs(this.dv)) * 0.015;
    const segs = polySegs(c, true);
    if (sq) segs.push({ a: c[0], b: c[2], color: '#c026d3', width: 1, dash: true });
    this.view.setPreview(segs, [{ pts: c }]);
    this.app.ui.vcbShow(`${formatLength(Math.abs(this.du))}, ${formatLength(Math.abs(this.dv))}`);
    if (sq) this.app.ui.tip('Square', e);
  }
  click(e) {
    if (!this.c1) {
      const inf = this.app.infer(e);
      this.c1 = inf.p.clone(); const n = planeNormalFor(this.app, inf); const b = faceBasis(this.app, inf, n) || planeBasis(n);
      this.n0 = n.clone(); this.b0 = b; this._lockN = null; this.setPlane(n, b);
      this.floating = !this.app.lock && inf.type !== 'face'; // a corner or an edge: the plane follows the cursor
      return;
    }
    this.plane(e);
    const { p } = planePoint(this.app, e, this.n, this.c1, { noLock: !!this.app.lock });
    this.commit(this.corners(p));
  }
  commit(c) {
    if (Math.abs(this.du) < 1e-3 || Math.abs(this.dv) < 1e-3) return;
    const app = this.app; app.begin('Rectangle');
    const def = app.ctxDef(); const m = def.mesh;
    const { keys } = m.addPolyline(c.map((p) => app.toLocal(p)), true);
    m.heal(keys, app.eyeLocal());
    app.changed(def); this.reset();
  }
  vcb(t) {
    if (!this.c1) return false;
    const [a, b] = splitVals(t); const w = parseLength(a), h = parseLength(b ?? a);
    if (w == null || h == null) return false;
    const su = Math.sign(this.du || 1), sv = Math.sign(this.dv || 1);
    const p = this.c1.clone().addScaledVector(this.u, w * su).addScaledVector(this.v, h * sv);
    this.commit(this.corners(p)); return true;
  }
  key(e) { if (e.key === 'Escape' && this.c1) { this.reset(); return true; } return false; }
}

// ============ Circle / Polygon ============
class CircleTool extends Tool {
  constructor(app) { super(app); this.segs = 24; }
  reset() { this.c = null; this.view.setPreview(); }
  get busy() { return !!this.c; }
  status() { return this.c ? `Click to set the radius, or type it. Type 12s for 12 sides (now ${this.segs}).` : `Click the center. Type a number followed by s to set sides (now ${this.segs}).`; }
  vcbLabel() { return this.c ? 'Radius' : 'Sides'; }
  pts(p) { const r = p.distanceTo(this.c); return { r, pts: circlePoints(this.c, this.n, r, this.segs, p.clone().sub(this.c)) }; }
  move(e) {
    if (!this.c) { const inf = this.app.infer(e); this.app.ui.marker(inf); this.protractor(inf); return; }
    const { p, inf } = planePoint(this.app, e, this.n, this.c);
    this.app.ui.marker(inf); this.last = p;
    const { r, pts } = this.pts(p);
    this.view.setPreview([...polySegs(pts, true), { a: this.c, b: p, color: '#666', width: 1, dash: true }], [{ pts }]);
    this.app.ui.vcbShow(formatLength(r));
  }
  protractor(inf) {
    const n = planeNormalFor(this.app, inf); const r = this.view.pixelWorld(inf.p) * 18;
    this.view.setPreview(polySegs(circlePoints(inf.p, n, r, 24), true, '#2c56d6', 1));
  }
  click(e) {
    if (!this.c) { const inf = this.app.infer(e); this.c = inf.p.clone(); this.n = planeNormalFor(this.app, inf); return; }
    const { p } = planePoint(this.app, e, this.n, this.c); this.commit(p);
  }
  commit(p, rOverride) {
    const app = this.app;
    let { pts, r } = this.pts(p);
    if (rOverride) { pts = circlePoints(this.c, this.n, rOverride, this.segs, p.clone().sub(this.c)); r = rOverride; }
    if (r < 1e-3) return;
    app.begin('Circle'); const def = app.ctxDef();
    const { keys } = def.mesh.addPolyline(pts.map((q) => app.toLocal(q)), true, { curve: curveId++ });
    def.mesh.heal(keys, app.eyeLocal()); app.changed(def); this.reset();
  }
  vcb(t) {
    const m = t.trim().match(/^(\d+)\s*s$/i);
    if (m) { this.segs = Math.max(3, Math.min(360, +m[1])); this.app.ui.status(); return true; }
    if (!this.c) return false;
    const r = parseLength(t); if (r == null || r <= 0) return false;
    const dir = this.last && this.last.distanceTo(this.c) > 1e-6 ? this.last : this.c.clone().add(planeBasis(this.n).u);
    this.commit(dir, r); return true;
  }
  key(e) { if (e.key === 'Escape' && this.c) { this.reset(); return true; } return false; }
}

// ============ Arc (2-point) ============
class ArcTool extends Tool {
  constructor(app) { super(app); this.segs = 12; }
  reset() { this.a = null; this.b = null; this.view.setPreview(); }
  get busy() { return !!this.a; }
  status() { return !this.a ? 'Click the start of the arc.' : !this.b ? 'Click the end of the arc, or type the chord length.' : 'Move to set the bulge and click, or type the bulge distance. Type 8s for 8 segments.'; }
  vcbLabel() { return this.b ? 'Bulge' : 'Length'; }
  arcPts(m) {
    const a = this.a, b = this.b; const chord = b.clone().sub(a); const L = chord.length(); const cu = chord.clone().normalize();
    const M = a.clone().add(b).multiplyScalar(0.5);
    let w = m.clone().sub(M); w.sub(cu.clone().multiplyScalar(w.dot(cu)));
    let s = w.length();
    if (s < 1e-6) return { pts: [a, b], s: 0 };
    w.divideScalar(s);
    const R = (L * L / 4 + s * s) / (2 * s);
    const C = M.clone().addScaledVector(w, s - R);
    const ua = a.clone().sub(C).normalize();
    const sweep = 2 * Math.acos(Math.max(-1, Math.min(1, (R - s) / R)));
    const toward = w.clone().sub(ua.clone().multiplyScalar(ua.dot(w)));
    const v = toward.lengthSq() > 1e-12 ? toward.normalize() : chord.clone().normalize();
    const N = Math.max(2, Math.round(this.segs * sweep / Math.PI));
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * sweep;
      pts.push(C.clone().addScaledVector(ua, R * Math.cos(t)).addScaledVector(v, R * Math.sin(t)));
    }
    pts[pts.length - 1] = b.clone();
    return { pts, s, w, M };
  }
  move(e) {
    if (!this.a) { this.app.ui.marker(this.app.infer(e)); return; }
    if (!this.b) {
      const inf = this.app.infer(e, { from: this.a }); this.app.ui.marker(inf); this.cur = inf.p;
      this.view.setPreview([{ a: this.a, b: inf.p, color: inf.type === 'axis' ? inf.color : '#111', width: 2 }]);
      this.app.ui.vcbShow(formatLength(this.a.distanceTo(inf.p))); return;
    }
    const { p, inf } = planePoint(this.app, e, this.n, this.a); this.app.ui.marker(inf);
    const r = this.arcPts(p); this.lastArc = r;
    this.view.setPreview(polySegs(r.pts, false));
    this.app.ui.vcbShow(formatLength(r.s));
  }
  click(e) {
    if (!this.a) { const inf = this.app.infer(e); this.a = inf.p.clone(); this.n0 = planeNormalFor(this.app, inf); return; }
    if (!this.b) { const inf = this.app.infer(e, { from: this.a }); if (inf.p.distanceTo(this.a) < 1e-3) return; this.setB(inf.p); return; }
    const { p } = planePoint(this.app, e, this.n, this.a); this.commit(this.arcPts(p));
  }
  setB(p) {
    this.b = p.clone(); const ch = this.b.clone().sub(this.a).normalize();
    let n = this.n0.clone(); if (Math.abs(n.dot(ch)) > 0.99) n = this.view.viewDir().negate();
    n.sub(ch.clone().multiplyScalar(n.dot(ch))).normalize(); this.n = n;
  }
  commit(r) {
    if (!r || r.pts.length < 3) return;
    const app = this.app; app.begin('Arc'); const def = app.ctxDef();
    const { keys } = def.mesh.addPolyline(r.pts.map((q) => app.toLocal(q)), false, { curve: curveId++ });
    def.mesh.heal(keys, app.eyeLocal()); app.changed(def); this.reset();
  }
  vcb(t) {
    const m = t.trim().match(/^(\d+)\s*s$/i);
    if (m) { this.segs = Math.max(2, Math.min(180, +m[1])); return true; }
    const L = parseLength(t); if (L == null) return false;
    if (this.a && !this.b && this.cur) { const d = this.cur.clone().sub(this.a).normalize(); this.setB(this.a.clone().addScaledVector(d, L)); return true; }
    if (this.b && this.lastArc && this.lastArc.w) { this.commit(this.arcPts(this.lastArc.M.clone().addScaledVector(this.lastArc.w, L))); return true; }
    return false;
  }
  key(e) { if (e.key === 'Escape' && this.a) { this.reset(); return true; } return false; }
}

// ============ Push/Pull ============
class PushPullTool extends Tool {
  activate() { this.keep = false; super.activate(); }
  reset() { this.op = null; this.view.setPreview(); }
  get busy() { return !!this.op; }
  status() { const k = this.keep ? ' Option: adding a new section (the face stays put).' : ' Option adds a new section instead of moving the face.'; return (this.op ? 'Move to set the distance and click, or type a distance. Snap to any point to match its height.' : this.app.sel.faces.size ? 'Click to push or pull the selected face, or type a distance. Clear the selection to pick another face.' : 'Click a face to push or pull it. Double-click a face to repeat the last distance.') + k; }
  vcbLabel() { return 'Distance'; }
  move(e) {
    const app = this.app;
    if (!this.op) {
      // a face selected beforehand is the one that gets pushed; hovering only highlights faces when nothing is selected
      const pre = this.preselected(e);
      const h = this.hover = pre || app.pickCtxFace(e.x, e.y);
      app.setHoverFace(h && !pre ? h.fid : null);
      this.grab = h ? this.grabPoint(h, e) : null;
      // a node where the face will be grabbed: a corner when you're near one, otherwise the spot on the surface
      app.ui.marker(this.grab ? (this.grab.corner ? { type: 'endpoint', p: this.grab.p, color: '#16a34a', label: 'Corner' } : { type: 'face', p: this.grab.p, color: '#1d63ff', label: 'On face' }) : null);
      this.view.setPreview(this.grab ? nodeSegs(this.view, this.grab.p, this.grab.corner ? '#16a34a' : '#1d63ff') : []);
      return;
    }
    const op = this.op;
    const inf = app.infer(e, { from: op.p0, lock: op.n, verts: op.verts, edges: op.edges });
    app.ui.marker(inf.snap ? { ...inf.snap, label: inf.snap.label, color: inf.snap.color } : null);
    const t = inf.p.clone().sub(op.p0).dot(op.n);
    this.apply(t);
  }
  // the selected face (the one under the cursor if several are selected), with the point on its plane under the cursor
  preselected(e) {
    const app = this.app; const mesh = app.ctxDef().mesh; const ids = [...app.sel.faces].filter((f) => mesh.f.has(f)); if (!ids.length) return null;
    const node = app.ctxNode(); if (!node) return null;
    const under = app.pickCtxFace(e.x, e.y);
    const fid = under && ids.includes(under.fid) ? under.fid : ids[0];
    const nm = new THREE.Matrix3().getNormalMatrix(node.world); const n = mesh.faceNormal(mesh.f.get(fid)).applyMatrix3(nm).normalize();
    let point = under && under.fid === fid ? under.point.clone() : null;
    if (!point) { const c = mesh.faceCenter(fid).applyMatrix4(node.world); point = rayPlane(this.view, e, n, c) || c; }
    return { node, fid, point, normal: n, back: under && under.fid === fid ? under.back : false, pre: true };
  }
  grabPoint(h, e) {
    const mesh = h.node.def.mesh; const f = mesh.f.get(h.fid); let best = null, bd = 12;
    for (const vid of mesh.loops(f).flat()) {
      const w = mesh.P(vid).clone().applyMatrix4(h.node.world); const s = this.view.toScreen(w); if (s.behind) continue;
      const d = Math.hypot(s.x - e.x, s.y - e.y); if (d < bd) { bd = d; best = w; }
    }
    return best ? { p: best, corner: true } : { p: h.point.clone(), corner: false };
  }
  apply(t) {
    const op = this.op; const app = this.app;
    op.t = t;
    op.def.mesh = op.start.clone();
    const a = app.toLocal(op.p0), b = app.toLocal(op.p0.clone().addScaledVector(op.n, t));
    const nl = op.def.mesh.faceNormal(op.fid);
    op.dl = b.sub(a).dot(nl);
    op.def.mesh.pushPull(op.fid, op.dl, { keep: this.keep });
    app.changed(op.def, true);
    const cur = op.p0.clone().addScaledVector(op.n, t); const col = op.corner ? '#16a34a' : '#1d63ff';
    this.view.setPreview([{ a: op.p0, b: cur, color: '#666', width: 1, dash: true }, ...nodeSegs(this.view, op.p0, '#9aa0a6', 3), ...nodeSegs(this.view, cur, col)]);
    app.ui.vcbShow(formatLength(t));
  }
  click(e) {
    const app = this.app;
    if (!this.op) {
      const h = this.preselected(e) || this.hover || app.pickCtxFace(e.x, e.y); if (!h) return;
      const g = this.grab || this.grabPoint(h, e);
      app.begin('Push/Pull');
      const def = h.node.def; const f = def.mesh.f.get(h.fid);
      const fv = new Set(def.mesh.loops(f).flat());
      const n = h.normal.clone(); if (h.back) { /* pulling from the back side still uses the face normal */ }
      this.op = { def, start: def.mesh.clone(), fid: h.fid, p0: g.p.clone(), corner: g.corner, n, t: 0,
        verts: this.view.worldVerts.filter((v) => !(v.node === h.node && fv.has(v.vid))),
        edges: this.view.worldEdges.filter((ed) => !(ed.node === h.node && (fv.has(def.mesh.e.get(ed.key)?.a) || fv.has(def.mesh.e.get(ed.key)?.b)))) };
      app.setHoverFace(null); this.apply(0);
      return;
    }
    this.finish();
  }
  finish() {
    const op = this.op; if (!op) return;
    if (Math.abs(op.t) < 1e-4) { op.def.mesh = op.start; this.app.model.dropCheckpoint(); this.app.changed(op.def); }
    else this.last = { def: op.def, start: op.start, fid: op.fid, n: op.n, dist: op.t, dl: op.dl, keep: this.keep };
    this.reset();
  }
  vcb(t) {
    let L = parseLength(t); if (L == null) return false;
    if (this.op) { this.apply(this.op.t < -1e-6 ? -L : L); this.finish(); return true; }
    if (this.app.sel.faces.size && this.app.mouse) { this.click(this.app.mouse); if (this.op) { this.apply(L); this.finish(); return true; } }
    if (this.last) {
      const l = this.last; if (l.dist < 0) L = -L; l.def.mesh = l.start.clone();
      const k = l.dist ? L / l.dist : 1; l.def.mesh.pushPull(l.fid, l.dl * k, { keep: l.keep }); l.dist = L; l.dl *= k;
      this.app.changed(l.def); return true;
    }
    return false;
  }
  dbl(e) {
    if (!this.last) return;
    const h = this.app.pickCtxFace(e.x, e.y); if (!h) return;
    if (this.op) { this.op.def.mesh = this.op.start; this.app.model.dropCheckpoint(); this.op = null; }
    this.app.begin('Push/Pull');
    const def = h.node.def; const start = def.mesh.clone();
    def.mesh.pushPull(h.fid, this.last.dl, { keep: this.last.keep });
    this.last = { ...this.last, def, start, fid: h.fid };
    this.app.changed(def);
  }
  key(e) {
    if (e.key === 'Alt' || e.key === 'Control') { this.keep = !this.keep; if (this.op) this.apply(this.op.t); this.app.ui.status(); this.app.ui.toast(this.keep ? 'Push/Pull: add a new section' : 'Push/Pull: move the face'); return true; }
    if (e.key === 'Escape' && this.op) { this.op.def.mesh = this.op.start; this.app.model.dropCheckpoint(); this.app.changed(this.op.def); this.reset(); return true; }
    return false;
  }
}

// ============ Move / Copy ============
class TransformBase extends Tool {
  reset() { this.op = null; this.copyMode = false; this.view.setPreview(); }
  get busy() { return !!this.op; }
  ensureSelection(e) {
    const app = this.app;
    if (app.selCount()) return true;
    const it = app.pickEntity(e.x, e.y); if (!it) return false;
    app.selItem(it, 'add'); if (it.type === 'face') { const f = app.ctxDef().mesh.f.get(it.id); app.ctxDef().mesh.loops(f).forEach((L) => L.forEach((a, i) => app.sel.edges.add(ekey(a, L[(i + 1) % L.length])))); }
    app.selChanged(); this.autoSel = true; return true;
  }
  hover(e) { if (!this.app.selCount()) this.app.hoverEntity(e); }
  startOp(label, copy) {
    const app = this.app; app.begin(label);
    const origSel = { faces: new Set(app.sel.faces), edges: new Set(app.sel.edges), insts: new Set(app.sel.insts) };
    const def = app.ctxDef(); const mesh = def.mesh;
    if (copy) {
      const nsel = { faces: new Set(), edges: new Set(), insts: new Set() };
      const r = mesh.copyInto(mesh, { faces: [...app.sel.faces], edges: [...app.sel.edges] });
      r.faces.forEach((f) => nsel.faces.add(f)); r.edges.forEach((k) => nsel.edges.add(k));
      for (const id of app.sel.insts) { const inst = def.insts.find((i) => i.id === id); const c = this.model.cloneInst(inst); def.insts.push(c); nsel.insts.add(c.id); }
      app.sel = nsel; app.changed(def);
    }
    const insts = def.insts.filter((i) => app.sel.insts.has(i.id));
    const verts = mesh.vertsOf({ faces: app.sel.faces, edges: app.sel.edges });
    const ctxKey = app.ctxPath.join('/');
    const movingPaths = insts.map((i) => [...app.ctxPath, i.id].join('/'));
    const skip = (x) => { const pk = x.node.path.join('/'); if (pk === ctxKey) return x.vid ? verts.has(x.vid) : verts.has(mesh.e.get(x.key)?.a) || verts.has(mesh.e.get(x.key)?.b); return movingPaths.some((m) => pk === m || pk.startsWith(m + '/')); };
    this.op = { def, copy, label, origSel, insts, instOrig: insts.map((i) => i.m.clone()), verts, vertOrig: new Map([...verts].map((v) => [v, mesh.P(v).clone()])), sel: { faces: new Set(app.sel.faces), edges: new Set(app.sel.edges), insts: new Set(app.sel.insts) },
      snapVerts: this.view.worldVerts.filter((v) => !skip(v)), snapEdges: this.view.worldEdges.filter((ed) => !skip(ed)) };
    // what's being moved never hides the points you're aligning to
    const movingFaces = new Set(app.sel.faces);
    this.op.faceFilter = (node, fid) => { const pk = node.path.join('/'); if (movingPaths.some((m) => pk === m || pk.startsWith(m + '/'))) return false; return !(pk === ctxKey && movingFaces.has(fid)); };
  }
  applyLocal(M) {
    const op = this.op; const mesh = op.def.mesh;
    op.insts.forEach((inst, i) => inst.m.copy(M.clone().multiply(op.instOrig[i])));
    for (const [v, p] of op.vertOrig) mesh.P(v).copy(p).applyMatrix4(M);
    op.M = M;
    this.app.changed(op.def, true);
  }
  worldToLocalM(Mw) { const app = this.app; return app.ctxInv().multiply(Mw).multiply(app.ctxWorld()); }
  finishOp() {
    const op = this.op; if (!op) return;
    const mesh = op.def.mesh;
    const loose = !op.sel.faces.size && op.sel.edges.size ? edgePositions(mesh, op.sel.edges) : null;
    if (op.verts.size) mesh.weld([...op.verts]);
    // moved/copied loose edges split the edges and faces they land on, like drawn lines
    if (loose) mesh.integrate(edgesAt(mesh, loose), this.app.eyeLocal());
    if (op.M && op.M.determinant() < 0) for (const fid of op.sel.faces) { const f = mesh.f.get(fid); if (f) { f.outer.reverse(); f.holes.forEach((h) => h.reverse()); } }
    this.app.changed(op.def);
    this.last = { ...op };
    this.op = null; this.view.setPreview();
    if (this.autoSel) { this.app.clearSel(); this.autoSel = false; }
  }
  // Option/Ctrl mid-operation: switch between moving the selection and moving a copy of it
  toggleCopy() {
    const op = this.op; if (!op) return;
    const M = op.M ? op.M.clone() : new THREE.Matrix4(); const keep = { base: op.base, ang: op.ang };
    const label = op.copy ? op.label.replace(/ ?copy$/i, '').replace(/^Copy$/, 'Move') : (op.label === 'Move' ? 'Copy' : op.label + ' copy');
    const origSel = op.origSel; const wasCopy = op.copy;
    if (wasCopy) { this.cancelOp(); this.app.sel = { faces: new Set(origSel.faces), edges: new Set(origSel.edges), insts: new Set(origSel.insts) }; }
    else { this.applyLocal(new THREE.Matrix4()); this.app.model.dropCheckpoint(); this.op = null; }
    this.startOp(label, !wasCopy);
    Object.assign(this.op, keep); if (!wasCopy) this.op.origSel = origSel;
    this.applyLocal(M);
    this.app.ui.status(); this.app.ui.toast(wasCopy ? 'Moving instead of copying' : 'Copying instead of moving');
    if (this.app.mouse) this.move(this.app.mouse);
  }
  cancelOp() {
    const op = this.op; if (!op) return;
    this.app.model.undo(); this.app.model.redoStack.pop();
    this.app.reloadFromModel();
    this.op = null; this.view.setPreview();
  }
  // replicate the last copy: n copies (array) or divide
  array(t) {
    const m = t.trim().match(/^(?:\*?\s*(\d+)\s*[x*]|[x*]\s*(\d+)|\/\s*(\d+))$/i);
    if (!m || !this.last || !this.last.copy) return false;
    const n = +(m[1] || m[2] || m[3]); const divide = !!m[3];
    if (n < 2 && !divide) return false;
    const app = this.app; const L = this.last; const def = L.def; const mesh = def.mesh;
    app.begin('Array');
    let step = L.M.clone();
    if (divide) {
      const inv = new THREE.Matrix4();
      step = this.fraction(L, 1 / n);
      // move the copy back to the first division
      const back = step.clone().multiply(inv.copy(L.M).invert());
      L.insts.forEach((inst) => inst.m.premultiply(back));
      for (const v of L.verts) mesh.P(v).applyMatrix4(back);
    }
    const count = divide ? n - 1 : n - 1;
    let acc = step.clone();
    for (let k = 1; k <= count; k++) {
      const r = mesh.copyInto(mesh, { faces: [...L.sel.faces], edges: [...L.sel.edges] }, acc);
      if (!L.sel.faces.size && r.edges.length) weldIntegrate(mesh, r.edges, app.eyeLocal());
      for (const inst of L.insts) { const c = this.model.cloneInst(inst); c.m = acc.clone().multiply(inst.m); def.insts.push(c); }
      acc = acc.clone().multiply(step);
    }
    app.changed(def); return true;
  }
}

class MoveTool extends TransformBase {
  status() { return this.op ? 'Click to place, or type a distance. Arrow keys lock an axis. After a copy, type 5x for an array or /5 to divide.' : `Click a point to move from${this.copyMode ? ' (copying)' : ''}. Hold Option/Ctrl or tap it to copy.`; }
  vcbLabel() { return 'Distance'; }
  move(e) {
    if (!this.op) { this.hover(e); const inf = this.app.infer(e); this.app.ui.marker(grabMarker(inf)); this.view.setPreview(inf.type === 'ground' ? [] : nodeSegs(this.view, inf.p, grabColor(inf))); return; }
    const op = this.op;
    const inf = this.app.infer(e, { from: op.base, verts: op.snapVerts, edges: op.snapEdges, faceFilter: op.faceFilter });
    const d = inf.p.clone().sub(op.base); op.delta = d;
    this.applyLocal(this.worldToLocalM(new THREE.Matrix4().makeTranslation(d.x, d.y, d.z)));
    const segs = [{ a: op.base, b: inf.p, color: inf.type === 'axis' ? inf.color : '#666', width: 1, dash: true }, ...nodeSegs(this.view, op.base, '#9aa0a6', 3)];
    if (inf.locked && inf.snap) {
      // locked to an axis and lined up with a point on something else: show that point and the alignment line
      segs.push(...nodeSegs(this.view, inf.snap.p, grabColor(inf.snap)), { a: inf.snap.p, b: inf.p, color: inf.color, width: 1.2, dash: true, top: true }, ...nodeSegs(this.view, inf.p, inf.color));
      const what = { endpoint: 'endpoint', midpoint: 'midpoint', origin: 'origin', guidept: 'guide point', intersection: 'intersection', apparent: 'apparent intersection', center: 'center', perpendicular: 'perpendicular' }[inf.snap.type] || 'point';
      this.app.ui.marker({ ...inf, label: `${inf.label}, lined up with ${what}` });
    } else { segs.push(...nodeSegs(this.view, inf.p, grabColor(inf))); this.app.ui.marker(inf); }
    this.view.setPreview(segs);
    this.app.ui.vcbShow(formatLength(d.length()));
  }
  click(e) {
    if (!this.op) {
      if (!this.ensureSelection(e)) return;
      const inf = this.app.infer(e);
      this.startOp(this.copyMode || e.altKey || e.ctrlKey ? 'Copy' : 'Move', this.copyMode || e.altKey || e.ctrlKey);
      this.op.base = inf.p.clone(); this.app.clearHover(); return;
    }
    this.finishOp();
  }
  startWithBase(base) { this.startOp('Paste', false); this.op.base = base.clone(); this.op.copy = true; }
  fraction(L, k) { const d = L.delta.clone().multiplyScalar(k); return this.worldToLocalM(new THREE.Matrix4().makeTranslation(d.x, d.y, d.z)); }
  vcb(t) {
    if (this.array(t)) return true;
    const L = parseLength(t); if (L == null) return false;
    if (this.op && this.op.delta && this.op.delta.lengthSq() > 1e-9) {
      const d = this.op.delta.clone().normalize().multiplyScalar(L); this.op.delta = d;
      this.applyLocal(this.worldToLocalM(new THREE.Matrix4().makeTranslation(d.x, d.y, d.z))); this.finishOp(); return true;
    }
    return false;
  }
  key(e) {
    if ((e.key === 'Alt' || e.key === 'Control') && !this.op) { this.copyMode = !this.copyMode; this.app.ui.status(); return true; }
    if ((e.key === 'Alt' || e.key === 'Control') && this.op) { this.toggleCopy(); return true; }
    if (e.key === 'Escape' && this.op) { this.cancelOp(); return true; }
    return false;
  }
}

class RotateTool extends TransformBase {
  status() { return !this.op ? (this.c ? 'Click to set the start of the angle.' : 'Click to place the protractor (on a face, or arrow keys to choose the axis).') : 'Click to set the angle, or type degrees. Snaps every 15°. After a copy, type 6x for a radial array.'; }
  vcbLabel() { return 'Angle'; }
  reset() { super.reset(); this.c = null; this.r0 = null; this.p1 = null; }
  prot(c, n, ref) {
    const r = this.view.pixelWorld(c) * 46; const b = planeBasis(n); const u = ref || b.u; const v = n.clone().cross(u).normalize();
    const segs = polySegs(circlePoints(c, n, r, 48, u), true, '#2c56d6', 1.4);
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; const d = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a)); segs.push({ a: c.clone().addScaledVector(d, r * (i % 6 ? 0.88 : 0.78)), b: c.clone().addScaledVector(d, r), color: '#2c56d6', width: 1 }); }
    return segs;
  }
  move(e) {
    const app = this.app;
    if (!this.c) { this.hover(e); const inf = app.infer(e); app.ui.marker(grabMarker(inf)); const n = planeNormalFor(app, inf); this.view.setPreview([...this.prot(inf.p, n), ...nodeSegs(this.view, inf.p, grabColor(inf))]); return; }
    if (!this.r0 && app.lock) this.n = axisInfo(app.lock).d.clone();
    if (!this.r0) { const { p, inf } = planePoint(app, e, this.n, this.c, { noLock: true }); app.ui.marker(grabMarker(inf)); this.view.setPreview([...this.prot(this.c, this.n), { a: this.c, b: p, color: '#111', width: 1.5, dash: true }, ...nodeSegs(this.view, this.c, '#e2701c'), ...nodeSegs(this.view, POINTY.has(inf.type) ? inf.p : p, grabColor(inf))]); return; }
    // aim at something real (an axis, an endpoint on another object…) and that wins; the 15° steps only apply to a free drag
    const op = this.op;
    const { p, inf } = planePoint(app, e, this.n, this.c, { noLock: true, verts: op.snapVerts, edges: op.snapEdges, faceFilter: op.faceFilter }); app.ui.marker(inf);
    const r = p.clone().sub(this.c); r.addScaledVector(this.n, -r.dot(this.n)); if (r.lengthSq() < 1e-9) return; r.normalize();
    let ang = Math.atan2(this.n.dot(this.r0.clone().cross(r)), this.r0.dot(r));
    const precise = POINTY.has(inf.type) || inf.type === 'axis';
    if (!precise) { const deg = THREE.MathUtils.radToDeg(ang); const snap = Math.round(deg / 15) * 15; if (Math.abs(deg - snap) < 2.5) ang = THREE.MathUtils.degToRad(snap); }
    this.rotate(ang);
    const rr = this.view.pixelWorld(this.c) * 46;
    // the grabbed point travels with the rotation
    const g = this.p1.clone().sub(this.c).applyAxisAngle(this.n, this.op.ang).add(this.c);
    this.view.setPreview([...this.prot(this.c, this.n, this.r0), { a: this.c, b: this.c.clone().addScaledVector(this.r0, rr), color: '#111', width: 1.5 }, { a: this.c, b: this.c.clone().addScaledVector(r, rr * 1.2), color: '#111', width: 1.5, dash: true },
      ...nodeSegs(this.view, this.c, '#e2701c'), ...nodeSegs(this.view, this.p1, '#9aa0a6', 3), { a: this.c, b: g, color: this.p1c, width: 1, dash: true }, ...nodeSegs(this.view, g, this.p1c)]);
  }
  rotate(ang) {
    this.op.ang = ang;
    const T = new THREE.Matrix4().makeTranslation(this.c.x, this.c.y, this.c.z), Ti = new THREE.Matrix4().makeTranslation(-this.c.x, -this.c.y, -this.c.z);
    const R = new THREE.Matrix4().makeRotationAxis(this.n, ang);
    this.applyLocal(this.worldToLocalM(T.multiply(R).multiply(Ti)));
    this.app.ui.vcbShow((+THREE.MathUtils.radToDeg(ang).toFixed(2)) + '°');
  }
  click(e) {
    const app = this.app;
    if (!this.c) {
      if (!this.ensureSelection(e)) return;
      const inf = app.infer(e); this.c = inf.p.clone(); this.n = planeNormalFor(app, inf); this.copyNext = this.copyMode || e.altKey || e.ctrlKey; app.clearHover(); return;
    }
    if (!this.r0) {
      const { p, inf } = planePoint(app, e, this.n, this.c, { noLock: true }); this.p1 = (POINTY.has(inf.type) ? inf.p : p).clone(); this.p1c = grabColor(inf); const r = p.clone().sub(this.c); r.addScaledVector(this.n, -r.dot(this.n)); if (r.lengthSq() < 1e-9) return;
      this.r0 = r.normalize(); this.startOp(this.copyNext ? 'Rotate copy' : 'Rotate', this.copyNext); this.op.ang = 0; return;
    }
    this.finishRot();
  }
  finishRot() { const c = this.c, n = this.n; this.finishOp(); this.lastC = c; this.lastN = n; this.c = null; this.r0 = null; }
  fraction(L, k) {
    const c = this.lastC, n = this.lastN; const T = new THREE.Matrix4().makeTranslation(c.x, c.y, c.z), Ti = new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z);
    return this.worldToLocalM(T.multiply(new THREE.Matrix4().makeRotationAxis(n, L.ang * k)).multiply(Ti));
  }
  vcb(t) {
    if (this.array(t)) return true;
    const a = parseFloat(t); if (!isFinite(a)) return false;
    if (this.op) { this.rotate(THREE.MathUtils.degToRad(a)); this.finishRot(); return true; }
    return false;
  }
  key(e) {
    if ((e.key === 'Alt' || e.key === 'Control') && !this.op) { this.copyMode = !this.copyMode; this.copyNext = this.copyMode; this.app.ui.status(); return true; }
    if ((e.key === 'Alt' || e.key === 'Control') && this.op) { this.toggleCopy(); return true; }
    if (e.key === 'Escape' && (this.op || this.c)) { if (this.op) this.cancelOp(); this.reset(); return true; }
    return false;
  }
}

// Scale like SketchUp: a box of grips around the selection. Corners scale uniformly, edge midpoints scale two
// axes, face centers one. Shift flips uniform/non-uniform; Option/Ctrl scales about the center instead of the
// opposite grip. Type a factor (1.5), per-axis factors (2,1), a length (8') or -1 to mirror.
const AX_NAME = ['Red', 'Green', 'Blue'];
function gripSegs(view, p, color, px = 4.5) {
  const cam = view.camera; const k = view.pixelWorld(p) * px;
  const r = new V3().setFromMatrixColumn(cam.matrixWorld, 0).multiplyScalar(k), u = new V3().setFromMatrixColumn(cam.matrixWorld, 1).multiplyScalar(k);
  const q = [p.clone().add(r).add(u), p.clone().sub(r).add(u), p.clone().sub(r).sub(u), p.clone().add(r).sub(u)];
  return { segs: q.map((a, i) => ({ a, b: q[(i + 1) % 4], color: '#14532d', width: 1.4, top: true })), fill: { pts: q, color, opacity: 0.95 } };
}
class ScaleTool extends TransformBase {
  status() {
    if (this.op) return `${this.op.uniform ? 'Uniform' : 'Non-uniform'} scale about ${this.op.center ? 'the center' : 'the opposite grip'}. Click to finish, or type a factor (1.5), per-axis factors (2,1), a length (8') or -1 to mirror. Shift: ${this.op.uniform ? 'non-uniform' : 'uniform'}. Option/Ctrl: about the ${this.op.center ? 'opposite grip' : 'center'}.`;
    return this.app.selCount() ? 'Pick a grip: corners scale uniformly, edges two directions, faces one. Option/Ctrl scales about the center, Shift switches uniform.' : 'Select what to scale (or click an object), then pick a grip.';
  }
  vcbLabel() { return 'Scale'; }
  activate() { super.activate(); this.hot = null; this.lastSpec = null; if (this.app.mouse) this.move(this.app.mouse); }
  reset() { super.reset(); this.hot = null; }
  frame() {
    const app = this.app; const def = app.ctxDef(); const W = app.ctxWorld();
    const insts = def.insts.filter((i) => app.sel.insts.has(i.id));
    if (insts.length === 1 && !app.sel.faces.size && !app.sel.edges.size) {
      const b = app.instLocalBox(insts[0]); if (b.isEmpty()) return null;
      return { F: W.clone().multiply(insts[0].m), b };
    }
    const b = new THREE.Box3();
    for (const v of def.mesh.vertsOf({ faces: app.sel.faces, edges: app.sel.edges })) b.expandByPoint(def.mesh.P(v));
    for (const i of insts) { const ib = app.instLocalBox(i); if (!ib.isEmpty()) b.union(ib.applyMatrix4(i.m)); }
    return b.isEmpty() ? null : { F: W.clone(), b };
  }
  // the grips of a frame: idx in {-1,0,1}³, kind by how many (non-flat) axes it moves
  grips(fr) {
    const c = fr.b.getCenter(new V3()), h = fr.b.getSize(new V3()).multiplyScalar(0.5);
    const flat = [h.x < 1e-6, h.y < 1e-6, h.z < 1e-6]; const live = flat.filter((f) => !f).length; const out = [];
    for (const ix of [-1, 0, 1]) for (const iy of [-1, 0, 1]) for (const iz of [-1, 0, 1]) {
      const idx = [ix, iy, iz]; if (idx.some((v, k) => v && flat[k])) continue; const n = idx.filter((v) => v).length; if (!n) continue;
      const loc = new V3(c.x + ix * h.x, c.y + iy * h.y, c.z + iz * h.z);
      out.push({ idx, loc, p: loc.clone().applyMatrix4(fr.F), corner: n === live, axes: [0, 1, 2].filter((k) => idx[k]) });
    }
    return { list: out, c, h, flat };
  }
  gripLabel(g, uniform, center) {
    const about = center ? 'about center' : 'about opposite point';
    if (uniform) return `Uniform scale ${about}`;
    return `${g.axes.map((k) => AX_NAME[k]).join('/')} scale ${about}`;
  }
  drawIdle(e) {
    const fr = this.frame(); if (!fr) { this.view.setPreview(); this.app.ui.marker(null); this.hot = null; return; }
    const G = this.grips(fr); const corners = []; const b = fr.b;
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) corners.push(new V3(x, y, z).applyMatrix4(fr.F));
    const segs = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]].map(([i, j]) => ({ a: corners[i], b: corners[j], color: '#d4a106', width: 1.4, top: true }));
    let hot = null, bd = 10;
    if (e) for (const g of G.list) { const s = this.view.toScreen(g.p); const d = Math.hypot(s.x - e.x, s.y - e.y); if (d < bd) { bd = d; hot = g; } }
    this.hot = hot; const fills = [];
    for (const g of G.list) { const m = gripSegs(this.view, g.p, g === hot ? '#dc2626' : '#22c55e', g === hot ? 5.5 : 4); segs.push(...m.segs); fills.push(m.fill); }
    this.view.setPreview(segs, fills);
    if (hot) { const uni = hot.corner !== !!e?.shiftKey; this.app.ui.marker({ p: hot.p, type: 'endpoint', color: '#dc2626', label: this.gripLabel(hot, uni, !!(e?.altKey || e?.ctrlKey)) }); }
    else this.app.ui.marker(null);
  }
  move(e) {
    this.lastE = e;
    if (!this.op) { if (!this.app.selCount()) this.hover(e); this.drawIdle(e); return; }
    const op = this.op; op.uniform = op.grip.corner !== !!e.shiftKey; op.center = !!(e.altKey || e.ctrlKey);
    const f = this.factorsAt(e); this.scaleBy(f);
  }
  // anchor (box space) and the dragged grip
  anchor(op) { const { c, h } = op.G; return op.center ? c.clone() : new V3(c.x - op.grip.idx[0] * h.x, c.y - op.grip.idx[1] * h.y, c.z - op.grip.idx[2] * h.z); }
  factorsAt(e) {
    const op = this.op; const F = op.fr.F; const a = this.anchor(op); const aw = a.clone().applyMatrix4(F); const gw = op.grip.p;
    const ray = this.view.ray(e.x, e.y).ray;
    // a snapped point (endpoint, midpoint…) on something else wins over the free drag
    const inf = this.app.infer(e, { verts: op.snapVerts, edges: op.snapEdges, faceFilter: op.faceFilter, noLock: true });
    const snapped = ['endpoint', 'midpoint', 'guidept', 'origin', 'intersection', 'apparent', 'center', 'perpendicular'].includes(inf.type) ? inf.p : null; op.snap = snapped ? inf : null;
    const f = [1, 1, 1];
    if (op.uniform || op.grip.axes.length === 1) {
      const dir = gw.clone().sub(aw); const L = dir.length(); if (L < 1e-9) return f; dir.divideScalar(L);
      const P = snapped || closestOnLineToRay(aw, dir, ray); if (!P) return op.f || f;
      let k = P.clone().sub(aw).dot(dir) / L; if (!snapped) k = Math.round(k * 100) / 100; if (Math.abs(k) < 0.01) k = 0.01 * Math.sign(k || 1);
      if (op.uniform) return [k, k, k]; f[op.grip.axes[0]] = k; return f;
    }
    // non-uniform over 2 or 3 axes: drag on a plane through the grip
    let n;
    if (op.grip.axes.length === 2) { const [i, j] = op.grip.axes; const ax = (k) => new V3().setFromMatrixColumn(F, k); n = ax(i).cross(ax(j)).normalize(); }
    else n = new V3().setFromMatrixColumn(this.view.camera.matrixWorld, 2).normalize();
    let P = snapped;
    if (!P) { const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(n, gw); P = Math.abs(ray.direction.dot(n)) > 1e-4 ? ray.intersectPlane(pl, new V3()) : null; }
    if (!P) return op.f || f;
    const q = P.clone().applyMatrix4(F.clone().invert()); const g = op.grip.loc;
    for (const k of op.grip.axes) { const den = g.getComponent(k) - a.getComponent(k); if (Math.abs(den) < 1e-9) continue; let v = (q.getComponent(k) - a.getComponent(k)) / den; if (!snapped) v = Math.round(v * 100) / 100; if (Math.abs(v) < 0.01) v = 0.01 * Math.sign(v || 1); f[k] = v; }
    return f;
  }
  scaleBy(f) {
    const op = this.op; op.f = f; const F = op.fr.F; const a = this.anchor(op);
    const Mb = new THREE.Matrix4().makeTranslation(a.x, a.y, a.z).multiply(new THREE.Matrix4().makeScale(f[0], f[1], f[2])).multiply(new THREE.Matrix4().makeTranslation(-a.x, -a.y, -a.z));
    const Mw = F.clone().multiply(Mb).multiply(F.clone().invert());
    this.applyLocal(this.worldToLocalM(Mw));
    // preview: the scaled box, the anchor and the grip's path
    const b = op.fr.b; const corners = [];
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) corners.push(new V3(x, y, z).applyMatrix4(Mb).applyMatrix4(F));
    const segs = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]].map(([i, j]) => ({ a: corners[i], b: corners[j], color: '#d4a106', width: 1.2, top: true }));
    const aw = a.clone().applyMatrix4(F); const gNow = op.grip.loc.clone().applyMatrix4(Mb).applyMatrix4(F);
    segs.push({ a: aw, b: gNow, color: '#6b7280', width: 1, dash: true, top: true });
    const fills = []; for (const [p, col] of [[aw, '#9aa0a6'], [gNow, '#dc2626']]) { const m = gripSegs(this.view, p, col, 4.5); segs.push(...m.segs); fills.push(m.fill); }
    if (op.snap) segs.push(...nodeSegs(this.view, op.snap.p, grabColor(op.snap)));
    this.view.setPreview(segs, fills);
    const shown = op.uniform ? [f[0]] : op.grip.axes.map((k) => f[k]);
    this.app.ui.vcbShow(shown.map((v) => +v.toFixed(3)).join(', '));
    this.app.ui.marker({ p: gNow, type: 'endpoint', color: '#dc2626', label: `${this.gripLabel(op.grip, op.uniform, op.center)}: ${shown.map((v) => +v.toFixed(2)).join(', ')}${op.snap ? ` (to ${op.snap.label || op.snap.type})` : ''}` });
  }
  click(e) {
    if (!this.op) {
      if (!this.app.selCount()) { if (this.ensureSelection(e)) { this.autoSel = false; this.drawIdle(e); } return; }
      this.drawIdle(e);
      if (!this.hot) {
        // clicked away from the grips: pick something else
        const it = this.app.pickEntity(e.x, e.y);
        if (it && !this.app.isSelected(it)) { this.app.clearSel(false); this.app.selItem(it); this.app.selChanged(); this.drawIdle(e); }
        else if (!it) this.app.ui.toast('Pick one of the green grips to scale.');
        return;
      }
      const fr = this.frame(); const G = this.grips(fr); const grip = G.list.find((g) => g.idx.join() === this.hot.idx.join());
      this.startOp('Scale', false); Object.assign(this.op, { fr, G, grip, uniform: grip.corner !== !!e.shiftKey, center: !!(e.altKey || e.ctrlKey), f: [1, 1, 1] });
      this.app.clearHover(); this.scaleBy([1, 1, 1]); return;
    }
    this.finish();
  }
  finish() {
    const op = this.op; const sel = { faces: new Set(op.sel.faces), edges: new Set(op.sel.edges), insts: new Set(op.sel.insts) };
    this.lastSpec = { sel, gripIdx: op.grip.idx, uniform: op.uniform, center: op.center };
    this.finishOp(); this.app.ui.marker(null); if (this.app.mouse) this.drawIdle(this.app.mouse);
  }
  // typed values: factors, or lengths (which set the size along the grip's direction)
  parse(t, op) {
    const parts = splitVals(t); if (!parts.length || parts.some((x) => x === '')) return null;
    const axes = op.uniform ? [0, 1, 2] : op.grip.axes; const size = op.fr.b.getSize(new V3());
    const worldLen = (k) => size.getComponent(k) * new V3().setFromMatrixColumn(op.fr.F, k).length();
    const vals = parts.map((x, i) => {
      if (/^-?[\d.]+$/.test(x)) return +x;
      const L = parseLength(x); if (L == null) return NaN;
      const k = op.uniform ? [0, 1, 2].filter((kk) => !op.G.flat[kk]).sort((p, q) => worldLen(q) - worldLen(p))[0] : axes[Math.min(i, axes.length - 1)];
      const cur = worldLen(k); return cur > 1e-9 ? L / cur : NaN;
    });
    if (vals.some((v) => !isFinite(v) || v === 0)) return null;
    const f = [1, 1, 1];
    if (op.uniform) { const k = vals[0]; return [k, k, k]; }
    if (vals.length === 1) { for (const k of axes) f[k] = vals[0]; return f; }
    axes.forEach((k, i) => { if (vals[i] != null) f[k] = vals[i]; }); return f;
  }
  vcb(t) {
    if (this.op) { const f = this.parse(t, this.op); if (!f) return false; this.scaleBy(f); this.finish(); return true; }
    // right after a scale: typing changes it, like SketchUp
    const L = this.lastSpec; if (!L) return false;
    const app = this.app; app.undo(); app.sel = { faces: new Set(L.sel.faces), edges: new Set(L.sel.edges), insts: new Set(L.sel.insts) };
    const fr = this.frame(); if (!fr) return false; const G = this.grips(fr); const grip = G.list.find((g) => g.idx.join() === L.gripIdx.join()); if (!grip) return false;
    this.startOp('Scale', false); Object.assign(this.op, { fr, G, grip, uniform: L.uniform, center: L.center, f: [1, 1, 1] });
    const f = this.parse(t, this.op); if (!f) { this.cancelOp(); app.redo(); return false; }
    this.scaleBy(f); this.finish(); app.selChanged(); return true;
  }
  modKey(e) { if (this.lastE) this.move({ ...this.lastE, shiftKey: e.shiftKey, altKey: e.altKey, ctrlKey: e.ctrlKey }); this.app.ui.status(); }
  key(e) {
    if (e.key === 'Escape' && this.op) { this.cancelOp(); this.app.ui.marker(null); if (this.app.mouse) this.drawIdle(this.app.mouse); return true; }
    if (e.key === 'Control' || e.key === 'Alt') { this.modKey(e); return !!this.op; }
    return false;
  }
}

// ============ Offset ============
class OffsetTool extends Tool {
  reset() { this.op = null; this.view.setPreview(); }
  get busy() { return !!this.op; }
  status() { return this.op ? 'Move to set the offset and click, or type a distance.' : 'Click a face to offset its edges.'; }
  vcbLabel() { return 'Distance'; }
  move(e) {
    const app = this.app;
    if (!this.op) { const h = this.hover = app.pickCtxFace(e.x, e.y); app.setHoverFace(h ? h.fid : null); return; }
    const op = this.op; const p = rayPlane(this.view, e, op.n, op.p0); if (!p) return;
    const pl = app.toLocal(p); const q = new THREE.Vector2(pl.dot(op.b.u), pl.dot(op.b.v));
    let d = Infinity; for (let i = 0; i < op.outer.length; i++) { const a = op.outer[i], b = op.outer[(i + 1) % op.outer.length]; d = Math.min(d, distSeg(q, a, b)); }
    const inside = pip2D(q, op.outer) >= 0;
    this.apply(inside ? d : -d);
  }
  apply(d) {
    const op = this.op; const app = this.app; op.d = d;
    op.def.mesh = op.start.clone();
    if (Math.abs(d) > 1e-3) {
      const pts = op.def.mesh.offsetLoopPts(op.fid, d);
      const { keys } = op.def.mesh.addPolyline(pts, true);
      op.def.mesh.heal(keys, app.eyeLocal());
    }
    app.changed(op.def, true); app.ui.vcbShow(formatLength(d));
  }
  click(e) {
    const app = this.app;
    if (!this.op) {
      const h = this.hover || app.pickCtxFace(e.x, e.y); if (!h) return;
      app.begin('Offset'); const def = h.node.def; const f = def.mesh.f.get(h.fid);
      const nl = def.mesh.faceNormal(f); const b = basisFor(nl);
      this.op = { def, start: def.mesh.clone(), fid: h.fid, n: h.normal, p0: h.point, b, outer: f.outer.map((i) => { const p = def.mesh.P(i); return new THREE.Vector2(p.dot(b.u), p.dot(b.v)); }) };
      app.setHoverFace(null); return;
    }
    this.finish();
  }
  finish() { if (this.op && Math.abs(this.op.d || 0) < 1e-3) { this.op.def.mesh = this.op.start; this.app.model.dropCheckpoint(); this.app.changed(this.op.def); } this.last = this.op; this.reset(); }
  vcb(t) {
    const L = parseLength(t); if (L == null) return false;
    if (this.op) { this.apply(L); this.finish(); return true; }
    if (this.last) { const op = this.op = this.last; this.apply(L); this.op = null; this.last = op; return true; }
    return false;
  }
  key(e) { if (e.key === 'Escape' && this.op) { this.op.def.mesh = this.op.start; this.app.model.dropCheckpoint(); this.app.changed(this.op.def); this.reset(); return true; } return false; }
}
function distSeg(p, a, b) { const ab = b.clone().sub(a); const t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / ab.lengthSq())); return a.clone().addScaledVector(ab, t).distanceTo(p); }

// ============ Follow Me ============
class FollowMeTool extends Tool {
  status() { return this.app.sel.edges.size || this.app.sel.faces.size ? 'Click the profile face to sweep it along the selected path.' : 'First select a path (edges, or a face to follow its border), then pick this tool and click the profile face.'; }
  move(e) { const h = this.app.pickCtxFace(e.x, e.y, (fid) => !this.app.sel.faces.has(fid)); this.app.setHoverFace(h ? h.fid : null); }
  click(e) {
    const app = this.app; const h = app.pickCtxFace(e.x, e.y, (fid) => !app.sel.faces.has(fid)); if (!h) return;
    const mesh = h.node.def.mesh;
    let path = null, closed = false;
    const pf = [...app.sel.faces].find((f) => f !== h.fid && mesh.f.has(f));
    if (pf) { path = mesh.f.get(pf).outer.slice(); closed = true; }
    else if (app.sel.edges.size) {
      const r = orderChain(mesh, [...app.sel.edges].filter((k) => mesh.e.has(k)));
      if (!r) { app.ui.toast('The selected edges need to form one connected path.'); return; }
      path = r.ids; closed = r.closed;
    }
    if (!path || path.length < 2) { app.ui.toast('Select a path first: edges, or a face whose border to follow.'); return; }
    app.begin('Follow Me');
    const made = mesh.followMe(h.fid, path, closed);
    if (!made.length) { app.model.dropCheckpoint(); app.ui.toast('Follow Me could not sweep that profile.'); return; }
    app.clearSel(false); app.changed(h.node.def);
  }
}
function orderChain(mesh, keys) {
  const adj = new Map();
  for (const k of keys) { const e = mesh.e.get(k); for (const [a, b] of [[e.a, e.b], [e.b, e.a]]) { if (!adj.has(a)) adj.set(a, []); adj.get(a).push(b); } }
  if ([...adj.values()].some((l) => l.length > 2)) return null;
  let start = [...adj.keys()].find((v) => adj.get(v).length === 1); const closed = start == null;
  if (closed) start = [...adj.keys()][0];
  const ids = [start]; let prev = null, cur = start;
  while (true) { const nx = adj.get(cur).find((v) => v !== prev && (v !== start || false)); if (nx == null || ids.includes(nx)) break; ids.push(nx); prev = cur; cur = nx; }
  if (ids.length !== adj.size) return null;
  return { ids, closed };
}

// ============ Tape measure ============
class TapeTool extends Tool {
  reset() { this.a = null; this.view.setPreview(); this.app.ui.tip(null); }
  get busy() { return !!this.a; }
  status() { return this.a ? 'Click to measure. Starting from an edge makes a parallel guide line; from a point, a guide point. Hold Option/Ctrl to measure only.' : 'Click a point or an edge to measure from.'; }
  move(e) {
    const app = this.app; const inf = app.infer(e, { from: this.a });
    app.ui.marker(inf);
    if (!this.a) return;
    if (this.mode === 'edge') {
      const v = inf.p.clone().sub(this.a); const perp = v.sub(this.dir.clone().multiplyScalar(v.dot(this.dir)));
      this.perp = perp;
      const P = this.a.clone().add(perp); const L = 1e3;
      this.view.setPreview([{ a: this.a, b: P, color: '#111', width: 1.5, dash: true }, { a: P.clone().addScaledVector(this.dir, -L), b: P.clone().addScaledVector(this.dir, L), color: '#444', width: 1, dash: true }]);
      app.ui.vcbShow(formatLength(perp.length())); app.ui.tip(formatLength(perp.length()), e);
    } else {
      this.cur = inf.p;
      this.view.setPreview([{ a: this.a, b: inf.p, color: inf.type === 'axis' ? inf.color : '#111', width: 1.5, dash: true }]);
      app.ui.vcbShow(formatLength(this.a.distanceTo(inf.p))); app.ui.tip(formatLength(this.a.distanceTo(inf.p)), e);
    }
  }
  click(e) {
    const app = this.app; const inf = app.infer(e, { from: this.a });
    if (!this.a) {
      this.a = inf.p.clone();
      if (inf.type === 'edge') { this.mode = 'edge'; this.dir = inf.edge.B.clone().sub(inf.edge.A).normalize(); }
      else if (inf.type === 'guide') { this.mode = 'edge'; this.dir = inf.guide.d.clone(); }
      else this.mode = 'point';
      this.measureOnly = e.altKey || e.ctrlKey; return;
    }
    this.finish(this.mode === 'edge' ? this.perp : inf.p.clone().sub(this.a), e.altKey || e.ctrlKey || this.measureOnly);
  }
  finish(vec, measureOnly) {
    const app = this.app;
    if (!measureOnly && vec && vec.length() > 1e-3) {
      app.begin('Guide');
      if (this.mode === 'edge') app.model.guides.push({ type: 'line', p: this.a.clone().add(vec), d: this.dir.clone() });
      else app.model.guides.push({ type: 'point', p: this.a.clone().add(vec) });
      app.changed(null);
    }
    app.ui.toast(`Distance: ${formatLength(vec ? vec.length() : 0)}`);
    this.reset();
  }
  vcb(t) {
    if (!this.a) return false; const L = parseLength(t); if (L == null) return false;
    const v = this.mode === 'edge' ? this.perp : this.cur?.clone().sub(this.a);
    if (!v || v.lengthSq() < 1e-9) return false;
    this.finish(v.clone().normalize().multiplyScalar(L), false); return true;
  }
  key(e) { if (e.key === 'Escape' && this.a) { this.reset(); return true; } return false; }
}

// ============ Scale image ============
// right-click an image → Scale image: click two points on the picture, type the real distance between them,
// and the image is resized (around the first point) so that distance is true. Changes the image in its drawing.
class ScaleImageTool extends Tool {
  reset() { this.a = this.b = null; this.view.setPreview(); this.app.ui.tip(null); }
  start(instId) { this.instId = instId; this.reset(); this.app.ui.status(); }
  deactivate() { super.deactivate(); this.instId = null; }
  get busy() { return !!this.a; }
  vcbLabel() { return 'Distance'; }
  status() { return !this.instId ? 'Right-click an image and choose Scale image.' : !this.a ? 'Scale image: click the first point of a known distance on the image.' : !this.b ? 'Click the second point.' : 'Type the real distance between the two points (e.g. 24\' or 6\' 4"), then press Enter. Esc to cancel.'; }
  frame() {
    const app = this.app; const def = app.ctxDef(); const inst = def.insts.find((i) => i.id === this.instId); if (!inst) return null;
    const d = app.model.def(inst.def); const dw = app.model.drawingOf(d); if (!dw) return null;
    const W = app.ctxWorld().multiply(inst.m); const n = new V3().setFromMatrixColumn(W, 2).normalize(); const o = new V3().setFromMatrixPosition(W);
    return { inst, def: d, dw, W, inv: W.clone().invert(), n, o };
  }
  pointAt(e, f) { return planePoint(this.app, e, f.n, f.o, { from: this.a }); }
  move(e) {
    const f = this.frame(); if (!f || this.b) return;
    const { p, inf } = this.pointAt(e, f); this.app.ui.marker(inf);
    if (this.a) { this.view.setPreview([{ a: this.a, b: p, color: '#d97706', width: 2, dash: true }, ...nodeSegs(this.view, this.a, '#d97706')]); this.app.ui.vcbShow(formatLength(this.a.distanceTo(p))); this.app.ui.tip(`Now ${formatLength(this.a.distanceTo(p))}`, e); }
  }
  click(e) {
    const f = this.frame(); if (!f) { this.app.setTool('select'); return; }
    const { p } = this.pointAt(e, f);
    if (!this.a) { this.a = p.clone(); this.app.ui.status(); return; }
    if (this.b) return;
    if (p.distanceTo(this.a) < 1e-6) return;
    this.b = p.clone(); this.app.ui.vcbClear?.();
    this.view.setPreview([{ a: this.a, b: this.b, color: '#d97706', width: 2.4 }, ...nodeSegs(this.view, this.a, '#d97706'), ...nodeSegs(this.view, this.b, '#d97706')]);
    this.app.ui.tip(`Type the real distance (now ${formatLength(this.a.distanceTo(this.b))}), then Enter`, e); this.app.ui.status();
  }
  vcb(t) {
    if (!this.a || !this.b) return false; const L = parseLength(t); if (!(L > 0)) return false;
    const f = this.frame(); if (!f) return false;
    const la = this.a.clone().applyMatrix4(f.inv), lb = this.b.clone().applyMatrix4(f.inv);
    const k = L / Math.hypot(lb.x - la.x, lb.y - la.y); if (!isFinite(k) || k <= 0) return false;
    const shown = this.app.model.drawingOf(f.def, f.inst).ents; const imgs = shown.filter((x) => x.t === 'image'); if (!imgs.length) return false;
    const q = { x: la.x, y: la.y };
    const hit = imgs.filter((im) => DG.polyContains(DG.imgCorners(im), q));
    const ids = new Set((hit.length ? hit : imgs).map((x) => x.id));
    const m = DG.mS(k, la.x, la.y);
    this.app.begin('Scale image');
    f.dw.ents = f.dw.ents.map((x) => (ids.has(x.id) ? DG.xform(x, m) : x));
    this.app.changed(f.def);
    this.app.ui.toast(`Image scaled ×${+k.toFixed(4)}: those points are now ${formatLength(L)} apart.`);
    this.reset(); this.app.setTool('select'); return true;
  }
  key(e) { if (e.key === 'Escape') { this.reset(); this.app.setTool('select'); return true; } return false; }
}

// ============ Comment (shared-model viewer) ============
// click the part the comment is about, then where its note should sit; a leader joins the two
class CommentTool extends Tool {
  reset() { this.a = null; this.view.setPreview(); }
  get busy() { return !!this.a; }
  status() { return this.a ? 'Click where the note should go (Esc to cancel).' : 'Click the part you want to comment on.'; }
  plane() { const d = new V3(0, 0, -1).applyQuaternion(this.view.camera.quaternion); return { n: d.negate(), p: this.a }; }
  move(e) {
    const app = this.app;
    if (!this.a) { app.ui.marker(app.infer(e)); return; }
    const p = rayPlane(this.view, e, this.plane().n, this.a) || this.a; this.cur = p;
    app.ui.marker(null); this.view.setPreview([{ a: this.a, b: p, color: '#e0702a', width: 2 }]);
  }
  click(e) {
    const app = this.app;
    if (!this.a) { const inf = app.infer(e); this.a = inf.p.clone(); return; }
    const label = rayPlane(this.view, e, this.plane().n, this.a) || this.a.clone().add(new V3(0, 0, 24));
    const anchor = this.a; this.reset();
    app.onComment?.({ anchor: anchor.toArray(), label: label.toArray() });
  }
  key(e) { if (e.key === 'Escape' && this.a) { this.reset(); return true; } return false; }
}

// ============ Dimension ============
class DimensionTool extends Tool {
  reset() { this.a = null; this.b = null; this.app.tempDim = null; this.view.setPreview(); this.view.invalidate(true); }
  get busy() { return !!this.a; }
  status() { return !this.a ? 'Click the first point (or click an edge to dimension it).' : !this.b ? 'Click the second point.' : 'Move to place the dimension line and click.'; }
  move(e) {
    const app = this.app;
    if (!this.b) { const inf = app.infer(e, { from: this.a }); app.ui.marker(inf); if (this.a) this.view.setPreview([{ a: this.a, b: inf.p, color: '#111', width: 1, dash: true }]); return; }
    app.ui.marker(null);
    const u = this.b.clone().sub(this.a).normalize();
    let n = this.view.viewDir(); n.sub(u.clone().multiplyScalar(n.dot(u)));
    if (n.lengthSq() < 1e-6) n = new V3(0, 0, 1); n.normalize();
    const q = rayPlane(this.view, e, n, this.a); if (!q) return;
    const v = q.sub(this.a); const off = v.sub(u.clone().multiplyScalar(v.dot(u)));
    app.tempDim = { a: this.a, b: this.b, off }; this.view.setPreview(); this.view.invalidate(true);
  }
  click(e) {
    const app = this.app;
    if (!this.a) {
      const inf = app.infer(e);
      if (inf.type === 'edge') { this.a = inf.edge.A.clone(); this.b = inf.edge.B.clone(); return; }
      this.a = inf.p.clone(); return;
    }
    if (!this.b) { const inf = app.infer(e, { from: this.a }); if (inf.p.distanceTo(this.a) < 1e-3) return; this.b = inf.p.clone(); return; }
    if (app.tempDim) { app.begin('Dimension'); app.model.dims.push(app.tempDim); app.tempDim = null; app.changed(null); }
    this.reset();
  }
  key(e) { if (e.key === 'Escape' && this.a) { this.reset(); return true; } return false; }
}

// ============ Paint bucket ============
class PaintTool extends Tool {
  status() { const m = this.model.materials.get(this.app.paintMat); return `Painting with ${m ? m.name : 'Default'}. Click a face or group. Shift paints every matching face; Option/Alt samples a material.`; }
  move(e) { const h = this.app.pickCtxFace(e.x, e.y); this.app.setHoverFace(h ? h.fid : null); if (!h) this.app.hoverEntity(e); }
  click(e) {
    const app = this.app; const it = app.pickEntity(e.x, e.y); if (!it) return;
    const def = app.ctxDef(); const mesh = def.mesh;
    if (e.altKey) {
      if (it.type === 'face') { const h = app.pickCtxFace(e.x, e.y); const f = mesh.f.get(it.id); app.setPaint(h?.back ? f.back : f.mat); }
      else if (it.type === 'inst') app.setPaint(def.insts.find((i) => i.id === it.id)?.mat ?? null);
      return;
    }
    const mat = app.paintMat;
    app.begin('Paint');
    if (it.type === 'inst') { const inst = def.insts.find((i) => i.id === it.id); inst.mat = mat; app.changed(null); return; }
    if (it.type !== 'face') { app.model.dropCheckpoint(); return; }
    const h = app.pickCtxFace(e.x, e.y); const side = h?.back ? 'back' : 'mat';
    const f = mesh.f.get(it.id);
    if (e.shiftKey) { const old = f[side]; for (const g of mesh.f.values()) if (g[side] === old) g[side] = mat; }
    else if (app.sel.faces.has(it.id)) { for (const fid of app.sel.faces) { const g = mesh.f.get(fid); if (g) g[side] = mat; } }
    else f[side] = mat;
    app.changed(def);
  }
}

// ============ Eraser ============
class EraserTool extends Tool {
  reset() { this.on = false; this.hit = new Map(); this.app.hoverEdges = new Set(); this.app.hoverInst = null; }
  status() { return 'Click or drag over edges to erase them (shared flat faces merge). Option/Ctrl softens edges instead. Also erases groups and guides.'; }
  collect(e) {
    const app = this.app; const ctxKey = app.ctxPath.join('/');
    const ed = this.view.pickEdge(e.x, e.y, 7, (w) => w.node.path.join('/') === ctxKey);
    if (ed) { this.hit.set('e' + ed.key, { type: 'edge', key: ed.key }); app.hoverEdges.add(ed.key); this.view.invalidate(true); return; }
    const it = app.pickEntity(e.x, e.y);
    if (it && it.type === 'inst') { this.hit.set('i' + it.id, it); app.hoverInst = it.id; this.view.updateSelection(); this.view.invalidate(); return; }
    const g = app.pickGuide(e.x, e.y);
    if (g) this.hit.set('g' + app.model.guides.indexOf(g), { type: 'guide', g });
  }
  down(e) { this.on = true; this.hit = new Map(); this.app.hoverEdges = new Set(); this.collect(e); }
  move(e) {
    if (this.on) { this.collect(e); return; }
    const app = this.app; const ctxKey = app.ctxPath.join('/');
    const ed = this.view.pickEdge(e.x, e.y, 7, (w) => w.node.path.join('/') === ctxKey);
    app.hoverEdges = new Set(ed ? [ed.key] : []); this.view.invalidate(true);
  }
  up(e) {
    const app = this.app; this.on = false;
    if (!this.hit.size) return;
    const soften = e.altKey || e.ctrlKey || e.metaKey;
    app.begin(soften ? 'Soften' : 'Erase'); const def = app.ctxDef();
    for (const it of this.hit.values()) {
      if (it.type === 'edge') { if (soften) { const ed = def.mesh.e.get(it.key); if (ed) ed.soft = !ed.soft; } else def.mesh.deleteEdge(it.key); }
      else if (it.type === 'inst') def.insts = def.insts.filter((i) => i.id !== it.id);
      else if (it.type === 'guide') app.model.guides = app.model.guides.filter((g) => g !== it.g);
    }
    app.clearSel(false); this.reset(); app.changed(def);
  }
}

// ============ Navigation tools ============
class OrbitTool extends Tool {
  status() { return 'Drag to orbit around the point under the cursor. Shift-drag pans.'; }
  down(e) { this.last = e; this.pivot = this.view.pointUnder(e.x, e.y); }
  move(e) { if (!this.last) return; if (e.shiftKey) { if (!this.grab) this.grab = this.view.pointUnder(e.x, e.y); this.view.grabPan(this.grab, e.x, e.y); } else { this.grab = null; this.view.orbit(e.x - this.last.x, e.y - this.last.y, this.pivot); } this.last = e; }
  up() { this.last = null; this.grab = null; }
}
class PanTool extends Tool {
  status() { return 'Drag to pan: the point you grab stays under the cursor.'; }
  // grab the point under the cursor (on a face, else the ground or the target depth) and keep it there
  down(e) { this.last = e; this.anchor = this.view.pointUnder(e.x, e.y).clone(); }
  move(e) { if (!this.last) return; this.view.grabPan(this.anchor, e.x, e.y); this.last = e; }
  up() { this.last = null; }
}
class ZoomTool extends Tool {
  status() { return 'Drag up to zoom in, down to zoom out.'; }
  down(e) { this.last = e; this.at = { x: e.x, y: e.y }; }
  move(e) { if (!this.last) return; this.view.zoomAt(this.at.x, this.at.y, Math.pow(1.01, e.y - this.last.y)); this.last = e; }
  up() { this.last = null; }
}

// ============ Place a component ============
class PlaceTool extends Tool {
  status() { return 'Click to place the component. Esc to cancel.'; }
  start(defId) {
    const app = this.app; app.begin('Place component');
    const def = app.ctxDef(); this.inst = this.model.newInst(defId); def.insts.push(this.inst); this.def = def;
    const ctxKey = [...app.ctxPath, this.inst.id].join('/');
    this.skip = (x) => x.node.path.join('/').startsWith(ctxKey);
    app.changed(null);
  }
  move(e) {
    if (!this.inst) return;
    const inf = this.app.infer(e, { skip: this.skip }); this.app.ui.marker(inf);
    const p = this.app.toLocal(inf.p); this.inst.m.setPosition(p); this.app.changed(null, true);
  }
  click() { if (!this.inst) return; this.inst = null; this.app.changed(null); this.app.setTool('select'); }
  cancel() { if (this.inst) { this.def.insts = this.def.insts.filter((i) => i !== this.inst); this.inst = null; this.app.model.dropCheckpoint(); this.app.changed(null); } }
  key(e) { if (e.key === 'Escape') { this.cancel(); this.app.setTool('select'); return true; } return false; }
}


// ============ Section plane ============
class SectionTool extends Tool {
  reset() { this.op = null; this.view.setPreview(); }
  get busy() { return !!this.op; }
  status() { return this.op ? 'Move into the model to set how deep the cut is, then click. Or type a distance.' : 'Click a face to place a section plane on it (or click the ground for a plan cut).'; }
  vcbLabel() { return 'Depth'; }
  frame(p, n) {
    const R = this.view.modelRadius() * 0.5 + 12; let u; if (Math.abs(n.z) > 0.9) u = new V3(1, 0, 0); else u = AXIS.z.clone().cross(n).normalize(); const v = n.clone().cross(u).normalize();
    const k = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => p.clone().addScaledVector(u, a * R).addScaledVector(v, b * R * 0.75));
    return [...polySegs(k, true, '#e2701c', 2), { a: p, b: p.clone().addScaledVector(n, R * 0.25), color: '#e2701c', width: 2 }];
  }
  target(e) {
    const h = this.view.pickFace(e.x, e.y);
    if (h) return { p: h.point.clone(), n: h.normal.clone() };
    const p = rayPlane(this.view, e, AXIS.z, new V3()); return p ? { p, n: new V3(0, 0, 1) } : null;
  }
  move(e) {
    const app = this.app;
    if (!this.op) { const t = this.target(e); this.view.setPreview(t ? this.frame(t.p, t.n) : []); return; }
    const op = this.op; const inf = app.infer(e, { from: op.p0, lock: op.n.clone() });
    const depth = -inf.p.clone().sub(op.p0).dot(op.n); this.setDepth(depth);
  }
  setDepth(depth) { const op = this.op; op.sec.depth = depth; this.app.model.version++; this.view.updateSection(); this.view.setPreview([{ a: op.p0, b: op.p0.clone().addScaledVector(op.n, -depth), color: '#e2701c', width: 1, dash: true }]); this.app.ui.vcbShow(formatLength(depth)); }
  click(e) {
    const app = this.app;
    if (!this.op) {
      const t = this.target(e); if (!t) return;
      app.begin('Section plane');
      const m = app.model; const letter = String.fromCharCode(65 + (m.sections.length % 26));
      const sec = { id: 'sec' + Date.now().toString(36), name: `Section ${letter}`, p0: t.p.toArray(), n: t.n.toArray(), depth: 0 };
      m.sections.push(sec); m.activeSection = sec.id; this.op = { sec, p0: t.p, n: t.n };
      this.view.updateSection(); app.ui.refresh(); return;
    }
    this.finish();
  }
  finish() { this.app.changed(null); this.app.ui.toast(`${this.op.sec.name} placed. The Sections panel can move it, flip it, or turn it into a drawing.`, 4500); this.reset(); }
  vcb(t) { const L = parseLength(t); if (L == null || !this.op) return false; this.setDepth(L); this.finish(); return true; }
  key(e) { if (e.key === 'Escape' && this.op) { this.app.model.undo(); this.app.model.redoStack.pop(); this.app.reloadFromModel(); this.reset(); return true; } return false; }
}

// ============ Place a drawing ============
class PlaceDrawingTool extends Tool {
  status() { return 'Click a face to stand the drawing on it, or the ground to lay it flat. The drawing’s origin goes where you click. Esc cancels.'; }
  start(drawId, part = null) {
    const app = this.app; app.begin('Place drawing');
    const ddef = this.model.drawingDef(drawId); this.def = app.ctxDef();
    this.inst = this.model.newInst(ddef.id); this.inst.fade = 0; if (part) this.inst.dgroup = part; this.def.insts.push(this.inst);
    const ctxKey = [...app.ctxPath, this.inst.id].join('/');
    this.skip = (x) => x.node.path.join('/').startsWith(ctxKey);
    app.changed(null);
  }
  orient(inf) {
    let n = AXIS.z.clone();
    if (inf.hit && (inf.type === 'face' || inf.hit.point.distanceTo(inf.p) < this.view.pixelWorld(inf.p) * 14)) n = inf.hit.normal.clone();
    let u, v;
    if (Math.abs(n.z) > 0.9) { u = new V3(1, 0, 0); v = n.clone().cross(u).normalize(); }
    else { u = AXIS.z.clone().cross(n).normalize(); v = n.clone().cross(u).normalize(); }
    const M = new THREE.Matrix4().makeBasis(u, v, n); M.setPosition(inf.p.clone().addScaledVector(n, 0.02));
    return M;
  }
  move(e) {
    if (!this.inst) return;
    const inf = this.app.infer(e, { skip: this.skip }); this.app.ui.marker(inf);
    this.inst.m.copy(this.app.ctxInv().multiply(this.orient(inf))); this.app.changed(null, true);
  }
  click(e) {
    if (!this.inst) return; const id = this.inst.id; const part = !!this.inst.dgroup; this.inst = null;
    this.app.changed(null); this.app.setTool('select'); this.app.clearSel(false); this.app.sel.insts.add(id); this.app.selChanged();
    this.app.ui.toast(part ? 'Placed. It stays linked: edit that group in Drawings and this follows. Move and Rotate work on it; Entity Info has Imprint.' : 'Drawing placed. Move and Rotate work on it; Entity Info has Imprint and per-sheet visibility.', 5000);
  }
  cancel() { if (this.inst) { this.def.insts = this.def.insts.filter((i) => i !== this.inst); this.inst = null; this.app.model.dropCheckpoint(); this.app.changed(null); } }
  key(e) { if (e.key === 'Escape') { this.cancel(); this.app.setTool('select'); return true; } return false; }
}

// ============ Divide (SketchUp style): split an edge into equal segments ============
class DivideTool extends Tool {
  reset() { this.n = null; this.hov = null; this.view.setPreview(); this.app.ui.tip(null); }
  start(key) { this.edgeKey = key; this.app.ui.status(); if (this.app.mouse) this.move(this.app.mouse); }
  deactivate() { super.deactivate(); this.edgeKey = null; }
  status() { return this.edgeKey ? 'Slide along the edge: farther from the middle gives more segments. Click to divide, or type the number of segments. Esc to cancel.' : 'Hover an edge and slide along it to choose the segments, then click. Or type a number.'; }
  vcbLabel() { return 'Segments'; }
  edgeOf(key) {
    const app = this.app; const mesh = app.ctxDef().mesh; const e = mesh.e.get(key); if (!e) return null;
    const W = app.ctxWorld(); return { key, e, A: mesh.P(e.a).clone().applyMatrix4(W), B: mesh.P(e.b).clone().applyMatrix4(W), La: mesh.P(e.a), Lb: mesh.P(e.b) };
  }
  move(ev) {
    let key = this.edgeKey;
    if (!key) { const it = this.app.pickEntity(ev.x, ev.y); key = it?.type === 'edge' ? it.key : null; }
    const g = key ? this.edgeOf(key) : null; this.hov = g;
    if (!g) { this.n = null; this.view.setPreview(); this.app.ui.tip(null); return; }
    const sa = this.view.toScreen(g.A), sb = this.view.toScreen(g.B); const dx = sb.x - sa.x, dy = sb.y - sa.y; const l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((ev.x - sa.x) * dx + (ev.y - sa.y) * dy) / l2));
    const n = this.n = Math.max(2, Math.min(200, 2 + Math.floor((Math.abs(t - 0.5) * Math.sqrt(l2)) / 14)));
    this.preview(g, n, ev);
  }
  preview(g, n, ev) {
    const cam = this.view.camera; const R = new V3().setFromMatrixColumn(cam.matrixWorld, 0), U = new V3().setFromMatrixColumn(cam.matrixWorld, 1);
    const segs = [{ a: g.A, b: g.B, color: COLORS.sel, width: 3, top: true }];
    for (let i = 1; i < n; i++) {
      const p = g.A.clone().lerp(g.B, i / n); const s = this.view.pixelWorld(p) * 4; const r = R.clone().multiplyScalar(s), u = U.clone().multiplyScalar(s);
      const k = [p.clone().add(u), p.clone().add(r), p.clone().sub(u), p.clone().sub(r)];
      for (let j = 0; j < 4; j++) segs.push({ a: k[j], b: k[(j + 1) % 4], color: '#d9480f', width: 2, top: true });
    }
    this.view.setPreview(segs);
    const L = g.A.distanceTo(g.B);
    this.app.ui.vcbShow(String(n));
    if (ev) this.app.ui.tip(`${n} segments · ${formatLength(L / n)} each`, ev);
  }
  click() { if (this.hov && this.n) this.commit(this.hov, this.n); }
  commit(g, n) {
    const app = this.app; const def = app.ctxDef(); const mesh = def.mesh;
    app.begin('Divide');
    let k = g.key; const b = g.Lb === mesh.P(g.e.b) ? g.e.b : g.e.a;
    for (let i = 1; i < n; i++) {
      const m = mesh.newVert(g.La.clone().lerp(g.Lb, i / n));
      mesh.splitEdge(k, m); k = ekey(m, b);
    }
    app.changed(def);
    app.ui.toast(`Divided into ${n} segments of ${formatLength(g.A.distanceTo(g.B) / n)}.`);
    app.setTool('select');
  }
  vcb(t) { const n = Math.round(parseFloat(t)); const g = this.hov || (this.edgeKey && this.edgeOf(this.edgeKey)); if (!g || !(n >= 2 && n <= 1000)) return false; this.commit(g, n); return true; }
  key(e) { if (e.key === 'Escape') { this.app.setTool('select'); return true; } return false; }
}

// ============ Array: copies spread evenly between two points, along a line, or along a locked axis ============
class ArrayTool extends Tool {
  reset() { this.phase = 'start'; this.a = null; this.b = null; this.n = null; this.lineMode = false; this.view.setPreview(); this.app.ui.tip(null); }
  activate() { this.reset(); if (!this.app.selCount()) this.app.ui.toast('Select what you want to copy first.'); }
  get busy() { return this.phase !== 'start'; }
  vcbLabel() { return this.phase === 'count' ? 'Copies' : this.phase === 'end' ? 'Distance' : 'Copies'; }
  status() {
    if (this.phase === 'count') return 'Slide along the line: farther from the middle gives more copies. Click to place them, or type how many copies.';
    if (this.phase === 'end') return 'Click where the array ends, or type its length. Arrow keys lock an axis.';
    return this.lineMode ? 'Click an edge for the array to follow (Option switches back to two points). Arrow keys lock an axis.' : 'Click where the array starts, usually a point on the object (Option to follow an edge instead). Arrow keys lock an axis and start from the object.';
  }
  selCenter() { const b = this.app.selWorldBox(); return b.isEmpty() ? new V3() : b.getCenter(new V3()); }
  ghost(n, extra = []) {
    const d = this.b.clone().sub(this.a); const box = this.app.selWorldBox(); const segs = [...extra];
    segs.push({ a: this.a, b: this.b, color: '#1d63ff', width: 1.6, dash: true, top: true }, ...nodeSegs(this.view, this.a, '#e2701c'));
    for (let k = 1; k <= n; k++) {
      const off = d.clone().multiplyScalar(k / n); segs.push(...nodeSegs(this.view, this.a.clone().add(off), '#d9480f', 4));
      if (!box.isEmpty() && n <= 120) { const c = []; for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) c.push(new V3(x, y, z).add(off)); [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]].forEach(([i, j]) => segs.push({ a: c[i], b: c[j], color: '#1d63ff', width: 1 })); }
    }
    this.view.setPreview(segs);
  }
  move(e) {
    const app = this.app;
    if (this.phase === 'start' && app.lock && app.selCount()) { this.a = this.selCenter(); this.phase = 'end'; app.ui.status(); }
    if (this.phase === 'start') {
      if (this.lineMode) {
        const ed = this.view.pickEdge(e.x, e.y, 9); this.edge = ed;
        app.ui.marker(null); this.view.setPreview(ed ? [{ a: ed.A, b: ed.B, color: '#1d63ff', width: 3, top: true }, ...nodeSegs(this.view, ed.A, '#16a34a'), ...nodeSegs(this.view, ed.B, '#16a34a')] : []);
        app.ui.tip(ed ? `Follow this edge (${formatLength(ed.A.distanceTo(ed.B))})` : 'Hover an edge', e); return;
      }
      const inf = app.infer(e); app.ui.marker(grabMarker(inf)); this.view.setPreview(inf.type === 'ground' ? [] : nodeSegs(this.view, inf.p, grabColor(inf))); app.ui.tip(null); return;
    }
    if (this.phase === 'end') {
      const inf = this.inf = app.infer(e, { from: this.a }); app.ui.marker(inf);
      this.b = inf.p.clone(); const L = this.a.distanceTo(this.b);
      this.view.setPreview([{ a: this.a, b: this.b, color: inf.type === 'axis' ? inf.color : '#1d63ff', width: 1.6, dash: true }, ...nodeSegs(this.view, this.a, '#e2701c'), ...nodeSegs(this.view, this.b, grabColor(inf.snap || inf))]);
      app.ui.vcbShow(formatLength(L)); return;
    }
    // count: like Divide, more copies the farther you slide from the middle
    const sa = this.view.toScreen(this.a), sb = this.view.toScreen(this.b); const dx = sb.x - sa.x, dy = sb.y - sa.y; const l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((e.x - sa.x) * dx + (e.y - sa.y) * dy) / l2));
    const n = this.n = Math.max(1, Math.min(500, 1 + Math.floor((Math.abs(t - 0.5) * Math.sqrt(l2)) / 14)));
    this.ghost(n); app.ui.vcbShow(String(n));
    app.ui.tip(`${n} cop${n === 1 ? 'y' : 'ies'} · ${formatLength(this.a.distanceTo(this.b) / n)} apart`, e);
  }
  click(e) {
    const app = this.app; if (!app.selCount()) { app.ui.toast('Select what you want to copy first.'); return; }
    if (this.phase === 'start') {
      if (this.lineMode) {
        const ed = this.edge || this.view.pickEdge(e.x, e.y, 9); if (!ed) return;
        const c = this.selCenter(); [this.a, this.b] = ed.A.distanceTo(c) <= ed.B.distanceTo(c) ? [ed.A.clone(), ed.B.clone()] : [ed.B.clone(), ed.A.clone()];
        this.phase = 'count'; app.ui.marker(null); app.ui.status(); this.move(e); return;
      }
      this.a = app.infer(e).p.clone(); this.phase = 'end'; app.ui.status(); return;
    }
    if (this.phase === 'end') { const p = app.infer(e, { from: this.a }).p; if (p.distanceTo(this.a) < 1e-3) return; this.b = p.clone(); this.phase = 'count'; app.ui.marker(null); app.lock = null; app.ui.status(); this.move(e); return; }
    if (this.n) this.commit(this.n);
  }
  commit(n) {
    const app = this.app; const def = app.ctxDef(); const mesh = def.mesh;
    const d = this.b.clone().sub(this.a);
    app.begin('Array');
    const sel = { faces: [...app.sel.faces], edges: [...app.sel.edges] }; const insts = def.insts.filter((i) => app.sel.insts.has(i.id));
    const nsel = { faces: new Set(app.sel.faces), edges: new Set(app.sel.edges), insts: new Set(app.sel.insts) };
    for (let k = 1; k <= n; k++) {
      const off = d.clone().multiplyScalar(k / n); const M = app.ctxInv().multiply(new THREE.Matrix4().makeTranslation(off.x, off.y, off.z)).multiply(app.ctxWorld());
      if (sel.faces.length || sel.edges.length) {
        const r = mesh.copyInto(mesh, sel, M); r.faces.forEach((f) => nsel.faces.add(f)); r.edges.forEach((x) => nsel.edges.add(x));
        if (!sel.faces.length && r.edges.length) weldIntegrate(mesh, r.edges, app.eyeLocal());
      }
      for (const inst of insts) { const c = this.model.cloneInst(inst); c.m = M.clone().multiply(inst.m); def.insts.push(c); nsel.insts.add(c.id); }
    }
    app.sel = nsel; app.changed(def);
    app.ui.toast(`Made ${n} cop${n === 1 ? 'y' : 'ies'}, ${formatLength(d.length() / n)} apart.`);
    this.reset(); app.setTool('select');
  }
  vcb(t) {
    if (this.phase === 'start' && this.app.lock && this.app.selCount()) { this.a = this.selCenter(); this.b = null; this.phase = 'end'; }
    if (this.phase === 'end') {
      const L = parseLength(t); if (L == null) return false;
      let dir = this.b ? this.b.clone().sub(this.a) : null;
      if (this.app.lock) { const ax = axisInfo(this.app.lock).d.clone(); dir = dir && dir.dot(ax) < 0 ? ax.negate() : ax; }
      if (!dir || dir.lengthSq() < 1e-9) return false;
      this.b = this.a.clone().addScaledVector(dir.normalize(), L); this.phase = 'count'; this.app.lock = null; this.app.ui.status(); if (this.app.mouse) this.move(this.app.mouse); return true;
    }
    if (this.phase === 'count') { const n = Math.round(parseFloat(t.replace(/^[x*]|[x*]$/gi, ''))); if (!(n >= 1 && n <= 2000)) return false; this.commit(n); return true; }
    return false;
  }
  key(e) {
    if (e.key === 'Alt' && this.phase === 'start') { this.lineMode = !this.lineMode; this.app.ui.status(); if (this.app.mouse) this.move(this.app.mouse); return true; }
    if (e.key === 'Escape') { if (this.phase !== 'start') { this.reset(); this.app.ui.status(); return true; } this.app.setTool('select'); return true; }
    return false;
  }
}

export function makeTools(app) {
  return {
    select: new SelectTool(app), line: new LineTool(app), rect: new RectTool(app), circle: new CircleTool(app), arc: new ArcTool(app),
    pushpull: new PushPullTool(app), offset: new OffsetTool(app), followme: new FollowMeTool(app),
    move: new MoveTool(app), rotate: new RotateTool(app), scale: new ScaleTool(app),
    tape: new TapeTool(app), dimension: new DimensionTool(app), paint: new PaintTool(app), eraser: new EraserTool(app),
    comment: new CommentTool(app), orbit: new OrbitTool(app), pan: new PanTool(app), zoom: new ZoomTool(app), place: new PlaceTool(app), placedrawing: new PlaceDrawingTool(app), section: new SectionTool(app),
    dwedit: new DwEditTool(app), plant: new PlantTool(app), libplace: new LibPlaceTool(app), divide: new DivideTool(app), array: new ArrayTool(app), scaleimage: new ScaleImageTool(app),
  };
}
