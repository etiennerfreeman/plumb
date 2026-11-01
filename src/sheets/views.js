// Live model views on sheets: camera resolution, rendering queue, projection and snapping.
import * as THREE from 'three';
import { formatLength } from '../units.js';

const V3 = THREE.Vector3;

export function sceneOf(app, id) { return id ? app.model.findScene(id)?.scene || null : null; }
// which model a sheet view shows: its linked scene's model, else the one it was made from
export function viewModel(app, it) {
  if (it.linked !== false && it.sceneId) { const f = app.model.findScene(it.sceneId); if (f) return f.model; }
  return it.model && app.model.modelEntry(it.model) ? it.model : app.model.models[0].id;
}
export function scenesOfModel(app, id) { const m = app.model; if (!id || id === m.activeModel) return m.scenes; return (m.modelEntry(id)?.geo?.scenes) || []; }

// a view's camera frame: the page rectangle its camera fills. Resizing the box only crops this frame
// (like LayOut), so the model stays put on the page; the frame is the box itself until the box is resized.
export function frameOf(it) { const c = it.crop; return c ? { w: c.w, h: c.h, x: c.x, y: c.y } : { w: it.w, h: it.h, x: 0, y: 0 }; }
// the groups and components at the top of a model (what a viewport can hide one by one)
export function topObjects(app, modelId) {
  const m = app.model; let root, defOf;
  if (!modelId || modelId === m.activeModel) { root = m.root; defOf = (id) => m.def(id); }
  else { const g = m.modelEntry(modelId)?.geo; if (!g) return []; const defs = new Map((g.defs || []).map((d) => [d.id, d])); root = (g.defs || []).find((d) => d.kind === 'model') || defs.get('root'); defOf = (id) => defs.get(id); }
  if (!root) return [];
  const list = (root.insts || []).filter((i) => !i.hidden).map((i) => { const d = defOf(i.def); return { id: i.id, name: i.name || d?.name || (d?.kind === 'drawing' ? 'Drawing' : 'Group') }; });
  // number repeated names ("Group 1", "Group 2"…) so the list can tell them apart
  const count = new Map(); for (const o of list) count.set(o.name, (count.get(o.name) || 0) + 1);
  const seen = new Map(); for (const o of list) if (count.get(o.name) > 1) { const k = (seen.get(o.name) || 0) + 1; seen.set(o.name, k); o.name = `${o.name} ${k}`; }
  return list;
}
// a viewport's camera, for picking and projecting
function viewProjector(app, it) { const cam = viewCam(app, it); return app.view.projector(cam, it.w / it.h, it.crop ? { ...frameOf(it), bw: it.w, bh: it.h } : null); }
// the paper rectangle an object covers in a viewport (for highlighting it)
export function objectRect(app, it, instId) {
  const c = viewProjector(app, it); const v = new V3(); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  app.withModel(viewModel(app, it), () => {
    app.view.setHidden?.(null);
    for (const w of app.view.worldVerts) {
      if (w.node?.path?.[0] !== instId) continue; v.copy(w.p).project(c);
      const x = it.x + ((v.x + 1) / 2) * it.w, y = it.y + ((1 - v.y) / 2) * it.h; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
  });
  if (!isFinite(x0)) return null;
  x0 = Math.max(x0, it.x); y0 = Math.max(y0, it.y); x1 = Math.min(x1, it.x + it.w); y1 = Math.min(y1, it.y + it.h);
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}
// the top-level object under a page point of a viewport (null for loose geometry or nothing)
// what's under a page point in a viewport: { id } for a top-level group or component, { loose: true } for
// loose geometry, or null. Thin parts (posts, rails, edges seen end-on) are found within `tol` page inches.
export function pickViewObject(app, it, p, tol = 0.06) {
  const v = app.view; const c = viewProjector(app, it); const rc = new THREE.Raycaster();
  return app.withModel(viewModel(app, it), () => {
    v.setHidden(it.hide); v.modelRoot.updateMatrixWorld(true); // meshes only get world matrices when drawn
    const at = (px, py) => {
      rc.setFromCamera(new THREE.Vector2(((px - it.x) / it.w) * 2 - 1, 1 - ((py - it.y) / it.h) * 2), c);
      for (const h of rc.intersectObjects(v.modelRoot.children, false)) { const node = h.object.userData.node; if (!node) continue; return node.path?.length ? { id: node.path[0] } : { loose: true }; }
      return null;
    };
    let r = at(p.x, p.y); if (r?.id) return r;
    // nothing (or only loose geometry) right under the cursor: look a little around it for a group
    for (const k of [0.33, 0.66, 1]) for (let a = 0; a < 8; a++) { const q = at(p.x + Math.cos((a * Math.PI) / 4) * tol * k, p.y + Math.sin((a * Math.PI) / 4) * tol * k); if (q?.id) return q; if (!r && q) r = q; }
    return r;
  });
}
export function viewCam(app, it) {
  const sc = it.linked !== false ? sceneOf(app, it.sceneId) : null;
  const base = sc ? sc.cam : it.cam;
  const cam = { ...base };
  if (it.scale) { cam.ortho = true; cam.half = (frameOf(it).h * it.scale) / 2; }
  return cam;
}

export function renderParams(app, it, ppi) {
  const px = (ppi / 96) * (it.lw || 1);
  const sc = it.linked !== false ? sceneOf(app, it.sceneId) : null;
  return {
    section: sc ? sc.section ?? null : it.section ?? null,
    cam: viewCam(app, it), style: it.style || 'shaded', shadows: !!it.shadows, sunTime: it.sunTime ?? 14, sunMonth: it.sunMonth ?? 6,
    bg: it.bg || null, hide: it.hide?.length ? [...it.hide] : null,
    opts: { textures: it.textures !== false, profiles: true, extensions: it.ext !== false, jitter: true, hatch: it.hatch !== false, ground: it.ground !== false, edgeWidth: 1 },
    W: Math.max(8, Math.round(it.w * ppi)), H: Math.max(8, Math.round(it.h * ppi)), px,
    ...(it.crop ? (() => { const f = frameOf(it); return { FW: Math.max(8, Math.round(f.w * ppi)), FH: Math.max(8, Math.round(f.h * ppi)), OX: Math.round(f.x * ppi), OY: Math.round(f.y * ppi) }; })() : {}),
  };
}

// renders views one per frame so the page stays responsive
export class ViewCache {
  constructor(app, onUpdate) {
    this.app = app; this.onUpdate = onUpdate; this.map = new Map(); this.queue = new Map(); this.busy = false;
    const pump = () => { requestAnimationFrame(pump); this.pump(); };
    requestAnimationFrame(pump);
  }
  // returns the best image available now and queues a fresh render if it is stale
  get(it, ppi, prio = 1) {
    const p = renderParams(this.app, it, ppi);
    const key = JSON.stringify({ ...p, v: this.sig() });
    const e = this.map.get(it.id);
    if (!e || e.key !== key) {
      const q = this.queue.get(it.id);
      if (!q || q.key !== key || q.prio < prio) { const f = frameOf(it); this.queue.set(it.id, { it, p, key, prio, rect: { x: f.x, y: f.y, w: it.w, h: it.h, fw: f.w, fh: f.h } }); }
    }
    return e ? e.src : null;
  }
  // fingerprint of everything a view shows (geometry, materials, scenes), but not the sheets themselves
  sig() {
    const m = this.app.model;
    if (this._sv !== m.version) { const s = m.serialize(); delete s.doc; delete s.settings; const j = JSON.stringify(s); let h = 2166136261; for (let i = 0; i < j.length; i++) { h ^= j.charCodeAt(i); h = Math.imul(h, 16777619); } this._sig = (h >>> 0).toString(36) + j.length; this._sv = m.version; }
    return this._sig;
  }
  // whatever image exists now, without asking for a new render (used by thumbnails)
  peek(it) { return this.map.get(it.id)?.src || null; }
  has(it) { return this.map.has(it.id); }
  invalidateAll() { for (const e of this.map.values()) e.key = ''; }
  pump() {
    if (this.busy || !this.queue.size || !this.app.view.offscreen) return;
    let best = null; for (const q of this.queue.values()) if (!best || q.prio > best.prio) best = q;
    this.queue.delete(best.it.id);
    this.busy = true;
    let canvas;
    try { canvas = this.app.withModel(viewModel(this.app, best.it), () => this.app.view.renderOffscreen(best.p)); } catch (err) { console.error(err); this.busy = false; return; }
    const opaque = !best.p.bg || best.p.bg === 'white';
    canvas.toBlob((blob) => {
      this.busy = false;
      if (!blob) return;
      const old = this.map.get(best.it.id);
      if (old?.src.url) setTimeout(() => URL.revokeObjectURL(old.src.url), 4000);
      this.map.set(best.it.id, { key: best.key, src: { url: URL.createObjectURL(blob), el: canvas, w: best.p.W, rect: best.rect } });
      this.onUpdate(best.it.id);
    }, opaque ? 'image/jpeg' : 'image/png', 0.92);
  }
}

// paper position of a model point seen through a view item
export class Projector {
  constructor(app) { this.app = app; this.cache = new Map(); }
  cam(it) {
    const cam = viewCam(this.app, it); const key = JSON.stringify([cam, it.w, it.h, it.crop || null]);
    let c = this.cache.get(it.id);
    if (!c || c.key !== key) { c = { key, cam, c: this.app.view.projector(cam, it.w / it.h, it.crop ? { ...frameOf(it), bw: it.w, bh: it.h } : null), snaps: null }; this.cache.set(it.id, c); }
    return c;
  }
  toPaper(it, p3) {
    const v = new V3().fromArray(p3).project(this.cam(it).c);
    return { x: it.x + ((v.x + 1) / 2) * it.w, y: it.y + ((1 - v.y) / 2) * it.h };
  }
  // the left-, right-, top- and bottom-most points of what a viewport actually shows (clipped to its box), relative
  // to the box's top-left corner, for lining views up with each other (e.g. the ground lines of four elevations)
  extremes(it) {
    const app = this.app; const m = app.model; const mid = viewModel(app, it);
    const key = JSON.stringify([viewCam(app, it), it.w, it.h, it.crop || null, it.hide || null, mid, mid === m.activeModel ? m.version : 'stored']);
    this.ext = this.ext || new Map(); const hit = this.ext.get(it.id); if (hit && hit.key === key) return hit.pts;
    const c = this.cam(it).c; const hide = new Set(it.hide || []); const v = new V3();
    const pts = app.withModel(mid, () => {
      let L = null, R = null, T = null, B = null;
      const add = (p, node) => {
        if (hide.size && node?.path?.length && hide.has(node.path[0])) return;
        v.copy(p).project(c); if (v.x < -1 || v.x > 1 || v.y < -1 || v.y > 1 || v.z < -1 || v.z > 1) return;
        const x = ((v.x + 1) / 2) * it.w, y = ((1 - v.y) / 2) * it.h;
        if (!L || x < L.x) L = { x, y }; if (!R || x > R.x) R = { x, y }; if (!T || y < T.y) T = { x, y }; if (!B || y > B.y) B = { x, y };
      };
      app.view.setHidden?.(null);
      for (const w of app.view.worldVerts) add(w.p, w.node);
      return L ? { L, R, T, B } : null;
    });
    this.ext.set(it.id, { key, pts }); return pts;
  }
  // candidate snap points: model vertices and edge midpoints inside the view box
  snaps(it) {
    const c = this.cam(it); const mv = this.app.model.version;
    if (c.snaps && c.snapVer === mv) return c.snaps;
    const out = []; const view = this.app.view;
    const add = (p, kind) => { const v = p.clone().project(c.c); if (v.x < -1 || v.x > 1 || v.y < -1 || v.y > 1 || v.z < -1 || v.z > 1) return; out.push({ x: it.x + ((v.x + 1) / 2) * it.w, y: it.y + ((1 - v.y) / 2) * it.h, p: p.toArray(), kind }); };
    for (const v of view.worldVerts) add(v.p, 'end');
    for (const e of view.worldEdges) if (!e.soft) add(e.A.clone().add(e.B).multiplyScalar(0.5), 'mid');
    c.snaps = out; c.snapVer = mv; return out;
  }
  visible(it, p3) {
    const c = this.cam(it); const p = new V3().fromArray(p3);
    const ndc = p.clone().project(c.c);
    const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), c.c);
    const d = p.clone().sub(rc.ray.origin).dot(rc.ray.direction);
    const hits = rc.intersectObjects(this.app.view.modelRoot.children, false);
    return !hits.length || hits[0].distance >= d - Math.max(0.05, d * 0.002);
  }
  // nearest visible snap within r (paper inches)
  snap(it, x, y, r) {
    const cand = this.snaps(it).map((s) => ({ ...s, d: Math.hypot(s.x - x, s.y - y) - (s.kind === 'end' ? r * 0.15 : 0) })).filter((s) => s.d < r).sort((a, b) => a.d - b.d);
    for (const s of cand.slice(0, 12)) if (this.visible(it, s.p)) return s;
    return null;
  }
}

