// Planar-face boundary mesh, modeled on how SketchUp stores geometry:
// vertices, edges (lines) and faces (planar polygons with holes) bounded by edges.
import * as THREE from 'three';

const V3 = THREE.Vector3;
export const EPS = 1e-3; // inches
const PLANE_EPS = 5e-3;

export const ekey = (a, b) => (a < b ? a + '_' + b : b + '_' + a);

// ---------- small geometry helpers ----------
export function newell(pts) {
  const n = new V3();
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    n.x += (a.y - b.y) * (a.z + b.z);
    n.y += (a.z - b.z) * (a.x + b.x);
    n.z += (a.x - b.x) * (a.y + b.y);
  }
  return n;
}

export function basisFor(n) {
  const u = new V3();
  if (Math.abs(n.z) < 0.9) u.set(0, 0, 1).cross(n).normalize(); // horizontal u for walls
  else u.set(1, 0, 0).sub(n.clone().multiplyScalar(n.x)).normalize();
  const v = n.clone().cross(u).normalize();
  return { u, v };
}

export function to2D(pts, n, b = basisFor(n)) {
  return pts.map((p) => new THREE.Vector2(p.dot(b.u), p.dot(b.v)));
}

export function area2D(p) {
  let a = 0;
  for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length]; a += q.x * r.y - r.x * q.y; }
  return a / 2;
}

function distSeg2D(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y; const l2 = dx * dx + dy * dy;
  let t = l2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
  const x = a.x + t * dx - p.x, y = a.y + t * dy - p.y; return Math.sqrt(x * x + y * y);
}

// returns 1 inside, 0 on boundary, -1 outside
export function pip2D(p, poly, tol = EPS * 2) {
  for (let i = 0; i < poly.length; i++) if (distSeg2D(p, poly[i], poly[(i + 1) % poly.length]) < tol) return 0;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside ? 1 : -1;
}

export function interiorPoint2D(outer, holes = []) {
  // centroid of the largest triangle of a triangulation: always strictly inside
  const tris = THREE.ShapeUtils.triangulateShape(outer.map((p) => p.clone()), holes.map((h) => h.map((p) => p.clone())));
  const all = outer.concat(...holes);
  let best = null, bestA = -1;
  for (const t of tris) {
    const a = all[t[0]], b = all[t[1]], c = all[t[2]];
    const ar = Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y));
    if (ar > bestA) { bestA = ar; best = new THREE.Vector2((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3); }
  }
  if (!best) { best = new THREE.Vector2(); outer.forEach((p) => best.add(p)); best.multiplyScalar(1 / outer.length); }
  return best;
}

function closestSegSeg(p1, q1, p2, q2) {
  const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r);
  const c = d1.dot(r), b = d1.dot(d2); const den = a * e - b * b;
  if (den < 1e-9 * a * e) return null; // parallel
  let s = (b * f - c * e) / den, t = (a * f - b * c) / den;
  if (s < 0 || s > 1 || t < 0 || t > 1) return null;
  const c1 = p1.clone().addScaledVector(d1, s), c2 = p2.clone().addScaledVector(d2, t);
  return { s, t, p: c1, dist: c1.distanceTo(c2) };
}

// ---------- the mesh ----------
export class MeshData {
  constructor() { this.v = new Map(); this.e = new Map(); this.f = new Map(); this.nv = 1; this.nf = 1; }

  P(id) { return this.v.get(id); }
  newVert(p) { const id = this.nv++; this.v.set(id, new V3(p.x, p.y, p.z)); return id; }
  findVert(p, except = 0, eps = EPS) {
    const e2 = eps * eps;
    for (const [id, q] of this.v) if (id !== except && q.distanceToSquared(p) < e2) return id;
    return 0;
  }

  // vertex for a user-picked point: reuses an existing vertex or splits an edge it lies on
  addPoint(p) {
    let id = this.findVert(p); if (id) return id;
    id = this.newVert(p);
    for (const [k, e] of this.e) {
      const A = this.P(e.a), B = this.P(e.b);
      const ab = B.clone().sub(A); const l2 = ab.lengthSq();
      const t = p.clone().sub(A).dot(ab) / l2;
      if (t <= 0 || t >= 1) continue;
      if (A.clone().addScaledVector(ab, t).distanceTo(p) < EPS) { this.splitEdge(k, id); break; }
    }
    return id;
  }

  splitEdge(k, m) {
    const e = this.e.get(k); if (!e) return;
    this.e.delete(k);
    const props = { soft: e.soft, curve: e.curve };
    this._setEdge(e.a, m, props); this._setEdge(m, e.b, props);
    for (const f of this.f.values()) for (const loop of [f.outer, ...f.holes]) {
      for (let i = 0; i < loop.length; i++) {
        const j = (i + 1) % loop.length;
        if ((loop[i] === e.a && loop[j] === e.b) || (loop[i] === e.b && loop[j] === e.a)) { loop.splice(i + 1, 0, m); break; }
      }
    }
  }

  _setEdge(a, b, props = {}) {
    const k = ekey(a, b);
    if (!this.e.has(k)) this.e.set(k, { a: Math.min(a, b), b: Math.max(a, b), soft: !!props.soft, curve: props.curve || 0 });
    return k;
  }

