// Crew jobs: the runner, API cost per job, the spending cap, and the Site Analyst's site brief.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Model } from '../../src/model.js';
import { runJob } from '../../src/studio/crew.js';
import { costOf } from '../../src/studio/pricing.js';
import { createTask, moveTask, revise, approve, addNote, writeDraft, taskCost, crewCost, whyNot, ETIENNE, STATUSES, TaskError } from '../../src/studio/tasks.js';
import { siteContext, newSiteBriefTask, runSiteBrief, briefPrompt, ROLE } from '../../src/studio/siteAnalyst.js';
import { newDrawing } from '../../src/drawings/geom.js';

const T0 = Date.parse('2026-11-23T17:00:00Z');
const prefs = { model: 'claude-sonnet-5-5', cap: 2 };
// a fake Claude: answers with the given turns in order and records what it was sent
function fakeClaude(turns) {
  const sent = [];
  const transport = async (body) => { sent.push(structuredClone(body)); const t = turns[Math.min(sent.length - 1, turns.length - 1)]; return typeof t === 'function' ? t(body) : t; };
  return { transport, sent };
}
const reply = (content, usage = { input_tokens: 3000, output_tokens: 800 }) => ({ ok: true, status: 200, body: { content, usage, stop_reason: content.some((c) => c.type === 'tool_use') ? 'tool_use' : 'end_turn' } });
const submit = (input, id = 'tu1') => reply([{ type: 'text', text: 'Here it is.' }, { type: 'tool_use', id, name: 'submit_site_brief', input }]);

function project() {
  const m = new Model(); m.settings.name = 'Oak St';
  m.settings.site = { name: 'Salem', lat: 44.9429, lon: -123.0351, zone: '8b', tz: -8, dst: true, north: 12 };
  const d = newDrawing('Site plan'); const base = d.sheets[0].id; d.sheets.push({ id: 'trees', name: 'Existing trees' });
  d.ents.push({ id: 'a', t: 'line', a: { x: 0, y: 0 }, b: { x: 1200, y: 0 }, sheet: base });
  d.ents.push({ id: 'b', t: 'line', a: { x: 1200, y: 0 }, b: { x: 1200, y: 600 }, sheet: base });
  d.ents.push({ id: 'c', t: 'text', p: { x: 10, y: 10 }, text: 'Existing oak, 30" DBH', sheet: 'trees' });
  d.ents.push({ id: 'i', t: 'image', p: { x: 0, y: 0 }, w: 1200, h: 600, src: 'data:image/png;base64,AAAA', sheet: base });
  d.ents.push({ id: 'p', t: 'plant', plant: 'quercus', p: { x: 600, y: 300 }, sheet: 'trees' });
  m.drawings.push(d);
  return m;
}

test('cost of a call at each model’s rate', () => {
  assert.equal(costOf('claude-sonnet-5-5', { input_tokens: 1e6, output_tokens: 1e6 }).usd, 12);
  assert.equal(costOf('claude-opus-5-5', { input_tokens: 1e6, output_tokens: 1e6 }).usd, 24);
  assert.equal(costOf('claude-haiku-5-5', { input_tokens: 50000, output_tokens: 1e6 }).usd, 0.505);
  assert.equal(costOf('claude-haiku-5-5', { input_tokens: 200000, output_tokens: 0 }).usd, 0.1, 'long-prompt rate above 100K');
  assert.equal(costOf('mystery', {}), null);
});

test('site context: location, sun, drawings by layer, notes, plants, images — and no image data', () => {
  const c = siteContext(project(), { plantName: (id) => (id === 'quercus' ? 'Oregon white oak' : id) });
  assert.equal(c.site.place, 'Salem'); assert.equal(c.site.hardinessZone, '8b'); assert.equal(c.site.trueNorthDegrees, 12);
  assert.ok(c.sun.juneSolsticeNoon.elevation > c.sun.decemberSolsticeNoon.elevation);
  const d = c.drawings[0];
  assert.deepEqual(d.layers, { Base: 3, 'Existing trees': 2 });
  assert.deepEqual(d.extentFt, { width: 100, height: 50 });
  assert.deepEqual(d.notes, ['Existing oak, 30" DBH']);
  assert.deepEqual(d.plants, [{ name: 'Oregon white oak', count: 1 }]);
  assert.deepEqual(d.images, [{ layer: 'Base', widthFt: 100, heightFt: 50 }]);
  assert.ok(!JSON.stringify(c).includes('base64'));
  assert.equal(siteContext(new Model()).site, null);
});

test('the Site Analyst writes a brief and puts it on the desk, recording what it cost', async () => {
  const m = project(); const t = newSiteBriefTask(m, { now: T0 }); m.tasks.push(t);
  assert.equal(t.gated, false); assert.equal(t.room, 'survey'); assert.equal(t.assignee, ROLE); assert.equal(t.link.type, 'drawing');
  const { transport, sent } = fakeClaude([submit({ brief: '## Location\nSalem, zone 8b.', gaps: ['No property survey'], questions: ['Is the oak staying?'] })]);
  const r = await runSiteBrief(m, t, { transport, prefs, now: T0 });
  assert.equal(r.outcome, 'finished');
  assert.equal(t.status, 'waiting-for-etienne');
  assert.deepEqual([t.draft.type, t.draft.text, t.draft.gaps, t.draft.questions], ['site-brief', '## Location\nSalem, zone 8b.', ['No property survey'], ['Is the oak staying?']]);
  assert.equal(sent.length, 1); assert.equal(sent[0].model, 'claude-sonnet-5-5');
  assert.match(sent[0].messages[0].content, /"place": "Salem"/);
  assert.equal(taskCost(t), 0.014); assert.equal(crewCost(m.tasks), 0.014);
  assert.equal(t.cost[0].input, 3000); assert.equal(t.log.at(-1).action, 'run'); assert.equal(t.log.at(-1).usd, 0.014);
});

