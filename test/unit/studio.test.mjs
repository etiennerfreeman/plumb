// The Studio's workflow: tasks, the approval gate, and the crew switch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createTask, moveTask, approve, revise, addNote, setGated, whyNot, isGated, waitingForEtienne,
  crewOn, setCrew, normalizeTasks, fromLine, STATUSES, CREW, ETIENNE, GATED_KINDS, TaskError,
} from '../../src/studio/tasks.js';
import { traceLine, invoiceTotal, sourcedHours } from '../../src/studio/invoices.js';
import { Model } from '../../src/model.js';
import { addSampleTasks } from '../../src/studio/sample.js';

const T0 = Date.parse('2026-11-19T21:40:00Z');
const concept = (o = {}) => createTask({ title: 'Oak St concept B', room: 'design', assignee: 'designer', kind: 'concept-send', link: { type: 'model', id: 'm1' }, now: T0, ...o });
const chore = (o = {}) => createTask({ title: 'Trace the base plan', room: 'survey', assignee: 'site-analyst', now: T0, ...o });
const ACTORS = [ETIENNE, ...Object.keys(CREW)];

test('a new task has everything the desk and the floor need', () => {
  const t = concept();
  for (const k of ['id', 'title', 'room', 'assignee', 'status', 'created', 'updated', 'link', 'log', 'gated']) assert.ok(k in t, k);
  assert.equal(t.status, 'drafting');
  assert.deepEqual(t.log[0], { at: new Date(T0).toISOString(), by: 'designer', action: 'created' });
});

test('bad tasks are refused', () => {
  assert.throws(() => createTask({ title: '', room: 'design' }), TaskError);
  assert.throws(() => createTask({ title: 'x', room: 'kitchen' }), TaskError);
  assert.throws(() => createTask({ title: 'x', room: 'design', assignee: 'intern' }), TaskError);
  assert.throws(() => createTask({ title: 'x', room: 'design', link: { type: 'email' } }), TaskError);
});

test('work that reaches a client or moves money is gated', () => {
  for (const kind of GATED_KINDS) assert.equal(createTask({ title: 'x', room: 'design', kind }).gated, true, kind);
  assert.equal(createTask({ title: 'x', room: 'books', link: { type: 'invoice', id: 'i1' } }).gated, true);
  assert.equal(chore().gated, false);
  assert.equal(chore({ gated: true }).gated, true);
});

test('the normal path: draft, wait, approve, done — every step logged', () => {
  const t = concept();
  moveTask(t, 'waiting-for-etienne', 'designer', { now: T0 + 1000 });
  approve(t, { now: T0 + 2000 });
  moveTask(t, 'done', 'designer', { now: T0 + 3000 });
  assert.equal(t.status, 'done');
  assert.deepEqual(t.log.filter((e) => e.action === 'status').map((e) => [e.by, e.from, e.to]), [
    ['designer', 'drafting', 'waiting-for-etienne'], [ETIENNE, 'waiting-for-etienne', 'approved'], ['designer', 'approved', 'done'],
  ]);
  assert.equal(t.updated, new Date(T0 + 3000).toISOString());
});

test('only Etienne can move a task out of waiting-for-etienne', () => {
  for (const by of Object.keys(CREW)) for (const to of STATUSES) {
    const t = concept(); moveTask(t, 'waiting-for-etienne', 'designer');
    assert.throws(() => moveTask(t, to, by), TaskError, `${by} → ${to}`);
    assert.equal(t.status, 'waiting-for-etienne');
  }
  const t = chore(); moveTask(t, 'waiting-for-etienne', 'site-analyst'); approve(t); assert.equal(t.status, 'approved');
});

test('revise needs a note and sends the work back to the crew', () => {
  const t = concept(); moveTask(t, 'waiting-for-etienne', 'designer');
  assert.throws(() => revise(t, '  '), TaskError);
  revise(t, 'Go warmer on the planting');
  assert.equal(t.status, 'revise'); assert.equal(t.log.at(-1).note, 'Go warmer on the planting');
  moveTask(t, 'drafting', 'designer'); moveTask(t, 'waiting-for-etienne', 'designer');
  assert.equal(t.status, 'waiting-for-etienne');
});

