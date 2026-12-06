// Project file format: version stamping, upgrading older files, refusing newer ones.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORMAT, MIGRATIONS, upgradeProject, NewerFileError } from '../../src/fileformat.js';
import { Model } from '../../src/model.js';
import * as THREE from 'three';

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);

test('every format step has an upgrade', () => {
  for (let v = 1; v < FORMAT; v++) assert.equal(typeof MIGRATIONS[v], 'function', `missing upgrade from format ${v}`);
});

test('a new project saves with the current format number', () => {
  const m = new Model(); assert.equal(m.serialize().format, FORMAT);
});

test('a project survives save and load unchanged', () => {
  const m = new Model(); const mesh = m.root.mesh;
  const ids = [V(0, 0), V(10, 0), V(10, 5), V(0, 5)].map((p) => mesh.newVert(p)); mesh.pushPull(mesh.addFace(ids, [], {}, V(0, 0, -1)), -3);
  m.settings.name = 'Round trip'; m.drawings.push({ id: 'dw1', name: 'Plan', sheets: [{ id: 's1', name: 'Base' }], ents: [{ id: 'e1', t: 'line', a: { x: 0, y: 0 }, b: { x: 1, y: 1 }, sheet: 's1' }] });
  const text = JSON.stringify(m.serialize());
  const n = new Model(); n.load(JSON.parse(text));
  assert.equal(JSON.stringify(n.serialize()), text);
  assert.equal(n.loadedFrom, FORMAT);
});

// what a file saved before format numbers meant anything looked like: format 1, and sections
// added later (several models, drawings, sheets, symbols) simply missing
const oldFile = () => ({
  app: 'plumb', format: 1,
  defs: [{ id: 'root', kind: 'model', name: 'Model', mesh: { v: [[1, 0, 0, 0], [2, 10, 0, 0], [3, 10, 5, 0]], e: [[1, 2, 0, 0], [2, 3, 0, 0], [3, 1, 0, 0]], f: [] }, insts: [] }],
  materials: [], guides: [], dims: [], scenes: [], settings: { name: 'Old deck', units: 'arch', precision: 16 },
});

test('an old format-1 file upgrades and opens', () => {
  const { j, from } = upgradeProject(oldFile());
  assert.equal(from, 1); assert.equal(j.format, FORMAT);
  assert.deepEqual(j.drawings, []); assert.deepEqual(j.symbols, {}); assert.equal(j.doc, null);
  assert.equal(j.models.length, 1); assert.equal(j.activeModel, j.models[0].id);
  const m = new Model(); m.load(oldFile());
  assert.equal(m.loadedFrom, 1); assert.equal(m.settings.name, 'Old deck');
  assert.equal(m.root.mesh.e.size, 3);
  assert.equal(m.serialize().format, FORMAT, 'saving writes the new format');
});

test('a file with no format number is treated as format 1', () => {
  const f = oldFile(); delete f.format;
  assert.equal(upgradeProject(f).from, 1);
});

test('a file from a newer Plumb is refused rather than opened with data missing', () => {
  const f = { ...oldFile(), format: FORMAT + 1 };
  assert.throws(() => upgradeProject(f), NewerFileError);
  const m = new Model(); const before = JSON.stringify(m.serialize());
  assert.throws(() => m.load(f), NewerFileError);
  assert.equal(JSON.stringify(m.serialize()), before, 'the open project is untouched');
});

test('something that is not a Plumb file is refused', () => {
  assert.throws(() => upgradeProject({ hello: 1 }), /not a Plumb project/);
  assert.throws(() => upgradeProject(null), /not a Plumb project/);
});

test('a format-2 project upgrades with an empty task list', () => {
  const f2 = { ...oldFile(), format: 2, drawings: [], models: [{ id: 'm1', name: 'Deck', geo: null, thumb: null }], activeModel: 'm1' };
  const { j, from } = upgradeProject(structuredClone(f2));
  assert.equal(from, 2); assert.equal(j.format, FORMAT);
  assert.deepEqual(j.tasks, []); assert.deepEqual(j.invoices, []); assert.deepEqual(j.timesheet, []);
  const m = new Model(); m.load(structuredClone(f2));
  assert.deepEqual(m.tasks, []); assert.equal(m.settings.name, 'Old deck');
  const saved = m.serialize(); assert.equal(saved.format, FORMAT); assert.deepEqual(saved.tasks, []);
});

test('the 2 → 3 upgrade keeps tasks a file already has', () => {
  const t = { id: 't1', title: 'Base plan', room: 'survey', assignee: 'site-analyst', status: 'drafting', log: [], thread: [] };
  const { j } = upgradeProject({ ...oldFile(), format: 2, tasks: [t] });
  assert.deepEqual(j.tasks, [t]);
});

test('a format-3 project upgrades to 4 unchanged: groups, sent parts and drawing types are kept', () => {
  const f3 = { ...oldFile(), format: 3, tasks: [], invoices: [], timesheet: [], models: [{ id: 'm1', name: 'Deck', geo: null, thumb: null }], activeModel: 'm1',
    drawings: [{ id: 'd1', name: 'Plan', scale: 48, sheets: [{ id: 's1', name: 'Base' }], active: 's1', ents: [{ id: 'e1', t: 'line', a: { x: 0, y: 0 }, b: { x: 1, y: 0 }, sheet: 's1', grp: 'g1' }], groups: [{ id: 'g1', name: 'Part of Plan', parent: null }] }],
    doc: { pages: [{ id: 'p1', name: 'Sheet 1', number: 'A-101', items: [{ id: 'w1', type: 'drawing', drawingId: 'd1', dgroup: 'g1', vtype: 'detail', vnum: '3', x: 0, y: 0, w: 1, h: 1 }] }] } };
  const before = JSON.stringify({ d: f3.drawings, p: f3.doc });
  const { j, from } = upgradeProject(JSON.parse(JSON.stringify(f3)));
  assert.equal(from, 3); assert.equal(j.format, FORMAT); assert.equal(FORMAT, 4);
  assert.equal(JSON.stringify({ d: j.drawings, p: j.doc }), before);
});
