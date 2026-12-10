import { splinePts } from './spline.js';
// 2D drafting core: entities in real (1:1) inches, y up. Annotation sizes are paper inches.
import { formatLength } from '../units.js';
import { measure } from '../sheets/doc.js';
import { plantStrokes } from './plants.js';

// filled in by the app: resolves a plant id to its library entry
export const env = { plant: () => null, callout: () => null }; // callout(target view id) → { num, sheet } or null

// ---------- callouts: detail tags (section and elevation marks to come) ----------
// A detail tag circles an area (c, r in drawing units) and has a leader to a bubble at b. The bubble is a fixed paper
// size (CALLOUT_R inches) at whatever scale the drawing prints. It's split across the middle: the number of the view it
// points to (e.target, a sheet item id) on top, that view's sheet number below; "?" until it's linked.
export const CALLOUT_R = 0.22;
// A section mark is a cut line p1→p2 with a bubble at each end; a solid arrowhead on each bubble points the way you
// look (side +1 = to the left of p1→p2, -1 = to the right). depth (how far the section sees) is kept for later.
export function sectionGeom(e, S) {
  const R = CALLOUT_R * S; const d = dist(e.p1, e.p2) || 1e-9; const u = { x: (e.p2.x - e.p1.x) / d, y: (e.p2.y - e.p1.y) / d };
  const n = (e.side || 1) > 0 ? { x: -u.y, y: u.x } : { x: u.y, y: -u.x }; // the looking direction
  const circ = (o, r) => { const k = 48; const pts = []; for (let i = 0; i <= k; i++) { const a = (i / k) * Math.PI * 2; pts.push({ x: o.x + r * Math.cos(a), y: o.y + r * Math.sin(a) }); } return pts; };
  const ends = [{ c: { x: e.p1.x - u.x * R, y: e.p1.y - u.y * R }, at: e.p1 }, { c: { x: e.p2.x + u.x * R, y: e.p2.y + u.y * R }, at: e.p2 }];
  return {
    R, n, line: [e.p1, e.p2],
    bubbles: ends.map(({ c }) => ({ c, ring: circ(c, R), divider: [{ x: c.x - R, y: c.y }, { x: c.x + R, y: c.y }],
      // a solid arrowhead on the bubble's looking side: from the bubble's sides out to a point
      arrow: [{ x: c.x + u.x * R, y: c.y + u.y * R }, { x: c.x + n.x * R * 1.75, y: c.y + n.y * R * 1.75 }, { x: c.x - u.x * R, y: c.y - u.y * R }] })),
  };
}
// An elevation mark (US interior-elevation indicator): a circle at c with 1–4 solid pointers (e.arrows: [{ ang, target }],
// ang in radians in drawing coordinates), each pointing the way an elevation looks. One pointer: a split bubble like a
// section's (number over sheet). Several: the sheet number in the middle and each pointer's number just past its tip.
export function elevGeom(e, S) {
  const R = CALLOUT_R * S; const c = e.c; const k = 48; const ring = [];
  for (let i = 0; i <= k; i++) { const a = (i / k) * Math.PI * 2; ring.push({ x: c.x + R * Math.cos(a), y: c.y + R * Math.sin(a) }); }
  const arrows = (e.arrows || []).map((ar) => { const d = { x: Math.cos(ar.ang), y: Math.sin(ar.ang) }; const t = { x: -d.y, y: d.x };
    return { d, tri: [{ x: c.x + t.x * R, y: c.y + t.y * R }, { x: c.x + d.x * R * 1.75, y: c.y + d.y * R * 1.75 }, { x: c.x - t.x * R, y: c.y - t.y * R }], label: { x: c.x + d.x * R * 2.3, y: c.y + d.y * R * 2.3 } }; });
  return { R, ring, arrows, divider: [{ x: c.x - R, y: c.y }, { x: c.x + R, y: c.y }] };
}
export const CALLOUT_KINDS = new Set(['detail', 'section', 'elevation']);
export function calloutGeom(e, S) {
  const R = CALLOUT_R * S; const c = e.c, b = e.b; const d = dist(c, b) || 1e-9; const u = { x: (b.x - c.x) / d, y: (b.y - c.y) / d };
  const circ = (o, r) => { const n = 48; const pts = []; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; pts.push({ x: o.x + r * Math.cos(a), y: o.y + r * Math.sin(a) }); } return pts; };
  const leader = d > e.r + R ? [{ x: c.x + u.x * e.r, y: c.y + u.y * e.r }, { x: b.x - u.x * R, y: b.y - u.y * R }] : null;
  return { R, area: circ(c, e.r), bubble: circ(b, R), divider: [{ x: b.x - R, y: b.y }, { x: b.x + R, y: b.y }], leader };
}
export const imgCorners = (e) => { const c = Math.cos(e.rot || 0), s = Math.sin(e.rot || 0); return [[0, 0], [e.w, 0], [e.w, e.h], [0, e.h]].map(([x, y]) => ({ x: e.p.x + x * c - y * s, y: e.p.y + x * s + y * c })); };
export const plantR = (e) => (e.d || env.plant(e.plant)?.d || 120) / 2;

export const TAU = Math.PI * 2;
export const PENS = [
  { id: 'xf', name: 'Extra fine', mm: 0.13, rank: 0 },
  { id: 'f', name: 'Fine', mm: 0.18, rank: 1 },
  { id: 'm', name: 'Medium', mm: 0.25, rank: 2 },
  { id: 'b', name: 'Bold', mm: 0.35, rank: 3 },
  { id: 'h', name: 'Heavy', mm: 0.5, rank: 4 },
  { id: 'c', name: 'Cut', mm: 0.7, rank: 5 },
];
export const penById = (id) => PENS.find((p) => p.id === id) || PENS[2];
// dash patterns in paper inches (dash, gap, ...)
export const LTYPES = {
  solid: { name: 'Continuous', d: null },
  dashed: { name: 'Dashed', d: [0.125, 0.0625] },
  hidden: { name: 'Hidden', d: [0.0625, 0.03125] },
  center: { name: 'Center', d: [0.375, 0.0625, 0.0625, 0.0625] },
  phantom: { name: 'Property line', d: [0.5, 0.0625, 0.0625, 0.0625, 0.0625, 0.0625] },
  dot: { name: 'Dotted', d: [0.004, 0.04] },
};
export const TEXT_SIZES = [
  { v: 3 / 32, label: 'Note 3/32″' }, { v: 1 / 8, label: 'Label 1/8″' }, { v: 3 / 16, label: 'Title 3/16″' }, { v: 1 / 4, label: 'Tag 1/4″' },
];
export const TINTS = [
  { id: 'canary', name: 'Yellow trace', c: '#f7eebb' }, { id: 'white', name: 'White trace', c: '#ffffff' }, { id: 'clear', name: 'Clear (CAD layer)', c: '#ffffff', clear: true },
];
export const HATCHES = {
  solid: 'Solid fill', lawn: 'Lawn', mulch: 'Mulch', lines: 'Diagonal lines', cross: 'Crosshatch', concrete: 'Concrete', earth: 'Earth', gravel: 'Gravel', insulation: 'Batt insulation', wood: 'Wood grain', lumber: 'Lumber (X)', brick: 'Brick',
};

// ---------- vectors ----------
export const P = (x, y) => ({ x, y });
export const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
export const mul = (a, k) => ({ x: a.x * k, y: a.y * k });
export const dot = (a, b) => a.x * b.x + a.y * b.y;
export const cross = (a, b) => a.x * b.y - a.y * b.x;
export const len = (a) => Math.hypot(a.x, a.y);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const norm = (a) => { const l = len(a) || 1; return { x: a.x / l, y: a.y / l }; };
export const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const perp = (a) => ({ x: -a.y, y: a.x });
export const polar = (c, r, a) => ({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) });
export const angOf = (v) => Math.atan2(v.y, v.x);
export const normAng = (a) => ((a % TAU) + TAU) % TAU;
// is angle a within the CCW sweep starting at a0 of size sw
export const inSweep = (a, a0, sw, eps = 1e-9) => sw >= TAU - 1e-9 || normAng(a - a0) <= sw + eps;