  // add an edge, splitting at vertices on it and at crossings with other edges
  addEdge(a, b, props = {}) {
    if (a === b) return [];
    const A = this.P(a), B = this.P(b);
    const dir = B.clone().sub(A); const len = dir.length(); dir.divideScalar(len);
    const pts = [];
    for (const [id, q] of this.v) {
      if (id === a || id === b) continue;
      const t = q.clone().sub(A).dot(dir);
      if (t <= EPS || t >= len - EPS) continue;
      if (A.clone().addScaledVector(dir, t).distanceTo(q) < EPS) pts.push({ t: t / len, id });
    }
    for (const [k, e] of [...this.e]) {
      if (e.a === a || e.a === b || e.b === a || e.b === b) continue;
      const C = this.P(e.a), D = this.P(e.b);
      const hit = closestSegSeg(A, B, C, D);
      if (!hit || hit.dist > EPS) continue;
      const tolA = EPS / len, tolC = EPS / C.distanceTo(D);
      if (hit.s <= tolA || hit.s >= 1 - tolA || hit.t <= tolC || hit.t >= 1 - tolC) continue;
      let m = this.findVert(hit.p); if (!m) m = this.newVert(hit.p);
      if (m !== e.a && m !== e.b && this.e.has(k)) this.splitEdge(k, m);
      if (!pts.some((x) => x.id === m)) pts.push({ t: hit.s, id: m });
    }
    pts.sort((x, y) => x.t - y.t);
    const chain = [a, ...pts.map((x) => x.id), b];
    const keys = [];
    for (let i = 0; i < chain.length - 1; i++) if (chain[i] !== chain[i + 1]) keys.push(this._setEdge(chain[i], chain[i + 1], props));
    return keys;
  }

  // add a face; outer becomes CCW about its own normal, holes CW
  addFace(outer, holes = [], props = {}, normal = null) {
    outer = dedupeLoop(outer);
    if (outer.length < 3) return 0;
    let n = newell(outer.map((i) => this.P(i)));
    if (n.lengthSq() < 1e-12) return 0;
    if (normal && n.dot(normal) < 0) outer = outer.slice().reverse();
    n = newell(outer.map((i) => this.P(i))).normalize();
    holes = holes.map(dedupeLoop).filter((h) => h.length >= 3).map((h) => (newell(h.map((i) => this.P(i))).dot(n) > 0 ? h.slice().reverse() : h.slice()));
    for (const L of [outer, ...holes]) for (let i = 0; i < L.length; i++) this._setEdge(L[i], L[(i + 1) % L.length]);
    const id = this.nf++;
    this.f.set(id, { outer: outer.slice(), holes, mat: props.mat ?? null, back: props.back ?? null });
    return id;
  }

  loops(f) { return [f.outer, ...f.holes]; }
  faceNormal(f) { if (typeof f === 'number') f = this.f.get(f); return newell(f.outer.map((i) => this.P(i))).normalize(); }
  facePlane(f) { if (typeof f === 'number') f = this.f.get(f); const n = this.faceNormal(f); return { n, d: n.dot(this.P(f.outer[0])) }; }
  faceCenter(f) { if (typeof f === 'number') f = this.f.get(f); const c = new V3(); f.outer.forEach((i) => c.add(this.P(i))); return c.multiplyScalar(1 / f.outer.length); }
  faceArea(f) {
    if (typeof f === 'number') f = this.f.get(f);
    const n = this.faceNormal(f);
    let a = newell(f.outer.map((i) => this.P(i))).length() / 2;
    for (const h of f.holes) a -= newell(h.map((i) => this.P(i))).length() / 2;
    return a;
  }
  face2D(f, n = this.faceNormal(f)) {
    const b = basisFor(n);
    return { b, outer: to2D(f.outer.map((i) => this.P(i)), n, b), holes: f.holes.map((h) => to2D(h.map((i) => this.P(i)), n, b)) };
  }
  // strictly inside the face region (not on its boundary, not in a hole)
  pointInFace(p, f, plane = this.facePlane(f)) {
    if (Math.abs(plane.n.dot(p) - plane.d) > PLANE_EPS) return false;
    const { b, outer, holes } = this.face2D(f, plane.n);
    const q = new THREE.Vector2(p.dot(b.u), p.dot(b.v));
    if (pip2D(q, outer) !== 1) return false;
    for (const h of holes) if (pip2D(q, h) !== -1) return false;
    return true;
  }

  edgeFaces() {
    const m = new Map();
    for (const [fid, f] of this.f) for (const L of this.loops(f)) for (let i = 0; i < L.length; i++) {
      const k = ekey(L[i], L[(i + 1) % L.length]);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(fid);
    }
    return m;
  }
  vertEdges() {
    const m = new Map();
    for (const [k, e] of this.e) {
      if (!m.has(e.a)) m.set(e.a, []); if (!m.has(e.b)) m.set(e.b, []);
      m.get(e.a).push(k); m.get(e.b).push(k);
    }
    return m;
  }

  // ---------- automatic face finding ("healing") ----------
  _planeAdj(n, d) {
    const inP = (id) => Math.abs(n.dot(this.P(id)) - d) < PLANE_EPS;
    const adj = new Map();
    for (const e of this.e.values()) {
      if (!inP(e.a) || !inP(e.b)) continue;
      if (!adj.has(e.a)) adj.set(e.a, new Set()); if (!adj.has(e.b)) adj.set(e.b, new Set());
      adj.get(e.a).add(e.b); adj.get(e.b).add(e.a);
    }
    // prune dangling chains
    let changed = true;
    while (changed) {
      changed = false;
      for (const [id, s] of adj) if (s.size <= 1) { for (const o of s) adj.get(o)?.delete(id); adj.delete(id); changed = true; }
    }
    return adj;
  }

  _walk(a, b, n, adj) {
    if (!adj.has(a) || !adj.has(b) || !adj.get(a).has(b)) return null;
    const cyc = [a]; let prev = a, cur = b;
    const seen = new Set([a]);
    for (let step = 0; step < 2000; step++) {
      if (cur === a) break;
      if (seen.has(cur)) return null;
      cyc.push(cur); seen.add(cur);
      const din = this.P(cur).clone().sub(this.P(prev)).normalize();
      let best = 0, bestT = -Infinity;
      for (const w of adj.get(cur)) {
        if (w === prev) continue;
        const dout = this.P(w).clone().sub(this.P(cur)).normalize();
        const th = Math.atan2(n.dot(din.clone().cross(dout)), din.dot(dout));
        if (th > bestT) { bestT = th; best = w; }
      }
      if (!best) return null;
      prev = cur; cur = best;
    }
    if (cur !== a) return null;
    if (newell(cyc.map((i) => this.P(i))).dot(n) <= 1e-9) return null;
    return cyc;
  }

