// Inference engine: snaps the cursor to endpoints, midpoints, edges, faces and axes.
import * as THREE from 'three';
import { AXIS, COLORS, closestOnSegToRay, closestOnLineToRay, segDist2D } from './view.js';

const V3 = THREE.Vector3;
export const INF = {
  endpoint: { label: 'Endpoint', color: '#1fa83b' },
  midpoint: { label: 'Midpoint', color: '#14a6c9' },
  intersection: { label: 'Intersection', color: '#1fa83b' },
  apparent: { label: 'Apparent intersection', color: '#7c8a1f' },
  center: { label: 'Center', color: '#d98a00' },
  perpendicular: { label: 'Perpendicular', color: '#c026d3' },
  origin: { label: 'Origin', color: '#e0b400' },
  guidept: { label: 'Guide point', color: '#333' },
  edge: { label: 'On edge', color: '#d8342b' },
  guide: { label: 'On guide', color: '#555' },
  face: { label: 'On face', color: '#2c56d6' },
  axis: { label: 'On axis', color: '#d8342b' },
  track: { label: 'Tracking', color: '#2f8f45' },
  ground: { label: '', color: '#888' },
};
const AX = [
  { d: AXIS.x, name: 'Red', color: COLORS.red, key: 'x' },
  { d: AXIS.y, name: 'Green', color: COLORS.green, key: 'y' },
  { d: AXIS.z, name: 'Blue', color: COLORS.blue, key: 'z' },
];
export const axisInfo = (key) => AX.find((a) => a.key === key);
// polar tracking directions: the set angles measured from each axis within the three axis planes
// (red→green, red→blue, green→blue). They never depend on where the camera is. Axes themselves are separate.
const PLANES = [['x', 'y', 'Red', 'Green'], ['x', 'z', 'Red', 'Blue'], ['y', 'z', 'Green', 'Blue']];
export function polarDirs(degs, viewDir = null) {
  const seen = new Set(); const out = [];
  for (const dg of degs || []) {
    const a = ((dg % 180) + 180) % 180; if (Math.abs(a % 90) < 1e-6 || Math.abs((a % 90) - 90) < 1e-6) continue;
    const k = a.toFixed(4); if (seen.has(k)) continue; seen.add(k);
    const r = (a * Math.PI) / 180;
    for (const [u, v, U, Vn] of PLANES) {
      if (viewDir && Math.abs(viewDir[({ xy: 'z', xz: 'y', yz: 'x' })[u + v]]) < 0.2) continue; const d = new V3(); d[u] = Math.cos(r); d[v] = Math.sin(r); const n = new V3(); n[({ xy: 'z', xz: 'y', yz: 'x' })[u + v]] = 1; out.push({ d, n, deg: a, flat: u === 'x' && v === 'y', what: `${+a.toFixed(2)}° from ${U} toward ${Vn}` }); }
  }
  return out;
}