// ---------- affine transforms {a,b,c,d,e,f}: x' = a x + c y + e, y' = b x + d y + f ----------
export const M = { I: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) };
export const mT = (x, y) => ({ a: 1, b: 0, c: 0, d: 1, e: x, f: y });
export const mMul = (m, n) => ({ a: m.a * n.a + m.c * n.b, b: m.b * n.a + m.d * n.b, c: m.a * n.c + m.c * n.d, d: m.b * n.c + m.d * n.d, e: m.a * n.e + m.c * n.f + m.e, f: m.b * n.e + m.d * n.f + m.f });
export const mR = (ang, cx = 0, cy = 0) => { const c = Math.cos(ang), s = Math.sin(ang); return mMul(mT(cx, cy), mMul({ a: c, b: s, c: -s, d: c, e: 0, f: 0 }, mT(-cx, -cy))); };
export const mS = (k, cx = 0, cy = 0, ky = k) => mMul(mT(cx, cy), mMul({ a: k, b: 0, c: 0, d: ky, e: 0, f: 0 }, mT(-cx, -cy)));
export const mMirror = (p, q) => { const ang = angOf(sub(q, p)); return mMul(mR(ang, p.x, p.y), mMul(mS(1, p.x, p.y, -1), mR(-ang, p.x, p.y))); };
export const ap = (m, p) => ({ x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f });
export const det = (m) => m.a * m.d - m.b * m.c;
export const mInv = (m) => { const D = det(m); const a = m.d / D, b = -m.b / D, c = -m.c / D, d = m.a / D; return { a, b, c, d, e: -(a * m.e + c * m.f), f: -(b * m.e + d * m.f) }; };

let nid = 1;
export const eid = () => 'e' + Date.now().toString(36) + (nid++).toString(36);
export const cloneEnt = (e) => JSON.parse(JSON.stringify(e));

// ---------- primitives: segments and arcs ----------
// arc: { k:'a', c, r, a0, sw } (CCW sweep); seg: { k:'s', a, b }
export function arcOf(e) { return { k: 'a', c: e.c, r: e.r, a0: e.t === 'circle' ? 0 : e.a0, sw: e.t === 'circle' ? TAU : normAng(e.a1 - e.a0) || TAU } }
export function arcEnd(A, which) { return polar(A.c, A.r, which ? A.a0 + A.sw : A.a0); }

export function prims(e, syms, m = null, depth = 0) {
  const T = (p) => (m ? ap(m, p) : p);
  switch (e.t) {
    case 'line': return [{ k: 's', a: T(e.a), b: T(e.b), e }];
    case 'pline': { const out = []; const n = e.pts.length; for (let i = 0; i < (e.closed ? n : n - 1); i++) out.push({ k: 's', a: T(e.pts[i]), b: T(e.pts[(i + 1) % n]), e, i }); return out; }
    case 'spline': { const q = splinePts(e).map(T); const out = []; for (let i = 0; i < q.length - 1; i++) out.push({ k: 's', a: q[i], b: q[i + 1], e, i, curve: true }); return out; }
    case 'circle': case 'arc': {
      const A = arcOf(e);
      if (!m) return [{ ...A, e }];
      const c = T(A.c); const s0 = T(arcEnd(A, 0)); const r = dist(c, s0);
      if (A.sw >= TAU - 1e-9) return [{ k: 'a', c, r, a0: 0, sw: TAU, e }];
      const s1 = T(arcEnd(A, 1)); let a0 = angOf(sub(s0, c)), a1 = angOf(sub(s1, c));
      if (det(m) < 0) [a0, a1] = [a1, a0];
      return [{ k: 'a', c, r, a0, sw: normAng(a1 - a0) || TAU, e }];
    }
    case 'plant': { const c = T(e.p); const k = m ? Math.sqrt(Math.abs(det(m))) : 1; return [{ k: 'a', c, r: plantR(e) * k, a0: 0, sw: TAU, e }]; }
    case 'image': { const q = imgCorners(e).map(T); return q.map((a, i) => ({ k: 's', a, b: q[(i + 1) % 4], e, i })); }
    case 'insert': {
      if (depth > 4) return []; const s = syms[e.sym]; if (!s) return [];
      const mm = m ? mMul(m, e.m) : e.m; const out = [];
      for (const se of s.ents) for (const p of prims(se, syms, mm, depth + 1)) out.push({ ...p, e });
      return out;
    }
    default: return [];
  }
}

export function tess(A, maxSeg = 3 * Math.PI / 180) {
  const n = Math.max(2, Math.ceil(A.sw / maxSeg)); const out = [];
  for (let i = 0; i <= n; i++) out.push(polar(A.c, A.r, A.a0 + (A.sw * i) / n));
  return out;
}

export function primDist(q, p) {
  if (p.k === 's') return segDist(q, p.a, p.b);
  const d = Math.abs(dist(q, p.c) - p.r); const a = angOf(sub(q, p.c));
  if (inSweep(a, p.a0, p.sw)) return d;
  return Math.min(dist(q, arcEnd(p, 0)), dist(q, arcEnd(p, 1)));
}
export function segDist(q, a, b) { const ab = sub(b, a); const l2 = dot(ab, ab); let t = l2 ? dot(sub(q, a), ab) / l2 : 0; t = Math.max(0, Math.min(1, t)); return dist(q, lerp(a, b, t)); }
export function nearestOn(p, q) {
  if (p.k === 's') { const ab = sub(p.b, p.a); const l2 = dot(ab, ab); const t = Math.max(0, Math.min(1, l2 ? dot(sub(q, p.a), ab) / l2 : 0)); return lerp(p.a, p.b, t); }
  const a = angOf(sub(q, p.c)); if (inSweep(a, p.a0, p.sw)) return polar(p.c, p.r, a);
  const e0 = arcEnd(p, 0), e1 = arcEnd(p, 1); return dist(q, e0) < dist(q, e1) ? e0 : e1;
}

// intersections between two primitives (points)
export function inter(p, q, ext = false) {
  if (p.k === 's' && q.k === 's') { const r = segSeg(p.a, p.b, q.a, q.b, ext); return r ? [r.p] : []; }
  if (p.k === 's') return segArc(p.a, p.b, q, ext).map((x) => x.p);
  if (q.k === 's') return segArc(q.a, q.b, p, ext).map((x) => x.p);
  return arcArc(p, q);
}
export function segSeg(a, b, c, d, ext = false) {
  const r = sub(b, a), s = sub(d, c); const den = cross(r, s); if (Math.abs(den) < 1e-12) return null;
  const t = cross(sub(c, a), s) / den, u = cross(sub(c, a), r) / den;
  if (!ext && (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9)) return null;
  return { p: add(a, mul(r, t)), t, u };
}
export function segArc(a, b, A, ext = false) {
  const d = sub(b, a); const f = sub(a, A.c); const aa = dot(d, d), bb = 2 * dot(f, d), cc = dot(f, f) - A.r * A.r;
  const disc = bb * bb - 4 * aa * cc; if (disc < 0 || aa < 1e-18) return [];
  const sq = Math.sqrt(disc); const out = [];
  for (const t of disc < 1e-12 ? [-bb / (2 * aa)] : [(-bb - sq) / (2 * aa), (-bb + sq) / (2 * aa)]) {
    if (!ext && (t < -1e-9 || t > 1 + 1e-9)) continue;
    const p = add(a, mul(d, t)); if (!inSweep(angOf(sub(p, A.c)), A.a0, A.sw)) continue;
    out.push({ p, t });
  }
  return out;
}
export function arcArc(A, B) {
  const d = dist(A.c, B.c); if (d < 1e-9 || d > A.r + B.r + 1e-9 || d < Math.abs(A.r - B.r) - 1e-9) return [];
  const a = (A.r * A.r - B.r * B.r + d * d) / (2 * d); const h = Math.sqrt(Math.max(0, A.r * A.r - a * a));
  const m = add(A.c, mul(sub(B.c, A.c), a / d)); const pv = perp(norm(sub(B.c, A.c)));
  const pts = h < 1e-9 ? [m] : [add(m, mul(pv, h)), sub(m, mul(pv, h))];
  return pts.filter((p) => inSweep(angOf(sub(p, A.c)), A.a0, A.sw) && inSweep(angOf(sub(p, B.c)), B.a0, B.sw));
}

