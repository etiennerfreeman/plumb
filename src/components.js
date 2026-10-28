// Components: library objects in projects (3D definitions + 2D plan symbols), plan symbol generation, starter objects.
import * as THREE from 'three';
import { MeshData, newell } from './mesh.js';
import { buildDefGeometry } from './view.js';
import * as G from './drawings/geom.js';
import { PENS } from './drawings/geom.js';

const V3 = THREE.Vector3;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// ---------- serialize a definition tree (for the library) ----------
function collect(model, def, out = new Map()) {
  if (out.has(def.id)) return out; out.set(def.id, def);
  for (const i of def.insts) { const d = model.def(i.def); if (d && d.kind !== 'drawing') collect(model, d, out); }
  return out;
}
const serDef = (d) => ({ id: d.id, kind: d.kind, name: d.name, plant: d.plant, mesh: d.mesh.toJSON(), insts: d.insts.filter((i) => !i.hidden).map((i) => ({ id: i.id, def: i.def, m: i.m.toArray(), name: i.name, mat: i.mat })) });
// the def is wrapped in a new root placed at W (so the component's insertion point is its base center)
export function serializeTree(model, def, W, name, instMat = null) {
  const defs = [...collect(model, def).values()];
  const root = { id: 'wrap', kind: 'component', name, plant: undefined, mesh: new MeshData().toJSON(), insts: [{ id: 'w1', def: def.id, m: W.toArray(), name: '', mat: instMat }] };
  const mats = new Set(); for (const d of defs) { for (const f of d.mesh.f.values()) { if (f.mat) mats.add(f.mat); if (f.back) mats.add(f.back); } for (const i of d.insts) if (i.mat) mats.add(i.mat); } if (instMat) mats.add(instMat);
  const materials = [...mats].map((id) => model.materials.get(id)).filter((m) => m && !m.preset).map((m) => ({ ...m }));
  return { root: 'wrap', defs: [root, ...defs.map(serDef)], materials };
}
// bring a serialized tree into the active model; returns the new root definition
export function importTree(model, data, libId, name) {
  const map = new Map();
  for (const sd of data.defs) { const d = model.newDef(sd.kind === 'model' ? 'group' : sd.kind, sd.name); d.plant = sd.plant; map.set(sd.id, d); }
  for (const sd of data.defs) {
    const d = map.get(sd.id); d.mesh = MeshData.fromJSON(sd.mesh);
    d.insts = sd.insts.filter((i) => map.has(i.def)).map((i) => ({ ...model.newInst(map.get(i.def).id, new THREE.Matrix4().fromArray(i.m)), name: i.name || '', mat: i.mat ?? null }));
  }
  for (const m of data.materials || []) if (!model.materials.has(m.id)) model.materials.set(m.id, { ...m });
  const root = map.get(data.root); root.kind = 'component'; root.name = name; root.lib = libId; return root;
}

// ---------- library items inside a project ----------
export const symIdFor = (item) => 'lib-' + item.id;
// make sure the project has the item's plan symbol (with its 3D model attached); returns the symbol id
export function ensureSymbol(model, item) {
  const id = symIdFor(item); model.symbols = model.symbols || {};
  if (!model.symbols[id]) model.symbols[id] = { id, name: item.name, ents: JSON.parse(JSON.stringify(item.plan || [])), lib: item.id, model3d: item.model ? JSON.parse(JSON.stringify(item.model)) : null };
  return id;
}
// the active model's definition for a library object (imported on first use)
export function ensureCompDef(model, src) {
  for (const d of model.defs.values()) if (d.lib === src.lib && d.kind === 'component') return d;
  if (!src.model3d) return null;
  return importTree(model, src.model3d, src.lib, src.name);
}
export function itemSrc(item) { return { lib: item.id, model3d: item.model, name: item.name }; }

// 2D drawing matrix → 3D (height scales with the plan scale)
export function insert3D(m) { const k = Math.sqrt(Math.abs(G.det(m))) || 1; return new THREE.Matrix4().set(m.a, m.c, 0, m.e, m.b, m.d, 0, m.f, 0, 0, k, 0, 0, 0, 0, 1); }