  _candidatePlanes(e, hint) {
    const A = this.P(e.a), B = this.P(e.b);
    const ab = B.clone().sub(A).normalize();
    const out = [];
    const ve = this.vertEdges();
    for (const v of [e.a, e.b]) for (const k of ve.get(v) || []) {
      const o = this.e.get(k); const w = o.a === v ? o.b : o.a;
      if (w === e.a || w === e.b) continue;
      const n = ab.clone().cross(this.P(w).clone().sub(A)).normalize();
      if (!isFinite(n.x) || n.lengthSq() < 0.5) continue;
      if (out.some((m) => Math.abs(m.dot(n)) > 1 - 1e-6)) continue;
      out.push(n);
    }
    return out.map((n) => orientNormal(n, A, hint));
  }

  _hasFace(cyc) {
    const s = new Set(cyc);
    for (const f of this.f.values()) if (f.outer.length === cyc.length && f.outer.every((i) => s.has(i))) return true;
    return false;
  }

  // Find and create faces closed by newly drawn edges. Faces the new edges cut across are re-faced.
  heal(newKeys, hint = null) {
    newKeys = [...new Set(newKeys)].filter((k) => this.e.has(k));
    const created = [];
    if (!newKeys.length) return created;
    const newSet = new Set(newKeys);
    // 1. faces the new edges lie inside of
    const regions = [];
    for (const k of newKeys) {
      const e = this.e.get(k); const A = this.P(e.a), B = this.P(e.b);
      const mid = A.clone().add(B).multiplyScalar(0.5);
      for (const [fid, f] of this.f) {
        const pl = this.facePlane(f);
        if (Math.abs(pl.n.dot(A) - pl.d) > PLANE_EPS || Math.abs(pl.n.dot(B) - pl.d) > PLANE_EPS) continue;
        if (this.pointInFace(mid, f, pl)) {
          const f2 = this.face2D(f, pl.n);
          regions.push({ fid, face: f, n: pl.n, d: pl.d, ...f2 });
          this.f.delete(fid);
        }
      }
    }
    const inRegion = (r, p3) => {
      if (Math.abs(r.n.dot(p3) - r.d) > PLANE_EPS) return false;
      const q = new THREE.Vector2(p3.dot(r.b.u), p3.dot(r.b.v));
      if (pip2D(q, r.outer) !== 1) return false;
      for (const h of r.holes) if (pip2D(q, h) !== -1) return false;
      return true;
    };
    // 2. seeds
    const seeds = newKeys.map((k) => ({ k, region: null }));
    for (const r of regions) for (const L of this.loops(r.face)) for (let i = 0; i < L.length; i++) seeds.push({ k: ekey(L[i], L[(i + 1) % L.length]), region: r });
    const adjCache = new Map();
    const getAdj = (n, d) => {
      const key = n.x.toFixed(5) + ',' + n.y.toFixed(5) + ',' + n.z.toFixed(5) + ',' + d.toFixed(4);
      if (!adjCache.has(key)) adjCache.set(key, this._planeAdj(n, d));
      return adjCache.get(key);
    };
    for (const s of seeds) {
      const e = this.e.get(s.k); if (!e) continue;
      const A = this.P(e.a);
      let planes;
      if (s.region) planes = [s.region.n];
      else {
        const inR = regions.find((r) => Math.abs(r.n.dot(A) - r.d) < PLANE_EPS && Math.abs(r.n.dot(this.P(e.b)) - r.d) < PLANE_EPS);
        planes = this._candidatePlanes(e, hint);
        if (inR) planes = [inR.n, ...planes.filter((n) => Math.abs(n.dot(inR.n)) < 1 - 1e-6)];
      }
      for (const n of planes) {
        const d = n.dot(A);
        const adj = getAdj(n, d);
        for (const [x, y] of [[e.a, e.b], [e.b, e.a]]) {
          const cyc = this._walk(x, y, n, adj);
          if (!cyc || this._hasFace(cyc)) continue;
          const pts = cyc.map((i) => this.P(i));
          const b = basisFor(n);
          const ip2 = interiorPoint2D(to2D(pts, n, b));
          const ip = b.u.clone().multiplyScalar(ip2.x).addScaledVector(b.v, ip2.y).addScaledVector(n, d);
          const reg = regions.find((r) => inRegion(r, ip));
          let usesNew = false;
          for (let i = 0; i < cyc.length; i++) if (newSet.has(ekey(cyc[i], cyc[(i + 1) % cyc.length]))) { usesNew = true; break; }
          if (!reg && !usesNew) continue;
          // the region's own orientation wins
          const props = reg ? { mat: reg.face.mat, back: reg.face.back } : {};
          const fid = this.addFace(cyc, [], props, reg ? reg.n : n);
          if (fid) created.push(fid);
        }
      }
    }
    // 3. holes: faces/empty hole loops lying inside new faces
    for (const fid of created) {
      const F = this.f.get(fid); if (!F) continue;
      const pl = this.facePlane(F); const b = basisFor(pl.n);
      const outer2 = to2D(F.outer.map((i) => this.P(i)), pl.n, b);
      const cands = [];
      const consider = (loop) => {
        if (!loop.every((i) => Math.abs(pl.n.dot(this.P(i)) - pl.d) < PLANE_EPS)) return;
        const l2 = to2D(loop.map((i) => this.P(i)), pl.n, b);
        if (!l2.every((p) => pip2D(p, outer2) >= 0)) return;
        if (pip2D(interiorPoint2D(l2), outer2) !== 1) return;
        if (loop.length === F.outer.length && loop.every((i) => F.outer.includes(i))) return;
        cands.push({ loop, l2 });
      };
      for (const [gid, G] of this.f) if (gid !== fid) consider(G.outer);
      for (const r of regions) for (const h of r.face.holes) if (h.every((i) => this.v.has(i)) && !this._hasFace(h)) consider(h);
      // keep outermost candidates only
      const holes = cands.filter((c) => !cands.some((o) => o !== c && pip2D(interiorPoint2D(c.l2), o.l2) === 1 && c.l2.every((p) => pip2D(p, o.l2) >= 0)));
      const seen = new Set();
      for (const h of holes) {
        const key = [...h.loop].sort((x, y) => x - y).join(',');
        if (seen.has(key)) continue; seen.add(key);
        // a hole loop must not share edges with the outer loop
        F.holes.push(newell(h.loop.map((i) => this.P(i))).dot(pl.n) > 0 ? h.loop.slice().reverse() : h.loop.slice());
      }
    }
    return created;
  }