// ---------- bounding boxes ----------
export function bboxPts(pts) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); } return { x0, y0, x1, y1 }; }
export function entBox(e, syms, S = 48) {
  switch (e.t) {
    case 'line': return bboxPts([e.a, e.b]);
    case 'pline': return bboxPts(e.pts);
    case 'spline': return bboxPts([...splinePts(e), ...e.pts]);
    case 'circle': return { x0: e.c.x - e.r, y0: e.c.y - e.r, x1: e.c.x + e.r, y1: e.c.y + e.r };
    case 'arc': return bboxPts(tess(arcOf(e), 0.2));
    case 'text': { const q = textCorners(e, S); return bboxPts(q); }
    case 'dim': { const g = dimGeom(e, S); return bboxPts([e.a, e.b, ...g.segs.flat()]); }
    case 'leader': return bboxPts([...e.pts, ...(e.text ? textCorners(leaderText(e, S), S) : [])]);
    case 'hatch': return bboxPts(e.loops.flat());
    case 'plant': { const R = plantR(e); return { x0: e.p.x - R, y0: e.p.y - R, x1: e.p.x + R, y1: e.p.y + R }; }
    case 'image': return bboxPts(imgCorners(e));
    case 'callout': { const R = CALLOUT_R * S; if (e.kind === 'elevation') { const k = R * 2.6; return { x0: e.c.x - k, y0: e.c.y - k, x1: e.c.x + k, y1: e.c.y + k }; } if (!CALLOUT_KINDS.has(e.kind || 'detail')) return { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; if (e.kind === 'section') { const g = sectionGeom(e, S); return bboxPts([e.p1, e.p2, ...g.bubbles.flatMap((b) => [...b.ring, b.arrow[1]])]); } return { x0: Math.min(e.c.x - e.r, e.b.x - R), y0: Math.min(e.c.y - e.r, e.b.y - R), x1: Math.max(e.c.x + e.r, e.b.x + R), y1: Math.max(e.c.y + e.r, e.b.y + R) }; }
    case 'insert': { const ps = prims(e, syms).flatMap((p) => (p.k === 's' ? [p.a, p.b] : tess(p, 0.3))); const s = syms[e.sym]; const tx = s ? s.ents.filter((x) => x.t === 'text').map((t) => xform(t, e.m).p) : []; return ps.length || tx.length ? bboxPts([...ps, ...tx]) : bboxPts([ap(e.m, P(0, 0))]); }
  }
  return { x0: 0, y0: 0, x1: 0, y1: 0 };
}
export const boxHit = (b, q, tol) => q.x >= b.x0 - tol && q.x <= b.x1 + tol && q.y >= b.y0 - tol && q.y <= b.y1 + tol;

// ---------- text ----------
export function textLines(e) { return String(e.text || '').split('\n'); }
export function textWidth(e, S) { const h = e.size * S; return Math.max(...textLines(e).map((l) => measure(l, e.font || 'sans', false, h))); }
// corners of a text block in drawing space
export function textCorners(e, S) {
  const h = e.size * S; const lines = textLines(e); const w = textWidth(e, S); const lh = h * 1.45;
  const x0 = e.align === 'center' ? -w / 2 : e.align === 'right' ? -w : 0;
  const top = h, bot = -(lines.length - 1) * lh - h * 0.25;
  const r = e.rot || 0; const c = Math.cos(r), s = Math.sin(r);
  return [[x0, bot], [x0 + w, bot], [x0 + w, top], [x0, top]].map(([x, y]) => ({ x: e.p.x + x * c - y * s, y: e.p.y + x * s + y * c }));
}
const readable = (r) => { r = normAng(r); return r > Math.PI / 2 + 1e-6 && r <= (3 * Math.PI) / 2 + 1e-6 ? r - Math.PI : r; };

// ---------- dimensions ----------
export function dimGeom(e, S) {
  const g = (1 / 16) * S, ov = (1 / 16) * S, tk = (3 / 64) * S; const size = (e.size || 3 / 32);
  let a = e.a, b = e.b, u, A2, B2;
  if (e.kind === 'h') { A2 = P(a.x, e.p.y); B2 = P(b.x, e.p.y); }
  else if (e.kind === 'v') { A2 = P(e.p.x, a.y); B2 = P(e.p.x, b.y); }
  else { u = norm(sub(b, a)); const n = perp(u); const o = dot(sub(e.p, a), n); A2 = add(a, mul(n, o)); B2 = add(b, mul(n, o)); }
  u = norm(sub(B2, A2)); if (dist(A2, B2) < 1e-9) u = P(1, 0);
  const segs = [];
  for (const [p, q] of [[a, A2], [b, B2]]) { const v = sub(q, p); const L = len(v); if (L > 1e-9) { const n = mul(v, 1 / L); segs.push([add(p, mul(n, Math.min(g, L * 0.4))), add(q, mul(n, ov))]); } }
  segs.push([sub(A2, mul(u, ov)), add(B2, mul(u, ov))]);
  const dg = norm(add(u, perp(u)));
  for (const p of [A2, B2]) segs.push([sub(p, mul(dg, tk)), add(p, mul(dg, tk))]);
  const val = e.kind === 'h' ? Math.abs(b.x - a.x) : e.kind === 'v' ? Math.abs(b.y - a.y) : dist(a, b);
  let rot = readable(angOf(u)); const up = perp({ x: Math.cos(rot), y: Math.sin(rot) });
  const mid = lerp(A2, B2, 0.5);
  const text = { t: 'text', p: add(mid, mul(up, (1 / 32) * S)), text: e.text ? e.text.replace(/<>/g, formatLength(val)) : formatLength(val), size, rot, align: 'center', font: e.font || 'sans' };
  return { segs, text, val };
}

export function leaderText(e, S) {
  const n = e.pts.length; const last = e.pts[n - 1], prev = e.pts[n - 2] || last;
  const right = last.x >= prev.x; const size = e.size || 3 / 32;
  return { t: 'text', p: add(last, P((right ? 1 : -1) * (1 / 16) * S, -(size * S) * 0.35)), text: e.text || '', size, rot: 0, align: right ? 'left' : 'right', font: e.font || 'sans' };
}

// ---------- transforms ----------
export function xform(e, m) {
  const c = cloneEnt(e); const T = (p) => ap(m, p); const k = Math.sqrt(Math.abs(det(m))); const rot = angOf({ x: m.a, y: m.b });
  switch (e.t) {
    case 'line': c.a = T(e.a); c.b = T(e.b); break;
    case 'pline': c.pts = e.pts.map(T); break;
    case 'spline': c.pts = e.pts.map(T); break;
    case 'circle': c.c = T(e.c); c.r = e.r * k; break;
    case 'arc': { const A = arcOf(e); c.c = T(e.c); c.r = e.r * k; let a0 = angOf(sub(T(arcEnd(A, 0)), c.c)), a1 = angOf(sub(T(arcEnd(A, 1)), c.c)); if (det(m) < 0) [a0, a1] = [a1, a0]; c.a0 = a0; c.a1 = a1; break; }
    case 'text': c.p = T(e.p); c.rot = det(m) < 0 ? readable((e.rot || 0) + rot + Math.PI) : (e.rot || 0) + rot; if (det(m) < 0) c.rot = readable(angOf(ap({ ...m, e: 0, f: 0 }, P(Math.cos(e.rot || 0), Math.sin(e.rot || 0))))); break;
    case 'dim': c.a = T(e.a); c.b = T(e.b); c.p = T(e.p); if (Math.abs(rot) > 1e-6 && e.kind !== 'aligned') c.kind = 'aligned'; break;
    case 'leader': c.pts = e.pts.map(T); break;
    case 'hatch': c.loops = e.loops.map((l) => l.map(T)); c.ang = (e.ang || 0) + (rot * 180) / Math.PI; break;
    case 'insert': c.m = mMul(m, e.m); break;
    case 'plant': { c.p = T(e.p); c.rot = (e.rot || 0) + (det(m) < 0 ? -rot : rot); if (Math.abs(k - 1) > 1e-6) c.d = plantR(e) * 2 * k; break; }
    case 'image': { c.p = T(e.p); c.rot = (e.rot || 0) + rot; c.w = e.w * k; c.h = e.h * k; break; }
    case 'callout': if (e.kind === 'elevation') { c.c = T(e.c); c.arrows = (e.arrows || []).map((a) => { const q = ap({ ...m, e: 0, f: 0 }, P(Math.cos(a.ang), Math.sin(a.ang))); return { ...a, ang: angOf(q) }; }); } else if (e.kind === 'section') { c.p1 = T(e.p1); c.p2 = T(e.p2); if (det(m) < 0) c.side = -(e.side || 1); } else { c.c = T(e.c); c.b = T(e.b); c.r = e.r * k; } break;
  }
  return c;
}

// grips: editable points of an entity
export function grips(e) {
  switch (e.t) {
    case 'line': return [{ p: e.a, k: 'a' }, { p: lerp(e.a, e.b, 0.5), k: 'mid' }, { p: e.b, k: 'b' }];
    case 'pline': { const soft = new Set(e.soft || []); return e.pts.map((p, i) => ({ p, k: i })).filter((g) => !soft.has(g.k)); }
    case 'spline': return e.pts.map((p, i) => ({ p, k: i }));
    case 'circle': return [{ p: e.c, k: 'c' }, { p: P(e.c.x + e.r, e.c.y), k: 'r' }, { p: P(e.c.x, e.c.y + e.r), k: 'r' }];
    case 'arc': { const A = arcOf(e); return [{ p: e.c, k: 'c' }, { p: arcEnd(A, 0), k: 's' }, { p: polar(e.c, e.r, A.a0 + A.sw / 2), k: 'r' }, { p: arcEnd(A, 1), k: 'e' }]; }
    case 'text': return [{ p: e.p, k: 'p' }];
    case 'dim': return [{ p: e.a, k: 'a' }, { p: e.b, k: 'b' }, { p: e.p, k: 'p' }];
    case 'leader': return e.pts.map((p, i) => ({ p, k: i }));
    case 'insert': return [{ p: ap(e.m, P(0, 0)), k: 'ins' }];
    case 'plant': return [{ p: e.p, k: 'p' }, { p: P(e.p.x + plantR(e), e.p.y), k: 'r' }];
    case 'image': { const q = imgCorners(e); return [{ p: q[0], k: 'p' }, { p: q[2], k: 'sz' }]; }
    case 'callout': return e.kind === 'elevation' ? [{ p: e.c, k: 'c' }] : e.kind === 'section' ? [{ p: e.p1, k: 'p1' }, { p: e.p2, k: 'p2' }] : [{ p: e.c, k: 'c' }, { p: P(e.c.x + e.r, e.c.y), k: 'r' }, { p: e.b, k: 'b' }];
  }
  return [];
}
export function setGrip(e, g, q) {
  const c = cloneEnt(e);
  switch (e.t) {
    case 'line': if (g.k === 'mid') { const d = sub(q, lerp(e.a, e.b, 0.5)); c.a = add(e.a, d); c.b = add(e.b, d); } else c[g.k] = q; break;
    case 'pline': case 'leader': case 'spline': c.pts[g.k] = q; break;
    case 'circle': if (g.k === 'c') c.c = q; else c.r = Math.max(1e-3, dist(q, e.c)); break;
    case 'arc': if (g.k === 'c') c.c = q; else if (g.k === 'r') c.r = Math.max(1e-3, dist(q, e.c)); else if (g.k === 's') c.a0 = angOf(sub(q, e.c)); else c.a1 = angOf(sub(q, e.c)); break;
    case 'text': c.p = q; break;
    case 'dim': c[g.k] = q; break;
    case 'insert': { const o = ap(e.m, P(0, 0)); c.m = mMul(mT(q.x - o.x, q.y - o.y), e.m); break; }
    case 'plant': if (g.k === 'p') c.p = q; else c.d = Math.max(2, dist(q, e.p) * 2); break;
    case 'callout': if (g.k === 'p1' || g.k === 'p2') c[g.k] = q; else if (g.k === 'c') c.c = q; else if (g.k === 'b') c.b = q; else c.r = Math.max(1e-3, dist(q, e.c)); break;
    case 'image': if (g.k === 'p') c.p = q; else { const a = e.rot || 0; const lx = (q.x - e.p.x) * Math.cos(a) + (q.y - e.p.y) * Math.sin(a); const w = Math.max(1, lx); c.h = e.h * (w / e.w); c.w = w; } break;
  }
  return c;
}

// snap points on an entity
export function snapPts(e, syms) {
  const out = []; const T0 = (p) => p;
  if (e.t === 'spline') { const q = splinePts(e); if (!q.length) return out; if (!e.closed) out.push({ p: q[0], kind: 'end' }, { p: q[q.length - 1], kind: 'end' }); if (e.method !== 'cv') for (const p of e.pts.slice(1, -1)) out.push({ p, kind: 'end' }); return out; }
  for (const p of prims(e, syms)) {
    if (p.k === 's') { out.push({ p: p.a, kind: 'end' }, { p: p.b, kind: 'end' }, { p: lerp(p.a, p.b, 0.5), kind: 'mid' }); }
    else { out.push({ p: p.c, kind: 'cen' }); if (p.sw < TAU - 1e-9) { out.push({ p: arcEnd(p, 0), kind: 'end' }, { p: arcEnd(p, 1), kind: 'end' }, { p: polar(p.c, p.r, p.a0 + p.sw / 2), kind: 'mid' }); } else for (let i = 0; i < 4; i++) out.push({ p: polar(p.c, p.r, (i * Math.PI) / 2), kind: 'quad' }); }
  }
  if (e.t === 'pline' && e.closed && e.pts.length > 2) { let A = 0, cx = 0, cy = 0; const q = e.pts; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; const c = a.x * b.y - b.x * a.y; A += c; cx += (a.x + b.x) * c; cy += (a.y + b.y) * c; } if (Math.abs(A) > 1e-12) out.push({ p: T0(P(cx / (3 * A), cy / (3 * A))), kind: 'gcen' }); }
  if (e.t === 'text') out.push({ p: e.p, kind: 'ins' });
  if (e.t === 'insert') out.push({ p: ap(e.m, P(0, 0)), kind: 'ins' });
  if (e.t === 'dim') out.push({ p: e.a, kind: 'end' }, { p: e.b, kind: 'end' });
  return out;
}

