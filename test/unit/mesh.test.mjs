// Geometry core: faces from edges, splitting, erasing, push/pull (including push-through).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MeshData } from '../../src/mesh.js';
import { ekey } from '../../src/mesh.js';

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

// a closed, consistent mesh: every loop edge exists, no zero-area faces, no stray vertices
function checkMesh(m, { closed = false } = {}) {
  const used = new Set();
  for (const [fid, f] of m.f) {
    for (const L of m.loops(f)) {
      assert.ok(L.length >= 3, `face ${fid} has a loop with ${L.length} vertices`);
      for (let i = 0; i < L.length; i++) {
        assert.ok(m.v.has(L[i]), `face ${fid} uses missing vertex ${L[i]}`);
        assert.ok(m.e.has(ekey(L[i], L[(i + 1) % L.length])), `face ${fid} uses missing edge ${L[i]}-${L[(i + 1) % L.length]}`);
        used.add(L[i]);
      }
    }
    assert.ok(m.faceArea(f) > 1e-6, `face ${fid} has no area`);
  }
  for (const e of m.e.values()) { assert.ok(m.v.has(e.a) && m.v.has(e.b), 'edge with a missing vertex'); used.add(e.a); used.add(e.b); }
  for (const id of m.v.keys()) assert.ok(used.has(id), `stray vertex ${id}`);
  if (closed) {
    const ef = m.edgeFaces();
    for (const k of m.e.keys()) assert.equal((ef.get(k) || []).length, 2, `edge ${k} should bound exactly two faces on a closed solid`);
  }
}
const facesWith = (m, nz, pred = () => true) => [...m.f.entries()].filter(([, f]) => near(m.faceNormal(f).z, nz, 1e-6) && pred(f));
const area = (m, fid) => m.faceArea(m.f.get(fid));

// 20 × 10 × 10 box: bottom face pushed up
function box() {
  const m = new MeshData();
  const ids = [V(0, 0), V(20, 0), V(20, 10), V(0, 10)].map((p) => m.newVert(p));
  const f = m.addFace(ids, [], {}, V(0, 0, -1));
  m.pushPull(f, -10);
  return m;
}
const topOf = (m) => facesWith(m, 1, (f) => m.P(f.outer[0]).z > 9.9);
function drawLoopOnTop(m, pts) { const ids = pts.map(([x, y]) => m.addPoint(V(x, y, 10))); const ks = []; for (let i = 0; i < ids.length; i++) ks.push(...m.addEdge(ids[i], ids[(i + 1) % ids.length])); return m.heal(ks); }

test('a closed loop of edges makes a face', () => {
  const m = new MeshData();
  const ids = [V(0, 0), V(10, 0), V(10, 5), V(0, 5)].map((p) => m.addPoint(p));
  const ks = []; for (let i = 0; i < 4; i++) ks.push(...m.addEdge(ids[i], ids[(i + 1) % 4]));
  const made = m.heal(ks);
  assert.equal(made.length, 1); assert.equal(m.f.size, 1); assert.ok(near(area(m, made[0]), 50));
  checkMesh(m);
});

test('push/pull a rectangle into a box', () => {
  const m = box();
  assert.equal(m.f.size, 6); assert.equal(m.e.size, 12); assert.equal(m.v.size, 8);
  const b = m.bbox(); assert.deepEqual([b.max.x, b.max.y, b.max.z], [20, 10, 10]);
  checkMesh(m, { closed: true });
});

test('a line from edge to opposite edge splits the face in two', () => {
  const m = box();
  const a = m.addPoint(V(8, 0, 10)), b = m.addPoint(V(8, 10, 10));
  const made = m.heal(m.addEdge(a, b));
  assert.equal(made.length, 2); assert.equal(m.f.size, 7);
  const tops = topOf(m).map(([id]) => area(m, id)).sort((x, y) => x - y);
  assert.deepEqual(tops.map((x) => +x.toFixed(6)), [80, 120]);
  checkMesh(m, { closed: true });
});

test('a line that stops short of the far edge does not split the face', () => {
  const m = box();
  const a = m.addPoint(V(8, 0, 10)), b = m.addPoint(V(8, 6, 10));
  m.heal(m.addEdge(a, b));
  assert.equal(topOf(m).length, 1); assert.equal(m.f.size, 6);
});

test('a diagonal line across the face splits it', () => {
  const m = box();
  const made = m.heal(m.addEdge(m.addPoint(V(0, 0, 10)), m.addPoint(V(20, 10, 10))));
  assert.equal(made.length, 2); assert.equal(topOf(m).length, 2);
  checkMesh(m, { closed: true });
});

