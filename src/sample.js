// A small starter scene: backyard with a deck, pergola posts (a component), a planter and a paver path.
import * as THREE from 'three';
import { MeshData } from './mesh.js';
import * as G from './drawings/geom.js';

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const FT = 12;

function box(mesh, x, y, z, w, d, h, mat) {
  const { keys } = mesh.addPolyline([V(x, y, z), V(x + w, y, z), V(x + w, y + d, z), V(x, y + d, z)], true);
  const f = mesh.heal(keys, V(0, 0, 1e4));
  const fid = f[f.length - 1];
  if (mat) for (const id of f) mesh.f.get(id).mat = mat;
  mesh.pushPull(fid, h);
  if (mat) for (const face of mesh.f.values()) if (face.mat == null) face.mat = mat;
  return mesh;
}

export function buildSample(app) {
  const m = app.model;
  const root = m.root.mesh;
  // lawn
  const lawn = root.addPolyline([V(-6 * FT, -10 * FT), V(34 * FT, -10 * FT), V(34 * FT, 22 * FT), V(-6 * FT, 22 * FT)], true);
  for (const id of root.heal(lawn.keys)) root.f.get(id).mat = 'grass';
  // paver path on the lawn
  const path = root.addPolyline([V(13 * FT, -10 * FT), V(17 * FT, -10 * FT), V(17 * FT, 2 * FT), V(13 * FT, 2 * FT)], true);
  root.heal(path.keys);
  for (const f of root.f.values()) if (f.outer.every((v) => root.P(v).y <= 2 * FT + 0.01 && root.P(v).x >= 13 * FT - 0.01 && root.P(v).x <= 17 * FT + 0.01)) f.mat = 'flagstone';

  // deck (group)
  const deck = m.newDef('group', 'Deck');
  box(deck.mesh, 0, 0, 0, 28 * FT, 14 * FT, 18, 'decking');
  for (const f of deck.mesh.f.values()) { const n = deck.mesh.faceNormal(f); if (Math.abs(n.z) < 0.5) f.mat = 'cedar'; }
  m.root.insts.push(m.newInst(deck.id, new THREE.Matrix4().makeTranslation(0, 2 * FT, 0)));

  // 6x6 post component, four instances
  const post = m.newDef('component', '6×6 post');
  box(post.mesh, 0, 0, 0, 5.5, 5.5, 8 * FT, 'cedar');
  for (const [x, y] of [[1, 1], [11, 1], [1, 12.5], [11, 12.5]]) m.root.insts.push(m.newInst(post.id, new THREE.Matrix4().makeTranslation(x * FT, (y + 2) * FT, 18)));
  // beams across the posts
  const beam = m.newDef('component', '2×8 beam');
  box(beam.mesh, 0, 0, 0, 12 * FT + 5.5 + 24, 1.5, 7.25, 'cedar');
  for (const y of [1, 12.5]) for (const dy of [-1.5, 5.5]) m.root.insts.push(m.newInst(beam.id, new THREE.Matrix4().makeTranslation(-1, (y + 2) * FT + dy, 18 + 8 * FT - 7.25)));
  // rafters
  const raft = m.newDef('component', '2×6 rafter');
  box(raft.mesh, 0, 0, 0, 1.5, 13 * FT, 5.5, 'cedar');
  for (let i = 0; i < 8; i++) m.root.insts.push(m.newInst(raft.id, new THREE.Matrix4().makeTranslation(FT + i * 20, 2 * FT + 2, 18 + 8 * FT)));

  // planter (group): box with an inset soil face
  const pl = m.newDef('group', 'Planter');
  const pm = pl.mesh; box(pm, 0, 0, 0, 8 * FT, 2 * FT, 22, 'redwood');
  const top = [...pm.f].find(([, f]) => pm.faceNormal(f).z > 0.9)[0];
  const pts = pm.offsetLoopPts(top, 1.5); const r = pm.addPolyline(pts, true); const made = pm.heal(r.keys);
  const inner = made.find((id) => pm.f.get(id).holes.length === 0);
  if (inner) { pm.pushPull(inner, -3); for (const [id, f] of pm.f) if (pm.faceNormal(f).z > 0.9 && pm.faceArea(f) > 1000) f.mat = 'mulch'; }
  m.root.insts.push(m.newInst(pl.id, new THREE.Matrix4().makeTranslation(18 * FT, 17 * FT, 0)));

  for (const d of m.defs.values()) d.version++;
  m.settings.name = 'Backyard deck'; m.models[0].name = 'Proposed design';
  // saved scenes, handy for sheets
  const pose = (pos, target, ortho = false, half = 300) => {
    const c = new THREE.PerspectiveCamera(35, 1.6, 1, 1e5); c.up.set(0, 0, 1); c.position.set(...pos); c.lookAt(new THREE.Vector3(...target));
    if (Math.abs(pos[0] - target[0]) < 1e-6 && Math.abs(pos[1] - target[1]) < 1e-6) { c.up.set(0, 1, 0); c.lookAt(new THREE.Vector3(...target)); }
    return { pos, q: c.quaternion.toArray(), target, ortho, half };
  };
  const sid = () => 's' + Math.random().toString(36).slice(2, 9);
  m.scenes.push({ id: sid(), name: 'Deck perspective', cam: pose([-190, -520, 330], [160, 120, 40]), style: 'shaded', shadows: true, sunTime: 15, sunMonth: 6 });
  m.scenes.push({ id: sid(), name: 'Sketch view', cam: pose([480, -360, 210], [150, 130, 40]), style: 'sketch', shadows: false, sunTime: 14, sunMonth: 6 });
  m.scenes.push({ id: sid(), name: 'Site plan', cam: pose([168, 72, 2000], [168, 72, 0], true, 230), style: 'shaded', shadows: false, sunTime: 14, sunMonth: 6 });
  m.drawings = [sampleSitePlan(m)];
  // the site plan is placed on the ground, so its plant symbols grow into 3D plants
  const sdef = m.drawingDef(m.drawings[0].id); const sinst = m.newInst(sdef.id, new THREE.Matrix4().makeTranslation(0, 0, 0.05));
  sinst.fade = 0.55; sinst.dsheets = [m.drawings[0].sheets[0].id]; m.root.insts.push(sinst);
  // a section plane through the deck and pergola (turn it on in the Sections panel)
  m.sections = [{ id: 'sec-a', name: 'Section A', p0: [0, 24, 0], n: [0, -1, 0], depth: 6 * FT + 6 }];
  m.activeSection = null;
}