// hit test distance (drawing units)
export function hitDist(e, q, syms, S) {
  if (e.t === 'text') { return polyContains(textCorners(e, S), q) ? 0 : Math.min(...edgesOf(textCorners(e, S)).map(([a, b]) => segDist(q, a, b))); }
  if (e.t === 'dim') { const g = dimGeom(e, S); return Math.min(hitDist(g.text, q, syms, S), ...g.segs.map(([a, b]) => segDist(q, a, b))); }
  if (e.t === 'leader') { let d = Infinity; for (let i = 0; i < e.pts.length - 1; i++) d = Math.min(d, segDist(q, e.pts[i], e.pts[i + 1])); if (e.text) d = Math.min(d, hitDist(leaderText(e, S), q, syms, S)); return d; }
  if (e.t === 'hatch') { let inside = false; for (const l of e.loops) if (polyContains(l, q)) inside = !inside; if (inside) return 0; return Math.min(...e.loops.flatMap((l) => edgesOf(l).map(([a, b]) => segDist(q, a, b)))); }
  if (e.t === 'callout' && e.kind === 'elevation') { const g = elevGeom(e, S); return Math.max(0, dist(q, e.c) - g.R * 1.75); }
  if (e.t === 'callout' && !CALLOUT_KINDS.has(e.kind || 'detail')) return Infinity;
  if (e.t === 'callout' && e.kind === 'section') { const g = sectionGeom(e, S); let d = segDist(q, e.p1, e.p2); for (const b of g.bubbles) d = Math.min(d, Math.max(0, dist(q, b.c) - g.R)); return d; }
  if (e.t === 'callout') { const g = calloutGeom(e, S); const db = dist(q, e.b); if (db <= g.R) return 0; let d = Math.min(db - g.R, Math.abs(dist(q, e.c) - e.r)); if (g.leader) d = Math.min(d, segDist(q, g.leader[0], g.leader[1])); return d; }
  if (e.t === 'image') { const c = imgCorners(e); if (polyContains(c, q)) return 0; return Math.min(...edgesOf(c).map(([a, b]) => segDist(q, a, b))); }
  if (e.t === 'plant') { const d = dist(q, e.p); const R = plantR(e); return d < R ? Math.min(Math.abs(d - R), R * 0.02 + 1e-6) : d - R; }
  if (e.t === 'insert') { const s = syms[e.sym]; let d = Math.min(Infinity, ...prims(e, syms).map((p) => primDist(q, p))); if (s) for (const se of s.ents) if (se.t !== 'line' && se.t !== 'pline' && se.t !== 'circle' && se.t !== 'arc') d = Math.min(d, hitDist(xform(se, e.m), q, syms, S)); return d; }
  return Math.min(Infinity, ...prims(e, syms).map((p) => primDist(q, p)));
}
export const edgesOf = (loop) => loop.map((p, i) => [p, loop[(i + 1) % loop.length]]);
export function polyContains(poly, q) { let ins = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > q.y) !== (b.y > q.y) && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) ins = !ins; } return ins; }

// ---------- modify operations ----------
const lineEnt = (src, a, b) => ({ ...cloneEnt(src), id: eid(), t: 'line', a, b, pts: undefined, closed: undefined });