  // ---------- deletion ----------
  deleteFace(fid) { this.f.delete(fid); }

  deleteEdge(k, { merge = true } = {}) {
    const e = this.e.get(k); if (!e) return;
    const ef = this.edgeFaces().get(k) || [];
    let merged = false;
    if (merge && ef.length === 2) {
      const [F, G] = ef.map((i) => this.f.get(i));
      const nF = this.faceNormal(F), nG = this.faceNormal(G);
      const pF = this.facePlane(F);
      const coplanar = Math.abs(pF.n.dot(this.P(G.outer[0])) - pF.d) < PLANE_EPS;
      if (coplanar && Math.abs(nF.dot(nG)) > 1 - 1e-6) {
        const inOuter = (f) => hasLoopEdge(f.outer, e.a, e.b);
        if (inOuter(F) && inOuter(G) && nF.dot(nG) > 0) {
          const [x, y] = loopEdgeDir(F.outer, e.a, e.b); // F has x->y
          const A = rotateTo(F.outer, y); // y ... x
          const B = rotateTo(G.outer, x); // x ... y
          F.outer = dedupeLoop([...A, ...B.slice(1, -1)]);
          F.holes.push(...G.holes);
          this.f.delete(ef[1]); merged = true;
        } else {
          // an inner face filling a hole of the other: remove the hole
          for (const [a, b] of [[F, G], [G, F]]) {
            const hi = a.holes.findIndex((h) => hasLoopEdge(h, e.a, e.b) && h.length === b.outer.length && h.every((i) => b.outer.includes(i)));
            if (hi >= 0) { a.holes.splice(hi, 1); this.f.delete(ef[a === F ? 1 : 0]); merged = true; break; }
          }
        }
      }
    }
    if (!merged) for (const fid of ef) this.f.delete(fid);
    this.e.delete(k);
    for (const v of [e.a, e.b]) this.cleanupVertex(v);
  }

  // remove a vertex left with no edges, or merge two collinear edges through it
  cleanupVertex(v) {
    if (!this.v.has(v)) return;
    const ks = [...this.e].filter(([, e]) => e.a === v || e.b === v).map(([k]) => k);
    if (ks.length === 0) {
      for (const f of this.f.values()) if (this.loops(f).some((L) => L.includes(v))) return;
      this.v.delete(v); return;
    }
    if (ks.length !== 2) return;
    const [e1, e2] = ks.map((k) => this.e.get(k));
    const a = e1.a === v ? e1.b : e1.a, b = e2.a === v ? e2.b : e2.a;
    const P = this.P(v), A = this.P(a), B = this.P(b);
    const d1 = P.clone().sub(A).normalize(), d2 = B.clone().sub(P).normalize();
    if (d1.dot(d2) < 1 - 1e-9) return;
    if (e1.soft !== e2.soft) return;
    this.e.delete(ks[0]); this.e.delete(ks[1]);
    this._setEdge(a, b, { soft: e1.soft, curve: e1.curve });
    for (const f of this.f.values()) for (const L of this.loops(f)) { const i = L.indexOf(v); if (i >= 0) L.splice(i, 1); }
    this.v.delete(v);
  }

  removeOrphans() {
    const used = new Set();
    for (const e of this.e.values()) { used.add(e.a); used.add(e.b); }
    for (const id of [...this.v.keys()]) if (!used.has(id)) this.v.delete(id);
  }

  // merge vertices that sit at the same position as others
  weld(ids) {
    const remap = new Map();
    for (const id of ids) {
      if (!this.v.has(id)) continue;
      const o = this.findVert(this.P(id), id);
      if (o && !remap.has(o)) remap.set(id, o);
    }
    if (!remap.size) return;
    const R = (i) => remap.get(i) ?? i;
    const old = this.e; this.e = new Map();
    for (const e of old.values()) { const a = R(e.a), b = R(e.b); if (a !== b) this._setEdge(a, b, e); }
    for (const [fid, f] of this.f) {
      f.outer = dedupeLoop(f.outer.map(R)); f.holes = f.holes.map((h) => dedupeLoop(h.map(R))).filter((h) => h.length >= 3);
      if (f.outer.length < 3) this.f.delete(fid);
    }
    for (const id of remap.keys()) this.v.delete(id);
    // two faces on the same loop facing opposite ways cancel out (e.g. a push that cuts through)
    const byKey = new Map();
    for (const [fid, f] of this.f) {
      if (f.holes.length) continue;
      const key = [...f.outer].sort((x, y) => x - y).join(',');
      if (byKey.has(key)) { this.f.delete(fid); this.f.delete(byKey.get(key)); byKey.delete(key); }
      else byKey.set(key, fid);
    }
  }

  // ---------- modeling operations ----------
  // collapse back-and-forth spikes in a face loop (u → v → w where w lies back along u-v)
  _despike(L, cand) {
    for (let guard = 0; guard < 400 && L.length > 3; guard++) {
      let hit = -1;
      for (let j = 0; j < L.length; j++) {
        const u = L[(j - 1 + L.length) % L.length], v = L[j], w = L[(j + 1) % L.length];
        const d1 = this.P(u).clone().sub(this.P(v)), d2 = this.P(w).clone().sub(this.P(v));
        if (u === w || d1.length() < EPS || d2.length() < EPS || d1.normalize().dot(d2.normalize()) > 1 - 1e-6) { hit = j; break; }
      }
      if (hit < 0) return;
      const u = L[(hit - 1 + L.length) % L.length], v = L[hit], w = L[(hit + 1) % L.length];
      cand.add(ekey(u, v)); cand.add(ekey(v, w)); L.splice(hit, 1);
      if (u !== w) this._setEdge(u, w); else { L.splice(L.indexOf(w), 1); }
    }
  }