// closest points between two 3D segments: { p, q, s, t, d }
function segSeg3(A, B, C, D) {
  const u = B.clone().sub(A), v = D.clone().sub(C), w = A.clone().sub(C);
  const a = u.dot(u), b = u.dot(v), c = v.dot(v), d = u.dot(w), e = v.dot(w); const den = a * c - b * b;
  if (den < 1e-12 * a * c) return null; // parallel
  let s = (b * e - c * d) / den, t = (a * e - b * d) / den;
  if (s < -1e-6 || s > 1 + 1e-6 || t < -1e-6 || t > 1 + 1e-6) return null;
  s = Math.min(1, Math.max(0, s)); t = Math.min(1, Math.max(0, t));
  const p = A.clone().addScaledVector(u, s), q = C.clone().addScaledVector(v, t);
  return { p, q, s, t, d: p.distanceTo(q) };
}
// circle centers of curved edges (arcs and circles drawn as curves), cached per rebuild
function curveCenters(view) {
  if (view._ccFor === view.worldEdges) return view._cc;
  const groups = new Map();
  for (const e of view.worldEdges) { e.ccIdx = undefined; if (!e.curve) continue; const k = e.node.path.join('/') + '#' + e.curve; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); }
  const out = [];
  const pk = (p) => `${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)}`;
  for (const all of groups.values()) {
    // one curve id can cover several rings (the top and bottom of a pushed-up circle): split into connected chains
    const par = new Map(); const find = (k) => { while (par.get(k) !== k) { par.set(k, par.get(par.get(k))); k = par.get(k); } return k; };
    for (const e of all) { for (const k of [pk(e.A), pk(e.B)]) if (!par.has(k)) par.set(k, k); par.set(find(pk(e.A)), find(pk(e.B))); }
    const chains = new Map(); for (const e of all) { const r = find(pk(e.A)); if (!chains.has(r)) chains.set(r, []); chains.get(r).push(e); }
    for (const list of chains.values()) {
      if (list.length < 3) continue;
      const pts = list.flatMap((e) => [e.A, e.B]); const a = pts[0];
      let b = a, bd = -1; for (const p of pts) { const d = p.distanceToSquared(a); if (d > bd) { bd = d; b = p; } }
      const ab = b.clone().sub(a); let c = null, cd = -1; for (const p of pts) { const d = ab.clone().cross(p.clone().sub(a)).lengthSq(); if (d > cd) { cd = d; c = p; } }
      const ac = c.clone().sub(a); const n = ab.clone().cross(ac); const nn = n.lengthSq(); if (nn < 1e-12) continue;
      const ctr = a.clone().add(n.clone().cross(ab).multiplyScalar(ac.lengthSq()).add(ac.clone().cross(n).multiplyScalar(ab.lengthSq())).multiplyScalar(1 / (2 * nn)));
      const idx = out.length; for (const e of list) e.ccIdx = idx;
      out.push({ p: ctr, r: ctr.distanceTo(a), edges: list, node: list[0].node });
    }
  }
  view._ccFor = view.worldEdges; view._cc = out; return out;
}