// TRIM: remove the portion of `e` around q between its nearest intersections with other geometry
export function trimEnt(e, q, cutters, syms) {
  const others = cutters.filter((p) => p.e !== e);
  if (e.t === 'line') {
    const ts = [];
    for (const o of others) for (const x of (o.k === 's' ? [segSeg(e.a, e.b, o.a, o.b)].filter(Boolean) : segArc(e.a, e.b, o))) if (x.t > 1e-7 && x.t < 1 - 1e-7) ts.push(x.t);
    if (!ts.length) return [];
    const L2 = dot(sub(e.b, e.a), sub(e.b, e.a)); const tq = dot(sub(q, e.a), sub(e.b, e.a)) / L2;
    ts.sort((a, b) => a - b); let lo = 0, hi = 1; for (const t of ts) { if (t < tq) lo = t; else { hi = t; break; } }
    const out = []; if (lo > 1e-7) out.push(lineEnt(e, e.a, lerp(e.a, e.b, lo))); if (hi < 1 - 1e-7) out.push(lineEnt(e, lerp(e.a, e.b, hi), e.b));
    return out;
  }
  if (e.t === 'arc' || e.t === 'circle') {
    const A = arcOf(e); const full = A.sw >= TAU - 1e-9; const fs = [];
    for (const o of others) for (const p of inter({ ...A }, o)) { const f = normAng(angOf(sub(p, A.c)) - A.a0) / A.sw; if (full || (f > 1e-7 && f < 1 - 1e-7)) fs.push(full ? normAng(angOf(sub(p, A.c))) / TAU : f); }
    if (!fs.length || (full && fs.length < 2)) return [];
    fs.sort((a, b) => a - b);
    if (full) {
      const fq = normAng(angOf(sub(q, A.c))) / TAU; let i = fs.findIndex((f) => f > fq); if (i < 0) i = 0;
      const hiA = fs[i] * TAU, loA = fs[(i - 1 + fs.length) % fs.length] * TAU;
      return [{ ...cloneEnt(e), id: eid(), t: 'arc', a0: hiA, a1: loA }];
    }
    const fq = normAng(angOf(sub(q, A.c)) - A.a0) / A.sw; let lo = 0, hi = 1; for (const f of fs) { if (f < fq) lo = f; else { hi = f; break; } }
    const out = []; const at = (f) => A.a0 + f * A.sw;
    if (lo > 1e-7) out.push({ ...cloneEnt(e), id: eid(), a0: at(0), a1: at(lo) });
    if (hi < 1 - 1e-7) out.push({ ...cloneEnt(e), id: eid(), a0: at(hi), a1: at(1) });
    return out;
  }
  if (e.t === 'pline') {
    const segs = prims(e, syms); const pts = e.pts; const n = pts.length;
    let k = 0, bd = Infinity; segs.forEach((sg, i) => { const d = segDist(q, sg.a, sg.b); if (d < bd) { bd = d; k = i; } });
    const tmp = lineEnt(e, segs[k].a, segs[k].b);
    const pieces = trimEnt(tmp, q, others.concat(segs.filter((_, i) => i !== k).map((sg) => ({ ...sg, e: null }))), syms);
    const first = pieces.find((p) => dist(p.a, segs[k].a) < 1e-9), last = pieces.find((p) => dist(p.b, segs[k].b) < 1e-9);
    const mk = (ps) => (ps.length < 2 ? null : ps.length === 2 ? lineEnt(e, ps[0], ps[1]) : { ...cloneEnt(e), id: eid(), pts: ps, closed: false });
    if (e.closed) {
      const ring = []; for (let i = k + 1; i <= k + n; i++) ring.push(pts[i % n]);
      return [mk([...(last ? [last.a] : []), ...ring, ...(first ? [first.b] : [])])].filter(Boolean);
    }
    const before = [...pts.slice(0, k + 1), ...(first ? [first.b] : [])];
    const after = [last ? last.a : pts[k + 1], ...pts.slice(k + 2)];
    return [mk(before), mk(after)].filter(Boolean);
  }
  return null;
}

// EXTEND: lengthen the end of `e` nearest q to the next boundary
export function extendEnt(e, q, bounds) {
  const others = bounds.filter((p) => p.e !== e);
  const endSeg = (a, b) => { // extend from b in direction a->b
    let best = Infinity, hit = null;
    for (const o of others) for (const x of (o.k === 's' ? [segSeg(a, b, o.a, o.b, true)].filter((r) => r && r.u >= -1e-9 && r.u <= 1 + 1e-9) : segArc(a, b, o, true))) if (x.t > 1 + 1e-7 && x.t < best) { best = x.t; hit = x.p; }
    return hit;
  };
  if (e.t === 'line') { const atB = dist(q, e.b) < dist(q, e.a); const p = atB ? endSeg(e.a, e.b) : endSeg(e.b, e.a); if (!p) return null; const c = cloneEnt(e); if (atB) c.b = p; else c.a = p; return c; }
  if (e.t === 'pline' && !e.closed) { const n = e.pts.length; const atEnd = dist(q, e.pts[n - 1]) < dist(q, e.pts[0]); const p = atEnd ? endSeg(e.pts[n - 2], e.pts[n - 1]) : endSeg(e.pts[1], e.pts[0]); if (!p) return null; const c = cloneEnt(e); c.pts[atEnd ? n - 1 : 0] = p; return c; }
  if (e.t === 'arc') {
    const A = arcOf(e); const atEnd = dist(q, arcEnd(A, 1)) < dist(q, arcEnd(A, 0)); let best = Infinity, ang = null;
    const full = { k: 'a', c: A.c, r: A.r, a0: 0, sw: TAU };
    for (const o of others) for (const p of inter(full, o)) { const a = angOf(sub(p, A.c)); const d = atEnd ? normAng(a - (A.a0 + A.sw)) : normAng(A.a0 - a); if (d > 1e-7 && d < best && d < TAU - A.sw) { best = d; ang = a; } }
    if (ang == null) return null; const c = cloneEnt(e); if (atEnd) c.a1 = ang; else c.a0 = ang; return c;
  }
  return null;
}

// OFFSET
export function offsetEnt(e, d, side) {
  const c = { ...cloneEnt(e), id: eid() };
  if (e.t === 'line') { const n = perp(norm(sub(e.b, e.a))); const s = Math.sign(dot(sub(side, e.a), n)) || 1; c.a = add(e.a, mul(n, d * s)); c.b = add(e.b, mul(n, d * s)); return c; }
  if (e.t === 'circle' || e.t === 'arc') { const out = dist(side, e.c) > e.r; c.r = e.r + (out ? d : -d); return c.r > 1e-6 ? c : null; }
  if (e.t === 'pline') {
    const pts = e.pts; const n = pts.length; const closed = e.closed;
    let k = 0, bd = Infinity; for (let i = 0; i < (closed ? n : n - 1); i++) { const dd = segDist(side, pts[i], pts[(i + 1) % n]); if (dd < bd) { bd = dd; k = i; } }
    const nk = perp(norm(sub(pts[(k + 1) % n], pts[k]))); const s = Math.sign(dot(sub(side, pts[k]), nk)) || 1;
    const lines = []; for (let i = 0; i < (closed ? n : n - 1); i++) { const a = pts[i], b = pts[(i + 1) % n]; const nn = mul(perp(norm(sub(b, a))), d * s); lines.push([add(a, nn), add(b, nn)]); }
    const out = [];
    for (let i = 0; i < n; i++) {
      if (!closed && i === 0) { out.push(lines[0][0]); continue; }
      if (!closed && i === n - 1) { out.push(lines[n - 2][1]); continue; }
      const L0 = lines[(i - 1 + lines.length) % lines.length], L1 = lines[i % lines.length];
      const x = segSeg(L0[0], L0[1], L1[0], L1[1], true); out.push(x ? x.p : L1[0]);
    }
    c.pts = out; return c;
  }
  return null;
}

// FILLET two lines (r = 0 gives a sharp corner); q1/q2 are the pick points (the kept sides)
export function filletLines(l1, q1, l2, q2, r) {
  const x = segSeg(l1.a, l1.b, l2.a, l2.b, true); if (!x) return null; const X = x.p;
  const keep = (l, q) => { const t = dot(sub(q, l.a), sub(l.b, l.a)) / dot(sub(l.b, l.a), sub(l.b, l.a)); const tx = dot(sub(X, l.a), sub(l.b, l.a)) / dot(sub(l.b, l.a), sub(l.b, l.a)); return t < tx ? l.a : l.b; };
  const k1 = keep(l1, q1), k2 = keep(l2, q2);
  if (r <= 1e-9) return { lines: [{ ...cloneEnt(l1), a: k1, b: X }, { ...cloneEnt(l2), a: k2, b: X }], arc: null };
  const u1 = norm(sub(k1, X)), u2 = norm(sub(k2, X)); const th = Math.acos(Math.max(-1, Math.min(1, dot(u1, u2)))) / 2;
  if (th < 1e-6 || th > Math.PI / 2 - 1e-6) return null;
  const d = r / Math.tan(th); const T1 = add(X, mul(u1, d)), T2 = add(X, mul(u2, d));
  const C = add(X, mul(norm(add(u1, u2)), r / Math.sin(th)));
  let a0 = angOf(sub(T1, C)), a1 = angOf(sub(T2, C)); if (normAng(a1 - a0) > Math.PI) [a0, a1] = [a1, a0];
  return { lines: [{ ...cloneEnt(l1), a: k1, b: T1 }, { ...cloneEnt(l2), a: k2, b: T2 }], arc: { t: 'arc', id: eid(), c: C, r, a0, a1, sheet: l1.sheet, pen: l1.pen, lt: l1.lt } };
}