test('crew tools can’t approve, and a refused tool call goes back to Claude as an error', async () => {
  const m = project(); const t = newSiteBriefTask(m); m.tasks.push(t);
  const { transport, sent } = fakeClaude([
    reply([{ type: 'tool_use', id: 'x1', name: 'approve_task', input: {} }]),
    submit({ brief: '', gaps: [] }, 'x2'),
    submit({ brief: 'Real brief', gaps: [] }, 'x3'),
  ]);
  const r = await runSiteBrief(m, t, { transport, prefs });
  assert.equal(r.outcome, 'finished'); assert.equal(sent.length, 3);
  const results = sent.slice(1).map((b) => b.messages.at(-1).content[0]);
  assert.deepEqual(results.map((x) => [x.is_error, /no tool called approve_task|empty/.test(x.content)]), [[true, true], [true, true]]);
  assert.equal(t.status, 'waiting-for-etienne');
  // and the rules still hold underneath: the crew can't move it on from here
  for (const to of STATUSES) assert.ok(whyNot(t, to, ROLE));
});

test('a job pauses at the spending cap and says so on the task', async () => {
  const m = project(); const t = newSiteBriefTask(m); m.tasks.push(t);
  const big = { input_tokens: 400000, output_tokens: 40000 }; // $1.20 a call on Sonnet
  const { transport, sent } = fakeClaude([reply([{ type: 'tool_use', id: 'a', name: 'nope', input: {} }], big)]);
  const r = await runSiteBrief(m, t, { transport, prefs });
  assert.equal(r.outcome, 'paused'); assert.equal(sent.length, 2);
  assert.ok(r.usd >= 2 && r.usd < 2.5);
  assert.equal(t.status, 'drafting');
  assert.match(t.thread.at(-1).text, /\$2\.00 spending cap/);
  assert.equal(t.log.at(-1).outcome, 'paused');
});

test('an API failure is noted on the task; nothing is handed in', async () => {
  const m = project(); const t = newSiteBriefTask(m); m.tasks.push(t);
  const r = await runSiteBrief(m, t, { transport: async () => ({ ok: false, status: 401, error: 'invalid x-api-key' }), prefs });
  assert.equal(r.outcome, 'failed'); assert.equal(t.status, 'drafting'); assert.equal(t.draft, undefined);
  assert.match(t.thread.at(-1).text, /invalid x-api-key/); assert.equal(taskCost(t), 0);
});

test('a plain answer without the tool is not taken as a brief', async () => {
  const m = project(); const t = newSiteBriefTask(m); m.tasks.push(t);
  const r = await runSiteBrief(m, t, { transport: fakeClaude([reply([{ type: 'text', text: 'Here is a brief…' }])]).transport, prefs });
  assert.equal(r.outcome, 'stopped'); assert.equal(t.status, 'drafting');
});

test('Revise sends it back; the re-run sees the last brief and what Etienne asked for', async () => {
  const m = project(); const t = newSiteBriefTask(m); m.tasks.push(t);
  await runSiteBrief(m, t, { transport: fakeClaude([submit({ brief: 'First brief', gaps: [] })]).transport, prefs });
  addNote(t, ETIENNE, 'The client mentioned a septic field out back.');
  revise(t, 'Say more about the afternoon sun on the back yard');
  assert.match(briefPrompt(m, t), /Your previous brief:\nFirst brief[\s\S]*afternoon sun[\s\S]*septic field/);
  const { transport, sent } = fakeClaude([submit({ brief: 'Second brief', gaps: [] })]);
  await runSiteBrief(m, t, { transport, prefs });
  assert.match(sent[0].messages[0].content, /afternoon sun/);
  assert.equal(t.draft.text, 'Second brief'); assert.equal(t.status, 'waiting-for-etienne');
  approve(t); assert.equal(t.status, 'approved');
  await assert.rejects(runSiteBrief(m, t, { transport, prefs }), TaskError, 'no more crew work once decided');
});

test('drafts are frozen once on the desk, and only the assignee writes them', () => {
  const t = createTask({ title: 'x', room: 'survey', assignee: ROLE });
  assert.throws(() => writeDraft(t, 'designer', { text: 'a' }), TaskError);
  writeDraft(t, ROLE, { text: 'a' }); moveTask(t, 'waiting-for-etienne', ROLE);
  assert.throws(() => writeDraft(t, ROLE, { text: 'b' }), /only change while the task is with the crew/);
  assert.equal(t.draft.text, 'a');
});

test('runJob needs a way to reach Claude', async () => {
  const t = createTask({ title: 'x', room: 'survey', assignee: ROLE });
  await assert.rejects(runJob({ task: t, role: ROLE, transport: null, content: 'hi' }), /Mac app/);
});