// ---------- plan symbol from 3D: what you'd see looking straight down ----------
export function planEnts(model, def, W) {
  const tris = [], edges = [];
  const walk = (d, M) => {
    if (!d || d.kind === 'drawing' || d.kind === 'plant') return;
    const g = buildDefGeometry(d.mesh); g.geo?.dispose();
    const nm = new THREE.Matrix3().getNormalMatrix(M);
    for (const pts of g.faceTris.values()) for (let i = 0; i + 2 < pts.length; i += 3) {
      const a = pts[i].clone().applyMatrix4(M), b = pts[i + 1].clone().applyMatrix4(M), c = pts[i + 2].clone().applyMatrix4(M);
      const n = b.clone().sub(a).cross(c.clone().sub(a)); const l = n.length(); if (l < 1e-9) continue; n.divideScalar(l);
      if (Math.abs(n.z) > 0.02) tris.push({ a, b, c, x0: Math.min(a.x, b.x, c.x), x1: Math.max(a.x, b.x, c.x), y0: Math.min(a.y, b.y, c.y), y1: Math.max(a.y, b.y, c.y) });
    }
    for (const e of g.edges) {
      const fz = e.faces.map((f) => f.n.clone().applyMatrix3(nm).normalize());
      const up = fz.some((n) => n.z > 0.02), down = fz.some((n) => n.z <= 0.02);
      const crease = !e.soft && fz.length === 2 && fz[0].dot(fz[1]) < 0.985;
      const keep = !fz.length || (up && down) || (up && (crease || fz.length === 1));
      if (keep) edges.push({ A: e.a.clone().applyMatrix4(M), B: e.b.clone().applyMatrix4(M), pen: up && down || fz.length === 1 ? 'm' : 'f' });
    }
    for (const i of d.insts) if (!i.hidden) walk(model.def(i.def), M.clone().multiply(i.m));
  };
  walk(def, W.clone());
  if (!tris.length && !edges.length) return [];
  // grid over the triangles for the hidden-line test
  let X0 = Infinity, Y0 = Infinity, X1 = -Infinity, Y1 = -Infinity; for (const t of tris) { X0 = Math.min(X0, t.x0); Y0 = Math.min(Y0, t.y0); X1 = Math.max(X1, t.x1); Y1 = Math.max(Y1, t.y1); }
  const N = 32, cw = Math.max(1e-6, (X1 - X0) / N), ch = Math.max(1e-6, (Y1 - Y0) / N); const grid = new Map();
  tris.forEach((t, i) => { for (let gx = Math.floor((t.x0 - X0) / cw); gx <= Math.floor((t.x1 - X0) / cw); gx++) for (let gy = Math.floor((t.y0 - Y0) / ch); gy <= Math.floor((t.y1 - Y0) / ch); gy++) { const k = gx * 1000 + gy; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } });
  const zAt = (t, x, y) => { // z of triangle t at (x, y) or null if outside
    const { a, b, c } = t; const d = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y); if (Math.abs(d) < 1e-12) return null;
    const l1 = ((b.y - c.y) * (x - c.x) + (c.x - b.x) * (y - c.y)) / d, l2 = ((c.y - a.y) * (x - c.x) + (a.x - c.x) * (y - c.y)) / d, l3 = 1 - l1 - l2;
    if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) return null; return l1 * a.z + l2 * b.z + l3 * c.z;
  };
  const hidden = (p) => { const k = Math.floor((p.x - X0) / cw) * 1000 + Math.floor((p.y - Y0) / ch); for (const i of grid.get(k) || []) { const z = zAt(tris[i], p.x, p.y); if (z != null && z > p.z + 0.3) return true; } return false; };
  const out = []; const seen = new Set();
  for (const e of edges) {
    const L = Math.hypot(e.B.x - e.A.x, e.B.y - e.A.y); if (L < 0.05) continue;
    const n = Math.max(2, Math.min(48, Math.ceil(L / 1.5)));
    const vis = []; for (let i = 0; i <= n; i++) vis.push(!hidden(e.A.clone().lerp(e.B, i / n)));
    let s = null;
    for (let i = 0; i <= n; i++) {
      if (vis[i] && s == null) s = i;
      if ((!vis[i] || i === n) && s != null) {
        const j = vis[i] ? i : i - 1; if (j > s) {
          const a = e.A.clone().lerp(e.B, s / n), b = e.A.clone().lerp(e.B, j / n);
          const r = (v) => Math.round(v * 8) / 8; const key = [r(a.x) + ',' + r(a.y), r(b.x) + ',' + r(b.y)].sort().join('|');
          if (!seen.has(key)) { seen.add(key); out.push({ t: 'line', a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, pen: e.pen }); }
        }
        s = null;
      }
    }
  }
  return joinLines(out);
}
// chain end-to-end lines of the same pen into polylines (smaller, nicer to edit)
function joinLines(lines) {
  const key = (p) => Math.round(p.x * 16) + ',' + Math.round(p.y * 16);
  const out = []; const used = new Set(); const at = new Map();
  lines.forEach((l, i) => { for (const p of [l.a, l.b]) { const k = l.pen + '|' + key(p); if (!at.has(k)) at.set(k, []); at.get(k).push(i); } });
  lines.forEach((l, i) => {
    if (used.has(i)) return; used.add(i); const pts = [l.a, l.b];
    for (const end of [1, 0]) for (;;) {
      const tip = end ? pts[pts.length - 1] : pts[0]; const nx = (at.get(l.pen + '|' + key(tip)) || []).find((j) => !used.has(j)); if (nx == null) break;
      used.add(nx); const m = lines[nx]; const o = key(m.a) === key(tip) ? m.b : m.a; if (end) pts.push(o); else pts.unshift(o);
    }
    const closed = pts.length > 3 && key(pts[0]) === key(pts[pts.length - 1]);
    out.push(pts.length === 2 ? { t: 'line', a: pts[0], b: pts[1], pen: l.pen } : { t: 'pline', pts: closed ? pts.slice(0, -1) : pts, closed, pen: l.pen });
  });
  return out;
}