test('two crossing lines split each other and make four faces', () => {
  const m = box();
  m.heal(m.addEdge(m.addPoint(V(8, 0, 10)), m.addPoint(V(8, 10, 10))));
  m.heal(m.addEdge(m.addPoint(V(0, 4, 10)), m.addPoint(V(20, 4, 10))));
  const tops = topOf(m).map(([id]) => +area(m, id).toFixed(6)).sort((x, y) => x - y);
  assert.deepEqual(tops, [32, 48, 48, 72]);
  checkMesh(m, { closed: true });
});

test('erasing a line across a face merges the two halves back', () => {
  const m = box();
  const a = m.addPoint(V(8, 0, 10)), b = m.addPoint(V(8, 10, 10)); m.heal(m.addEdge(a, b));
  m.deleteEdge(ekey(a, b));
  assert.equal(m.f.size, 6); assert.equal(topOf(m).length, 1);
  assert.ok(near(area(m, topOf(m)[0][0]), 200));
  assert.equal(m.e.size, 12); assert.equal(m.v.size, 8);
  checkMesh(m, { closed: true });
});

test('erasing an edge on a corner of the box removes the faces it bounds', () => {
  const m = box();
  const k = [...m.e.keys()][0]; m.deleteEdge(k);
  assert.equal(m.f.size, 4);
});

test('pushing half the top down part way makes a step', () => {
  const m = box();
  m.heal(m.addEdge(m.addPoint(V(8, 0, 10)), m.addPoint(V(8, 10, 10))));
  const [left] = topOf(m).filter(([, f]) => m.faceCenter(f).x < 8);
  m.pushPull(left[0], -4);
  assert.equal(m.f.size, 8);
  assert.equal(m.bbox().max.z, 10);
  checkMesh(m, { closed: true });
});

test('pushing half the top all the way through leaves a clean shorter box', () => {
  const m = box();
  m.heal(m.addEdge(m.addPoint(V(8, 0, 10)), m.addPoint(V(8, 10, 10))));
  const [left] = topOf(m).filter(([, f]) => m.faceCenter(f).x < 8);
  m.pushPull(left[0], -10);
  assert.equal(m.f.size, 6); assert.equal(m.e.size, 12); assert.equal(m.v.size, 8);
  const b = m.bbox(); assert.deepEqual([b.min.x, b.max.x], [8, 20]);
  const [[bot]] = facesWith(m, -1); assert.ok(near(area(m, bot), 120));
  checkMesh(m, { closed: true });
});

test('pushing a corner rectangle through cuts an L-shaped notch', () => {
  const m = box();
  drawLoopOnTop(m, [[0, 0], [6, 0], [6, 4], [0, 4]]);
  const [corner] = topOf(m).filter(([id]) => near(area(m, id), 24));
  m.pushPull(corner[0], -10);
  assert.equal(m.f.size, 8); assert.equal(m.e.size, 18);
  assert.ok(near(area(m, topOf(m)[0][0]), 176));
  checkMesh(m, { closed: true });
});

test('pushing a rectangle in the middle through makes a hole', () => {
  const m = box();
  drawLoopOnTop(m, [[5, 3], [9, 3], [9, 7], [5, 7]]);
  const [mid] = topOf(m).filter(([id]) => near(area(m, id), 16));
  m.pushPull(mid[0], -10);
  assert.equal(m.f.size, 10);
  const holed = [...m.f.values()].filter((f) => f.holes.length === 1);
  assert.equal(holed.length, 2, 'top and bottom each get a hole');
  for (const f of holed) assert.ok(near(m.faceArea(f), 184));
  checkMesh(m, { closed: true });
});

test('pushing the whole top flat onto the bottom removes the box', () => {
  const m = box();
  const [[top]] = topOf(m);
  m.pushPull(top, -10);
  assert.equal(m.f.size, 0); assert.equal(m.e.size, 0); assert.equal(m.v.size, 0);
});

test('pulling a face out of a box grows it', () => {
  const m = box();
  const [[top]] = topOf(m);
  m.pushPull(top, 5);
  assert.equal(m.f.size, 6); assert.equal(m.bbox().max.z, 15);
  checkMesh(m, { closed: true });
});

test('a mesh survives a save and load', () => {
  const m = box(); m.heal(m.addEdge(m.addPoint(V(8, 0, 10)), m.addPoint(V(8, 10, 10))));
  const c = MeshData.fromJSON(JSON.parse(JSON.stringify(m.toJSON())));
  assert.equal(c.f.size, m.f.size); assert.equal(c.e.size, m.e.size); assert.equal(c.v.size, m.v.size);
  checkMesh(c, { closed: true });
});