// The proof: walk every sequence of moves any actor is allowed to make (up to 7 steps) and check that
// a gated task never reaches approved or done without passing waiting-for-etienne and Etienne's approval.
test('a gated task can never skip waiting-for-etienne', () => {
  let paths = 0;
  const walk = (t, depth) => {
    if (t.status === 'approved' || t.status === 'done') {
      paths++;
      const moves = t.log.filter((e) => e.action === 'status');
      const ok = moves.some((e) => e.from === 'waiting-for-etienne' && e.to === 'approved' && e.by === ETIENNE);
      assert.ok(ok, `reached ${t.status} without Etienne's approval: ${moves.map((e) => `${e.by}:${e.to}`).join(' ')}`);
      const iWait = moves.findIndex((e) => e.to === 'waiting-for-etienne');
      const iApp = moves.findIndex((e) => e.to === 'approved');
      assert.ok(iWait >= 0 && iWait < iApp, 'approval came from waiting-for-etienne');
    }
    if (!depth) return;
    for (const to of STATUSES) for (const by of ACTORS) {
      if (whyNot(t, to, by)) { assert.throws(() => moveTask(structuredClone(t), to, by), TaskError); continue; }
      walk(moveTask(structuredClone(t), to, by), depth - 1);
    }
  };
  for (const kind of GATED_KINDS) walk(createTask({ title: kind, room: 'books', assignee: 'bookkeeper', kind }), 7);
  walk(createTask({ title: 'invoice', room: 'books', link: { type: 'invoice', id: 'i1' } }), 7);
  assert.ok(paths > 50, `explored ${paths} finishing paths`);
  // and the direct shortcuts fail with a reason
  const t = concept();
  assert.match(whyNot(t, 'done', 'designer'), /wait for Etienne/);
  assert.match(whyNot(t, 'done', ETIENNE), /wait for Etienne/);
  assert.match(whyNot(t, 'approved', ETIENNE), /can’t go from drafting/);
});

test('a gated task edited outside Plumb into "approved" still cannot be finished', () => {
  const t = concept(); t.status = 'approved';
  assert.throws(() => moveTask(t, 'done', 'designer'), /no approval from Etienne/);
  const u = concept(); moveTask(u, 'waiting-for-etienne', 'designer'); revise(u, 'again'); u.status = 'approved';
  assert.throws(() => moveTask(u, 'done', 'designer'), TaskError);
});

test('an ungated task may finish without approval', () => {
  const t = chore(); moveTask(t, 'done', 'site-analyst'); assert.equal(t.status, 'done');
});

test('the gate can be added but never removed from client or money work', () => {
  const t = chore(); setGated(t, true, 'site-analyst'); assert.equal(isGated(t), true);
  assert.throws(() => setGated(t, false, 'site-analyst'), TaskError);
  setGated(t, false, ETIENNE); assert.equal(t.gated, false);
  assert.throws(() => setGated(concept(), false, ETIENNE), TaskError);
  const inv = createTask({ title: 'Invoice', room: 'books', link: { type: 'invoice', id: 'i' } });
  assert.throws(() => setGated(inv, false, ETIENNE), TaskError);
});

test('talk it through adds to the task thread and the log', () => {
  const t = concept(); addNote(t, ETIENNE, 'Can the terrace move east?', { now: T0 + 5 });
  assert.deepEqual(t.thread, [{ at: new Date(T0 + 5).toISOString(), by: ETIENNE, text: 'Can the terrace move east?' }]);
  assert.equal(t.log.at(-1).action, 'note');
  assert.throws(() => addNote(t, ETIENNE, ''), TaskError);
});