  // Loose edges that were moved or copied into place join the geometry the way drawn lines do:
  // an end landing on another edge splits it, crossings split both edges, and an edge running
  // across a face from boundary to boundary splits that face in two.
  integrate(keys, hint = null) {
    const ef = this.edgeFaces();
    keys = keys.filter((k) => this.e.has(k) && !(ef.get(k) || []).length);
    if (!keys.length) return [];
    const vs = new Set(); for (const k of keys) { const e = this.e.get(k); vs.add(e.a); vs.add(e.b); }
    for (const v of vs) {
      const p = this.P(v);
      for (const [k, e] of [...this.e]) {
        if (e.a === v || e.b === v || keys.includes(k)) continue;
        const A = this.P(e.a), B = this.P(e.b); const ab = B.clone().sub(A); const l2 = ab.lengthSq(); if (l2 < 1e-12) continue;
        const t = p.clone().sub(A).dot(ab) / l2; if (t <= 1e-6 || t >= 1 - 1e-6) continue;
        if (A.clone().addScaledVector(ab, t).distanceTo(p) < EPS) { this.splitEdge(k, v); break; }
      }
    }
    const out = [];
    for (const k of keys) { const e = this.e.get(k); if (!e) continue; const props = { soft: e.soft, curve: e.curve }; this.e.delete(k); out.push(...this.addEdge(e.a, e.b, props)); }
    return this.heal(out, hint);
  }

  // keep: leave the original face where it is and build a new section out from it (Option/Ctrl push/pull)
  pushPull(fid, dist, { keep = false } = {}) {
    const f = this.f.get(fid); if (!f || Math.abs(dist) < 1e-6) return { fid };
    const n = this.faceNormal(f);
    const ef = this.edgeFaces();
    const loops = this.loops(f);
    let standalone = true;
    for (const L of loops) for (let i = 0; i < L.length; i++) if ((ef.get(ekey(L[i], L[(i + 1) % L.length])) || []).length > 1) standalone = false;
    const vs = new Set(loops.flat());
    if (!standalone && !keep) {
      let translate = true;
      for (const [gid, g] of this.f) {
        if (gid === fid) continue;
        if (!this.loops(g).some((L) => L.some((i) => vs.has(i)))) continue;
        if (Math.abs(this.faceNormal(g).dot(n)) > 1e-4) { translate = false; break; }
      }
      if (translate) {
        for (const v of vs) this.P(v).addScaledVector(n, dist);
        // pushed all the way flat (e.g. a box's top onto its bottom): squashed faces disappear
        const pos = [...vs].map((v) => this.P(v).clone()); this.weld([...vs]);
        this._dropFlat(new Set(pos.map((q) => this.findVert(q)).filter(Boolean)));
        if (this.f.has(fid)) this._throughCut(fid);
        return { fid: this.f.has(fid) ? fid : 0, mode: 'translate' };
      }
    }
    const off = n.clone().multiplyScalar(dist);
    const map = new Map();
    for (const v of vs) map.set(v, this.newVert(this.P(v).clone().add(off)));
    const flip = standalone && dist < 0;
    const rev = (L) => (flip ? L.slice().reverse() : L);
    const edgeOf = (a, b) => this.e.get(ekey(a, b)) || {};
    // vertical edges: soft along curves
    for (const L of loops) for (let i = 0; i < L.length; i++) {
      const a = L[i], b = L[(i + 1) % L.length], p = L[(i - 1 + L.length) % L.length];
      const e1 = edgeOf(p, a), e2 = edgeOf(a, b);
      const soft = !!(e1.curve && e1.curve === e2.curve);
      this._setEdge(a, map.get(a), { soft });
      this._setEdge(map.get(a), map.get(b), { curve: e2.curve, soft: e2.soft });
    }
    // a side wall that would lie flat against a neighbouring face (both perpendicular to the push) becomes part of that face
    // instead of a second face on top of it: pushing a notch in trims the neighbours, pulling out grows them
    const merged = new Set(), touched = new Set(), cand = new Set();
    if (!standalone && !keep) {
      const efm = this.edgeFaces();
      for (const L of loops) for (let i = 0; i < L.length; i++) {
        const a = L[i], b = L[(i + 1) % L.length]; const k = ekey(a, b); cand.add(k); cand.add(ekey(a, map.get(a)));
        const gs = (efm.get(k) || []).filter((g) => g !== fid); if (gs.length !== 1) continue;
        const g = this.f.get(gs[0]); if (Math.abs(this.faceNormal(g).dot(n)) > 1e-4) continue;
        let done = false;
        for (const GL of this.loops(g)) {
          for (let j = 0; j < GL.length && !done; j++) {
            const x = GL[j], y = GL[(j + 1) % GL.length];
            if (x === a && y === b) { GL.splice(j + 1, 0, map.get(a), map.get(b)); done = true; }
            else if (x === b && y === a) { GL.splice(j + 1, 0, map.get(b), map.get(a)); done = true; }
          }
          if (done) break;
        }
        if (done) { merged.add(k); touched.add(gs[0]); }
      }
    }
    const top = this.addFaceRaw(rev(f.outer.map((v) => map.get(v))), f.holes.map((h) => rev(h.map((v) => map.get(v)))), { mat: f.mat, back: f.back });
    for (const L of loops) for (let i = 0; i < L.length; i++) {
      const a = L[i], b = L[(i + 1) % L.length];
      if (merged.has(ekey(a, b))) continue;
      this.addFaceRaw(rev([a, b, map.get(b), map.get(a)]), [], { mat: f.mat, back: f.back });
    }
    if (standalone) {
      if (!flip) { f.outer.reverse(); f.holes.forEach((h) => h.reverse()); }
    } else if (!keep) {
      this.f.delete(fid);
      if (touched.size) {
        // remove the spikes left where a trimmed face doubled back on itself, then drop edges no face uses
        for (const gid of touched) { const g = this.f.get(gid); if (!g) continue; for (const L of this.loops(g)) this._despike(L, cand); }
        const used = this.edgeFaces();
        for (const k of cand) if (this.e.has(k) && !(used.get(k) || []).length) this.e.delete(k);
        this.removeOrphans();
      }
    }
    // pushing through to an opposite face cuts a hole
    this.weld([...map.values()]);
    if (!standalone && !keep && this.f.has(top)) this._throughCut(top);
    this._dropFlat(new Set([...map.values(), ...vs].filter((v) => this.v.has(v))));
    return { fid: this.f.has(top) ? top : 0, mode: standalone ? 'extrude' : 'extrude-connected' };
  }