// ---------- hatch patterns (geometry in drawing units; S = model inches per paper inch) ----------
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function clipLine(loops, o, d) {
  // infinite line o + t d against even-odd loops -> list of [t0,t1]
  const ts = [];
  for (const l of loops) for (const [a, b] of edgesOf(l)) { const r = segSeg(o, add(o, d), a, b, true); if (r && r.u >= 0 && r.u < 1) ts.push(r.t); }
  ts.sort((x, y) => x - y); const out = []; for (let i = 0; i + 1 < ts.length; i += 2) out.push([ts[i], ts[i + 1]]); return out;
}
function inside(loops, q) { let ins = false; for (const l of loops) if (polyContains(l, q)) ins = !ins; return ins; }
function family(loops, ang, sp, offset = 0) {
  const b = bboxPts(loops.flat()); const d = { x: Math.cos(ang), y: Math.sin(ang) }; const n = perp(d);
  const corners = [P(b.x0, b.y0), P(b.x1, b.y0), P(b.x1, b.y1), P(b.x0, b.y1)];
  const ps = corners.map((c) => dot(c, n)); const lo = Math.min(...ps), hi = Math.max(...ps); const segs = [];
  for (let k = Math.ceil((lo - offset) / sp); k * sp + offset <= hi; k++) {
    const o = mul(n, k * sp + offset);
    for (const [t0, t1] of clipLine(loops, o, d)) segs.push([add(o, mul(d, t0)), add(o, mul(d, t1))]);
  }
  return segs;
}
export function hatchGeom(e, S) {
  const loops = e.loops; const k = (e.sc || 1) * S; const ang = ((e.ang || 0) * Math.PI) / 180; const segs = [];
  const b = bboxPts(loops.flat()); const area = (b.x1 - b.x0) * (b.y1 - b.y0);
  const scatter = (density, fn) => { const r = rng(7 + Math.round(b.x0 * 13 + b.y0 * 7)); const n = Math.min(6000, Math.round((area / (k * k)) * density)); for (let i = 0; i < n; i++) { const q = P(b.x0 + r() * (b.x1 - b.x0), b.y0 + r() * (b.y1 - b.y0)); if (inside(loops, q)) fn(q, r); } };
  switch (e.pat) {
    case 'solid': return { segs, fill: true };
    case 'lines': segs.push(...family(loops, ang + Math.PI / 4, k / 16)); break;
    case 'lawn': scatter(140, (q, r) => { const a = Math.PI / 2 + (r() - 0.5) * 0.7; const L = k * (0.025 + r() * 0.02); segs.push([q, polar(q, L, a)]); if (r() < 0.5) segs.push([P(q.x + k * 0.012, q.y), polar(P(q.x + k * 0.012, q.y), L * 0.8, a + 0.3)]); }); break;
    case 'mulch': scatter(170, (q, r) => { const a = r() * TAU; const L = k * (0.02 + r() * 0.035); segs.push([q, polar(q, L, a)]); }); break;
    case 'cross': segs.push(...family(loops, ang + Math.PI / 4, (3 * k) / 32), ...family(loops, ang - Math.PI / 4, (3 * k) / 32)); break;
    case 'brick': {
      const h = k / 12; segs.push(...family(loops, ang, h));
      const d = { x: Math.cos(ang), y: Math.sin(ang) }, n = perp(d);
      for (const [p, q] of family(loops, ang, h)) { const row = Math.round(dot(p, n) / h); const L = dist(p, q); const t0 = dot(p, d); const w = h * 2.6; const off = (row % 2) * w / 2; for (let s = Math.ceil((t0 - off) / w) * w + off; s < t0 + L; s += w) { const a = add(p, mul(d, s - t0)); const bb = sub(a, mul(n, h)); if (inside(loops, lerp(a, bb, 0.5))) segs.push([a, bb]); } }
      break;
    }
    case 'concrete': scatter(260, (q, r) => { if (r() < 0.35) { const s = k * (0.02 + r() * 0.025); const a = r() * TAU; const t = [0, 1, 2].map((i) => polar(q, s, a + (i * TAU) / 3)); segs.push([t[0], t[1]], [t[1], t[2]], [t[2], t[0]]); } else { segs.push([q, add(q, P(k * 0.004, k * 0.004))]); } }); break;
    case 'gravel': scatter(110, (q, r) => { const s = k * (0.012 + r() * 0.02); const pts = [0, 1, 2, 3, 4, 5].map((i) => polar(q, s * (0.8 + r() * 0.4), (i * TAU) / 6 + r())); for (let i = 0; i < 6; i++) segs.push([pts[i], pts[(i + 1) % 6]]); }); break;
    case 'earth': {
      const sp = (3 * k) / 32; const g = k / 64; const d = { x: Math.cos(ang + Math.PI / 4), y: Math.sin(ang + Math.PI / 4) };
      for (let j = 0; j < 3; j++) for (const [p, q] of family(loops, ang + Math.PI / 4, sp, j * g)) { const L = dist(p, q); const seg = k * 0.09; for (let s = 0; s < L; s += seg * 2) segs.push([add(p, mul(d, s)), add(p, mul(d, Math.min(L, s + seg)))]); }
      break;
    }
    case 'insulation': case 'wood': {
      const sp = e.pat === 'insulation' ? k / 6 : k / 20; const d = { x: Math.cos(ang), y: Math.sin(ang) }, n = perp(d);
      const ps = loops.flat().map((p) => dot(p, n)), ts = loops.flat().map((p) => dot(p, d));
      const n0 = Math.min(...ps), n1 = Math.max(...ps), t0 = Math.min(...ts), t1 = Math.max(...ts);
      const r = rng(11); const step = (t1 - t0) / Math.max(24, Math.min(400, ((t1 - t0) / k) * 40));
      for (let row = Math.floor(n0 / sp); row * sp <= n1 + sp; row++) {
        const amp = e.pat === 'insulation' ? sp / 2 : sp * (0.15 + r() * 0.25); const fr = e.pat === 'insulation' ? TAU / (sp * 0.9) : TAU / (k * (0.6 + r()));
        let prev = null; const ph = r() * TAU;
        for (let t = t0; t <= t1 + step; t += step) {
          const off = e.pat === 'insulation' ? amp * Math.abs(Math.sin((t * fr) / 2)) * 2 - amp : amp * Math.sin(t * fr + ph);
          const q = add(mul(d, t), mul(n, row * sp + off));
          if (prev && inside(loops, lerp(prev, q, 0.5))) segs.push([prev, q]);
          prev = q;
        }
      }
      break;
    }
    case 'lumber': { for (const l of loops) { const bb = bboxPts(l); segs.push(...[[P(bb.x0, bb.y0), P(bb.x1, bb.y1)], [P(bb.x0, bb.y1), P(bb.x1, bb.y0)]].filter(([p, q]) => inside(loops, lerp(p, q, 0.5)))); } break; }
  }
  return { segs, fill: false };
}