// opts: from (Vector3), lock ('x'|'y'|'z'|Vector3 direction), plane ({n, p}), skip (fn(worldEdge|vert) -> bool)
export function infer(view, model, x, y, opts = {}) {
  const ray = view.ray(x, y).ray;
  // inside an open group or component its own geometry comes first: points on it snap even when faded
  // geometry outside the group is in front, and outside points only win when nothing inside is near
  const inside = opts.inside || null; const ins = (o) => !inside || !o || !o.node || inside(o.node);
  const anyHit = view.pickFace(x, y, opts.faceFilter);
  const ctxHit = inside ? view.pickFace(x, y, (n, f) => inside(n) && (!opts.faceFilter || opts.faceFilter(n, f))) : anyHit;
  const hit = ctxHit || anyHit;
  const depthOf = (h) => (h ? view.depth(h.point) : Infinity);
  const hitDepth = depthOf(anyHit), ctxDepth = depthOf(ctxHit);
  // a snap point is visible when nothing is in front of it along ITS OWN line of sight (not the cursor's):
  // a circle's center on a face lies on that face, so it shows even when the cursor is a little off it
  const seen = new Map();
  const visible = (p, o) => {
    // inside a group everything outside it is drawn see-through, so only the group's own faces hide things
    void o; const s = view.toScreen(p); if (s.behind) return false;
    const k = `${Math.round(s.x)},${Math.round(s.y)}`;
    let h = seen.get(k); if (h === undefined) { h = view.pickFace(s.x, s.y, inside ? (n, f) => inside(n) && (!opts.faceFilter || opts.faceFilter(n, f)) : opts.faceFilter); seen.set(k, h); }
    const hd = depthOf(h); return view.depth(p) <= hd + Math.max(0.05, Math.abs(hd) * 0.004);
  };
  const OUT = 2; const pen = (o) => (inside && !ins(o) ? OUT : 0);
  const R = 11;
  const verts = opts.verts || view.worldVerts, edges = opts.edges || view.worldEdges;
  let pt = null, pd = R;
  // snap modes from Drafting settings (shared with Drawings)
  const MODE = { endpoint: 'end', midpoint: 'mid', intersection: 'int', apparent: 'int', center: 'cen', perpendicular: 'perp' };
  const modeOn = (type) => (opts.osnap !== false || type === 'guidept' || type === 'origin') && (!opts.snaps || !MODE[type] || opts.snaps[MODE[type]] !== false);
  const tryPt = (p, type, d2, extra, o) => { d2 += pen(o); if (d2 < pd && modeOn(type) && visible(p, o)) { pd = d2; pt = { p: p.clone(), type, ...extra }; } };
  for (const v of verts) {
    if (opts.skip && opts.skip(v)) continue;
    const s = view.toScreen(v.p); if (s.behind) continue;
    const d = Math.hypot(s.x - x, s.y - y); if (d < R) tryPt(v.p, 'endpoint', d - 2, { node: v.node, vid: v.vid }, v);
  }
  for (const g of model.guides) if (g.type === 'point') { const s = view.toScreen(g.p); const d = Math.hypot(s.x - x, s.y - y); if (d < R) tryPt(g.p, 'guidept', d - 1); }
  { const o = new V3(); const s = view.toScreen(o); const d = Math.hypot(s.x - x, s.y - y); if (d < R) tryPt(o, 'origin', d); }
  if (!pt || pt.type !== 'endpoint') {
    for (const e of edges) {
      if (e.soft || e.tess || (opts.skip && opts.skip(e))) continue;
      const m = e.A.clone().add(e.B).multiplyScalar(0.5); const s = view.toScreen(m); if (s.behind) continue;
      const d = Math.hypot(s.x - x, s.y - y); if (d < R * 0.8) tryPt(m, 'midpoint', d, { edge: e }, e);
    }
  }

  // intersections: two edges meeting under the cursor; apparent: crossing on screen only (snaps onto the nearer one)
  if (!pt || pt.type !== 'endpoint') {
    const near = [];
    for (const e of edges) {
      if (e.soft || (opts.skip && opts.skip(e))) continue;
      const a = view.toScreen(e.A), b = view.toScreen(e.B); if (a.behind || b.behind) continue;
      if (segDist2D(x, y, a, b).d < R) { near.push({ e, a, b }); if (near.length > 40) break; }
    }
    for (const g of model.guides) if (g.type === 'line') { const A = g.p.clone().addScaledVector(g.d, -1e5), B = g.p.clone().addScaledVector(g.d, 1e5); const p0 = closestOnLineToRay(g.p, g.d, ray); if (!p0) continue; const s0 = view.toScreen(p0); if (Math.hypot(s0.x - x, s0.y - y) < R) { const A2 = p0.clone().addScaledVector(g.d, -view.modelRadius() * 4), B2 = p0.clone().addScaledVector(g.d, view.modelRadius() * 4); near.push({ e: { A: A2, B: B2, guide: true }, a: view.toScreen(A2), b: view.toScreen(B2) }); void A; void B; } }
    for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
      const E = near[i], F = near[j];
      const r = segSeg3(E.e.A, E.e.B, F.e.A, F.e.B);
      if (r && r.d < view.pixelWorld(r.p) * 1.5) {
        // skip the shared corner of two edges (that's an endpoint)
        if ((r.s < 1e-4 || r.s > 1 - 1e-4) && (r.t < 1e-4 || r.t > 1 - 1e-4)) continue;
        const m = r.p.clone().add(r.q).multiplyScalar(0.5); const sm = view.toScreen(m); const d = Math.hypot(sm.x - x, sm.y - y);
        if (d < R) tryPt(m, 'intersection', d - 1.5, { edges: [E.e, F.e] }, ins(E.e) || ins(F.e) ? null : E.e);
        continue;
      }
      // crossing on screen only
      const den = (E.b.x - E.a.x) * (F.b.y - F.a.y) - (E.b.y - E.a.y) * (F.b.x - F.a.x); if (Math.abs(den) < 1e-9) continue;
      const t = ((F.a.x - E.a.x) * (F.b.y - F.a.y) - (F.a.y - E.a.y) * (F.b.x - F.a.x)) / den, u = ((F.a.x - E.a.x) * (E.b.y - E.a.y) - (F.a.y - E.a.y) * (E.b.x - E.a.x)) / den;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      const sx = E.a.x + (E.b.x - E.a.x) * t, sy = E.a.y + (E.b.y - E.a.y) * t; const d = Math.hypot(sx - x, sy - y); if (d >= R) continue;
      const r2 = view.ray(sx, sy).ray; const pE = closestOnSegToRay(E.e.A, E.e.B, r2), pF = closestOnSegToRay(F.e.A, F.e.B, r2);
      // the nearer one (inside a group: the one in the group)
      const eIn = ins(E.e), fIn = ins(F.e); const pN = eIn !== fIn ? (eIn ? pE : pF) : view.depth(pE) <= view.depth(pF) ? pE : pF;
      tryPt(pN, 'apparent', d + 1, { edges: [E.e, F.e] }, pN === pE ? E.e : F.e);
    }
  }
  // centers of arcs and circles
  // pausing over (or passing across) a circle or arc wakes its center: then the whole inner part of it snaps there
  {
    const CC = curveCenters(view); const now = performance.now(); const wake = (view._wake = view._wake || new Map());
    if (modeOn('center')) for (const e of edges) { if (e.ccIdx == null || (opts.skip && opts.skip(e))) continue; const a = view.toScreen(e.A), b = view.toScreen(e.B); if (a.behind || b.behind) continue; if (segDist2D(x, y, a, b).d < 7) wake.set(e.ccIdx, now); }
    if (!pt || pt.type === 'midpoint' || pt.type === 'edge') for (let i = 0; i < CC.length; i++) {
      const c = CC[i]; const s = view.toScreen(c.p); if (s.behind) continue; const d = Math.hypot(s.x - x, s.y - y);
      const woke = now - (wake.get(i) || -1e9) < 6000; const pr = view.pixelWorld(c.p) > 0 ? c.r / view.pixelWorld(c.p) : 0;
      const catchR = woke ? Math.max(R + 4, Math.min(pr * 0.55, 80)) : R + 4;
      if (d < catchR) { if (woke) wake.set(i, now); tryPt(c.p, 'center', Math.min(d - 0.5, R - 1), { curve: c }, c); }
    }
  }
  // perpendicular from the start point onto an edge
  if (opts.from && !opts.lock && (!pt || pt.type === 'apparent')) {
    for (const e of edges) {
      if (e.soft || (opts.skip && opts.skip(e))) continue;
      const a = view.toScreen(e.A), b = view.toScreen(e.B); if (a.behind || b.behind || segDist2D(x, y, a, b).d > R * 2) continue;
      const AB = e.B.clone().sub(e.A); const L2 = AB.lengthSq(); if (L2 < 1e-9) continue; const t = opts.from.clone().sub(e.A).dot(AB) / L2; if (t <= 1e-4 || t >= 1 - 1e-4) continue;
      const f = e.A.clone().addScaledVector(AB, t); if (f.distanceTo(opts.from) < 1e-6) continue; const s = view.toScreen(f); const d = Math.hypot(s.x - x, s.y - y);
      if (d < R) tryPt(f, 'perpendicular', d, { edge: e }, e);
    }
  }

  const from = opts.from;
  // where a guiding line (an axis or polar direction from the start point) crosses an edge near the cursor:
  // snap exactly onto the edge there, so a line drawn across a face ends on its far edge and splits it
  const onLine = (o, d) => {
    if (opts.osnap === false) return null;
    let best = null, bd = 14;
    for (const e of edges) {
      if (e.soft || (opts.skip && opts.skip(e))) continue;
      const a = view.toScreen(e.A), b = view.toScreen(e.B); if (a.behind || b.behind || segDist2D(x, y, a, b).d > 14) continue;
      const v = e.B.clone().sub(e.A), w0 = o.clone().sub(e.A); const A1 = d.dot(d), B1 = d.dot(v), C1 = v.dot(v), D1 = d.dot(w0), E1 = v.dot(w0); const den = A1 * C1 - B1 * B1; if (Math.abs(den) < 1e-9 * A1 * C1) continue;
      const sP = (B1 * E1 - C1 * D1) / den, t = (A1 * E1 - B1 * D1) / den; if (t < -1e-6 || t > 1 + 1e-6) continue;
      const P1 = o.clone().addScaledVector(d, sP), P2 = e.A.clone().addScaledVector(v, Math.min(1, Math.max(0, t)));
      if (P1.distanceTo(P2) > Math.max(1e-6, view.pixelWorld(P2) * 0.75) || P2.distanceTo(o) < 1e-6) continue;
      const sc = view.toScreen(P2); const dd = Math.hypot(sc.x - x, sc.y - y); if (dd < bd && visible(P2, e)) { bd = dd; best = { p: P2, edge: e }; }
    }
    return best;
  };
  let lockDir = null, lockAx = null;
  if (opts.lock) { if (typeof opts.lock === 'string') { lockAx = axisInfo(opts.lock); lockDir = lockAx.d; } else lockDir = opts.lock; }

  if (from && lockDir) {
    const le = !pt ? onLine(from, lockDir) : null;
    let p = pt ? from.clone().addScaledVector(lockDir, pt.p.clone().sub(from).dot(lockDir)) : le ? le.p : closestOnLineToRay(from, lockDir, ray);
    if (!p) p = from.clone();
    return { p, type: 'axis', locked: true, axis: lockAx?.key, color: lockAx?.color || '#c026d3', label: lockAx ? `On ${lockAx.name} Axis` : 'Locked', snap: pt };
  }
  if (pt) return { ...pt, ...INF[pt.type], hit };

  // object snap tracking (like AutoCAD): dashed paths from points picked up by pausing on them,
  // along the axes (and polar angles), their lines' extensions, and the axes from the start point; where two cross, snap there
  if (opts.track && opts.track.length) {
    const paths = [];
    const AXN = { x: 'Red', y: 'Green', z: 'Blue' };
    for (const q of opts.track) {
      for (const a of AX) paths.push({ o: q.p, d: a.d, color: a.color, what: `${AXN[a.key]} from ${q.label}` });
      for (const P of polarDirs(opts.trackAngles, ray.direction)) paths.push({ o: q.p, d: P.d, color: '#2f8f45', what: `${P.what}, from ${q.label}` });
      if (!opts.snaps || opts.snaps.ext !== false) for (const d of q.ext || []) paths.push({ o: q.p, d, color: '#2f8f45', what: `Extension from ${q.label}`, ray: true });
    }
    if (from) { const inPl = (d) => !opts.plane || Math.abs(d.dot(opts.plane.n)) <= 1e-3; for (const a of AX) if (inPl(a.d)) paths.push({ o: from, d: a.d, color: a.color, what: `${AXN[a.key]} axis`, fromAxis: true }); for (const P of polarDirs(opts.polar, ray.direction)) if (inPl(P.d)) paths.push({ o: from, d: P.d, color: '#2f8f45', what: P.what, fromAxis: true }); }
    const hits = [];
    for (const P of paths) {
      const q = closestOnLineToRay(P.o, P.d, ray); if (!q) continue; if (P.ray && q.clone().sub(P.o).dot(P.d) <= 0) continue;
      const s = view.toScreen(q); if (s.behind) continue; const sd = Math.hypot(s.x - x, s.y - y);
      if (sd < 8 && q.distanceTo(P.o) > view.pixelWorld(q) * 4) hits.push({ ...P, q, sd });
    }
    if (hits.some((h) => !h.fromAxis)) {
      hits.sort((a, b) => a.sd - b.sd);
      for (let i = 0; i < hits.length; i++) for (let j = i + 1; j < hits.length; j++) {
        const A = hits[i], B = hits[j]; if (A.o.equals(B.o) || (A.fromAxis && B.fromAxis)) continue;
        // closest points of the two lines
        const w = A.o.clone().sub(B.o); const a = A.d.dot(A.d), b = A.d.dot(B.d), c = B.d.dot(B.d), dd = A.d.dot(w), ee = B.d.dot(w); const den = a * c - b * b; if (Math.abs(den) < 1e-9) continue;
        const sA = (b * ee - c * dd) / den, sB = (a * ee - b * dd) / den; const pA = A.o.clone().addScaledVector(A.d, sA), pB = B.o.clone().addScaledVector(B.d, sB);
        if (pA.distanceTo(pB) > view.pixelWorld(pA) * 2) continue;
        const m = pA.add(pB).multiplyScalar(0.5); const sm = view.toScreen(m); if (Math.hypot(sm.x - x, sm.y - y) > 14) continue;
        return { p: m, type: 'track', color: '#2f8f45', label: `${A.what} & ${B.what}`, paths: [A, B], hit };
      }
      const h = hits.find((x2) => !x2.fromAxis);
      return { p: h.q, type: 'track', color: h.color, label: h.what, paths: [h], hit, axis: h.d.equals(AXIS.x) ? 'x' : h.d.equals(AXIS.y) ? 'y' : h.d.equals(AXIS.z) ? 'z' : null };
    }
  }

  // axis directions from the start point
  if (from) {
    let best = null, bd = 10;
    const offPlane = (d) => opts.plane && Math.abs(d.dot(opts.plane.n)) > 1e-3; // drawing flat (a rectangle, a circle): only directions in its plane
    for (const a of AX) {
      if (offPlane(a.d)) continue;
      const p = closestOnLineToRay(from, a.d, ray); if (!p) continue;
      if (p.distanceTo(from) < 1e-6) continue;
      const s = view.toScreen(p); if (s.behind) continue;
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < bd) { bd = d; best = { p, type: 'axis', axis: a.key, color: a.color, label: `On ${a.name} Axis` }; }
    }
    if (best) { const ex = onLine(from, AXIS[best.axis]); if (ex) return { ...best, p: ex.p, edge: ex.edge, label: `${best.label}, on edge`, hit }; return { ...best, hit }; }
    // polar angles from the start point, in the axis planes
    // (over a face, only directions lying in that face; the ground plane's angles get a wider catch than the upright planes')
    let pb = null, pdd = 8;
    for (const P of polarDirs(opts.polar, ray.direction)) {
      if ((hit && Math.abs(P.d.dot(hit.normal)) > 1e-3) || offPlane(P.d)) continue;
      const p = closestOnLineToRay(from, P.d, ray); if (!p || p.distanceTo(from) < 1e-6) continue;
      const s = view.toScreen(p); if (s.behind) continue; const d = Math.hypot(s.x - x, s.y - y) + (P.flat ? 0 : 2.5);
      if (d < pdd) { pdd = d; pb = { p, type: 'track', color: '#2f8f45', label: P.what, paths: [{ o: from, d: P.d, color: '#2f8f45' }] }; }
    }
    if (pb) { const ex = onLine(from, pb.paths[0].d); if (ex) { pb.p = ex.p; pb.edge = ex.edge; pb.label += ', on edge'; } }
    if (pb) return { ...pb, hit };
  }

  // edges
  let eb = null, ed = 8;
  if (opts.osnap !== false) for (const e of edges) {
    if (e.soft || (opts.skip && opts.skip(e))) continue;
    const a = view.toScreen(e.A), b = view.toScreen(e.B); if (a.behind && b.behind) continue;
    const d = segDist2D(x, y, a, b).d + (inside && !ins(e) ? 1.5 : 0);
    if (d < ed) { const p = closestOnSegToRay(e.A, e.B, ray); if (visible(p, e)) { ed = d; eb = { p, type: 'edge', edge: e, ...INF.edge }; } }
  }
  if (eb) return { ...eb, hit };
  // guide lines
  for (const g of model.guides) if (g.type === 'line') {
    const p = closestOnLineToRay(g.p, g.d, ray); if (!p) continue;
    const s = view.toScreen(p); if (s.behind) continue;
    if (Math.hypot(s.x - x, s.y - y) < 6 && visible(p)) return { p, type: 'guide', guide: g, ...INF.guide, hit };
  }
  if (hit) return { p: hit.point.clone(), type: 'face', normal: hit.normal, ...INF.face, hit };

  // plane fallback
  const pl = opts.plane || { n: AXIS.z, p: new V3() };
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(pl.n, pl.p);
  const p = new V3();
  const dn = Math.abs(ray.direction.dot(pl.n));
  if (dn > 0.02 && ray.intersectPlane(plane, p) && (!from || p.distanceTo(from) < view.modelRadius() * 50)) return { p, type: 'ground', ...INF.ground };
  // ray parallel to plane: use a plane through `from` facing the camera
  const base = from || view.target;
  const vp = new THREE.Plane().setFromNormalAndCoplanarPoint(view.viewDir().negate(), base);
  if (ray.intersectPlane(vp, p)) return { p, type: 'ground', ...INF.ground };
  return { p: base.clone(), type: 'ground', ...INF.ground };
}