// small picture of a plan symbol
export function planThumb(ents, W = 120, H = 84) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  const L = G.drawList({ sheets: [{ id: 's' }], ents: ents.map((e) => ({ ...e, sheet: 's' })) }, {}, 48);
  const pts = L.strokes.flatMap((s) => s.pts); if (!pts.length) return c.toDataURL();
  const bb = G.bboxPts(pts); const k = Math.min((W - 12) / Math.max(1, bb.x1 - bb.x0), (H - 12) / Math.max(1, bb.y1 - bb.y0));
  const X = (p) => [W / 2 + (p.x - (bb.x0 + bb.x1) / 2) * k, H / 2 - (p.y - (bb.y0 + bb.y1) / 2) * k];
  g.strokeStyle = '#1f2326'; g.lineCap = 'round'; g.lineJoin = 'round';
  for (const s of L.strokes) { g.lineWidth = s.pen === 'm' || s.pen === 'b' ? 1.4 : 0.8; g.beginPath(); s.pts.forEach((p, i) => (i ? g.lineTo(...X(p)) : g.moveTo(...X(p)))); g.stroke(); }
  return c.toDataURL('image/png');
}
void PENS; void newell;

// ---------- build a library item from a placed component/group ----------
export function itemFromInstance(app, inst, name, cat) {
  const model = app.model; const def = model.def(inst.def);
  const b = app.instLocalBox(inst); const c = b.getCenter(new V3());
  const W = new THREE.Matrix4().makeTranslation(-c.x, -c.y, -b.min.z);
  const plan = planEnts(model, def, W);
  const size = b.getSize(new V3());
  return { id: 'c' + uid(), name, cat, created: Date.now(), plan, model: serializeTree(model, def, W, name, inst.mat ?? null), size: { w: size.x, d: size.y, h: size.z }, thumb: planThumb(plan) };
}

