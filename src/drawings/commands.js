// AutoCAD-style commands as generators. Each `yield` asks the editor for input (a point, a selection, a value...).
import * as G from './geom.js';
import * as GR from './groups.js';
import { linkDialog, snapAng } from '../callouts.js';
import { guardParts } from '../partuses.js';
import { formatLength, parseLength } from '../units.js';
import { MeshData } from '../mesh.js';
import * as THREE from 'three';
import { adoptPlant } from './plants.js';

const { P, dist, sub, add, mul, angOf } = G;
const deg = (r) => +((r * 180) / Math.PI).toFixed(2);

function* selection(ed, prompt = 'Select objects:') {
  if (ed.pickfirst.length) { const s = ed.pickfirst; ed.pickfirst = []; return s; }
  const r = yield ed.reqSelect(prompt);
  return r || [];
}

// ---------- draw ----------
export function* LINE(ed) {
  let p0 = yield ed.reqPoint('Specify first point:'); if (!p0 || p0.option) return;
  const start = p0; const made = [];
  for (;;) {
    const opts = made.length >= 2 ? ['Close', 'Undo'] : ['Undo'];
    const r = yield ed.reqPoint(`Specify next point or [${opts.join('/')}]:`, { base: p0, options: opts, preview: (q) => [{ t: 'line', a: p0, b: q }] });
    if (!r) return;
    if (r.option === 'Undo') { if (made.length) { const e = made.pop(); ed.commit('Line', () => ed.remove(e)); p0 = e.a; } else return; continue; }
    if (r.option === 'Close') { ed.commit('Line', () => ed.add({ t: 'line', a: p0, b: start })); return; }
    if (dist(r, p0) < 1e-9) continue;
    ed.commit('Line', () => made.push(ed.add({ t: 'line', a: p0, b: r }))); p0 = r;
  }
}
export function* PLINE(ed) {
  const p0 = yield ed.reqPoint('Specify start point:'); if (!p0 || p0.option) return;
  const pts = [p0];
  for (;;) {
    const opts = pts.length >= 3 ? ['Close', 'Undo'] : ['Undo'];
    const r = yield ed.reqPoint(`Specify next point or [${opts.join('/')}]:`, { base: pts[pts.length - 1], options: opts, preview: (q) => [{ t: 'pline', pts: [...pts, q], closed: false }] });
    if (!r) break;
    if (r.option === 'Undo') { if (pts.length > 1) pts.pop(); continue; }
    if (r.option === 'Close') { ed.commit('Polyline', () => ed.add({ t: 'pline', pts, closed: true })); return; }
    if (dist(r, pts[pts.length - 1]) > 1e-9) pts.push(r);
  }
  if (pts.length >= 2) ed.commit('Polyline', () => ed.add({ t: 'pline', pts, closed: false }));
}
export function* RECTANG(ed) {
  const a = yield ed.reqPoint('Specify first corner point:'); if (!a || a.option) return;
  const rect = (q) => ({ t: 'pline', pts: [a, P(q.x, a.y), q, P(a.x, q.y)], closed: true });
  let b = yield ed.reqPoint('Specify other corner point or [Dimensions]:', { base: a, options: ['Dimensions'], preview: (q) => [rect(q)], noOrtho: true });
  if (!b) return;
  if (b.option === 'Dimensions') {
    const w = yield ed.reqValue('Specify length for rectangles:', { length: true }); if (w == null) return;
    const h = yield ed.reqValue('Specify width for rectangles:', { length: true }); if (h == null) return;
    const q = yield ed.reqPoint('Specify other corner point (pick the side):', { base: a, preview: (q) => [rect(P(a.x + Math.sign(q.x - a.x || 1) * w, a.y + Math.sign(q.y - a.y || 1) * h))] });
    if (!q || q.option) return; b = P(a.x + Math.sign(q.x - a.x || 1) * w, a.y + Math.sign(q.y - a.y || 1) * h);
  }
  if (Math.abs(b.x - a.x) < 1e-9 || Math.abs(b.y - a.y) < 1e-9) return;
  ed.commit('Rectangle', () => ed.add(rect(b)));
}
export function* CIRCLE(ed) {
  const c = yield ed.reqPoint('Specify center point for circle or [Ttr (two lines)/Tline (one line)]:', { options: ['Ttr', 'Tline'] }); if (!c) return;
  if (c.option === 'Ttr') { yield* TANCIRCLE(ed); return; } if (c.option === 'Tline') { yield* TANLINE(ed); return; } if (c.option) return;
  let diam = false;
  for (;;) {
    const r = yield ed.reqPoint(`Specify ${diam ? 'diameter' : 'radius'} of circle or [${diam ? 'Radius' : 'Diameter'}]:`, { base: c, options: [diam ? 'Radius' : 'Diameter'], number: true, length: true, preview: (q) => [{ t: 'circle', c, r: dist(c, q) / (diam ? 2 : 1) }] });
    if (!r) return;
    if (r.option) { diam = !diam; continue; }
    const rad = r.value != null ? r.value / (diam ? 2 : 1) : dist(c, r) / (diam ? 2 : 1);
    if (rad > 1e-6) ed.commit('Circle', () => ed.add({ t: 'circle', c, r: rad }));
    return;
  }
}
// a circle tangent to two lines: pick where they cross, point into the corner you want, type the diameter
export function* TANCIRCLE(ed) {
  let P, rays;
  for (;;) {
    const q = yield ed.reqPoint('Select the intersection of two lines:'); if (!q || q.option) return;
    const tol = Math.max(1e-6, 6 / ed.v.z); const dirs = [];
    for (const e of ed.visibleEnts()) {
      if (!G.boxHit(G.entBox(e, ed.syms, ed.S), q, tol)) continue;
      for (const pr of G.prims(e, ed.syms)) {
        if (pr.k !== 's' || G.segDist(q, pr.a, pr.b) > tol) continue;
        const L = dist(pr.a, pr.b); if (L < 1e-9) continue; const u = G.norm(G.sub(pr.b, pr.a));
        // from the crossing point, the line runs one or both ways
        if (dist(q, pr.b) > tol) dirs.push(u); if (dist(q, pr.a) > tol) dirs.push(G.mul(u, -1));
      }
    }
    // the crossing itself: intersect two different lines through the pick
    const lines = []; for (const u of dirs) if (!lines.some((v) => Math.abs(G.cross(u, v)) < 1e-6)) lines.push(u);
    if (lines.length === 1) { const seg = segAt(ed, q); if (seg) { ed.msg('One line there: the circle will touch it at that point.'); yield* tangentAtPoint(ed, seg, q); return; } }
    if (lines.length < 2) { ed.msg('That isn’t where two lines meet. Pick the intersection (the × snap) of two lines that aren’t parallel.'); continue; }
    P = q; rays = [];
    for (const u of dirs) { const a = G.normAng(G.angOf(u)); if (!rays.some((r) => Math.abs(G.normAng(r.a - a + 1e-9) - 1e-9) < 1e-6)) rays.push({ u, a }); }
    rays.sort((x, y) => x.a - y.a); break;
  }
  // the corner (wedge between neighbouring lines) the cursor is in
  const wedge = (cur) => {
    const a = G.normAng(G.angOf(G.sub(cur, P)));
    for (let i = 0; i < rays.length; i++) { const r0 = rays[i], r1 = rays[(i + 1) % rays.length]; const sw = G.normAng(r1.a - r0.a) || Math.PI * 2; if (G.normAng(a - r0.a) <= sw) return { u0: r0.u, u1: r1.u, th: sw }; }
    return null;
  };
  const circleFor = (cur, rad) => {
    const w = wedge(cur); if (!w || w.th >= Math.PI - 1e-6) return null;
    const b = G.norm(G.add(w.u0, w.u1)); const s = Math.sin(w.th / 2);
    if (rad == null) { const d = G.dot(G.sub(cur, P), b); rad = d * s; }
    if (!(rad > 1e-6)) return null;
    return { c: G.add(P, G.mul(b, rad / s)), r: rad, t0: G.add(P, G.mul(w.u0, rad / Math.tan(w.th / 2))), t1: G.add(P, G.mul(w.u1, rad / Math.tan(w.th / 2))) };
  };
  let diam = true; ed._tanCur = ed.raw || null;
  for (;;) {
    const last = ed.mem.tanD; const def = last ? ` <${formatLength(diam ? last : last / 2)}>` : '';
    const r = yield ed.reqPoint(`Move into the corner you want, then type the ${diam ? 'diameter' : 'radius'} or [${diam ? 'Radius' : 'Diameter'}]${def}:`, { options: [diam ? 'Radius' : 'Diameter'], number: true, length: true, noOrtho: true, noSnap: true, keepTip: true,
      preview: (q) => { ed._tanCur = q; const c = circleFor(q, null); if (!c) return []; ed.tip(`${diam ? '⌀' : 'R'} ${formatLength(diam ? c.r * 2 : c.r)}`, ed.toScreen(q)); return [{ t: 'circle', c: c.c, r: c.r }, { t: 'line', a: P, b: c.c, lt: 'dashed', pen: 'xf' }]; } });
    if (r && r.option) { diam = !diam; continue; }
    const cur = ed._tanCur || (r && r.x != null ? r : null); if (!cur) return;
    let rad;
    if (!r) { if (!last) return; rad = last / 2; }
    else if (r.value != null) rad = diam ? r.value / 2 : r.value;
    else rad = null; // clicked: use the size under the cursor
    const c = circleFor(cur, rad);
    if (!c) { ed.msg('Point into one of the corners between the lines (not straight along one), then give a size.'); continue; }
    ed.mem.tanD = c.r * 2;
    ed.commit('Tangent circle', () => ed.add({ t: 'circle', c: c.c, r: c.r }));
    ed.msg(`Circle ⌀ ${formatLength(c.r * 2)} tangent to both lines.`);
    return;
  }
}
// the line segment under a point (lines and polyline sides)
function segAt(ed, q) {
  const tol = Math.max(1e-6, 6 / ed.v.z); let best = null, bd = tol;
  for (const e of ed.visibleEnts()) {
    if (!G.boxHit(G.entBox(e, ed.syms, ed.S), q, tol)) continue;
    for (const pr of G.prims(e, ed.syms)) { if (pr.k !== 's' || dist(pr.a, pr.b) < 1e-9) continue; const d = G.segDist(q, pr.a, pr.b); if (d < bd) { bd = d; best = { a: pr.a, b: pr.b, e }; } }
  }
  return best;
}
// a circle touching one line at a chosen point, on the side the cursor is
function* tangentAtPoint(ed, seg, q) {
  const u = G.norm(G.sub(seg.b, seg.a)); const n = G.perp(u);
  const T = G.add(seg.a, G.mul(u, G.dot(G.sub(q, seg.a), u))); // on the line (or its extension)
  const side = (cur) => (G.dot(G.sub(cur, T), n) >= 0 ? 1 : -1);
  const make = (cur, rad) => { if (rad == null) rad = Math.abs(G.dot(G.sub(cur, T), n)) / 2; if (!(rad > 1e-6)) return null; return { c: G.add(T, G.mul(n, rad * side(cur))), r: rad }; };
  let diam = true; ed._tanCur = ed.raw || null; ed.highlight = [seg.e.id];
  for (;;) {
    const last = ed.mem.tanD; const def = last ? ` <${formatLength(diam ? last : last / 2)}>` : '';
    const r = yield ed.reqPoint(`Move to the side you want, then type the ${diam ? 'diameter' : 'radius'} or [${diam ? 'Radius' : 'Diameter'}]${def}:`, { options: [diam ? 'Radius' : 'Diameter'], number: true, length: true, noOrtho: true, noSnap: true, keepTip: true,
      preview: (cur) => { ed._tanCur = cur; const c = make(cur, null); if (!c) return []; ed.tip(`${diam ? '⌀' : 'R'} ${formatLength(diam ? c.r * 2 : c.r)}`, ed.toScreen(cur)); return [{ t: 'circle', c: c.c, r: c.r }, { t: 'line', a: T, b: c.c, lt: 'dashed', pen: 'xf' }]; } });
    if (r && r.option) { diam = !diam; continue; }
    const cur = ed._tanCur || (r && r.x != null ? r : null); if (!cur) return;
    let rad; if (!r) { if (!last) return; rad = last / 2; } else if (r.value != null) rad = diam ? r.value / 2 : r.value; else rad = null;
    const c = make(G.dist(cur, T) < 1e-9 ? G.add(T, n) : cur, rad);
    if (!c) { ed.msg('Move off the line to the side the circle goes on, then give a size.'); continue; }
    ed.mem.tanD = c.r * 2;
    ed.commit('Tangent circle', () => ed.add({ t: 'circle', c: c.c, r: c.r }));
    ed.msg(`Circle ⌀ ${formatLength(c.r * 2)} touching the line at the picked point.`);
    return;
  }
}
// select a line, pick where the circle touches it, type the diameter
export function* TANLINE(ed) {
  let seg;
  for (;;) {
    const q = yield ed.reqPoint('Select the line the circle touches:', { noSnap: true, pickObj: true }); if (!q || q.option) return;
    seg = segAt(ed, q); if (seg) break; ed.msg('No line there. Click right on a line (or a polyline side).');
  }
  ed.highlight = [seg.e.id];
  const t = yield ed.reqPoint('Specify the tangent point on the line:', { preview: (p) => { const u = G.norm(G.sub(seg.b, seg.a)); const T = G.add(seg.a, G.mul(u, G.dot(G.sub(p, seg.a), u))); return [{ t: 'line', a: T, b: G.add(T, G.mul(G.perp(u), 12 / ed.v.z)), pen: 'xf' }]; } });
  if (!t || t.option) return;
  yield* tangentAtPoint(ed, seg, t);
}
export function arc3(a, b, c) {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y)); if (Math.abs(d) < 1e-12) return null;
  const ux = ((a.x ** 2 + a.y ** 2) * (b.y - c.y) + (b.x ** 2 + b.y ** 2) * (c.y - a.y) + (c.x ** 2 + c.y ** 2) * (a.y - b.y)) / d;
  const uy = ((a.x ** 2 + a.y ** 2) * (c.x - b.x) + (b.x ** 2 + b.y ** 2) * (a.x - c.x) + (c.x ** 2 + c.y ** 2) * (b.x - a.x)) / d;
  const C = P(ux, uy); const r = dist(C, a); const A0 = angOf(sub(a, C)), A1 = angOf(sub(c, C)), Am = angOf(sub(b, C));
  const ccw = G.normAng(Am - A0) < G.normAng(A1 - A0);
  return ccw ? { t: 'arc', c: C, r, a0: A0, a1: A1 } : { t: 'arc', c: C, r, a0: A1, a1: A0 };
}
export function* ARC(ed) {
  let a = yield ed.reqPoint('Specify start point of arc or [Center]:', { options: ['Center'] }); if (!a) return;
  if (a.option === 'Center') {
    const c = yield ed.reqPoint('Specify center point of arc:'); if (!c || c.option) return;
    const s = yield ed.reqPoint('Specify start point of arc:', { base: c }); if (!s || s.option) return;
    const r = dist(c, s);
    const e = yield ed.reqPoint('Specify end point of arc (counterclockwise):', { base: c, preview: (q) => [{ t: 'arc', c, r, a0: angOf(sub(s, c)), a1: angOf(sub(q, c)) }] }); if (!e || e.option) return;
    ed.commit('Arc', () => ed.add({ t: 'arc', c, r, a0: angOf(sub(s, c)), a1: angOf(sub(e, c)) })); return;
  }
  const b = yield ed.reqPoint('Specify second point of arc:', { base: a, preview: (q) => [{ t: 'line', a, b: q }] }); if (!b || b.option) return;
  const c = yield ed.reqPoint('Specify end point of arc:', { base: b, preview: (q) => { const r = arc3(a, b, q); return r ? [r] : [{ t: 'line', a, b: q }]; } }); if (!c || c.option) return;
  const r = arc3(a, b, c); if (r) ed.commit('Arc', () => ed.add(r));
}

