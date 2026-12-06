// Sending part of a drawing: select lines, then Send to (top button or right-click) Models or Sheets. Only that part
// shows there, and it stays linked (it becomes a group; edits inside it follow).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './harness.mjs';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.stop(); });
const shot = async (page, name) => { if (process.env.PLUMB_SHOTS) await page.screenshot({ path: `${process.env.PLUMB_SHOTS}/${name}.png` }); };

// a drawing with three lines; the first two selected
async function setup(t) {
  const { page } = t;
  await page.evaluate(() => plumb.ui.setMode('drawings')); await page.waitForTimeout(600);
  await page.evaluate(() => {
    const ed = plumb.drawings; ed.sel.clear(); ed.dw.ents = []; ed.dw.groups = []; ed.gctx = null;
    ed.commit('t', () => { ed.add({ t: 'line', a: { x: 0, y: 0 }, b: { x: 100, y: 0 } }); ed.add({ t: 'line', a: { x: 0, y: 40 }, b: { x: 100, y: 40 } }); ed.add({ t: 'line', a: { x: 300, y: 0 }, b: { x: 400, y: 0 } }); });
    ed.v.cx = 200; ed.v.cy = 20; ed.v.z = 2; ed.sel = new Set(ed.dw.ents.slice(0, 2).map((e) => e.id)); ed.draw();
  });
  await page.waitForTimeout(200);
}
const menuItems = (page) => page.evaluate(() => [...document.querySelectorAll('.menu button, .menu [role=menuitem]')].map((b) => ({ t: b.textContent.trim(), off: b.disabled || b.getAttribute('aria-disabled') === 'true' })));

test('Send to (top button) → Model: only the selected lines are placed, and they stay linked', async () => {
  const t = await app.open(); const { page, errors } = t; await setup(t);
  await page.click('[data-cmd="send-to"]'); await page.waitForTimeout(200);
  const items = await menuItems(page);
  assert.ok(items.some((i) => /Model: place the 2 selected objects in 3D/.test(i.t)), items.map((i) => i.t).join('|'));
  assert.ok(items.some((i) => /whole drawing/.test(i.t)));
  await page.click('.menu >> text=Model: place the 2 selected objects in 3D'); await page.waitForTimeout(600);
  // the selection became a group; placing has begun
  const g = await page.evaluate(() => { const d = plumb.model.drawings[0]; return { groups: d.groups.map((x) => x.name), grouped: d.ents.filter((e) => e.grp).length, mode: plumb.mode, tool: plumb.toolName }; });
  assert.deepEqual(g.groups, [`Part of ${await page.evaluate(() => plumb.model.drawings[0].name)}`]); assert.equal(g.grouped, 2); assert.equal(g.mode, 'model'); assert.equal(g.tool, 'placedrawing');
  await page.evaluate(() => { const v = plumb.view; const r = v.renderer.domElement.getBoundingClientRect(); plumb.tool.move({ x: r.width / 2, y: r.height / 2 }); plumb.tool.click({ x: r.width / 2, y: r.height / 2 }); });
  await page.waitForTimeout(500);
  const inst = await page.evaluate(() => { const i = plumb.ctxDef().insts.at(-1); const d = plumb.model.def(i.def); return { dgroup: i.dgroup, n: plumb.model.drawingOf(d, i).ents.length, edges: plumb.view.worldEdges.filter((e) => e.node.path.at(-1) === i.id).length }; });
  assert.ok(inst.dgroup); assert.equal(inst.n, 2, 'just the two lines'); assert.equal(inst.edges, 2, 'two lines drawn in the model');
  // Entity Info says it's a part
  assert.match(await page.locator("#entity").innerText(), /Shows\s*Part: Part of/);
  await shot(page, 'sendpart-model');
  // linked: a line added inside that group shows up in the model
  await page.evaluate((g) => { const ed = plumb.drawings; ed.commit('more', () => ed.add({ t: 'line', a: { x: 0, y: 80 }, b: { x: 100, y: 80 }, grp: g })); plumb.changed(null); }, inst.dgroup);
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => { const i = plumb.ctxDef().insts.at(-1); return plumb.view.worldEdges.filter((e) => e.node.path.at(-1) === i.id).length; }), 3, 'follows edits');
  // Show whole drawing
  await page.click('#di-whole'); await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => { const i = plumb.ctxDef().insts.at(-1); return [i.dgroup ?? null, plumb.view.worldEdges.filter((e) => e.node.path.at(-1) === i.id).length]; }).then((r) => r.join(',')), ',4');
  assert.deepEqual(errors, []);
});