  // the pushed face landed on a face pointing the other way (pushed through to the far side):
  // the overlap disappears from both, like SketchUp. A face fully inside becomes a hole; one that
  // shares edges with the far face's boundary trims that face to what's left.
  _throughCut(tid) {
    const T = this.f.get(tid); if (!T) return;
    const pl = this.facePlane(T); const coplanar = (id) => Math.abs(pl.n.dot(this.P(id)) - pl.d) < PLANE_EPS;
    for (const [gid, G] of [...this.f]) {
      if (gid === tid || !this.f.has(gid)) continue;
      const nG = this.faceNormal(G);
      if (nG.dot(pl.n) > -1 + 1e-6) continue;
      if (!G.outer.every(coplanar)) continue;
      // make the two boundaries share vertices where they run along each other
      this._splitOnto([T], [G]); this._splitOnto([G], [T]);
      const b = basisFor(nG); const T2 = to2D(T.outer.map((i) => this.P(i)), nG, b);
      const ip = interiorPoint2D(T2, T.holes.map((h) => to2D(h.map((i) => this.P(i)), nG, b)));
      const G2 = to2D(G.outer.map((i) => this.P(i)), nG, b); const GH = G.holes.map((h) => to2D(h.map((i) => this.P(i)), nG, b));
      if (pip2D(ip, G2) !== 1 || GH.some((h) => pip2D(ip, h) !== -1)) continue; // not over this face
      const edgesOf = (F) => { const out = new Set(); for (const L of this.loops(F)) for (let i = 0; i < L.length; i++) out.add(ekey(L[i], L[(i + 1) % L.length])); return out; };
      const ET = edgesOf(T), EG = edgesOf(G); const shared = [...ET].filter((k) => EG.has(k));
      if (!shared.length && T.outer.every((i) => this.pointInFace(this.P(i), G))) {
        // a hole through the far face
        this.f.delete(tid); G.holes.push(T.outer.slice());
        for (const h of T.holes) this.addFaceRaw(h.slice().reverse(), [], { mat: G.mat, back: G.back });
        return;
      }
      // trim: the far face becomes (far face − pushed face)
      this.f.delete(tid); this.f.delete(gid);
      const used = this.edgeFaces();
      const B = [...ET, ...EG].filter((k) => !(ET.has(k) && EG.has(k)) && this.e.has(k));
      for (const k of shared) if (!(used.get(k) || []).length) this.e.delete(k);
      const adj = new Map(); const link = (x, y) => { if (!adj.has(x)) adj.set(x, new Set()); adj.get(x).add(y); };
      for (const k of B) { const e = this.e.get(k); link(e.a, e.b); link(e.b, e.a); }
      const inT = (q) => pip2D(q, T2) === 1;
      const keep = (q) => pip2D(q, G2) === 1 && !GH.some((h) => pip2D(q, h) !== -1) && !inT(q);
      const made = [];
      for (const k of B) {
        const e = this.e.get(k); if (!e) continue;
        for (const [x, y] of [[e.a, e.b], [e.b, e.a]]) {
          const cyc = this._walk(x, y, nG, adj); if (!cyc || this._hasFace(cyc)) continue;
          const q = interiorPoint2D(to2D(cyc.map((i) => this.P(i)), nG, b)); if (!keep(q)) continue;
          const id = this.addFace(cyc, [], { mat: G.mat, back: G.back }, nG); if (id) made.push(id);
        }
      }
      // the far face's own holes go back into whichever new piece holds them
      for (const h of G.holes) {
        const q = interiorPoint2D(to2D(h.map((i) => this.P(i)), nG, b));
        for (const id of made) { const F = this.f.get(id); if (pip2D(q, to2D(F.outer.map((i) => this.P(i)), nG, b)) === 1) { F.holes.push(h.slice()); break; } }
      }
      // edges of the pushed face that no longer bound anything go away
      const used2 = this.edgeFaces();
      for (const k of ET) if (this.e.has(k) && !(used2.get(k) || []).length) { const e = this.e.get(k); this.e.delete(k); for (const v of [e.a, e.b]) this.cleanupVertex(v); }
      return;
    }
  }
  // split edges of faces A where a vertex of faces B sits in the middle of them
  _splitOnto(A, B) {
    const vs = new Set(); for (const F of B) for (const L of this.loops(F)) for (const v of L) vs.add(v);
    for (const F of A) for (const L of this.loops(F)) for (let i = 0; i < L.length; i++) {
      const a = L[i], c = L[(i + 1) % L.length]; const P = this.P(a), Q = this.P(c); const d = Q.clone().sub(P); const l2 = d.lengthSq(); if (l2 < 1e-12) continue;
      for (const v of vs) {
        if (v === a || v === c) continue; const X = this.P(v); const t = X.clone().sub(P).dot(d) / l2;
        if (t <= 1e-6 || t >= 1 - 1e-6) continue;
        if (P.clone().addScaledVector(d, t).distanceTo(X) < EPS) { const k = ekey(a, c); if (this.e.has(k)) this.splitEdge(k, v); else L.splice(i + 1, 0, v); i--; break; }
      }
    }
  }
  // after a push: faces squashed flat (no area) and edges left bounding nothing are removed
  _dropFlat(verts) {
    for (const [fid, f] of [...this.f]) {
      if (!this.loops(f).some((L) => L.some((v) => verts.has(v)))) continue;
      if (this.faceArea(f) < 1e-6) this.f.delete(fid);
    }
    // edges at the pushed corners that no longer bound any face (they were face edges before the push)
    const used = this.edgeFaces(); let gone = false;
    for (const [k, e] of [...this.e]) if ((verts.has(e.a) || verts.has(e.b)) && !(used.get(k) || []).length) { this.e.delete(k); gone = true; }
    void gone; this.removeOrphans();
  }