// ---------- modify ----------
function* transformCmd(ed, label, make, opts = {}) {
  const sel = yield* selection(ed); if (!sel.length) return;
  ed.highlight = sel.map((e) => e.id);
  const base = yield ed.reqPoint('Specify base point:'); if (!base || base.option) { ed.highlight = []; return; }
  return { sel, base };
}
export function* MOVE(ed) {
  const r = yield* transformCmd(ed, 'Move'); if (!r) return;
  const q = yield ed.reqPoint('Specify second point:', { base: r.base, preview: (p) => r.sel.map((e) => G.xform(e, G.mT(p.x - r.base.x, p.y - r.base.y))) });
  ed.highlight = []; if (!q || q.option) return;
  const m = G.mT(q.x - r.base.x, q.y - r.base.y); ed.commit('Move', () => r.sel.forEach((e) => ed.replace(e, G.xform(e, m))));
}
export function* COPY(ed) {
  const r = yield* transformCmd(ed, 'Copy'); if (!r) return; let last = null;
  for (;;) {
    const q = yield ed.reqPoint('Specify second point or [Array]:', { base: r.base, options: ['Array'], preview: (p) => r.sel.map((e) => G.xform(e, G.mT(p.x - r.base.x, p.y - r.base.y))) });
    if (!q) break;
    if (q.option === 'Array') {
      const n = yield ed.reqValue('Enter number of items to array:', { int: true }); if (!n || n < 2) continue;
      const q2 = yield ed.reqPoint('Specify second point (spacing):', { base: r.base, preview: (p) => { const out = []; for (let i = 1; i < n; i++) out.push(...r.sel.map((e) => G.xform(e, G.mT((p.x - r.base.x) * i, (p.y - r.base.y) * i)))); return out; } });
      if (!q2 || q2.option) break;
      ed.commit('Copy', () => { for (let i = 1; i < n; i++) { const rg = GR.regrouper(ed.dw, ed.dw, ed.ctx); r.sel.forEach((e) => ed.add({ ...rg(G.xform(e, G.mT((q2.x - r.base.x) * i, (q2.y - r.base.y) * i))), id: undefined })); } });
      break;
    }
    ed.commit('Copy', () => { const rg = GR.regrouper(ed.dw, ed.dw, ed.ctx); r.sel.forEach((e) => ed.add({ ...rg(G.xform(e, G.mT(q.x - r.base.x, q.y - r.base.y))), id: undefined })); }); last = q;
  }
  ed.highlight = [];
}
export function* ROTATE(ed) {
  const r = yield* transformCmd(ed, 'Rotate'); if (!r) return; let copy = false; let ref = 0;
  for (;;) {
    const q = yield ed.reqPoint(`Specify rotation angle or [Copy/Reference]${copy ? ' (copying)' : ''}:`, { base: r.base, options: ['Copy', 'Reference'], number: true, preview: (p) => r.sel.map((e) => G.xform(e, G.mR(angOf(sub(p, r.base)) - ref, r.base.x, r.base.y))) });
    if (!q) break;
    if (q.option === 'Copy') { copy = !copy; continue; }
    if (q.option === 'Reference') {
      const a = yield ed.reqValue('Specify the reference angle <0>:', { allowEmpty: true }); ref = ((a || 0) * Math.PI) / 180; continue;
    }
    const ang = q.value != null ? (q.value * Math.PI) / 180 - ref : angOf(sub(q, r.base)) - ref;
    const m = G.mR(ang, r.base.x, r.base.y);
    ed.commit('Rotate', () => { const rg = GR.regrouper(ed.dw, ed.dw, ed.ctx); r.sel.forEach((e) => (copy ? ed.add({ ...rg(G.xform(e, m)), id: undefined }) : ed.replace(e, G.xform(e, m)))); }); break;
  }
  ed.highlight = [];
}
export function* SCALE(ed) {
  const r = yield* transformCmd(ed, 'Scale'); if (!r) return; let copy = false;
  for (;;) {
    const q = yield ed.reqValue(`Specify scale factor or [Copy/Reference]${copy ? ' (copying)' : ''}:`, { options: ['Copy', 'Reference'] });
    if (q == null) break;
    if (q.option === 'Copy') { copy = !copy; continue; }
    let k = q;
    if (q.option === 'Reference') {
      const a = yield ed.reqPoint('Specify reference length — first point:'); if (!a || a.option) break;
      const b = yield ed.reqPoint('Specify second point:', { base: a }); if (!b || b.option) break;
      const L = dist(a, b); const n = yield ed.reqPoint('Specify new length:', { base: r.base, number: true, length: true, preview: (p) => r.sel.map((e) => G.xform(e, G.mS(dist(p, r.base) / L, r.base.x, r.base.y))) });
      if (!n || n.option) break; k = (n.value != null ? n.value : dist(n, r.base)) / L;
    }
    if (!(k > 0)) break;
    const m = G.mS(k, r.base.x, r.base.y); ed.commit('Scale', () => { const rg = GR.regrouper(ed.dw, ed.dw, ed.ctx); r.sel.forEach((e) => (copy ? ed.add({ ...rg(G.xform(e, m)), id: undefined }) : ed.replace(e, G.xform(e, m)))); }); break;
  }
  ed.highlight = [];
}
// right-click an image → Scale image: two points on the picture, then the real distance between them
export function* SCALEIMAGE(ed) {
  const sel = (yield* selection(ed, 'Select the image to scale:')).filter((e) => e.t === 'image');
  if (!sel.length) { ed.msg?.('<Pick an image to scale.>'); return; }
  ed.highlight = sel.map((e) => e.id);
  const a = yield ed.reqPoint('Scale image — click the first point of a known distance on the image:'); if (!a || a.option) { ed.highlight = []; return; }
  const b = yield ed.reqPoint('Click the second point:', { base: a }); if (!b || b.option) { ed.highlight = []; return; }
  const L0 = dist(a, b); if (!(L0 > 1e-9)) { ed.highlight = []; return; }
  const n = yield ed.reqValue(`Type the real distance between those points (now ${formatLength(L0)}), then Enter:`, { length: true });
  ed.highlight = [];
  if (!(n > 0)) return;
  const k = n / L0; const m = G.mS(k, a.x, a.y);
  ed.commit('Scale image', () => sel.forEach((e) => ed.replace(e, G.xform(e, m))));
  ed.msg?.(`<Image scaled ×${+k.toFixed(4)}: those points are now ${formatLength(n)} apart.>`);
}
// SPLINE (SPL): a smooth curve. Method Fit (default) passes through the points you click; CV makes them control
// vertices the curve is pulled toward. Close joins the end back to the start smoothly. Enter finishes.
export function* SPLINE(ed) {
  let method = ed.mem.splineMethod || 'fit'; const pts = [];
  const shape = (extra, closed = false) => ({ t: 'spline', method, closed, pts: extra ? [...pts, extra] : pts });
  for (;;) {
    const opts = pts.length >= 3 ? ['Close', 'Undo', 'Method'] : pts.length ? ['Undo', 'Method'] : ['Method'];
    const r = yield ed.reqPoint(pts.length ? `Specify next ${method === 'cv' ? 'control vertex' : 'fit point'} or [${opts.join('/')}] (Enter to finish):` : `Specify first ${method === 'cv' ? 'control vertex' : 'fit point'} or [Method] (now ${method === 'cv' ? 'CV' : 'Fit'}):`,
      { base: pts.at(-1), options: opts, preview: (q) => (pts.length ? [shape(q), ...(method === 'cv' ? [{ t: 'pline', pts: [...pts, q], closed: false, lt: 'hidden' }] : [])] : []) });
    if (!r) break;
    if (r.option === 'Method') { const k = yield ed.reqPoint('Method [Fit/CV]:', { options: ['Fit', 'CV'], noPoint: true }); if (k?.option) { method = k.option === 'CV' ? 'cv' : 'fit'; ed.mem.splineMethod = method; } continue; }
    if (r.option === 'Undo') { pts.pop(); continue; }
    if (r.option === 'Close') { ed.commit('Spline', () => ed.add(shape(null, true))); return; }
    if (pts.length && dist(r, pts.at(-1)) < 1e-9) continue;
    pts.push({ x: r.x, y: r.y });
  }
  if (pts.length >= 2) ed.commit('Spline', () => ed.add(shape(null))); else if (pts.length) ed.msg('A spline needs at least two points.');
}
export function* MIRROR(ed) {
  const sel = yield* selection(ed); if (!sel.length) return; ed.highlight = sel.map((e) => e.id);
  const a = yield ed.reqPoint('Specify first point of mirror line:'); if (!a || a.option) { ed.highlight = []; return; }
  const b = yield ed.reqPoint('Specify second point of mirror line:', { base: a, preview: (q) => (dist(q, a) > 1e-9 ? sel.map((e) => G.xform(e, G.mMirror(a, q))) : []) }); if (!b || b.option) { ed.highlight = []; return; }
  const k = yield ed.reqPoint('Erase source objects? [Yes/No] <No>:', { options: ['Yes', 'No'], noPoint: true });
  const m = G.mMirror(a, b); ed.highlight = [];
  ed.commit('Mirror', () => { const rg = GR.regrouper(ed.dw, ed.dw, ed.ctx); for (const e of sel) { if (k && k.option === 'Yes') ed.replace(e, G.xform(e, m)); else ed.add({ ...rg(G.xform(e, m)), id: undefined }); } });
}
export function* OFFSET(ed) {
  let d = ed.mem.offset;
  const v = yield ed.reqValue(`Specify offset distance or [Through]${d ? ` <${formatLength(d)}>` : ''}:`, { length: true, options: ['Through'], allowEmpty: !!d });
  if (v === undefined || v === null) { if (!d) return; } else if (v.option === 'Through') d = null; else d = v;
  if (d != null) ed.mem.offset = d;
  for (;;) {
    const pk = yield ed.reqPick('Select object to offset or <exit>:', { filter: (e) => ['line', 'pline', 'circle', 'arc'].includes(e.t) }); if (!pk) return;
    ed.highlight = [pk.ent.id];
    const side = yield ed.reqPoint(d != null ? 'Specify point on side to offset:' : 'Specify through point:', { preview: (q) => { const dd = d ?? G.primDist(q, G.prims(pk.ent, ed.syms)[0]); const r = G.offsetEnt(pk.ent, dd, q); return r ? [r] : []; } });
    ed.highlight = []; if (!side || side.option) return;
    const dd = d ?? Math.min(...G.prims(pk.ent, ed.syms).map((p) => G.primDist(side, p)));
    const r = G.offsetEnt(pk.ent, dd, side); if (r) ed.commit('Offset', () => ed.add({ ...r, id: undefined }));
  }
}
// TRIM and EXTEND share one loop, like AutoCAD: Shift-click does the other one.
// By default everything is a cutting/boundary edge; [Boundary] lets you pick the edges (objects selected
// before the command start as the boundary too); [All] goes back to everything.
function* trimExtend(ed, startMode) {
  const okTrim = (e) => ['line', 'pline', 'circle', 'arc'].includes(e.t), okExt = (e) => ['line', 'pline', 'arc'].includes(e.t);
  let bounds = null; // null = all objects
  const pre = ed.pickfirst.filter((e) => e.t !== 'plant' && e.t !== 'image'); ed.pickfirst = [];
  const setBounds = (ents) => { bounds = ents.length ? ents.map((e) => e.id) : null; ed.highlight = bounds ? [...bounds] : []; ed.draw(); };
  if (pre.length) { setBounds(pre); ed.msg(`${pre.length} selected object${pre.length > 1 ? 's are' : ' is'} the boundary. [All] uses everything.`); }
  else ed.msg(`All objects act as ${startMode === 'trim' ? 'cutting edges' : 'boundaries'}. Type B to pick ${startMode === 'trim' ? 'cutting edges' : 'boundary edges'} instead.`);
  // Edge mode "Extend": boundaries count as if they ran on forever (lines) or all the way round (arcs)
  const stretch = (pr) => { if (!ed.mem.edgeExt) return pr; if (pr.k === 's') { const u = G.norm(G.sub(pr.b, pr.a)); return { ...pr, a: G.sub(pr.a, G.mul(u, 1e6)), b: G.add(pr.b, G.mul(u, 1e6)) }; } return { ...pr, a0: 0, sw: Math.PI * 2 }; };
  const edges = () => (bounds ? bounds.map((id) => ed.ent(id)).filter(Boolean).flatMap((e) => G.prims(e, ed.syms)) : ed.cutters()).map(stretch);
  for (;;) {
    const word = startMode === 'trim' ? 'trim or Shift-click to extend' : 'extend (click near the end) or Shift-click to trim';
    const pk = yield ed.reqPick(`Select object to ${word} (or box/drag across several) or [Boundary/All/Edge (${ed.mem.edgeExt ? 'extend' : 'no extend'})]:`, { options: ['Boundary', 'All', 'Edge'], filter: (e) => okTrim(e), multi: true });
    if (!pk) { ed.highlight = []; return; }
    if (pk.option === 'Boundary') {
      const sel = yield ed.reqSelect(`Select ${startMode === 'trim' ? 'cutting' : 'boundary'} edges (Enter when done):`);
      if (sel && sel.length) { setBounds(sel); ed.msg(`${sel.length} boundary object${sel.length > 1 ? 's' : ''} set.`); } else ed.msg('No boundary picked: still using all objects.');
      continue;
    }
    if (pk.option === 'Edge') { ed.mem.edgeExt = !ed.mem.edgeExt; ed.msg(ed.mem.edgeExt ? 'Edge mode: Extend. Boundaries act as if they continued past their ends.' : 'Edge mode: No extend. Only where boundaries actually are.'); continue; }
    if (pk.option === 'All') { setBounds([]); ed.msg('All objects act as boundaries.'); continue; }
    const mode = pk.shift ? (startMode === 'trim' ? 'extend' : 'trim') : startMode;
    if (pk.many) {
      // each crossed object: trim the part inside the box, or extend the end nearest to it
      const inside = (q) => G.polyContains(pk.poly, q);
      let n = 0, miss = 0;
      ed.commit(mode === 'trim' ? 'Trim' : 'Extend', () => {
        for (const e0 of pk.many) {
          const e = ed.ent(e0.id); if (!e || (bounds && bounds.includes(e.id) && mode === 'trim')) continue;
          const pts = G.prims(e, ed.syms).flatMap((pr) => (pr.k === 's' ? Array.from({ length: 21 }, (_, i) => G.lerp(pr.a, pr.b, i / 20)) : G.tess(pr, 0.05)));
          let hits = pts.filter(inside);
          if (!hits.length) { // a fence: where the path crosses the object
            const sg = pk.poly.map((p, i) => [p, pk.poly[(i + 1) % pk.poly.length]]);
            for (let i = 0; i < pts.length - 1; i++) for (const [a, b] of sg) { const x = G.segSeg(pts[i], pts[i + 1], a, b); if (x) hits.push(x.p || G.lerp(pts[i], pts[i + 1], x.t)); }
          }
          if (!hits.length) { miss++; continue; }
          if (mode === 'trim') {
            const q = hits[Math.floor(hits.length / 2)]; const res = G.trimEnt(e, q, edges(), ed.syms);
            if (res == null || (res.length === 1 && JSON.stringify(res[0]) === JSON.stringify(e))) { miss++; continue; }
            ed.remove(e); res.forEach((r) => ed.add({ ...r, id: undefined })); n++;
          } else {
            if (!okExt(e)) { miss++; continue; }
            const c = hits.reduce((acc, q) => ({ x: acc.x + q.x / hits.length, y: acc.y + q.y / hits.length }), { x: 0, y: 0 });
            const res = G.extendEnt(e, c, edges().filter((pr) => pr.e !== e)); if (!res) { miss++; continue; }
            ed.replace(e, res); n++;
          }
        }
      });
      ed.msg(`${n} object${n === 1 ? '' : 's'} ${mode === 'trim' ? 'trimmed' : 'extended'}${miss ? `; ${miss} had nothing to ${mode === 'trim' ? 'cut against' : 'reach'}` : ''}.`);
      continue;
    }
    if (mode === 'trim') {
      const res = G.trimEnt(pk.ent, pk.p, edges(), ed.syms);
      if (res == null) { ed.msg(bounds ? 'That object doesn’t cross the boundary there.' : 'That object can’t be trimmed.'); continue; }
      ed.commit('Trim', () => { const wasB = bounds && bounds.includes(pk.ent.id); ed.remove(pk.ent); const made = res.map((e) => ed.add({ ...e, id: undefined })); if (wasB) { bounds = bounds.filter((id) => id !== pk.ent.id).concat(made.map((m) => m.id)); ed.highlight = [...bounds]; } });
    } else {
      if (!okExt(pk.ent)) { ed.msg('Circles can’t be extended.'); continue; }
      const res = G.extendEnt(pk.ent, pk.p, edges().filter((pr) => pr.e !== pk.ent));
      if (!res) { ed.msg(bounds ? 'It doesn’t reach the boundary in that direction.' : 'Nothing to extend to in that direction.'); continue; }
      ed.commit('Extend', () => ed.replace(pk.ent, res));
    }
  }
}
export function* TRIM(ed) { yield* trimExtend(ed, 'trim'); }
export function* EXTEND(ed) { yield* trimExtend(ed, 'extend'); }
// copies of one line fanned evenly between it and another line (rotated about where the two lines would meet)
export function* ARRAYBETWEEN(ed) {
  const isLine = (e) => e.t === 'line';
  let A, B;
  const pre = ed.pickfirst.filter(isLine); ed.pickfirst = [];
  if (pre.length === 2) [A, B] = pre;
  else {
    const a = yield ed.reqPick('Select the first line:', { filter: isLine }); if (!a) return; A = a.ent; ed.highlight = [A.id];
    const b = yield ed.reqPick('Select the second line:', { filter: (e) => isLine(e) && e.id !== A.id }); if (!b) { ed.highlight = []; return; } B = b.ent;
  }
  ed.highlight = [A.id, B.id];
  const uA = G.norm(G.sub(A.b, A.a)), uB = G.norm(G.sub(B.b, B.a));
  if (Math.abs(G.cross(uA, uB)) < 1e-6) { ed.highlight = []; ed.msg('Those lines are parallel, so there’s no center to fan around. Use OFFSET or COPY with an array instead.'); return; }
  // where the two lines (extended) meet
  const den = G.cross(uA, uB); const C = G.add(A.a, G.mul(uA, G.cross(G.sub(B.a, A.a), uB) / den));
  const s = yield ed.reqPick('Select the line to copy:', { filter: (e) => e.id === A.id || e.id === B.id }); if (!s) { ed.highlight = []; return; }
  const src = s.ent, dst = src.id === A.id ? B : A;
  const mid = (e) => G.lerp(e.a, e.b, 0.5);
  const sweep = (() => { let d = G.angOf(G.sub(mid(dst), C)) - G.angOf(G.sub(mid(src), C)); while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; })();
  const polarOf = (p) => ({ r: G.dist(p, C), a: G.angOf(G.sub(p, C)) });
  // Blend: each copy also morphs toward the other line's length and position along the fan
  const make = (n, blend) => {
    const out = [];
    const pa = polarOf(src.a), pb = polarOf(src.b);
    // pair the far/near ends of the two lines so the blend doesn't cross over
    let qa = polarOf(dst.a), qb = polarOf(dst.b); if ((pa.r - pb.r) * (qa.r - qb.r) < 0) [qa, qb] = [qb, qa];
    for (let k = 1; k <= n; k++) {
      const t = k / (n + 1); const rot = sweep * t;
      const at = (p, q) => { const r = blend ? p.r + (q.r - p.r) * t : p.r; return G.polar(C, r, p.a + rot); };
      out.push({ t: 'line', a: at(pa, qa), b: at(pb, qb), sheet: src.sheet, pen: src.pen ?? null, lt: src.lt });
    }
    return out;
  };
  let blend = !!ed.mem.fanBlend;
  for (;;) {
    const last = ed.mem.fanN || 4;
    const v = yield ed.reqValue(`Number of lines between <${last}> or [${blend ? 'Rotate' : 'Blend'}]:`, { int: true, options: [blend ? 'Rotate' : 'Blend'],
      show: make(last, blend), live: (t) => { const n = parseInt(t, 10); return make(n > 0 && n < 1000 ? n : last, blend); } });
    if (v && v.option) { blend = !blend; ed.mem.fanBlend = blend; continue; }
    const n = v == null ? last : v; if (!(n >= 1 && n < 1000)) { ed.msg('Type a whole number of lines, 1 or more.'); continue; }
    ed.mem.fanN = n; ed.highlight = [];
    ed.commit('Array between lines', () => { for (const e of make(n, blend)) ed.add(e); });
    ed.msg(`${n} line${n > 1 ? 's' : ''} placed every ${(Math.abs(sweep) * 180 / Math.PI / (n + 1)).toFixed(2)}° between the two lines${blend ? ', blending from one to the other' : ''}.`);
    return;
  }
}
export function* FILLET(ed) {
  for (;;) {
    const r = ed.mem.fillet || 0;
    const a = yield ed.reqPick(`Current radius = ${formatLength(r)}. Select first line or [Radius]:`, { options: ['Radius'], filter: (e) => e.t === 'line' });
    if (!a) return;
    if (a.option === 'Radius') { const v = yield ed.reqValue('Specify fillet radius:', { length: true }); if (v != null && !v.option) ed.mem.fillet = v; continue; }
    ed.highlight = [a.ent.id];
    const b = yield ed.reqPick('Select second line:', { filter: (e) => e.t === 'line' && e.id !== a.ent.id }); ed.highlight = [];
    if (!b) return;
    const f = G.filletLines(a.ent, a.p, b.ent, b.p, r);
    if (!f) { ed.msg('Those lines are parallel or the radius is too large.'); return; }
    ed.commit('Fillet', () => { ed.replace(a.ent, f.lines[0]); ed.replace(b.ent, f.lines[1]); if (f.arc) ed.add({ ...f.arc, id: undefined }); });
    return;
  }
}
// groups, like Models: pieces that select and move as one; double-click one to edit inside it
export function* GROUP(ed) {
  const sel = yield* selection(ed, 'Select objects to group:'); if (!sel.length) return;
  let g; ed.commit('Make group', () => { g = GR.makeGroup(ed.dw, sel, ed.ctx); });
  ed.sel = new Set(GR.members(ed.dw, g.id).map((e) => e.id)); ed.msg(`${g.name} made from ${sel.length} object${sel.length > 1 ? 's' : ''}. Double-click it to edit inside.`);
}
export function* UNGROUP(ed) {
  const sel = yield* selection(ed, 'Select groups to take apart:');
  const groups = GR.units(ed.dw, sel, ed.ctx).filter((u) => u.group).map((u) => u.group);
  if (!groups.length) { ed.msg('No groups selected.'); return; }
  const dw = ed.dw;
  guardParts(ed.ui, ed.app, dw, groups, 'Ungroup', (fix) => {
    const freed = []; ed.commit('Ungroup', () => { fix?.(); for (const g of groups) freed.push(...GR.ungroup(dw, g)); });
    ed.sel = new Set(freed.map((e) => e.id)); ed.msg(`${groups.length} group${groups.length > 1 ? 's' : ''} taken apart.`); ed.draw(); ed.refreshPanels();
  });
}
// a detail tag: circle the area, then place the bubble; then pick the view it points to (or place one)
export function* DETAILTAG(ed) {
  const c = yield ed.reqPoint('Detail tag: center of the area to detail:'); if (!c || c.option) return;
  const q = yield ed.reqPoint('Radius of the area (click or type):', { base: c, number: true, length: true, preview: (p) => [{ t: 'circle', c, r: Math.max(1e-3, dist(p, c)) }] }); if (!q || q.option) return;
  const r = q.value != null ? q.value : dist(q, c); if (!(r > 0)) return;
  const b = yield ed.reqPoint('Where the tag goes:', { base: c, preview: (p) => [{ t: 'callout', kind: 'detail', c, r, b: p }] }); if (!b || b.option) return;
  let e; ed.commit('Detail tag', () => { e = ed.add({ t: 'callout', kind: 'detail', c, r, b }); });
  ed.end(); linkDialog(ed.ui, ed.app, e, { fresh: true });
}
// a section mark: the cut line, then the side you look toward; then the section view it points to
export function* SECTIONMARK(ed) {
  const a = yield ed.reqPoint('Section mark: start of the cut line:'); if (!a || a.option) return;
  const b = yield ed.reqPoint('End of the cut line:', { base: a, preview: (q) => [{ t: 'callout', kind: 'section', p1: a, p2: q, side: 1 }] }); if (!b || b.option || dist(a, b) < 1e-6) return;
  const sideOf = (q) => ((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x) >= 0 ? 1 : -1);
  const q = yield ed.reqPoint('Click the side you’re looking toward:', { noSnap: true, preview: (p) => [{ t: 'callout', kind: 'section', p1: a, p2: b, side: sideOf(p) }] }); if (!q || q.option) return;
  let e; ed.commit('Section mark', () => { e = ed.add({ t: 'callout', kind: 'section', p1: a, p2: b, side: sideOf(q), depth: null }); });
  ed.end(); linkDialog(ed.ui, ed.app, e, { fresh: true });
}
// an elevation mark: its centre, then one click per direction looked (up to 4; Enter when done)
export function* ELEVMARK(ed) {
  const c = yield ed.reqPoint('Elevation mark: centre:'); if (!c || c.option) return; const angs = [];
  const angOfQ = (q, shift) => snapAng(Math.atan2(q.y - c.y, q.x - c.x), shift);
  while (angs.length < 4) {
    const q = yield ed.reqPoint(angs.length ? 'Click another direction, or Enter to finish:' : 'Click the direction it looks (snaps to 45°):', { noSnap: true, preview: (p) => [{ t: 'callout', kind: 'elevation', c, arrows: [...angs, angOfQ(p, false)].map((ang) => ({ ang })) }] });
    if (!q || q.option) break; const a = angOfQ(q, false); if (!angs.some((x) => Math.abs(x - a) < 1e-6)) angs.push(a);
  }
  if (!angs.length) return;
  let e; ed.commit('Elevation mark', () => { e = ed.add({ t: 'callout', kind: 'elevation', c, arrows: angs.map((ang) => ({ ang })) }); });
  ed.end(); linkDialog(ed.ui, ed.app, e, { fresh: true });
}
export function* ERASE(ed) {
  const sel = yield* selection(ed); if (!sel.length) return; const dw = ed.dw;
  // groups this erases completely (a sent part among them is checked first)
  const gone = new Set(sel.map((e) => e.id)); const whole = (dw.groups || []).filter((g) => { const m = GR.members(dw, g.id); return m.length && m.every((e) => gone.has(e.id)); }).map((g) => g.id);
  guardParts(ed.ui, ed.app, dw, whole, 'Erase', (fix) => { ed.commit('Erase', () => { fix?.(); sel.forEach((e) => ed.remove(e)); }); ed.draw(); ed.refreshPanels(); });
}
export function* EXPLODE(ed) {
  const sel = yield* selection(ed); let n = 0;
  const groups = GR.units(ed.dw, sel, ed.ctx).filter((u) => u.group).map((u) => u.group);
  if (groups.length) { const dw = ed.dw; guardParts(ed.ui, ed.app, dw, groups, 'Ungroup', (fix) => { ed.commit('Ungroup', () => { fix?.(); groups.forEach((g) => GR.ungroup(dw, g)); }); ed.msg(`${groups.length} group${groups.length > 1 ? 's' : ''} taken apart.`); ed.draw(); ed.refreshPanels(); }); return; }
  ed.commit('Explode', () => {
    for (const e of sel) {
      if (e.t === 'insert') { const s = ed.syms[e.sym]; if (!s) continue; ed.remove(e); for (const se of s.ents) ed.add({ ...G.xform(se, e.m), id: undefined, sheet: e.sheet, pen: se.pen || e.pen, lt: se.lt || e.lt }); n++; }
      else if (e.t === 'pline') { ed.remove(e); G.prims(e, ed.syms).forEach((p) => ed.add({ t: 'line', a: p.a, b: p.b, sheet: e.sheet, pen: e.pen, lt: e.lt })); n++; }
      else if (e.t === 'spline') { ed.remove(e); const q = G.prims(e, ed.syms).map((p) => p.a); const last = G.prims(e, ed.syms).at(-1); if (last) q.push(last.b); ed.add({ t: 'pline', pts: q, closed: false, sheet: e.sheet, pen: e.pen, lt: e.lt, grp: e.grp }); n++; }
    }
  });
  ed.msg(n ? `${n} object${n > 1 ? 's' : ''} exploded.` : 'Only groups, symbols, polylines and splines can be exploded.');
}
export function* JOIN(ed) {
  const sel = yield* selection(ed, 'Select source object or multiple objects to join at once:'); if (!sel.length) return;
  const ok = sel.filter((e) => e.t === 'line' || e.t === 'arc' || (e.t === 'pline' && !e.closed));
  if (ok.length < 2) { ed.msg(ok.length ? 'Select at least two lines, arcs or open polylines to join.' : 'JOIN works on lines, arcs and open polylines.'); return; }
  const r = G.joinEnts(ok, Math.min(1, Math.max(0.01, 0.5 / ed.v.z)));
  if (!r.remove.length) { ed.msg('Nothing joined: the objects need to meet end to end (collinear lines and arcs on the same circle can also overlap).'); return; }
  ed.commit('Join', () => { for (const e of r.remove) ed.remove(e); ed.sel.clear(); for (const e of r.add) ed.sel.add(ed.add({ ...e, sheet: e.sheet || ed.activeSheet().id }).id); });
  const kinds = { line: 'line', pline: 'polyline', arc: 'arc', circle: 'circle' }; const made = r.add.map((e) => kinds[e.t]);
  const cnt = (a) => Object.entries(a.reduce((m, k) => ((m[k] = (m[k] || 0) + 1), m), {})).map(([k, n]) => `${n} ${k}${n > 1 ? 's' : ''}`).join(', ');
  ed.msg(`${r.remove.length} object${r.remove.length > 1 ? 's' : ''} joined into ${cnt(made)}.${ok.length > r.remove.length ? ` ${ok.length - r.remove.length} didn't connect.` : ''}${sel.length > ok.length ? ` ${sel.length - ok.length} other object${sel.length - ok.length > 1 ? 's' : ''} skipped.` : ''}${r.add.some((e) => e.t === 'pline') && ok.some((e) => e.t === 'arc') ? ' Arcs in a polyline are traced as fine segments.' : ''}`);
  ed.refreshPanels();
}
export function* DIST(ed) {
  const a = yield ed.reqPoint('Specify first point:'); if (!a || a.option) return;
  const b = yield ed.reqPoint('Specify second point:', { base: a, preview: (q) => [{ t: 'line', a, b: q }] }); if (!b || b.option) return;
  ed.msg(`Distance = ${formatLength(dist(a, b))},  Angle = ${deg(angOf(sub(b, a)))}°,  ΔX = ${formatLength(b.x - a.x)},  ΔY = ${formatLength(b.y - a.y)}`);
}
export function* SLIDE(ed) {
  const sh = ed.activeSheet(); const sel = ed.dw.ents.filter((e) => e.sheet === sh.id);
  if (!sel.length) { ed.msg('The active sheet is empty.'); return; }
  ed.msg(`Sliding the whole “${sh.name}” sheet.`); ed.pickfirst = sel; yield* MOVE(ed);
}

// ---------- annotate ----------
export function* TEXT(ed) {
  for (;;) {
    const p = yield ed.reqPoint(`Specify start point of text or [Size/Rotation] (size ${ed.sizeLabel(ed.dw.textSize)}):`, { options: ['Size', 'Rotation'] });
    if (!p) return;
    if (p.option === 'Size') { const v = yield ed.reqString('Printed text height (3/32, 1/8, 3/16, 1/4):', { default: '1/8' }); const h = parseLength((v || '').replace(/″|"/g, '') + '"'); if (h > 0 && h < 2) ed.dw.textSize = h; continue; }
    if (p.option === 'Rotation') { const v = yield ed.reqValue('Specify rotation angle of text <0>:', { allowEmpty: true }); ed.mem.textRot = ((v || 0) * Math.PI) / 180; continue; }
    const t = yield ed.reqTextEdit({ p, size: ed.dw.textSize, rot: ed.mem.textRot || 0, font: ed.dw.font });
    if (t && t.trim()) ed.commit('Text', () => ed.add({ t: 'text', p, text: t, size: ed.dw.textSize, rot: ed.mem.textRot || 0, align: 'left', font: ed.dw.font }));
    return;
  }
}
function* dimCmd(ed, kind0) {
  let a = yield ed.reqPoint('Specify first extension line origin or <select object>:', { allowEnter: true });
  let b;
  if (a && a.option) return;
  if (!a) { const pk = yield ed.reqPick('Select object to dimension:', { filter: (e) => e.t === 'line' || e.t === 'pline' }); if (!pk) return; const pr = G.prims(pk.ent, ed.syms); const s = pr.reduce((best, p) => (G.primDist(pk.p, p) < G.primDist(pk.p, best) ? p : best), pr[0]); a = s.a; b = s.b; }
  else { b = yield ed.reqPoint('Specify second extension line origin:', { base: a, preview: (q) => [{ t: 'line', a, b: q }] }); if (!b || b.option) return; }
  let kind = kind0;
  const pick = (q) => { if (kind0 === 'aligned' || kind === 'aligned') return 'aligned'; const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y); if (kind === 'h' || kind === 'v') return kind; return q.x > x0 && q.x < x1 ? 'h' : q.y > y0 && q.y < y1 ? 'v' : Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? 'h' : 'v'; };
  for (;;) {
    const opts = kind0 === 'aligned' ? [] : ['Horizontal', 'Vertical', 'Aligned'];
    const q = yield ed.reqPoint(`Specify dimension line location${opts.length ? ' or [Horizontal/Vertical/Aligned]' : ''}:`, { options: opts, noOrtho: true, preview: (q) => [{ t: 'dim', a, b, p: q, kind: pick(q), size: ed.dw.dimSize || 3 / 32 }] });
    if (!q) return;
    if (q.option) { kind = q.option === 'Horizontal' ? 'h' : q.option === 'Vertical' ? 'v' : 'aligned'; continue; }
    ed.commit('Dimension', () => ed.add({ t: 'dim', a, b, p: q, kind: pick(q), size: ed.dw.dimSize || 3 / 32, pen: null }));
    return;
  }
}
export function* DIMLINEAR(ed) { yield* dimCmd(ed, 'auto'); }
export function* DIMALIGNED(ed) { yield* dimCmd(ed, 'aligned'); }
export function* LEADER(ed) {
  const a = yield ed.reqPoint('Specify leader arrowhead location:'); if (!a || a.option) return;
  const pts = [a];
  for (;;) {
    const q = yield ed.reqPoint(pts.length > 1 ? 'Specify next point or <enter text>:' : 'Specify leader landing location:', { base: pts[pts.length - 1], allowEnter: pts.length > 1, preview: (q) => [{ t: 'leader', pts: [...pts, q] }] });
    if (!q || q.option) break; pts.push(q); if (pts.length >= 3) break;
  }
  if (pts.length < 2) return;
  const tmp = { t: 'leader', pts, size: ed.dw.textSize, font: ed.dw.font, text: '' };
  const lt = G.leaderText(tmp, ed.S);
  const t = yield ed.reqTextEdit({ p: lt.p, size: tmp.size, rot: 0, font: tmp.font, align: lt.align });
  ed.commit('Leader', () => ed.add({ ...tmp, text: t || '' }));
}
export function* HATCH(ed) {
  const H = ed.dw.hatch;
  for (;;) {
    const p = yield ed.reqPoint(`Pick internal point or [Select objects/Pattern/Scale/Angle] (${G.HATCHES[H.pat]}):`, { options: ['Select objects', 'Pattern', 'Scale', 'Angle'], noSnap: true });
    if (!p) return;
    if (p.option === 'Pattern') { const v = yield ed.reqString(`Pattern name [${Object.keys(G.HATCHES).join('/')}]:`, { default: H.pat }); const k = Object.keys(G.HATCHES).find((x) => x.startsWith((v || '').toLowerCase())); if (k) H.pat = k; ed.refreshPanels(); continue; }
    if (p.option === 'Scale') { const v = yield ed.reqValue(`Pattern scale <${H.sc}>:`, { allowEmpty: true }); if (v > 0) H.sc = v; continue; }
    if (p.option === 'Angle') { const v = yield ed.reqValue(`Pattern angle <${H.ang}>:`, { allowEmpty: true }); if (v != null) H.ang = v; continue; }
    let loops = null;
    if (p.option === 'Select objects') {
      const sel = yield ed.reqSelect('Select closed polylines or circles:');
      loops = (sel || []).filter((e) => (e.t === 'pline' && e.closed) || e.t === 'circle').map((e) => (e.t === 'circle' ? G.tess(G.arcOf(e), 0.08).slice(0, -1) : e.pts.slice()));
    } else loops = boundaryAt(ed, p);
    if (!loops || !loops.length) { ed.msg('No closed boundary found there. Make sure the area is fully enclosed and visible on screen.'); continue; }
    ed.commit('Hatch', () => ed.add({ t: 'hatch', loops, pat: H.pat, sc: H.sc, ang: H.ang, pen: null }));
  }
}
// find the smallest enclosed region around q from the visible line work (uses the 3D face finder on a flat plane)
export function boundaryAt(ed, q) {
  const view = ed.visibleBox(); const m = new MeshData(); const keys = [];
  const V = (p) => new THREE.Vector3(p.x, p.y, 0);
  for (const pr of ed.cutters()) {
    const pts = pr.k === 's' ? [pr.a, pr.b] : G.tess(pr, 4 * Math.PI / 180);
    const b = G.bboxPts(pts); if (b.x1 < view.x0 || b.x0 > view.x1 || b.y1 < view.y0 || b.y0 > view.y1) continue;
    for (let i = 0; i < pts.length - 1; i++) { if (dist(pts[i], pts[i + 1]) < 1e-6) continue; const a = m.addPoint(V(pts[i])), c = m.addPoint(V(pts[i + 1])); keys.push(...m.addEdge(a, c)); }
    if (keys.length > 6000) break;
  }
  m.heal(keys, new THREE.Vector3(0, 0, 1e5));
  let best = null, bestA = Infinity; const qq = V(q);
  for (const [, f] of m.f) { if (!m.pointInFace(qq, f)) continue; const A = m.faceArea(f); if (A < bestA) { bestA = A; best = f; } }
  if (!best) return null;
  const toPts = (L) => L.map((i) => { const v = m.P(i); return P(v.x, v.y); });
  return [toPts(best.outer), ...best.holes.map(toPts)];
}

// ---------- DIVIDE: split a line, polyline segment, arc or circle into equal parts (SketchUp style) ----------
const DIVIDABLE = new Set(['line', 'pline', 'arc', 'circle']);
function divGeom(e, near) {
  if (e.t === 'line') return { kind: 'seg', a: e.a, b: e.b };
  if (e.t === 'pline') {
    const n = e.pts.length, segs = e.closed ? n : n - 1; let bi = 0, bd = Infinity;
    for (let i = 0; i < segs; i++) { const d = G.segDist(near || e.pts[0], e.pts[i], e.pts[(i + 1) % n]); if (d < bd) { bd = d; bi = i; } }
    return { kind: 'seg', a: e.pts[bi], b: e.pts[(bi + 1) % n], i: bi };
  }
  return { kind: 'arc', A: G.arcOf(e) };
}
const divLen = (g) => (g.kind === 'seg' ? dist(g.a, g.b) : g.A.r * g.A.sw);
function divParam(g, q) {
  if (g.kind === 'seg') { const d = sub(g.b, g.a); const l2 = G.dot(d, d) || 1; return Math.max(0, Math.min(1, G.dot(sub(q, g.a), d) / l2)); }
  return Math.max(0, Math.min(1, G.normAng(angOf(sub(q, g.A.c)) - g.A.a0) / g.A.sw));
}
const divPoint = (g, t) => (g.kind === 'seg' ? G.lerp(g.a, g.b, t) : G.polar(g.A.c, g.A.r, g.A.a0 + g.A.sw * t));
// more segments the farther the cursor is from the middle, about one more every 10 pixels
const divCount = (g, t, z) => Math.max(2, Math.min(200, 2 + Math.floor((Math.abs(t - 0.5) * divLen(g) * z) / 14)));
export function* DIVIDE(ed) {
  let e = ed.pickfirst.find((x) => DIVIDABLE.has(x.t)); let near = ed.ctxPoint || null; ed.pickfirst = []; ed.ctxPoint = null;
  if (!e) {
    const r = yield ed.reqPick('Select a line, polyline, arc or circle to divide:', { filter: (x) => DIVIDABLE.has(x.t) });
    if (!r || !r.ent) return; e = r.ent; near = r.p;
  }
  const g = divGeom(e, near); const L = divLen(g); if (L < 1e-9) return;
  ed.highlight = [e.id];
  const what = e.t === 'pline' ? 'segment' : e.t === 'line' ? 'line' : e.t;
  const q = yield ed.reqPoint(`Slide along the ${what}: farther from the middle gives more segments. Click to divide, or type the number of segments:`, {
    noSnap: true, noOrtho: true, number: true, keepTip: true,
    preview: (p) => {
      const n = divCount(g, divParam(g, p), ed.v.z); const r = 3.5 / ed.v.z; const out = [];
      for (let i = 1; i < n; i++) out.push({ t: 'circle', c: divPoint(g, i / n), r, pen: 'm' });
      if (e.t === 'circle') out.push({ t: 'circle', c: divPoint(g, 0), r, pen: 'm' });
      ed.tip(`${n} segments · ${formatLength(L / n)} each`, ed.toScreen(p));
      return out;
    },
  });
  ed.tip(null); ed.highlight = [];
  if (!q || q.option) return;
  const n = q.value != null ? Math.round(q.value) : divCount(g, divParam(g, q), ed.v.z);
  if (!(n >= 2 && n <= 1000)) { ed.msg('Enter a whole number of segments, 2 or more.'); return; }
  ed.commit('Divide', () => {
    if (e.t === 'pline') { const c = G.cloneEnt(e); const pts = []; for (let i = 1; i < n; i++) pts.push(divPoint(g, i / n)); c.pts.splice(g.i + 1, 0, ...pts); ed.replace(e, c); return; }
    const pieces = [];
    for (let i = 0; i < n; i++) {
      const c = G.cloneEnt(e);
      if (g.kind === 'seg') { c.a = divPoint(g, i / n); c.b = divPoint(g, (i + 1) / n); }
      else { c.t = 'arc'; c.a0 = g.A.a0 + (g.A.sw * i) / n; c.a1 = g.A.a0 + (g.A.sw * (i + 1)) / n; }
      pieces.push(c);
    }
    const idx = ed.dw.ents.findIndex((x) => x.id === e.id);
    ed.replace(e, pieces[0]);
    const rest = pieces.slice(1).map((c) => ({ ...c, id: G.eid(), sheet: e.sheet }));
    ed.dw.ents.splice(idx + 1, 0, ...rest);
  });
  ed.msg(`Divided into ${n} segments of ${formatLength(L / n)}.`);
}

// ---------- symbols ----------
export function* BLOCK(ed) {
  const nm = yield ed.reqString('Enter symbol name:', { default: `Symbol ${Object.keys(ed.syms).length + 1}` }); if (!nm) return;
  const base = yield ed.reqPoint('Specify base point:'); if (!base || base.option) return;
  const sel = yield* selection(ed, 'Select objects for the symbol:'); if (!sel.length) return;
  ed.commit('Make symbol', () => {
    const id = 'sym' + Date.now().toString(36);
    const sh = sel[0].sheet;
    ed.syms[id] = { id, name: nm, ents: sel.map((e) => ({ ...G.xform(e, G.mT(-base.x, -base.y)), sheet: undefined })) };
    sel.forEach((e) => ed.remove(e));
    ed.add({ t: 'insert', sym: id, m: G.mT(base.x, base.y), sheet: sh });
  });
  ed.msg(`Symbol “${nm}” created. Insert more copies with INSERT or from Components → Objects.`);
  ed.refreshPanels();
}
export function* INSERT(ed, symId = null) {
  const list = Object.values(ed.syms);
  if (!list.length) { ed.msg('No symbols yet. Make one with BLOCK (B).'); return; }
  let s = symId ? ed.syms[symId] : null;
  if (!s) {
    const v = yield ed.reqString(`Symbol name [${list.map((x) => x.name).join(' / ')}]:`, { default: list[list.length - 1].name });
    s = list.find((x) => x.name.toLowerCase() === (v || '').toLowerCase()) || list.find((x) => x.name.toLowerCase().startsWith((v || '').toLowerCase()));
    if (!s) { ed.msg('No symbol by that name.'); return; }
  }
  for (;;) {
    let k = ed.mem.insScale || 1; let rot = 0;
    const p = yield ed.reqPoint(`Specify insertion point or [Scale/Rotate] for “${s.name}”:`, { options: ['Scale', 'Rotate'], preview: (q) => [{ t: 'insert', sym: s.id, m: G.mMul(G.mT(q.x, q.y), G.mS(k)) }] });
    if (!p) return;
    if (p.option === 'Scale') { const v = yield ed.reqValue(`Scale factor <${k}>:`, { allowEmpty: true }); if (v > 0) ed.mem.insScale = v; continue; }
    if (p.option === 'Rotate') { continue; }
    const r = yield ed.reqPoint('Specify rotation angle <0>:', { base: p, number: true, allowEnter: true, preview: (q) => [{ t: 'insert', sym: s.id, m: G.mMul(G.mT(p.x, p.y), G.mMul(G.mR(angOf(sub(q, p))), G.mS(k))) }] });
    if (r && !r.option) rot = r.value != null ? (r.value * Math.PI) / 180 : angOf(sub(r, p));
    ed.commit('Insert symbol', () => ed.add({ t: 'insert', sym: s.id, m: G.mMul(G.mT(p.x, p.y), G.mMul(G.mR(rot), G.mS(k))) }));
    return;
  }
}

// ---------- landscape ----------
function* choosePlant(ed) {
  const lib = ed.plantLib(); const v = yield ed.reqString('Plant name or code (see the Plants panel):', { default: ed.currentPlant().name });
  const t = (v || '').toLowerCase(); const pl = lib.find((p) => p.name.toLowerCase() === t || p.code.toLowerCase() === t) || lib.find((p) => p.name.toLowerCase().includes(t) || p.code.toLowerCase().replace(' ', '').startsWith(t.replace(' ', '')));
  if (pl) { ed.dw.plant = pl.id; ed.refreshPanels(); } else ed.msg('No plant by that name.');
}
export function* PLANT(ed) {
  for (;;) {
    const pl = ed.currentPlant(); const d = ed.mem.plantD;
    const p = yield ed.reqPoint(`Place ${pl.name} (${formatLength(d || pl.d)} canopy) or [Change/Size]:`, { options: ['Change', 'Size'], preview: (q) => [{ t: 'plant', plant: ed.currentPlant().id, p: q, d: ed.mem.plantD || null }] });
    if (!p) return;
    if (p.option === 'Change') { yield* choosePlant(ed); continue; }
    if (p.option === 'Size') { const v = yield ed.reqValue(`Canopy diameter <${formatLength(d || pl.d)}> (0 for the mature size):`, { length: true, allowEmpty: true }); if (v != null && !v.option) ed.mem.plantD = v > 0 ? v : null; continue; }
    const now = ed.currentPlant(); // the plant picked in the panel right now, even if it changed mid-command
    ed.commit('Plant', () => adoptPlant(ed.model, now.id) || ed.add({ t: 'plant', plant: now.id, p, rot: Math.random() * Math.PI * 2, d: ed.mem.plantD || null }));
  }
}

// ---------- inquiry / properties ----------
export function* ID(ed) {
  const q = yield ed.reqPoint('Specify point:'); if (!q || q.option) return;
  ed.msg(`X = ${formatLength(q.x)},  Y = ${formatLength(q.y)}`);
}
const plineLen = (pts, closed) => { let L = 0; for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) L += dist(pts[i], pts[(i + 1) % pts.length]); return L; };
const ringArea = (pts) => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p.x * q.y - q.x * p.y; } return Math.abs(a) / 2; };
export function* AREA(ed) {
  const p = yield ed.reqPoint('Pick inside an area or [Object]:', { options: ['Object'], noSnap: true }); if (!p) return;
  let loops;
  if (p.option) {
    const pk = yield ed.reqPick('Select a closed polyline, circle or hatch:', { filter: (e) => (e.t === 'pline' && e.closed) || e.t === 'circle' || e.t === 'hatch' }); if (!pk) return;
    const e = pk.ent; loops = e.t === 'circle' ? [G.tess(G.arcOf(e), 0.02).slice(0, -1)] : e.t === 'hatch' ? e.loops : [e.pts];
  } else loops = boundaryAt(ed, p);
  if (!loops || !loops.length) { ed.msg('No closed boundary found there.'); return; }
  const A = ringArea(loops[0]) - loops.slice(1).reduce((s, l) => s + ringArea(l), 0);
  const per = plineLen(loops[0], true);
  ed.msg(`Area = ${formatAreaIn(A)},  Perimeter = ${formatLength(per)}`);
}
const formatAreaIn = (sqin) => { const sf = sqin / 144; return sf >= 1 ? `${sf.toLocaleString(undefined, { maximumFractionDigits: sf < 100 ? 2 : 0 })} sq ft` : `${sqin.toFixed(1)} sq in`; };
// Match properties, like AutoCAD's MA: pick the source, then each object you click (or box) changes right away.
const MP_DEFAULT = { sheet: true, pen: true, lt: true, text: true, hatch: true, plant: true };
export function* MATCHPROP(ed) {
  const src = yield ed.reqPick('Select source object:', { anySheet: 'all' }); if (!src) return;
  const s = src.ent; ed.highlight = [s.id];
  const set = () => ({ ...MP_DEFAULT, ...(ed.mem.mpSet || {}) });
  const apply = (list) => {
    const S = set(); const dst = list.filter((e) => e.id !== s.id); if (!dst.length) return 0;
    ed.commit('Match properties', () => dst.forEach((e) => {
      if (S.pen) e.pen = s.pen ?? null;
      if (S.lt) { if (s.lt) e.lt = s.lt; else delete e.lt; }
      if (S.sheet) e.sheet = s.sheet;
      const texty = (t) => t === 'text' || t === 'leader' || t === 'dim';
      if (S.text && texty(e.t) && texty(s.t)) { if (s.size) e.size = s.size; if (s.font) e.font = s.font; }
      if (S.hatch && e.t === 'hatch' && s.t === 'hatch') { e.pat = s.pat; e.sc = s.sc; e.ang = s.ang; if (s.color) e.color = s.color; else delete e.color; }
      if (S.plant && e.t === 'plant' && s.t === 'plant') { e.plant = s.plant; e.d = s.d ?? null; }
    }));
    return dst.length;
  };
  let total = 0;
  for (;;) {
    const pk = yield ed.reqPick(`Select destination object(s), or box across several (Enter when done) or [Settings]:`, { anySheet: 'unlocked', multi: true, options: ['Settings'], filter: (e) => e.id !== s.id });
    if (!pk) { ed.highlight = []; if (total) ed.msg(`${total} object${total === 1 ? '' : 's'} matched to the source.`); return; }
    if (pk.option === 'Settings') { mpSettings(ed); continue; }
    const n = apply(pk.many || [pk.ent]); total += n;
    if (n && S_movedOff(ed, s)) ed.msg(`Matched. ${n > 1 ? 'They' : 'It'} moved to the “${ed.dw.sheets.find((x) => x.id === s.sheet)?.name}” sheet.`);
  }
}
const S_movedOff = (ed, s) => ({ ...MP_DEFAULT, ...(ed.mem.mpSet || {}) }).sheet && s.sheet !== ed.activeSheet().id;
function mpSettings(ed) {
  const S = { ...MP_DEFAULT, ...(ed.mem.mpSet || {}) };
  const rows = [['sheet', 'Sheet (layer)'], ['pen', 'Pen (line weight)'], ['lt', 'Line type'], ['text', 'Text size and lettering'], ['hatch', 'Hatch pattern, scale, angle, color'], ['plant', 'Plant and canopy size']];
  ed.ui.modal(`<h2>Match properties: settings</h2>${rows.map(([k, n]) => `<label class="check"><input type="checkbox" data-mp="${k}" ${S[k] ? 'checked' : ''}> ${n}</label>`).join('')}<div class="row" style="justify-content:flex-end"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>OK</button></div>`, (m, close) => {
    m.querySelector('[data-x]').onclick = close;
    m.querySelector('[data-ok]').onclick = () => { const o = {}; m.querySelectorAll('[data-mp]').forEach((c) => (o[c.dataset.mp] = c.checked)); ed.mem.mpSet = o; close(); ed.input.focus(); };
  });
}
export function* PROPERTIES(ed) { ed.showProps(); }