// measured value for a sheet dimension
export function dimValue(app, page, proj, it, a, b) {
  const va = it.a.view && page.items.find((x) => x.id === it.a.view);
  const vb = it.b.view && page.items.find((x) => x.id === it.b.view);
  if (va && vb && va === vb && it.a.p && it.b.p) {
    const A = new V3().fromArray(it.a.p), B = new V3().fromArray(it.b.p); const d = B.clone().sub(A);
    const cam = viewCam(app, va); const q = new THREE.Quaternion().fromArray(cam.q);
    if (cam.ortho) { const dir = new V3(0, 0, -1).applyQuaternion(q); d.sub(dir.multiplyScalar(d.dot(dir))); }
    if (it.dir === 'h' || it.dir === 'v') {
      // the part of the distance running across (or up) the sheet
      if (cam.ortho) { const w = new V3(it.dir === 'h' ? 1 : 0, it.dir === 'v' ? 1 : 0, 0).applyQuaternion(q); return formatLength(Math.abs(d.dot(w))); }
      const L = Math.hypot(b.x - a.x, b.y - a.y) || 1; return formatLength(d.length() * Math.abs(it.dir === 'h' ? b.x - a.x : b.y - a.y) / L);
    }
    return formatLength(d.length());
  }
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const v = page.items.find((x) => x.type === 'view' && x.scale && mid.x >= x.x && mid.x <= x.x + x.w && mid.y >= x.y && mid.y <= x.y + x.h);
  const paper = it.dir === 'h' ? Math.abs(b.x - a.x) : it.dir === 'v' ? Math.abs(b.y - a.y) : Math.hypot(b.x - a.x, b.y - a.y);
  return formatLength(v ? paper * v.scale : paper);
}