  // add a face whose loops are already correctly oriented
  addFaceRaw(outer, holes = [], props = {}) {
    outer = dedupeLoop(outer); if (outer.length < 3) return 0;
    for (const L of [outer, ...holes]) for (let i = 0; i < L.length; i++) this._setEdge(L[i], L[(i + 1) % L.length]);
    const id = this.nf++;
    this.f.set(id, { outer, holes: holes.map((h) => h.slice()), mat: props.mat ?? null, back: props.back ?? null });
    return id;
  }

  offsetLoopPts(fid, dist) {
    const f = this.f.get(fid); const n = this.faceNormal(f); const b = basisFor(n);
    const P = f.outer.map((i) => this.P(i)); const d0 = n.dot(P[0]);
    const p2 = to2D(P, n, b); const N = p2.length; const out = [];
    for (let i = 0; i < N; i++) {
      const a = p2[(i - 1 + N) % N], c = p2[i], d = p2[(i + 1) % N];
      const e1 = c.clone().sub(a).normalize(), e2 = d.clone().sub(c).normalize();
      const n1 = new THREE.Vector2(-e1.y, e1.x), n2 = new THREE.Vector2(-e2.y, e2.x);
      const m = n1.clone().add(n2); let k = 1 + n1.dot(n2);
      let q;
      if (k < 1e-3) q = c.clone().addScaledVector(n1, dist);
      else { m.multiplyScalar(dist / k); if (m.length() > Math.abs(dist) * 6) m.setLength(Math.abs(dist) * 6); q = c.clone().add(m); }
      out.push(b.u.clone().multiplyScalar(q.x).addScaledVector(b.v, q.y).addScaledVector(n, d0));
    }
    return out;
  }

  addPolyline(pts, closed, props = {}) {
    const ids = pts.map((p) => this.addPoint(p));
    const keys = [];
    const N = ids.length;
    for (let i = 0; i < (closed ? N : N - 1); i++) keys.push(...this.addEdge(ids[i], ids[(i + 1) % N], props));
    return { ids, keys };
  }

  followMe(profileFid, path, closed) {
    const f = this.f.get(profileFid); if (!f) return [];
    const pn = this.faceNormal(f);
    let prof = f.outer.slice();
    let P = path.map((id) => this.P(id).clone());
    const pathIds = path.slice();
    const cen = this.faceCenter(f);
    const curveOf = (a, b) => (this.e.get(ekey(a, b)) || {}).curve || 0;
    let ids = pathIds;
    if (!closed) {
      if (P[P.length - 1].distanceTo(cen) < P[0].distanceTo(cen)) { P.reverse(); ids = ids.slice().reverse(); }
    } else {
      let k = 0, bd = Infinity; P.forEach((p, i) => { const d = p.distanceTo(cen); if (d < bd) { bd = d; k = i; } });
      P = [...P.slice(k), ...P.slice(0, k)]; ids = [...ids.slice(k), ...ids.slice(0, k)];
    }
    const N = P.length; const M = closed ? N : N - 1;
    const dirs = []; for (let i = 0; i < M; i++) dirs.push(P[(i + 1) % N].clone().sub(P[i]).normalize());
    const miter = (i) => {
      if (!closed && i === 0) return dirs[0].clone();
      if (!closed && i === N - 1) return dirs[N - 2].clone();
      const a = dirs[(i - 1 + M) % M], b = dirs[i % M];
      const m = a.clone().add(b); return m.lengthSq() < 1e-8 ? a.clone() : m.normalize();
    };
    if (pn.dot(dirs[0]) < 0) prof = prof.slice().reverse();
    const profCurve = prof.map((v, j) => {
      const p = prof[(j - 1 + prof.length) % prof.length], nx = prof[(j + 1) % prof.length];
      const c1 = curveOf(p, v), c2 = curveOf(v, nx); return !!(c1 && c1 === c2);
    });
    const pathSoft = ids.map((v, i) => {
      if (!closed && (i === 0 || i === N - 1)) return false;
      const p = ids[(i - 1 + N) % N], nx = ids[(i + 1) % N];
      const c1 = curveOf(p, v), c2 = curveOf(v, nx); return !!(c1 && c1 === c2);
    });
    const m0 = miter(0);
    const along = closed ? (Math.abs(pn.dot(m0)) > 0.2 ? pn : m0) : dirs[0];
    let ring = prof.map((v) => { const x = this.P(v); const t = P[0].clone().sub(x).dot(m0) / along.dot(m0); return x.clone().addScaledVector(along, t); });
    const rings = [ring];
    for (let i = 0; i < (closed ? N - 1 : N - 1); i++) {
      const m = miter(i + 1), d = dirs[i];
      ring = ring.map((x) => { const t = P[i + 1].clone().sub(x).dot(m) / d.dot(m); return x.clone().addScaledVector(d, t); });
      rings.push(ring);
    }
    const getId = (p) => this.findVert(p) || this.newVert(p);
    const R = rings.map((r) => r.map(getId));
    this.f.delete(profileFid);
    const made = [];
    const RN = R.length, PN = prof.length;
    const segs = closed ? RN : RN - 1;
    for (let i = 0; i < segs; i++) {
      const r0 = R[i], r1 = R[(i + 1) % RN];
      for (let j = 0; j < PN; j++) {
        const j1 = (j + 1) % PN;
        const id = this.addFaceRaw([r0[j], r0[j1], r1[j1], r1[j]], [], { mat: f.mat, back: f.back });
        if (id) made.push(id);
        if (profCurve[j] && r0[j] !== r1[j]) this.e.get(ekey(r0[j], r1[j])).soft = true;
      }
    }
    for (let i = 0; i < RN; i++) if (pathSoft[i]) for (let j = 0; j < PN; j++) { const k = ekey(R[i][j], R[i][(j + 1) % PN]); if (this.e.has(k)) this.e.get(k).soft = true; }
    if (!closed) {
      made.push(this.addFaceRaw(R[0].slice().reverse(), [], { mat: f.mat, back: f.back }));
      made.push(this.addFaceRaw(R[RN - 1].slice(), [], { mat: f.mat, back: f.back }));
    }
    // make sure faces point outward
    let vol = 0;
    for (const id of made) {
      const F = this.f.get(id); if (!F) continue;
      const pts = F.outer.map((i) => this.P(i));
      for (let i = 1; i < pts.length - 1; i++) vol += pts[0].dot(pts[i].clone().cross(pts[i + 1]));
    }
    if (vol < 0) for (const id of made) { const F = this.f.get(id); if (F) F.outer.reverse(); }
    return made.filter((id) => this.f.has(id));
  }