test('right-click → Send to Sheets: a sheet showing just that part; reusing a group that is already selected', async () => {
  const t = await app.open(); const { page, errors } = t; await setup(t);
  const p = await t.drawPt(50, 0); await page.mouse.click(p.x, p.y, { button: 'right' }); await page.waitForTimeout(200);
  // right-clicking a line that's already selected keeps the selection
  assert.equal(await page.evaluate(() => plumb.drawings.sel.size), 2);
  const items = await menuItems(page); assert.ok(items.some((i) => i.t === 'Send to Sheets…') && items.some((i) => i.t === 'Send to Model…'), items.map((i) => i.t).join('|'));
  await page.click('.menu >> text=Send to Sheets…'); await page.waitForTimeout(200);
  assert.match(await page.locator('.modal h2').textContent(), /Put the 2 selected objects on a sheet/);
  await page.click('.modal [data-ok]'); await page.waitForTimeout(800);
  const r = await page.evaluate(() => { const S = plumb.sheets; const it = S.page().items.at(-1); return { mode: plumb.mode, type: it.type, dgroup: it.dgroup, caption: it.caption, n: S.dwOf(it).ents.length }; });
  assert.equal(r.mode, 'sheets'); assert.equal(r.type, 'drawing'); assert.ok(r.dgroup); assert.equal(r.n, 2); assert.match(r.caption, /^Part of /);
  assert.match(await page.evaluate(() => document.body.innerText), /Part: Part of/);
  await shot(page, 'sendpart-sheet');
  // back in Drawings, the same two lines (now a group) sent again reuse that group
  await page.evaluate(() => plumb.ui.setMode('drawings')); await page.waitForTimeout(400);
  await page.evaluate((g) => { const ed = plumb.drawings; ed.selectPart(g); }, r.dgroup);
  await page.click('[data-cmd="send-to"]'); await page.waitForTimeout(200);
  await page.click('.menu >> text=Sheets: put the 2 selected objects on a sheet…'); await page.waitForTimeout(200); await page.click('.modal [data-ok]'); await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => plumb.model.drawings[0].groups.length), 1, 'no second group');
  assert.equal(await page.evaluate(() => plumb.sheets.page().items.at(-1).dgroup), r.dgroup);
  // the panel's Show whole drawing button
  await page.click('[data-cmd="wholedw"]'); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => { const S = plumb.sheets; const it = S.page().items.at(-1); return [it.dgroup ?? null, S.dwOf(it).ents.length].join(','); }), ',3');
  assert.deepEqual(errors, []);
});

test('nothing selected: Send to explains how to send part; a part survives save and load', async () => {
  const t = await app.open(); const { page, errors } = t; await setup(t);
  await page.evaluate(() => { plumb.drawings.sel.clear(); });
  await page.click('[data-cmd="send-to"]'); await page.waitForTimeout(200);
  const items = await menuItems(page);
  const hint = items.find((i) => /select it first/.test(i.t)); assert.ok(hint && hint.off, JSON.stringify(items));
  await page.keyboard.press('Escape');
  // a part placed in a model is kept in the project file
  await page.evaluate(() => { const ed = plumb.drawings; ed.sel = new Set(ed.dw.ents.slice(0, 2).map((e) => e.id)); });
  await page.evaluate(() => { const ed = plumb.drawings; const ents = [...ed.sel].map((id) => ed.ent(id)); plumb.begin('g'); const d = ed.dw; const gr = (d.groups ||= []); const id = 'gtest'; gr.push({ id, name: 'Front bed', parent: null }); ents.forEach((e) => { e.grp = id; }); const def = plumb.model.drawingDef(d.id); const inst = plumb.model.newInst(def.id); inst.dgroup = id; plumb.model.root.insts.push(inst); plumb.changed(null); });
  const back = await page.evaluate(() => { const j = JSON.parse(JSON.stringify(plumb.model.serialize())); plumb.model.load(j); plumb.reloadFromModel(); const i = plumb.model.root.insts.at(-1); return [i.dgroup, plumb.model.drawingOf(plumb.model.def(i.def), i).ents.length]; });
  assert.deepEqual(back, ['gtest', 2]);
  assert.deepEqual(errors, []);
});
