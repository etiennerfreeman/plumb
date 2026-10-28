// Section planes: where the model is cut, the solid cut areas (poché), the edges visible beyond, and section drawings.
import * as THREE from 'three';
import { arrange } from './drawings/arrange.js';
import * as G from './drawings/geom.js';
import { interiorPoint2D } from './mesh.js';

const V3 = THREE.Vector3;
const Z = new V3(0, 0, 1);

export function secGeom(sec) {
  const n = new V3().fromArray(sec.n).normalize();
  const p = new V3().fromArray(sec.p0).addScaledVector(n, -(sec.depth || 0));
  let u, v;
  if (Math.abs(n.z) > 0.9) { u = new V3(1, 0, 0); v = n.clone().cross(u).normalize(); }
  else { u = Z.clone().cross(n).normalize(); v = n.clone().cross(u).normalize(); }
  return { n, p, u, v, d: n.dot(p) };
}
export const to2 = (x, g) => ({ x: x.dot(g.u), y: x.dot(g.v) });
export const to3 = (q, g, off = 0) => g.u.clone().multiplyScalar(q.x).addScaledVector(g.v, q.y).addScaledVector(g.n, g.d + off);

// plane ∩ every triangle of the visible model -> 2D segments tagged with the face material
export function cutSegments(view, g) {
  const segs = [];
  for (const node of view.nodes) {
    if (node.drawing || !node.geo?.faceTris || node.faded) continue;
    const W = node.world; const mesh = node.def.mesh;
    for (const [fid, tris] of node.geo.faceTris) {
      const f = mesh.f.get(fid); const tag = (f && f.mat) ?? node.instMat ?? null;
      for (let i = 0; i + 2 < tris.length; i += 3) {
        const P = [tris[i].clone().applyMatrix4(W), tris[i + 1].clone().applyMatrix4(W), tris[i + 2].clone().applyMatrix4(W)];
        const d = P.map((x) => { const s = g.n.dot(x) - g.d; return Math.abs(s) < 1e-7 ? 1e-7 : s; });
        if ((d[0] > 0 && d[1] > 0 && d[2] > 0) || (d[0] < 0 && d[1] < 0 && d[2] < 0)) continue;
        const pts = [];
        for (let k = 0; k < 3; k++) { const a = k, b = (k + 1) % 3; if ((d[a] > 0) !== (d[b] > 0)) pts.push(P[a].clone().lerp(P[b], d[a] / (d[a] - d[b]))); }
        if (pts.length === 2) segs.push({ a: to2(pts[0], g), b: to2(pts[1], g), tag });
      }
    }
  }
  return segs;
}

// enclosed solid regions of the cut (outer + holes, 2D) with their dominant material
export function cutRegions(segs) {
  if (!segs.length) return [];
  const arr = arrange(segs); const out = [];
  const tagOf = new Map(arr.edges.map((e) => [e.a < e.b ? e.a + '_' + e.b : e.b + '_' + e.a, e.tag]));
  for (const f of arr.faces) {
    const outer = f.outer.map((i) => arr.verts[i]), holes = f.holes.map((h) => h.map((i) => arr.verts[i]));
    const ip = interiorPoint2D(outer.map((p) => new THREE.Vector2(p.x, p.y)), holes.map((h) => h.map((p) => new THREE.Vector2(p.x, p.y))));
    let c = 0; for (const s of segs) { if ((s.a.y > ip.y) !== (s.b.y > ip.y) && ip.x < ((s.b.x - s.a.x) * (ip.y - s.a.y)) / (s.b.y - s.a.y) + s.a.x) c++; }
    if (c % 2 === 0) continue;
    const votes = new Map(); for (let i = 0; i < f.outer.length; i++) { const a = f.outer[i], b = f.outer[(i + 1) % f.outer.length]; const t = tagOf.get(a < b ? a + '_' + b : b + '_' + a); if (t != null) votes.set(t, (votes.get(t) || 0) + 1); }
    let mat = null, best = 0; for (const [t, n] of votes) if (n > best) { best = n; mat = t; }
    out.push({ outer, holes, mat, area: f.area });
  }
  return out;
}