  // ---------- selection helpers ----------
  vertsOf(sel) {
    const s = new Set();
    for (const fid of sel.faces || []) { const f = this.f.get(fid); if (f) this.loops(f).forEach((L) => L.forEach((i) => s.add(i))); }
    for (const k of sel.edges || []) { const e = this.e.get(k); if (e) { s.add(e.a); s.add(e.b); } }
    return s;
  }

  transformVerts(ids, m) { for (const id of ids) this.P(id)?.applyMatrix4(m); }

  // copy faces + edges (with a transform) into target mesh; returns new {faces, edges}
  copyInto(target, sel, m = null) {
    const map = new Map();
    const vid = (i) => {
      if (!map.has(i)) { const p = this.P(i).clone(); if (m) p.applyMatrix4(m); map.set(i, target.newVert(p)); }
      return map.get(i);
    };
    const faces = [], edges = [];
    const edgeSet = new Set(sel.edges || []);
    for (const fid of sel.faces || []) {
      const f = this.f.get(fid); if (!f) continue;
      this.loops(f).forEach((L) => L.forEach((a, i) => edgeSet.add(ekey(a, L[(i + 1) % L.length]))));
    }
    for (const k of edgeSet) {
      const e = this.e.get(k); if (!e) continue;
      edges.push(target._setEdge(vid(e.a), vid(e.b), e));
    }
    for (const fid of sel.faces || []) {
      const f = this.f.get(fid); if (!f) continue;
      let outer = f.outer.map(vid), holes = f.holes.map((h) => h.map(vid));
      if (m && m.determinant() < 0) { outer.reverse(); holes.forEach((h) => h.reverse()); }
      faces.push(target.addFaceRaw(outer, holes, { mat: f.mat, back: f.back }));
    }
    return { faces, edges, map };
  }

  removeSelection(sel) {
    for (const fid of sel.faces || []) this.f.delete(fid);
    const used = this.edgeFaces();
    for (const k of sel.edges || []) if (!used.has(k)) this.e.delete(k);
    this.removeOrphans();
  }

  bbox(m = null) {
    const b = new THREE.Box3();
    for (const p of this.v.values()) b.expandByPoint(m ? p.clone().applyMatrix4(m) : p);
    return b;
  }

  isEmpty() { return this.v.size === 0; }

  toJSON() {
    return {
      v: [...this.v].map(([id, p]) => [id, r6(p.x), r6(p.y), r6(p.z)]),
      e: [...this.e.values()].map((e) => [e.a, e.b, e.soft ? 1 : 0, e.curve || 0]),
      f: [...this.f].map(([id, f]) => [id, f.outer, f.holes, f.mat, f.back]),
      nv: this.nv, nf: this.nf,
    };
  }
  static fromJSON(j) {
    const m = new MeshData();
    for (const [id, x, y, z] of j.v) m.v.set(id, new V3(x, y, z));
    for (const [a, b, s, c] of j.e) m.e.set(ekey(a, b), { a: Math.min(a, b), b: Math.max(a, b), soft: !!s, curve: c || 0 });
    for (const [id, o, h, mat, back] of j.f) m.f.set(id, { outer: o.slice(), holes: h.map((x) => x.slice()), mat: mat ?? null, back: back ?? null });
    m.nv = j.nv; m.nf = j.nf;
    return m;
  }
  clone() { return MeshData.fromJSON(this.toJSON()); }
}

function r6(x) { return Math.round(x * 1e6) / 1e6; }

export function dedupeLoop(L) {
  const out = [];
  for (const i of L) if (out[out.length - 1] !== i) out.push(i);
  while (out.length > 1 && out[0] === out[out.length - 1]) out.pop();
  return out;
}
function hasLoopEdge(L, a, b) {
  for (let i = 0; i < L.length; i++) { const x = L[i], y = L[(i + 1) % L.length]; if ((x === a && y === b) || (x === b && y === a)) return true; }
  return false;
}
function loopEdgeDir(L, a, b) {
  for (let i = 0; i < L.length; i++) { const x = L[i], y = L[(i + 1) % L.length]; if ((x === a && y === b) || (x === b && y === a)) return [x, y]; }
  return [a, b];
}
function rotateTo(L, start) { const i = L.indexOf(start); return [...L.slice(i), ...L.slice(0, i)]; }

function orientNormal(n, p, hint) {
  if (Math.abs(n.z) > 0.999) return n.z < 0 ? n.negate() : n;
  if (hint) { if (hint.clone().sub(p).dot(n) < 0) n.negate(); }
  return n;
}

export function circlePoints(c, n, r, segs, start = null) {
  const b = basisFor(n);
  let u = b.u, v = b.v;
  if (start) { u = start.clone().sub(n.clone().multiplyScalar(start.dot(n))).normalize(); v = n.clone().cross(u).normalize(); }
  const pts = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push(c.clone().addScaledVector(u, r * Math.cos(a)).addScaledVector(v, r * Math.sin(a)));
  }
  return pts;
}