// ---------- names and aliases ----------
export const COMMANDS = {
  LINE: { fn: LINE, alias: ['L'], label: 'Line' }, PLINE: { fn: PLINE, alias: ['PL', 'POLYLINE', 'POLY'], label: 'Polyline' }, RECTANG: { fn: RECTANG, alias: ['REC', 'RECT', 'RECTANGLE'], label: 'Rectangle' },
  CIRCLE: { fn: CIRCLE, alias: ['C', 'CIR'], label: 'Circle' }, TANCIRCLE: { fn: TANCIRCLE, alias: ['TC', 'TTR', 'CTAN'], label: 'Circle tangent to two lines' }, TANLINE: { fn: TANLINE, alias: ['TL', 'CTL'], label: 'Circle tangent to a line at a point' }, ARC: { fn: ARC, alias: ['A'], label: 'Arc' },
  MOVE: { fn: MOVE, alias: ['M'], label: 'Move' }, COPY: { fn: COPY, alias: ['CO', 'CP', 'ARRAY', 'AR', 'ARRAYRECT', 'ARRAYPATH'], label: 'Copy' }, ROTATE: { fn: ROTATE, alias: ['RO'], label: 'Rotate' },
  SPLINE: { fn: SPLINE, alias: ['SPL'], label: 'Spline' }, SCALE: { fn: SCALE, alias: ['SC'], label: 'Scale' }, SCALEIMAGE: { fn: SCALEIMAGE, alias: ['SCI'], label: 'Scale image' }, MIRROR: { fn: MIRROR, alias: ['MI'], label: 'Mirror' }, OFFSET: { fn: OFFSET, alias: ['O'], label: 'Offset' },
  TRIM: { fn: TRIM, alias: ['TR'], label: 'Trim' }, EXTEND: { fn: EXTEND, alias: ['EX'], label: 'Extend' }, FILLET: { fn: FILLET, alias: ['F'], label: 'Fillet' },
  ERASE: { fn: ERASE, alias: ['E', 'DEL', 'DELETE'], label: 'Erase' }, EXPLODE: { fn: EXPLODE, alias: ['X'], label: 'Explode' }, GROUP: { fn: GROUP, alias: ['G'], label: 'Group' }, DETAILTAG: { fn: DETAILTAG, alias: ['DT'], label: 'Detail tag' }, SECTIONMARK: { fn: SECTIONMARK, alias: ['SM'], label: 'Section mark' }, ELEVMARK: { fn: ELEVMARK, alias: ['EM'], label: 'Elevation mark' }, UNGROUP: { fn: UNGROUP, alias: ['UG'], label: 'Ungroup' }, JOIN: { fn: JOIN, alias: ['J'], label: 'Join' },
  DIST: { fn: DIST, alias: ['DI', 'DISTANCE', 'MEASURE', 'MEA', 'MEASUREGEOM'], label: 'Measure distance' },
  AREA: { fn: AREA, alias: ['AA'], label: 'Measure area' }, ID: { fn: ID, alias: [], label: 'Point coordinates' },
  TEXT: { fn: TEXT, alias: ['T', 'DT', 'MT', 'MTEXT', 'DTEXT'], label: 'Text' }, DIMLINEAR: { fn: DIMLINEAR, alias: ['DLI', 'DIM', 'DIMENSION', 'DIMHOR', 'DIMVER'], label: 'Linear dimension' },
  DIMALIGNED: { fn: DIMALIGNED, alias: ['DAL'], label: 'Aligned dimension' }, LEADER: { fn: LEADER, alias: ['LE', 'LEAD', 'MLD', 'MLEADER', 'QLEADER', 'QLE'], label: 'Leader' },
  HATCH: { fn: HATCH, alias: ['H', 'BH', 'BHATCH'], label: 'Hatch' }, BLOCK: { fn: BLOCK, alias: ['B', 'BMAKE', 'WBLOCK'], label: 'Make symbol' }, INSERT: { fn: INSERT, alias: ['I', 'DDINSERT'], label: 'Insert symbol' },
  MATCHPROP: { fn: MATCHPROP, alias: ['MA', 'PAINTER'], label: 'Match properties' }, PROPERTIES: { fn: PROPERTIES, alias: ['PR', 'PROPS', 'CH', 'MO', 'DDMODIFY'], label: 'Properties' },
  SLIDE: { fn: SLIDE, alias: ['SL'], label: 'Slide sheet' },
  DIVIDE: { fn: DIVIDE, alias: ['DIV'], label: 'Divide into equal segments' }, ARRAYBETWEEN: { fn: ARRAYBETWEEN, alias: ['AB', 'FAN', 'ARRAYFAN'], label: 'Array lines between two lines' },
  PLANT: { fn: PLANT, alias: ['PT'], label: 'Plant' },
};
// built-ins the editor handles directly (no generator), listed so autocomplete and help know them
export const BUILTINS = {
  UNDO: { alias: ['U'], label: 'Undo' }, REDO: { alias: [], label: 'Redo' }, ZOOM: { alias: ['Z', 'ZE'], label: 'Zoom extents' }, REGEN: { alias: ['RE', 'REDRAW', 'R'], label: 'Redraw' },
  ORTHO: { alias: [], label: 'Ortho on/off (F8)' }, OSNAP: { alias: ['OS'], label: 'Object snap settings (F3 turns snaps on/off)' }, POLAR: { alias: [], label: 'Polar tracking on/off (F10)' }, OTRACK: { alias: [], label: 'Object snap tracking on/off (F11)' }, DSETTINGS: { alias: ['DS', 'SE', 'DDRMODES'], label: 'Drafting settings: snaps and tracking' },
  LAYER: { alias: ['LA'], label: 'Trace sheets' }, HELP: { alias: ['?'], label: 'Command list' }, PAN: { alias: ['P'], label: 'Pan' },
};
// AutoCAD commands Plumb doesn't have yet: answer with a useful pointer instead of "unknown"
export const NOT_YET = {
  CHAMFER: 'Not in Plumb yet. FILLET with radius 0 makes a sharp corner.', CHA: 'CHAMFER',
  STRETCH: 'Not in Plumb yet. Drag grips to stretch an object.', S: 'STRETCH',
  POLYGON: 'Not in Plumb yet. Use PLINE or RECTANG.', POL: 'POLYGON', ELLIPSE: 'Not in Plumb yet.', EL: 'ELLIPSE',
  BREAK: 'Not in Plumb yet. TRIM between two lines does most of it.', BR: 'BREAK', LENGTHEN: 'Not in Plumb yet. Use EXTEND or drag a grip.', LEN: 'LENGTHEN',
  PEDIT: 'Not in Plumb yet. Drag polyline grips to edit vertices.', PE: 'PEDIT', XLINE: 'Not in Plumb yet.', XL: 'XLINE', DONUT: 'Not in Plumb yet.', DO: 'DONUT',
  LIST: 'Not in Plumb yet. The Properties panel shows the selected object.', LI: 'LIST', LS: 'LIST', ALIGN: 'Not in Plumb yet. Use MOVE then ROTATE.', AL: 'ALIGN',
  XREF: 'Drawings can’t reference files yet.', XR: 'XREF', IMPORT: 'DXF import is planned.', IMP: 'IMPORT', PLOT: 'Print from Sheets mode: place this drawing on a sheet.', PRINT: 'PLOT',
  QSAVE: 'SAVE', SAVE: 'Use ⌘S or File → Save.', OPEN: 'Use ⌘O or File → Open.',
};

