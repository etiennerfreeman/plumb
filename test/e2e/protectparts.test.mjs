// A group that's been sent to a sheet or a model is protected: Entity Info says where it's used, and ungrouping or
// erasing it asks first (show the whole drawing there instead, remove those views, or cancel).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './harness.mjs';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.stop(); });
const typ = async (page, ...cmds) => { for (const c of cmds) { await page.evaluate((c) => plumb.drawings.submit(c), c); await page.waitForTimeout(80); } };

// two lines in group "gP", shown on a sheet view (pointed at by a section mark) and placed in the model; one loose line
async function setup(page) {
  await page.evaluate(() => plumb.ui.setMode('drawings')); await page.waitForTimeout(400);
  await page.evaluate(() => {
    const ed = plumb.drawings; const dw = ed.dw; const sh = dw.sheets[0].id; ed.sel.clear(); ed.gctx = null;
    dw.ents = [{ id: 'l1', t: 'line', a: { x: 0, y: 0 }, b: { x: 100, y: 0 }, sheet: sh, grp: 'gP' }, { id: 'l2', t: 'line', a: { x: 0, y: 20 }, b: { x: 100, y: 20 }, sheet: sh, grp: 'gP' }, { id: 'l3', t: 'line', a: { x: 300, y: 0 }, b: { x: 400, y: 0 }, sheet: sh },
      { id: 'cm', t: 'callout', kind: 'section', p1: { x: 350, y: -10 }, p2: { x: 350, y: 10 }, side: 1, sheet: sh, target: 'wPart' }];
    dw.groups = [{ id: 'gP', name: 'Part of Site plan', parent: null }];
    const S = plumb.sheets; S.ensureDoc(); S.doc.pages[0].items.push({ id: 'wPart', type: 'drawing', x: 1, y: 1, w: 3, h: 2, drawingId: dw.id, dgroup: 'gP', scale: 48, cx: 50, cy: 10, hidden: [], caption: 'Part', vtype: 'detail', vnum: '1' });
    const def = plumb.model.drawingDef(dw.id); const inst = plumb.model.newInst(def.id); inst.dgroup = 'gP'; plumb.model.root.insts.push(inst); window.__inst = inst.id;
    ed.draw();
  });
}
const state = (page) => page.evaluate(() => ({
  groups: plumb.drawings.dw.groups.map((g) => g.id), grouped: plumb.drawings.dw.ents.filter((e) => e.grp).length,
  sheet: (() => { const it = plumb.sheets.doc.pages[0].items.find((i) => i.id === 'wPart'); return it ? it.dgroup ?? 'whole' : 'gone'; })(),
  model: (() => { const i = plumb.model.root.insts.find((x) => x.id === window.__inst); return i ? i.dgroup ?? 'whole' : 'gone'; })(),
}));

test('Entity Info lists where a group is used', async () => {
  const { page, errors } = await app.open(); await setup(page);
  await page.evaluate(() => { const ed = plumb.drawings; ed.sel = new Set(['l1', 'l2']); ed.refreshPanels(); }); await page.waitForTimeout(200);
  const t = await page.evaluate(() => document.body.innerText);
  assert.match(t, /Used in\s*Sheet 1: 1 Part \(Detail\)/); assert.match(t, /Model “.+”/); assert.match(t, /1 mark point there/);
  assert.deepEqual(errors, []);
});

test('ungrouping a part in use asks; Cancel changes nothing; "show the whole drawing" keeps the views', async () => {
  const { page, errors } = await app.open(); await setup(page);
  await page.evaluate(() => { plumb.drawings.sel = new Set(['l1', 'l2']); }); await typ(page, 'UG');
  await page.waitForSelector('.modal [data-how]');
  assert.match(await page.locator('.modal').innerText(), /would leave these empty[\s\S]*Sheet 1: 1 Part[\s\S]*1 mark points to those views/);
  await page.click('.modal [data-x]'); await page.waitForTimeout(200);
  assert.deepEqual(await state(page), { groups: ['gP'], grouped: 2, sheet: 'gP', model: 'gP' }, 'cancel: untouched');
  await page.evaluate(() => { plumb.drawings.sel = new Set(['l1', 'l2']); }); await typ(page, 'UG');
  await page.click('.modal [data-how="whole"]'); await page.waitForTimeout(300);
  assert.deepEqual(await state(page), { groups: [], grouped: 0, sheet: 'whole', model: 'whole' });
  // one undo restores both the group and the views
  await page.evaluate(() => plumb.undo()); await page.waitForTimeout(300);
  assert.deepEqual(await state(page), { groups: ['gP'], grouped: 2, sheet: 'gP', model: 'gP' });
  assert.deepEqual(errors, []);
});

test('erasing a whole part in use can remove its views; erasing part of it, or a group not in use, just erases', async () => {
  const { page, errors } = await app.open(); await setup(page);
  // only one of its two lines: no question
  await page.evaluate(() => { const ed = plumb.drawings; ed.gctx = 'gP'; ed.sel = new Set(['l1']); }); await typ(page, 'E');
  assert.equal(await page.evaluate(() => !!document.querySelector('.modal [data-how]')), false);
  assert.equal(await page.evaluate(() => plumb.drawings.dw.ents.some((e) => e.id === 'l1')), false);
  await page.evaluate(() => { plumb.undo(); plumb.drawings.gctx = null; }); await page.waitForTimeout(200);
  // the whole group: asks; "remove those views"
  await page.evaluate(() => { plumb.drawings.sel = new Set(['l1', 'l2']); }); await typ(page, 'E');
  await page.waitForSelector('.modal [data-how]'); await page.click('.modal [data-how="remove"]'); await page.waitForTimeout(300);
  const s = await state(page); assert.equal(s.sheet, 'gone'); assert.equal(s.model, 'gone');
  assert.equal(await page.evaluate(() => plumb.drawings.dw.ents.filter((e) => e.t === 'line').length), 1);
  // a group nobody uses: just erased
  await page.evaluate(() => { const ed = plumb.drawings; ed.dw.groups.push({ id: 'gFree', name: 'Free', parent: null }); ed.dw.ents.find((e) => e.id === 'l3').grp = 'gFree'; ed.sel = new Set(['l3']); }); await typ(page, 'E');
  assert.equal(await page.evaluate(() => !!document.querySelector('.modal [data-how]')), false);
  assert.equal(await page.evaluate(() => plumb.drawings.dw.ents.filter((e) => e.t === 'line').length), 0);
  assert.deepEqual(errors, []);
});

test('deleting a drawing says which sheet views go with it, and removes them', async () => {
  const { page, errors } = await app.open(); await setup(page);
  await page.evaluate(() => { const m = plumb.model; const o = JSON.parse(JSON.stringify(m.drawings[0])); o.ents = o.ents.filter((e) => e.t !== 'callout'); m.drawings.push({ ...o, id: 'dOther', name: 'Other' }); });
  await page.evaluate(() => { const ed = plumb.drawings; ed.deleteDrawing(ed.dw); }); await page.waitForTimeout(200);
  assert.match(await page.locator('.modal').innerText(), /the sheet view showing it \(Sheet 1: 1 Part \(Detail\)\)[\s\S]*1 mark pointing to it will show \?/);
  await page.click('.modal [data-ok]'); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => plumb.sheets.doc.pages[0].items.some((i) => i.id === 'wPart')), false);
  assert.deepEqual(errors, []);
});