test('the desk shows only waiting tasks, newest first', () => {
  const a = concept({ title: 'A' }); moveTask(a, 'waiting-for-etienne', 'designer', { now: T0 + 1000 });
  const b = concept({ title: 'B' }); moveTask(b, 'waiting-for-etienne', 'designer', { now: T0 + 9000 });
  const c = chore({ title: 'C' });
  const d = concept({ title: 'D' }); moveTask(d, 'waiting-for-etienne', 'designer', { now: T0 + 5000 }); approve(d);
  assert.deepEqual(waitingForEtienne([a, b, c, d]).map((t) => t.title), ['B', 'A']);
  assert.match(fromLine(b, 'en-US'), /^From the Design Studio · ready /);
});

test('tasks are saved on the project and survive save and load', () => {
  const m = new Model(); const t = concept(); moveTask(t, 'waiting-for-etienne', 'designer'); m.tasks.push(t);
  const n = new Model(); n.load(JSON.parse(JSON.stringify(m.serialize())));
  assert.deepEqual(n.tasks, m.tasks);
});

test('turning the crew off keeps every task, and they stay on the desk', () => {
  const m = new Model(); addSampleTasks(m, { now: T0 });
  const before = JSON.stringify(m.tasks); const waiting = waitingForEtienne(m.tasks).length;
  assert.equal(crewOn(m.settings), true);
  setCrew(m.settings, false); assert.equal(crewOn(m.settings), false);
  const n = new Model(); n.load(JSON.parse(JSON.stringify(m.serialize())));
  assert.equal(crewOn(n.settings), false);
  assert.equal(JSON.stringify(n.tasks), before);
  assert.equal(waitingForEtienne(n.tasks).length, waiting);
});

test('undoing a model edit does not undo a decision on the desk', () => {
  const m = new Model(); const t = concept(); moveTask(t, 'waiting-for-etienne', 'designer'); m.tasks.push(t);
  m.checkpoint('Draw'); m.settings.name = 'changed';
  approve(m.tasks[0]);
  m.undo();
  assert.equal(m.tasks[0].status, 'approved');
  m.redo(); assert.equal(m.tasks[0].status, 'approved');
});

test('normalizeTasks repairs missing lists and re-derives gating', () => {
  const [t] = normalizeTasks([{ id: 'x', title: 'Inv', room: 'books', status: 'drafting', link: { type: 'invoice', id: 'i' } }, null, { title: 'no id' }]);
  assert.deepEqual(t.log, []); assert.deepEqual(t.thread, []); assert.equal(t.gated, true);
});

test('sample tasks: one concept approval and one hourly invoice, both waiting and traceable', () => {
  const m = new Model(); addSampleTasks(m, { now: T0 });
  const w = waitingForEtienne(m.tasks);
  assert.equal(w.length, 2);
  assert.ok(w.every((t) => t.gated));
  const invTask = w.find((t) => t.link.type === 'invoice'); const conceptTask = w.find((t) => t.kind === 'concept-send');
  assert.ok(invTask && conceptTask);
  assert.equal(conceptTask.link.type, 'model'); assert.equal(conceptTask.link.id, m.activeModel);
  const inv = m.invoices.find((i) => i.id === invTask.link.id);
  assert.ok(inv.lines.length >= 2);
  assert.ok(inv.lines.every((l) => l.source && l.source.type), 'every line has a source');
  assert.ok(!inv.lines.some((l) => /deposit|retainer|progress/i.test(l.label)), 'hourly, no deposits');
  assert.ok(inv.lines.map(traceLine).includes('Design time, 6.5 h → timesheet'));
  assert.ok(inv.lines.map(traceLine).includes('Flagstone patio, 400 sq ft → Models'));
  const design = inv.lines.find((l) => l.label === 'Design time');
  assert.equal(sourcedHours(design, m.timesheet), design.qty, 'the line matches the timesheet');
  assert.ok(invoiceTotal(inv) > 0);
  addSampleTasks(m, { now: T0 }); assert.equal(m.tasks.length, 4, 'adding again adds a fresh pair');
});