const NAMES = () => [...Object.entries(COMMANDS), ...Object.entries(BUILTINS)].map(([k, v]) => ({ name: k, alias: v.alias, label: v.label }));
const clean = (s) => s.trim().toUpperCase().replace(/^[_.'\-+]+/, '');

// exact name or alias → canonical name (commands or built-ins)
export function findCommand(s) {
  const u = clean(s); if (!u) return null;
  if (COMMANDS[u] || BUILTINS[u]) return u;
  const hit = NAMES().find((c) => c.alias.includes(u)); return hit ? hit.name : null;
}
export function notYet(s) {
  const u = clean(s); let v = NOT_YET[u]; if (v && NOT_YET[v]) return { name: v, text: NOT_YET[v] }; return v ? { name: u, text: v } : null;
}
// Damerau–Levenshtein, for TIRM → TRIM style typos
function editDist(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    const c = a[i - 1] === b[j - 1] ? 0 : 1; d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
// AutoCAD-like autocomplete: exact alias first, then names and aliases that start with the text, then close spellings
export function suggestCommands(s, max = 8) {
  const u = clean(s); if (!u) return [];
  const out = []; const push = (name, via) => { if (!out.some((o) => o.name === name)) out.push({ name, via, label: (COMMANDS[name] || BUILTINS[name]).label }); };
  const ex = findCommand(u); if (ex) push(ex, u !== ex ? u : null);
  const all = NAMES();
  all.filter((c) => c.name.startsWith(u)).sort((a, b) => a.name.length - b.name.length).forEach((c) => push(c.name, null));
  all.forEach((c) => c.alias.filter((a) => a.length > 1 && a.startsWith(u) && a !== u).forEach((a) => push(c.name, a)));
  if (u.length >= 3) all.forEach((c) => [c.name, ...c.alias.filter((a) => a.length >= 4)].forEach((w) => { if (Math.abs(w.length - u.length) <= 1 && editDist(u, w) <= (u.length >= 6 ? 2 : 1)) push(c.name, w !== c.name ? w : null); }));
  return out.slice(0, max);
}

