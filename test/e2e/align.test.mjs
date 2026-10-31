// Sheets: lining up placed views by their extreme points, and the layout grid.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './harness.mjs';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.stop(); });

// a sheet with two copies of the sample's model view, the second lower and to the right
async function twoViews(t) {
  const { page } = t;
  await page.evaluate(() => plumb.ui.setMode('sheets')); await page.waitForTimeout(800);
  return page.evaluate(() => {
    const S = plumb.sheets; S.pageIdx = S.doc.pages.findIndex((pg) => pg.items.some((x) => x.type === 'view'));
    const v = S.page().items.find((x) => x.type === 'view'); v.w = 4; v.h = 3; v.x = 1; v.y = 1;
    const v2 = JSON.parse(JSON.stringify(v)); v2.id = 'v2test'; v2.x = 6; v2.y = 1.6; S.page().items = S.page().items.filter((x) => x.type === 'view'); S.page().items.push(v2);
    S.sel.clear(); S.render(true); return { a: v.id, b: v2.id };
  });
}
const ext = (page, id) => page.evaluate((id) => plumb.sheets.extremesOf(plumb.sheets.byId(id)), id);
async function drag(t, from, to) { const { page } = t; const a = await t.sheetPt(from.x, from.y), b = await t.sheetPt(to.x, to.y); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 12 }); await page.waitForTimeout(100); return async () => { await page.mouse.up(); await page.waitForTimeout(200); }; }

test('views get left-, right-, top- and bottom-most points from what they show', async () => {
  const t = await app.open(); const ids = await twoViews(t);
  const e = await ext(t.page, ids.a);
  assert.ok(e, 'extremes found');
  assert.ok(e.L.x < e.R.x && e.T.y < e.B.y);
  for (const k of 'LRTB') assert.ok(e[k].x >= 1 - 1e-6 && e[k].x <= 5 + 1e-6 && e[k].y >= 1 - 1e-6 && e[k].y <= 4 + 1e-6, `${k} inside the box`);
  await t.page.close();
});

test('dragging a view near another lines up their bottom-most points, with a guide line', async () => {
  const t = await app.open(); const { page } = t; const ids = await twoViews(t);
  const ea = await ext(page, ids.a), eb = await ext(page, ids.b);
  const grab = { x: 6 + 2, y: 1.6 + 1.5 }; const want = eb.B.y - ea.B.y; // how far up it needs to go
  const up = await drag(t, grab, { x: grab.x, y: grab.y - want + 0.04 });
  assert.ok(await page.evaluate(() => (plumb.sheets.guides || []).some((g) => g.ext)), 'an alignment line shows');
  await up();
  const eb2 = await ext(page, ids.b);
  assert.ok(Math.abs(eb2.B.y - ea.B.y) < 1e-6, `bottoms line up (${eb2.B.y} vs ${ea.B.y})`);
  assert.equal(await page.evaluate(() => (plumb.sheets.guides || []).length), 0, 'guides go away after the move');
  await page.close();
});

test('with grid snap on, the left-most and bottom-most points land on the grid', async () => {
  const t = await app.open(); const { page } = t; await twoViews(t);
  await page.locator('#grid-show').click(); await page.locator('#grid-snap').click(); await page.locator('#grid-size').selectOption('0.5');
  const G = await page.evaluate(() => plumb.sheets.grid()); assert.deepEqual([G.show, G.snap, G.size], [true, true, 0.5]);
  // move the second view far from the first, so only the grid applies
  const up = await drag(t, { x: 8, y: 3.1 }, { x: 8.37, y: 5.73 }); await up();
  const e = await ext(page, 'v2test');
  const onGrid = (v) => Math.abs(v / 0.5 - Math.round(v / 0.5)) < 1e-6;
  assert.ok(onGrid(e.L.x), `left-most x ${e.L.x} on the grid`); assert.ok(onGrid(e.B.y), `bottom-most y ${e.B.y} on the grid`);
  assert.deepEqual(t.errors, []);
  await page.close();
});