// ---------- starter objects (so the library isn't empty on day one) ----------
export function boxInto(m, x0, y0, z0, x1, y1, z1, mat) {
  const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]].map(([x, y, z]) => m.newVert(new V3(x, y, z)));
  const F = [[[0, 3, 2, 1], [0, 0, -1]], [[4, 5, 6, 7], [0, 0, 1]], [[0, 1, 5, 4], [0, -1, 0]], [[1, 2, 6, 5], [1, 0, 0]], [[2, 3, 7, 6], [0, 1, 0]], [[3, 0, 4, 7], [-1, 0, 0]]];
  for (const [ids, n] of F) m.addFace(ids.map((i) => v[i]), [], { mat }, new V3(...n));
}
export function softenAll(m, maxDeg = 40) {
  const ef = m.edgeFaces(); const cos = Math.cos((maxDeg * Math.PI) / 180);
  for (const [k, e] of m.e) { const fs = ef.get(k) || []; if (fs.length === 2 && m.faceNormal(fs[0]).dot(m.faceNormal(fs[1])) > cos) e.soft = true; }
}
function rockInto(m, rx, ry, rz, seed, mat) {
  // icosphere (1 subdivision), lumpy, flat-ish bottom, sunk a little into the ground
  const t = (1 + Math.sqrt(5)) / 2; let P = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((p) => new V3(...p).normalize());
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const mid = new Map(); const md = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; if (!mid.has(k)) { P.push(P[a].clone().add(P[b]).normalize()); mid.set(k, P.length - 1); } return mid.get(k); };
  const F2 = []; for (const [a, b, c] of F) { const ab = md(a, b), bc = md(b, c), ca = md(c, a); F2.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); } F = F2;
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const sunk = rz * 0.18;
  const ids = P.map((p) => { const k = 0.82 + rnd() * 0.3; let z = p.z * rz * k; if (z < -sunk) z = -sunk + (z + sunk) * 0.15; return m.newVert(new V3(p.x * rx * k, p.y * ry * k, z + sunk * 0.6)); });
  for (const [a, b, c] of F) { const pa = m.P(ids[a]), pb = m.P(ids[b]), pc = m.P(ids[c]); const n = pb.clone().sub(pa).cross(pc.clone().sub(pa)); const cen = pa.clone().add(pb).add(pc); m.addFace([ids[a], ids[b], ids[c]], [], { mat }, n.dot(cen) < 0 ? n.negate() : n); }
  softenAll(m, 50);
}
function potInto(m, r, h, seg, mat) {
  const ring = (rr, z) => { const out = []; for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2; out.push(m.newVert(new V3(Math.cos(a) * rr, Math.sin(a) * rr, z))); } return out; };
  const b0 = ring(r * 0.78, 0), t0 = ring(r, h), t1 = ring(r - 1.5, h), s1 = ring(r - 1.5 - 0.3, h - 2.5);
  m.addFace(b0.slice().reverse(), [], { mat }, new V3(0, 0, -1));
  for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; m.addFace([b0[i], b0[j], t0[j], t0[i]], [], { mat }); m.addFace([t0[i], t0[j], t1[j], t1[i]], [], { mat }, new V3(0, 0, 1)); m.addFace([t1[i], t1[j], s1[j], s1[i]], [], { mat }); }
  m.addFace(s1, [], { mat: 'soil' }, new V3(0, 0, 1));
  softenAll(m, 30);
}
export function starterItem(model, id, name, cat, build, opts = {}) {
  const d = { id: 'tmp', kind: 'component', name, mesh: new MeshData(), insts: [] }; build(d.mesh);
  const fake = { def: (x) => (x === 'tmp' ? d : null), materials: model.materials };
  const b = d.mesh.bbox(); const c = b.getCenter(new V3()); const W = new THREE.Matrix4().makeTranslation(-c.x, -c.y, -b.min.z);
  const plan = planEnts(fake, d, W); const sz = b.getSize(new V3());
  return { id, name, cat, created: Date.now(), starter: true, plan, model: { root: 'wrap', defs: [{ id: 'wrap', kind: 'component', name, mesh: new MeshData().toJSON(), insts: [{ id: 'w1', def: 'tmp', m: W.toArray(), name: '', mat: null }] }, serDef(d)], materials: [] }, size: { w: sz.x, d: sz.y, h: sz.z }, thumb: opts.thumb ? opts.thumb(d.mesh) : planThumb(plan), ...(opts.info ? { info: opts.info } : {}), seed: opts.seed || 1 };
}
export function starterItems(model) {
  return [
    starterItem(model, 'starter-bench', 'Bench, 6′ backless', 'furniture', (m) => { boxInto(m, -36, -8, 16, 36, 8, 18, 'cedar'); for (const x of [-30, 26]) boxInto(m, x, -7, 0, x + 4, 7, 16, 'cedar'); }),
    starterItem(model, 'starter-boulder-l', 'Boulder, 3′', 'stone', (m) => rockInto(m, 20, 15, 13, 11, 'concrete')),
    starterItem(model, 'starter-boulder-s', 'Boulder, 18″', 'stone', (m) => rockInto(m, 10, 8, 7, 29, 'concrete')),
    starterItem(model, 'starter-pot', 'Round planter, 24″', 'planter', (m) => potInto(m, 12, 20, 20, 'brick')),
  ];
}