// three.js objects for the cut: dark fill + heavy outline
export function buildCutObjects(view, g, segs, regions) {
  const group = new THREE.Group();
  const pos = [];
  for (const r of regions) {
    let tris; try { tris = THREE.ShapeUtils.triangulateShape(r.outer.map((p) => new THREE.Vector2(p.x, p.y)), r.holes.map((h) => h.map((p) => new THREE.Vector2(p.x, p.y)))); } catch (e) { continue; }
    const all = r.outer.concat(...r.holes);
    for (const t of tris) for (const i of t) { const w = to3(all[i], g, -0.01); pos.push(w.x, w.y, w.z); }
  }
  if (pos.length) {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: view.sectionFillColor || '#3a3a38', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
    m.renderOrder = 2; group.add(m);
  }
  const lp = []; for (const s of segs) { const a = to3(s.a, g, -0.02), b = to3(s.b, g, -0.02); lp.push(a.x, a.y, a.z, b.x, b.y, b.z); }
  return { group, lines: lp };
}

// ---------- hidden-line "beyond" edges via a depth render ----------
const depthMat = new THREE.ShaderMaterial({
  uniforms: { uFar: { value: 1000 } }, side: THREE.DoubleSide,
  vertexShader: 'varying float vD; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'uniform float uFar; varying float vD; void main(){ float d = clamp(vD / uFar, 0.0, 1.0); vec3 e = fract(d * vec3(1.0, 255.0, 65025.0)); e -= e.yzz * vec3(1.0/255.0, 1.0/255.0, 0.0); gl_FragColor = vec4(e, 1.0); }',
});
export function beyondLines(view, g) {
  const kept = view.worldVerts.filter((x) => !x.node.drawing && g.d - g.n.dot(x.p) > -1e-6);
  if (!kept.length) return [];
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity, D = 0;
  for (const x of kept) { const q = to2(x.p, g); u0 = Math.min(u0, q.x); u1 = Math.max(u1, q.x); v0 = Math.min(v0, q.y); v1 = Math.max(v1, q.y); D = Math.max(D, g.d - g.n.dot(x.p)); }
  const ext = Math.max(u1 - u0, v1 - v0, 1); const pxs = Math.max(ext / 2600, 0.06);
  const pad = pxs * 4; u0 -= pad; u1 += pad; v0 -= pad; v1 += pad;
  const W = Math.min(4096, Math.ceil((u1 - u0) / pxs)), H = Math.min(4096, Math.ceil((v1 - v0) / pxs));
  const sx = (u1 - u0) / W, sy = (v1 - v0) / H;
  const far = D + 24; const off = 0.02;
  const cam = new THREE.OrthographicCamera(u0, u1, v1, v0, 0.001, far + off);
  // camera frame: x = u, y = v, looking along -n, sitting just in front of the cut
  const M = new THREE.Matrix4().makeBasis(g.u, g.v, g.n); M.setPosition(g.n.clone().multiplyScalar(g.d + off));
  cam.matrixAutoUpdate = false; cam.matrix.copy(M); cam.matrixWorld.copy(M); cam.matrixWorldInverse.copy(M).invert(); cam.updateProjectionMatrix();
  const r = view.renderer; const scene = view.scene;
  const rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true });
  const hidden = []; for (const o of scene.children) if (o !== view.modelRoot && o.visible && !o.isLight) { hidden.push(o); o.visible = false; }
  const bg = scene.background; scene.background = null; const prevClear = r.getClearColor(new THREE.Color()); const prevAlpha = r.getClearAlpha();
  const planes = view.clipPlanes.slice(); view.clipPlanes.length = 0;
  depthMat.uniforms.uFar.value = far; scene.overrideMaterial = depthMat;
  r.setRenderTarget(rt); r.setClearColor(0xffffff, 0); r.clear(); r.render(scene, cam);
  const px = new Uint8Array(W * H * 4); r.readRenderTargetPixels(rt, 0, 0, W, H, px);
  r.setRenderTarget(null); scene.overrideMaterial = null; r.setClearColor(prevClear, prevAlpha); scene.background = bg;
  view.clipPlanes.push(...planes); for (const o of hidden) o.visible = true; rt.dispose();
  const depth = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) depth[i] = px[i * 4 + 3] < 128 ? Infinity : (px[i * 4] / 255 + px[i * 4 + 1] / 65025 + px[i * 4 + 2] / 16581375) * far;
  const dAt = (ix, iy) => { let m = Infinity; for (let y = Math.max(0, iy - 1); y <= Math.min(H - 1, iy + 1); y++) for (let x = Math.max(0, ix - 1); x <= Math.min(W - 1, ix + 1); x++) m = Math.min(m, depth[y * W + x]); return m; };
  const vd = g.n.clone().negate(); const out = [];
  const facing = (f) => -vd.dot(f.n) > 0;
  for (const e of view.worldEdges) {
    if (e.drawing || e.node.faded) continue;
    if (e.soft) { if (e.faces.length !== 2 || facing(e.faces[0]) === facing(e.faces[1])) continue; }
    let A = e.A, B = e.B; let da = g.d - g.n.dot(A) - off, db = g.d - g.n.dot(B) - off;
    const lim = 0.02; if (da < lim && db < lim) continue;
    if (da < lim) { A = A.clone().lerp(B, (lim - da) / (db - da)); da = lim; } else if (db < lim) { B = B.clone().lerp(A, (lim - db) / (da - db)); db = lim; }
    const a2 = to2(A, g), b2 = to2(B, g); const Lp = Math.hypot((b2.x - a2.x) / sx, (b2.y - a2.y) / sy);
    const n = Math.max(2, Math.min(800, Math.ceil(Lp))); let run = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n; const q = { x: a2.x + (b2.x - a2.x) * t, y: a2.y + (b2.y - a2.y) * t }; const dd = da + (db - da) * t + off;
      const ix = Math.floor((q.x - u0) / sx), iy = Math.floor((q.y - v0) / sy);
      const vis = ix >= 0 && iy >= 0 && ix < W && iy < H && dd <= dAt(ix, iy) + Math.max(0.6, pxs * 3 + dd * 0.004);
      if (vis) { if (!run) run = [q, q]; else run[1] = q; }
      else if (run) { if (Math.hypot(run[1].x - run[0].x, run[1].y - run[0].y) > pxs) out.push(run); run = null; }
    }
    if (run && Math.hypot(run[1].x - run[0].x, run[1].y - run[0].y) > pxs) out.push(run);
    // profile edges: outlines and silhouettes (one visible face, or faces turned opposite ways)
    if (out.length && out[out.length - 1].prof === undefined) { const prof = e.faces.length < 2 || facing(e.faces[0]) !== facing(e.faces[1]); for (let k = out.length - 1; k >= 0 && out[k].prof === undefined; k--) out[k].prof = prof; }
  }
  return out;
}