// ---------- draw lists: what to stroke, fill and write, in drawing units ----------
// returns { strokes: [{ pts, pen, lt, sheet }], fills: [{ loops, sheet, color }], texts: [{ ...textEnt, sheet }] }
export function drawList(dw, syms, S, opts = {}) {
  const sheets = new Map(dw.sheets.map((s) => [s.id, s])); const hidden = new Set(opts.hidden || []);
  const out = { strokes: [], fills: [], texts: [], plants: [], hatches: [], images: [] };
  const visit = (e, m, sheet, penDef, ltDef, depth) => {
    const pen = e.pen || penDef; const lt = e.lt || ltDef;
    const T = (p) => (m ? ap(m, p) : p);
    const st = (pts, closed, extra = {}) => out.strokes.push({ pts: closed ? [...pts.map(T), T(pts[0])] : pts.map(T), pen, lt, sheet, ...extra });
    switch (e.t) {
      case 'line': st([e.a, e.b]); break;
      case 'pline': st(e.pts, e.closed); break;
      case 'spline': st(splinePts(e), false, { curve: true }); break;
      case 'circle': case 'arc': { const A = arcOf(e); st(tess(A, A.r * S > 1e5 ? 0.01 : 2 * Math.PI / 180), false, { curve: true }); break; }
      case 'text': out.texts.push({ ...(m ? xform(e, m) : e), sheet }); break;
      case 'dim': { const ee = m ? xform(e, m) : e; const g = dimGeom(ee, S); for (const [a, b] of g.segs) out.strokes.push({ pts: [a, b], pen: e.pen || 'f', lt: 'solid', sheet, anno: true }); out.texts.push({ ...g.text, sheet, anno: true }); break; }
      case 'leader': {
        const ee = m ? xform(e, m) : e; const pts = ee.pts; out.strokes.push({ pts, pen: e.pen || 'f', lt: 'solid', sheet, anno: true });
        if (pts.length > 1) { const u = norm(sub(pts[1], pts[0])); const L = (1 / 8) * S, w = (1 / 32) * S; const bse = add(pts[0], mul(u, L)); out.fills.push({ loops: [[pts[0], add(bse, mul(perp(u), w)), sub(bse, mul(perp(u), w))]], sheet, color: '#1f2326', anno: true }); }
        if (ee.text) out.texts.push({ ...leaderText(ee, S), sheet, anno: true });
        break;
      }
      case 'hatch': {
        const ee = m ? xform(e, m) : e; const g = hatchGeom(ee, S);
        if (g.fill) out.fills.push({ loops: ee.loops, sheet, color: e.color || '#9c9a93', anno: true });
        out.hatches.push({ loops: ee.loops, pat: e.pat, color: e.pat === 'solid' ? e.color || '#9c9a93' : null, id: e.id, sheet });
        for (const [a, b] of g.segs) out.strokes.push({ pts: [a, b], pen: e.pen || 'xf', lt: 'solid', sheet, anno: true, hatch: true, pat: e.pat });
        break;
      }
      case 'plant': {
        const pl = env.plant(e.plant); if (!pl) break; const R = plantR(e); const cr = Math.cos(e.rot || 0), sr = Math.sin(e.rot || 0);
        const L = (q) => T({ x: e.p.x + q.x * cr - q.y * sr, y: e.p.y + q.x * sr + q.y * cr });
        for (const sk of plantStrokes(pl, R, e.id || '')) out.strokes.push({ pts: sk.pts.map(L), pen: e.pen || sk.pen, lt: 'solid', sheet, plant: true });
        const k = m ? Math.sqrt(Math.abs(det(m))) : 1; const c = T(e.p);
        out.plants.push({ p: c, plant: pl, d: R * 2 * k, h: pl.h * (e.d ? e.d / pl.d : 1), rot: (e.rot || 0) + (m ? angOf({ x: m.a, y: m.b }) : 0), sheet, id: e.id });
        if (opts.tags) out.texts.push({ t: 'text', p: { x: c.x, y: c.y - (3 / 32) * S * 0.4 }, text: pl.code, size: 3 / 32, rot: 0, align: 'center', font: 'sans', sheet, anno: true });
        break;
      }
      case 'callout': {
        if (!CALLOUT_KINDS.has(e.kind || 'detail')) break; // a kind from a newer Plumb: skipped, not misdrawn
        if (opts.inView && (e.target === opts.inView || (e.arrows || []).some((a) => a.target === opts.inView))) break; // not inside the view it points to
        const ee = m ? xform(e, m) : e; const pen = e.pen || 'f'; const L = env.callout(e.target) || { num: '?', sheet: '?' };
        const labels = (bb, R) => {
          out.texts.push({ t: 'text', p: { x: bb.x, y: bb.y + R * 0.22 }, text: String(L.num ?? '?'), size: Math.min(0.12, (CALLOUT_R * 1.6) / Math.max(1, String(L.num ?? '?').length * 0.62)), rot: 0, align: 'center', font: 'sans', bold: true, sheet, anno: true, callout: true });
          out.texts.push({ t: 'text', p: { x: bb.x, y: bb.y - R * 0.62 }, text: String(L.sheet ?? '?'), size: Math.min(0.075, (CALLOUT_R * 1.7) / Math.max(1, String(L.sheet ?? '?').length * 0.6)), rot: 0, align: 'center', font: 'sans', sheet, anno: true, callout: true });
        };
        if (e.kind === 'elevation') {
          const g = elevGeom(ee, S); const ars = ee.arrows || [];
          for (const a of g.arrows) out.fills.push({ loops: [a.tri], sheet, color: '#1f2326', anno: true, callout: true });
          out.fills.push({ loops: [g.ring], sheet, color: '#ffffff', anno: true, callout: true }); out.strokes.push({ pts: g.ring, pen, lt: 'solid', sheet, anno: true, callout: true });
          const Ls = ars.map((a) => env.callout(a.target) || { num: '?', sheet: '?' });
          if (ars.length === 1) { out.strokes.push({ pts: g.divider, pen, lt: 'solid', sheet, anno: true, callout: true }); const L1 = Ls[0];
            out.texts.push({ t: 'text', p: { x: ee.c.x, y: ee.c.y + g.R * 0.22 }, text: String(L1.num ?? '?'), size: Math.min(0.12, (CALLOUT_R * 1.6) / Math.max(1, String(L1.num ?? '?').length * 0.62)), rot: 0, align: 'center', font: 'sans', sheet, anno: true, callout: true });
            out.texts.push({ t: 'text', p: { x: ee.c.x, y: ee.c.y - g.R * 0.62 }, text: String(L1.sheet ?? '?'), size: Math.min(0.075, (CALLOUT_R * 1.7) / Math.max(1, String(L1.sheet ?? '?').length * 0.6)), rot: 0, align: 'center', font: 'sans', sheet, anno: true, callout: true });
          } else if (ars.length) {
            const mid = Ls.find((L) => L.sheet !== '?')?.sheet ?? '?';
            out.texts.push({ t: 'text', p: { x: ee.c.x, y: ee.c.y - g.R * 0.22 }, text: String(mid), size: Math.min(0.085, (CALLOUT_R * 1.7) / Math.max(1, String(mid).length * 0.6)), rot: 0, align: 'center', font: 'sans', sheet, anno: true, callout: true });
            g.arrows.forEach((a, i) => { const L1 = Ls[i]; const txt = L1.sheet === mid || L1.num === '?' ? String(L1.num) : `${L1.num}/${L1.sheet}`;
              out.texts.push({ t: 'text', p: { x: a.label.x, y: a.label.y - g.R * 0.25 }, text: txt, size: 0.1, rot: 0, align: 'center', font: 'sans', sheet, anno: true, callout: true }); });
          }
          break;
        }
        if (e.kind === 'section') {
          const g = sectionGeom(ee, S);
          out.strokes.push({ pts: g.line, pen: e.pen || 'm', lt: 'center', sheet, anno: true, callout: true });
          for (const b of g.bubbles) {
            out.fills.push({ loops: [b.arrow], sheet, color: '#1f2326', anno: true, callout: true }, { loops: [b.ring], sheet, color: '#ffffff', anno: true, callout: true });
            out.strokes.push({ pts: b.ring, pen, lt: 'solid', sheet, anno: true, callout: true }, { pts: b.divider, pen, lt: 'solid', sheet, anno: true, callout: true });
            labels(b.c, g.R);
          }
          break;
        }
        const g = calloutGeom(ee, S);
        out.strokes.push({ pts: g.area, pen, lt: 'dashed', sheet, anno: true, callout: true }, { pts: g.bubble, pen, lt: 'solid', sheet, anno: true, callout: true }, { pts: g.divider, pen, lt: 'solid', sheet, anno: true, callout: true });
        if (g.leader) out.strokes.push({ pts: g.leader, pen, lt: 'solid', sheet, anno: true, callout: true });
        labels(ee.b, g.R);
        break;
      }
      case 'image': { if (m) break; out.images.push({ p: e.p, w: e.w, h: e.h, rot: e.rot || 0, src: e.src, op: e.op ?? 1, sheet, id: e.id }); break; }
      case 'insert': {
        if (depth > 4) break; const s = syms[e.sym]; if (!s) break; const mm = m ? mMul(m, e.m) : e.m;
        for (const se of s.ents) visit(se, mm, sheet, pen, lt, depth + 1);
        break;
      }
    }
  };
  if (opts.tags === undefined) opts = { ...opts, tags: !!dw.plantTags };
  for (const e of dw.ents) {
    const sh = sheets.get(e.sheet); if (!sh || sh.hidden || hidden.has(sh.id)) continue;
    if (opts.noAnno && (e.t === 'text' || e.t === 'dim' || e.t === 'leader' || e.t === 'hatch' || e.t === 'callout')) continue;
    visit(e, null, e.sheet, sh.pen || 'm', sh.lt || 'solid', 0);
  }
  return out;
}