// a site plan drawing that matches the sample yard, on two sheets of trace
function sampleSitePlan(m) {
  const P = G.P; const dw = G.newDrawing('Site plan'); dw.scale = 96; dw.font = 'hand'; dw.textSize = 1 / 8;
  const survey = dw.sheets[0]; survey.name = 'Survey'; survey.tint = 'white';
  const concept = { id: G.eid(), name: 'Concept', tint: 'canary', pen: 'm', lt: 'solid' }; dw.sheets.push(concept); dw.active = concept.id;
  const add = (e, sheet = concept.id) => { e.id = G.eid(); e.sheet = sheet; if (e.pen === undefined) e.pen = null; dw.ents.push(e); return e; };
  const rect = (x0, y0, x1, y1) => ({ t: 'pline', pts: [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], closed: true });
  // survey
  add({ ...rect(-144, -180, 480, 336), lt: 'phantom', pen: 'h' }, survey.id);
  add({ ...rect(-84, -120, 420, 276), lt: 'dashed', pen: 'f' }, survey.id);
  add({ t: 'text', p: P(-130, 345), text: 'PROPERTY LINE', size: 3 / 32, rot: 0, align: 'left', font: 'sans' }, survey.id);
  add({ t: 'text', p: P(-74, 260), text: "5' SETBACK", size: 3 / 32, rot: 0, align: 'left', font: 'sans' }, survey.id);
  add({ t: 'dim', a: P(-144, -180), b: P(480, -180), p: P(0, -228), kind: 'h', size: 3 / 32 }, survey.id);
  add({ t: 'dim', a: P(480, -180), b: P(480, 336), p: P(528, 0), kind: 'v', size: 3 / 32 }, survey.id);
  // concept: lawn everywhere inside the setback except the deck, path, planter and beds
  const beds = [rect(124, -116, 152, 20), rect(208, -116, 236, 20)];
  add({ t: 'hatch', loops: [rect(-84, -120, 420, 276).pts, rect(0, 24, 336, 192).pts, rect(156, -120, 204, 24).pts, rect(216, 204, 312, 228).pts, ...beds.map((b) => b.pts)], pat: 'lawn', sc: 1, ang: 0 });
  for (const b of beds) { add({ ...b, pen: 'f' }); add({ t: 'hatch', loops: [b.pts], pat: 'mulch', sc: 1, ang: 0 }); }
  add({ ...rect(0, 24, 336, 192), pen: 'h' });
  add({ t: 'hatch', loops: [rect(0, 24, 336, 192).pts], pat: 'lines', sc: 2, ang: -45 });
  add({ ...rect(156, -120, 204, 24), pen: 'b' });
  add({ t: 'hatch', loops: [rect(156, -120, 204, 24).pts], pat: 'gravel', sc: 1, ang: 0 });
  add({ ...rect(216, 204, 312, 228), pen: 'b' });
  for (const [x, y] of [[12, 36], [144, 36], [12, 174], [144, 174]]) add({ ...rect(x, y, x + 5.5, y + 5.5), pen: 'c' });
  // smart plants: young trees at reduced canopy, shrubs and grasses at mature size
  const plant = (id, x, y, d = null) => add({ t: 'plant', plant: id, p: P(x, y), rot: (x * 7 + y * 3) % 6.28, d });
  plant('acer-palmatum-bloodgood', -24, 228, 144); plant('olea-europaea-arbequina', 372, 228, 168); plant('lagerstroemia-natchez', 372, -60, 144);
  for (let y = -102; y <= 6; y += 36) { plant('lavandula-angustifolia-hidcote', 138, y); plant('lavandula-angustifolia-hidcote', 222, y); }
  for (const x of [234, 264, 294]) plant('rosmarinus-officinalis-arp-hill-hardy', x, 216, 24);
  for (const [x, y] of [[-20, 10], [-28, 40], [356, 12], [350, 44], [360, 150]]) plant('deschampsia-cespitosa', x, y);
  add({ t: 'dim', a: P(0, 192), b: P(336, 192), p: P(0, 228), kind: 'h', size: 3 / 32 });
  add({ t: 'dim', a: P(0, 24), b: P(0, 192), p: P(-36, 0), kind: 'v', size: 3 / 32 });
  add({ t: 'leader', pts: [P(250, 90), P(290, 110), P(330, 110)], text: 'Cedar deck\nw/ pergola above', size: 1 / 8, font: 'hand' });
  add({ t: 'leader', pts: [P(172, -70), P(110, -40), P(80, -40)], text: 'Flagstone path', size: 1 / 8, font: 'hand' });
  add({ t: 'leader', pts: [P(236, 222), P(196, 262), P(160, 262)], text: 'Redwood planter', size: 1 / 8, font: 'hand' });
  add({ t: 'text', p: P(-130, -300), text: 'SITE PLAN — CONCEPT A', size: 1 / 4, rot: 0, align: 'left', font: 'hand' });
  return dw;
}