// hidden-line linework of the model seen along a direction (parallel projection), in that view's 2D frame
export function viewLinework(view, n, u, v) {
  let d = -Infinity; for (const x of view.worldVerts) if (!x.node.drawing) d = Math.max(d, n.dot(x.p));
  if (!isFinite(d)) return [];
  return beyondLines(view, { n, u, v, d: d + 12, p: n.clone().multiplyScalar(d + 12) });
}

// send the current model view to Drawings as a locked, refreshable sheet of linework
const VIEW_NAMES = { top: 'Plan', front: 'Front elevation', back: 'Back elevation', left: 'Left elevation', right: 'Right elevation', iso: 'Axonometric' };
export function viewFrame(cam) {
  cam.updateMatrixWorld(); const e = cam.matrixWorld.elements;
  const u = new THREE.Vector3(e[0], e[1], e[2]).normalize(), v = new THREE.Vector3(e[4], e[5], e[6]).normalize(), n = new THREE.Vector3(e[8], e[9], e[10]).normalize();
  return { n, u, v };
}
export function guessViewName(f) {
  const n = f.n; const ax = [['top', 0, 0, 1], ['front', 0, -1, 0], ['back', 0, 1, 0], ['left', -1, 0, 0], ['right', 1, 0, 0]];
  for (const [k, x, y, z] of ax) if (n.x * x + n.y * y + n.z * z > 0.999) return VIEW_NAMES[k];
  return VIEW_NAMES.iso;
}
export function fillViewSheet(app, dw, sheet) {
  const src = sheet.src; const V = (a) => new THREE.Vector3(...a);
  const lines = app.withModel(src.model, () => viewLinework(app.view, V(src.n), V(src.u), V(src.v)));
  dw.ents = dw.ents.filter((e) => e.sheet !== sheet.id);
  const ox = src.ox || 0, oy = src.oy || 0; const P = (q) => G.P(q.x + ox, q.y + oy);
  for (const L of lines) dw.ents.push({ id: G.eid(), t: 'line', a: P(L[0]), b: P(L[1]), sheet: sheet.id, pen: src.weights !== false && L.prof ? 'b' : null });
  return lines.length;
}
// a rendered screenshot of the current view, sized so parallel views land at true scale
export function viewImage(app, pose, look) {
  const v = app.view; const aspect = v.w / v.h; const W = Math.round(Math.min(2000, Math.max(800, v.w * 1.5))); const H = Math.round(W / aspect);
  const was = v.offscreen; if (!was) v.beginOffscreen();
  let c;
  try { c = v.renderOffscreen({ cam: pose, style: look.style, opts: { ...look.opts }, shadows: look.shadows, sunTime: look.sunTime, sunMonth: look.sunMonth, bg: null, W, H, px: W / v.w }); }
  finally { if (!was) v.endOffscreen(); }
  const q = new THREE.Quaternion().fromArray(pose.q); const u = new THREE.Vector3(1, 0, 0).applyQuaternion(q), vv = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  const pos = new THREE.Vector3().fromArray(pose.pos), tgt = new THREE.Vector3().fromArray(pose.target);
  const halfH = pose.ortho ? pose.half : pos.distanceTo(tgt) * Math.tan(THREE.MathUtils.degToRad(v.persp.fov / 2));
  const ctr = pose.ortho ? pos : tgt; const h = halfH * 2, w = h * aspect;
  return { src: c.toDataURL('image/jpeg', 0.84), p: G.P(ctr.dot(u) - w / 2, ctr.dot(vv) - h / 2), w, h };
}
export function fillImageSheet(app, dw, sheet) {
  const src = sheet.src; const r = app.withModel(src.model, () => viewImage(app, src.pose, src.look));
  dw.ents = dw.ents.filter((e) => e.sheet !== sheet.id);
  dw.ents.push({ id: G.eid(), t: 'image', p: G.P(r.p.x + (src.ox || 0), r.p.y + (src.oy || 0)), w: r.w, h: r.h, src: r.src, op: 1, sheet: sheet.id });
  return 1;
}
export function makeViewDrawing(app, o) {
  const model = app.model; const view = app.view; const f = viewFrame(view.camera); const name = o.name || guessViewName(f);
  let dw = o.drawingId ? model.drawings.find((d) => d.id === o.drawingId) : null; const fresh = !dw;
  if (fresh) { dw = G.newDrawing(o.drawingName || name); dw.sheets[0].name = 'Notes'; dw.sheets[0].tint = 'canary'; model.drawings.push(dw); }
  const image = o.mode === 'image';
  const sheet = { id: G.eid(), name: image ? name + ' (image)' : name, tint: 'white', pen: 'f', lt: 'solid', locked: true, gen: image ? 'image' : 'view',
    src: image ? { model: model.activeModel, pose: view.getPose(), look: { style: view.style, opts: { ...view.opts, axes: false }, shadows: view.shadows, sunTime: view.sunTime, sunMonth: view.sunMonth }, ox: 0, oy: 0 }
      : { model: model.activeModel, n: f.n.toArray(), u: f.u.toArray(), v: f.v.toArray(), weights: o.weights !== false, ox: 0, oy: 0 } };
  dw.sheets.splice(0, 0, sheet); // views sit at the bottom of the trace stack
  const count = image ? fillImageSheet(app, dw, sheet) : fillViewSheet(app, dw, sheet);
  // a plan keeps model coordinates so it lines up with the site; other views go beside what's already drawn
  const isPlan = f.n.z > 0.999;
  if (!isPlan && !fresh) {
    const mine = dw.ents.filter((e) => e.sheet === sheet.id); const others = dw.ents.filter((e) => e.sheet !== sheet.id);
    const box = (list) => G.bboxPts(list.flatMap((e) => { const b = G.entBox(e, model.symbols || {}, dw.scale || 48); return isFinite(b.x0) ? [G.P(b.x0, b.y0), G.P(b.x1, b.y1)] : []; }));
    if (others.length && mine.length) {
      const a = box(others), b = box(mine); const dx = a.x1 + 120 - b.x0, dy = a.y0 - b.y0; sheet.src.ox = dx; sheet.src.oy = dy;
      for (const e of mine) Object.assign(e, G.xform(e, G.mT(dx, dy)), { id: e.id, sheet: e.sheet });
    }
  }
  if (fresh) {
    const bb = G.drawingBox(dw, model.symbols || {}, 48); const ext = bb ? Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0) : 240;
    dw.scale = ext < 4 * 12 ? 4 : ext < 10 * 12 ? 12 : ext < 24 * 12 ? 24 : ext < 70 * 12 ? 48 : 96;
    if (bb) dw.ents.push({ id: G.eid(), t: 'text', p: G.P(bb.x0, bb.y0 - dw.scale * 0.45), text: name.toUpperCase(), size: 3 / 16, rot: 0, align: 'left', font: dw.font || 'sans', sheet: dw.sheets[dw.sheets.length - 1].id });
  }
  dw.active = dw.sheets[dw.sheets.length - 1].id;
  return { dw, fresh, count, name, image };
}