// extents of a drawing (all visible sheets)
export function drawingBox(dw, syms, S) {
  const pts = [];
  for (const e of dw.ents) { const sh = dw.sheets.find((s) => s.id === e.sheet); if (!sh || sh.hidden) continue; const b = entBox(e, syms, S); if (isFinite(b.x0)) pts.push(P(b.x0, b.y0), P(b.x1, b.y1)); }
  return pts.length ? bboxPts(pts) : null;
}

// dashes: split a polyline into dash pieces (pattern in drawing units)
export function dashPolyline(pts, pat) {
  if (!pat) return [pts];
  const out = []; let pi = 0, rem = pat[0], on = true, cur = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    let a = pts[i]; const b = pts[i + 1]; let L = dist(a, b);
    while (L > 1e-12) {
      if (rem >= L) { if (on) cur.push(b); rem -= L; L = 0; }
      else { const q = lerp(a, b, rem / L); if (on) { cur.push(q); out.push(cur); } else cur = [q]; L -= rem; a = q; pi = (pi + 1) % pat.length; rem = pat[pi]; on = !on; if (on) cur = [q]; }
    }
  }
  if (on && cur.length > 1) out.push(cur);
  return out;
}

export function newDrawing(name, n = 1) {
  const s = { id: eid(), name: 'Base', tint: 'white', pen: 'm', lt: 'solid' };
  return { id: 'dw' + Date.now().toString(36) + n, name, scale: 48, sheets: [s], active: s.id, ents: [], textSize: 3 / 32, font: 'sans', hatch: { pat: 'lines', sc: 1, ang: 0 } };
}

// ---------- JOIN ----------
// Joins lines, open polylines and arcs that meet end to end. Collinear lines become one line, arcs on the same
// circle become one arc (or a circle), and chains become a polyline (arcs in a chain are traced finely).
// Returns { remove: [ents], add: [ents] }.
export function joinEnts(list, tol = 0.01) {
  const near = (a, b) => dist(a, b) <= tol;
  let lines = list.filter((e) => e.t === 'line' && dist(e.a, e.b) > 1e-9).map((e) => ({ src: [e], a: e.a, b: e.b, base: e }));
  let arcs = list.filter((e) => e.t === 'arc').map((e) => ({ src: [e], c: e.c, r: e.r, a0: normAng(e.a0), sw: normAng(e.a1 - e.a0) || TAU, base: e }));
  const plines = list.filter((e) => e.t === 'pline' && !e.closed && e.pts.length > 1);
  const out = { remove: [], add: [] };
  const props = (e) => ({ sheet: e.sheet, pen: e.pen ?? null, lt: e.lt });

  // 1. collinear lines that touch or overlap; gaps are bridged only when the selection is nothing but collinear lines
  const onlyCollinear = lines.length > 1 && !arcs.length && !plines.length && lines.every((L) => { const u = norm(sub(lines[0].b, lines[0].a)); return Math.abs(cross(u, norm(sub(L.b, L.a)))) < 1e-6 && Math.abs(cross(u, sub(L.a, lines[0].a))) < tol; });
  for (let merged = true; merged;) {
    merged = false;
    for (let i = 0; i < lines.length && !merged; i++) for (let j = i + 1; j < lines.length && !merged; j++) {
      const A = lines[i], B = lines[j]; const u = norm(sub(A.b, A.a));
      if (Math.abs(cross(u, norm(sub(B.b, B.a)))) > 1e-6 || Math.abs(cross(u, sub(B.a, A.a))) > tol) continue;
      const t = (p) => dot(sub(p, A.a), u); const ia = [0, t(A.b)].sort((x, y) => x - y), ib = [t(B.a), t(B.b)].sort((x, y) => x - y);
      if (!onlyCollinear && (ib[0] > ia[1] + tol || ia[0] > ib[1] + tol)) continue;
      const lo = Math.min(ia[0], ib[0]), hi = Math.max(ia[1], ib[1]);
      lines[i] = { src: [...A.src, ...B.src], a: add(A.a, mul(u, lo)), b: add(A.a, mul(u, hi)), base: A.base }; lines.splice(j, 1); merged = true;
    }
  }
  // 2. arcs on the same circle that touch or overlap
  for (let merged = true; merged;) {
    merged = false;
    for (let i = 0; i < arcs.length && !merged; i++) for (let j = i + 1; j < arcs.length && !merged; j++) {
      const A = arcs[i], B = arcs[j]; if (dist(A.c, B.c) > tol || Math.abs(A.r - B.r) > tol) continue;
      const angTol = tol / A.r; const off = normAng(B.a0 - A.a0);
      let sw = null, a0 = A.a0;
      if (off <= A.sw + angTol) sw = Math.max(A.sw, off + B.sw); // B starts inside A
      else if (normAng(A.a0 - B.a0) <= B.sw + angTol) { a0 = B.a0; sw = Math.max(B.sw, normAng(A.a0 - B.a0) + A.sw); } // A starts inside B
      if (sw == null) continue;
      arcs[i] = { src: [...A.src, ...B.src], c: A.c, r: A.r, a0, sw: Math.min(TAU, sw), base: A.base }; arcs.splice(j, 1); merged = true;
    }
  }
  // 3. chains of pieces that meet end to end become polylines
  const pieces = [
    ...lines.map((L) => ({ src: L.src, pts: [L.a, L.b], merged: L })),
    ...arcs.map((A) => ({ src: A.src, pts: A.sw >= TAU - 1e-9 ? null : tess({ k: 'a', c: A.c, r: A.r, a0: A.a0, sw: A.sw }, 2 * Math.PI / 180).map((q, k, arr) => (k && k < arr.length - 1 ? { x: q.x, y: q.y, s: 1 } : q)), merged: A })),
    ...plines.map((p) => ({ src: [p], pts: p.pts.slice(), merged: null })),
  ];
  const used = new Set();
  for (let i = 0; i < pieces.length; i++) {
    if (used.has(i)) continue; used.add(i); const P0 = pieces[i];
    if (!P0.pts) { finishSingle(P0); continue; }
    let pts = P0.pts.slice(); const chain = [P0];
    for (let grew = true; grew;) {
      grew = false;
      if (near(pts[0], pts[pts.length - 1]) && pts.length > 2) break;
      for (let j = 0; j < pieces.length; j++) {
        if (used.has(j) || !pieces[j].pts) continue; const q = pieces[j].pts; const s = pts[0], e = pts[pts.length - 1];
        if (near(e, q[0])) pts = [...pts, ...q.slice(1)]; else if (near(e, q[q.length - 1])) pts = [...pts, ...q.slice(0, -1).reverse()];
        else if (near(s, q[q.length - 1])) pts = [...q.slice(0, -1), ...pts]; else if (near(s, q[0])) pts = [...q.slice(1).reverse(), ...pts];
        else continue;
        used.add(j); chain.push(pieces[j]); grew = true; break;
      }
    }
    if (chain.length === 1) { finishSingle(P0); continue; }
    const closed = pts.length > 3 && near(pts[0], pts[pts.length - 1]); if (closed) pts.pop();
    // drop in-between points where two straight pieces line up
    const clean = []; const n = pts.length;
    for (let k = 0; k < n; k++) { const p = pts[k]; if (clean.length && near(p, clean[clean.length - 1])) continue; clean.push(p); }
    const keep = clean.filter((p, k) => { if (!closed && (k === 0 || k === clean.length - 1)) return true; const a = clean[(k - 1 + clean.length) % clean.length], b = clean[(k + 1) % clean.length]; const u = sub(p, a), v = sub(b, p); return Math.abs(cross(norm(u), norm(v))) > 1e-9 || dot(u, v) < 0 || len(u) > 1e-9 && len(v) > 1e-9 && false; });
    const first = chain[0].src[0];
    out.remove.push(...chain.flatMap((c) => c.src));
    const fin = keep.length >= 2 ? keep : clean; const soft = fin.map((q, k) => (q.s ? k : -1)).filter((k) => k >= 0);
    out.add.push({ t: 'pline', pts: fin.map((q) => ({ x: q.x, y: q.y })), closed, ...(soft.length ? { soft } : {}), ...props(first) });
  }
  function finishSingle(P) {
    if (P.src.length < 2) return; // nothing joined to it
    const m = P.merged; const e = m.base; out.remove.push(...P.src);
    if (m.a) out.add.push({ t: 'line', a: m.a, b: m.b, ...props(e) });
    else if (m.sw >= TAU - 1e-6) out.add.push({ t: 'circle', c: m.c, r: m.r, ...props(e) });
    else out.add.push({ t: 'arc', c: m.c, r: m.r, a0: m.a0, a1: m.a0 + m.sw, ...props(e) });
  }
  return out;
}