const HATCH_FOR = { pine: 'wood', oak: 'wood', walnut: 'wood', cedar: 'wood', redwood: 'wood', plywood: 'wood', decking: 'wood', siding: 'wood', concrete: 'concrete', stucco: 'concrete', brick: 'brick', grass: 'earth', soil: 'earth', mulch: 'earth', dg: 'earth', gravel: 'gravel', asphalt: 'gravel', flagstone: 'gravel', pavers: 'concrete', steel: 'solid', glass: 'solid', water: 'lines', shingles: 'lines', foliage: 'earth' };

// create or refresh the drawing linked to a section plane. Generated sheets are rebuilt; your own sheets are kept.
export function makeSectionDrawing(app, sec) {
  const view = app.view; const model = app.model; const g = secGeom(sec);
  const segs = cutSegments(view, g); const regions = cutRegions(segs); const beyond = beyondLines(view, g);
  let dw = model.drawings.find((d) => d.source && d.source.section === sec.id); const fresh = !dw;
  if (fresh) {
    dw = G.newDrawing(sec.name); dw.source = { section: sec.id };
    const base = dw.sheets[0]; base.name = 'Beyond'; base.pen = 'f'; base.locked = true; base.gen = 'beyond';
    const cut = { id: G.eid(), name: 'Cut', tint: 'white', pen: 'c', lt: 'solid', locked: true, gen: 'cut' };
    const notes = { id: G.eid(), name: 'Notes', tint: 'canary', pen: 'f', lt: 'solid' };
    dw.sheets.push(cut, notes); dw.active = notes.id;
    const all = [...segs.flatMap((s) => [s.a, s.b]), ...beyond.flat()];
    const bb = all.length ? G.bboxPts(all) : null; const ext = bb ? Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0) : 240;
    dw.scale = ext < 4 * 12 ? 4 : ext < 10 * 12 ? 12 : ext < 24 * 12 ? 24 : ext < 70 * 12 ? 48 : 96;
    if (bb) dw.ents.push({ id: G.eid(), t: 'text', p: G.P(bb.x0, bb.y0 - dw.scale * 0.6), text: sec.name.toUpperCase(), size: 3 / 16, rot: 0, align: 'left', font: 'sans', sheet: notes.id, pen: null });
    model.drawings.push(dw);
  }
  const gen = new Map(dw.sheets.filter((s) => s.gen).map((s) => [s.gen, s.id]));
  dw.ents = dw.ents.filter((e) => !dw.sheets.find((s) => s.id === e.sheet && (s.gen === 'beyond' || s.gen === 'cut')));
  for (const [a, b] of beyond) dw.ents.push({ id: G.eid(), t: 'line', a, b, sheet: gen.get('beyond'), pen: null });
  for (const r of regions) {
    if (Math.abs(r.area) < 0.05) continue;
    const bb = G.bboxPts(r.outer); const small = bb.x1 - bb.x0 < 16 && bb.y1 - bb.y0 < 16;
    let pat = HATCH_FOR[r.mat] || 'lines'; if (pat === 'wood' && small) pat = 'lumber';
    dw.ents.push({ id: G.eid(), t: 'hatch', loops: [r.outer, ...r.holes], pat, sc: 1, ang: 0, sheet: gen.get('cut'), pen: null });
    for (const l of [r.outer, ...r.holes]) dw.ents.push({ id: G.eid(), t: 'pline', pts: l.slice(), closed: true, sheet: gen.get('cut'), pen: null });
  }
  const def = [...model.defs.values()].find((d) => d.kind === 'drawing' && d.drawing === dw.id);
  if (def) model.touch(def);
  return { dw, fresh, counts: { regions: regions.length, beyond: beyond.length } };
}
