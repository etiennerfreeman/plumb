// Sheets: viewport cropping, entering a viewport, hiding objects per viewport, dimensions.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './harness.mjs';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.stop(); });

async function sheetWithView(t) {
  await t.page.evaluate(() => plumb.ui.setMode('sheets')); await t.page.waitForTimeout(800);
  return t.page.evaluate(() => { const S = plumb.sheets; S.pageIdx = S.doc.pages.findIndex((pg) => pg.items.some((x) => x.type === 'view')); S.render(true); const v = S.page().items.find((x) => x.type === 'view'); return { id: v.id, x: v.x, y: v.y, w: v.w, h: v.h }; });
}

test('resizing a model viewport crops it: model points stay put on the page', async () => {
  const t = await app.open(); const { page } = t;
  await sheetWithView(t);
  const pts = [[0, 0, 0], [120, 80, 0], [240, 0, 30]];
  const paper = () => page.evaluate((pts) => { const S = plumb.sheets; const v = S.page().items.find((x) => x.type === 'view'); return pts.map((q) => { const r = S.proj.toPaper(v, q); return [+r.x.toFixed(4), +r.y.toFixed(4)]; }); }, pts);
  const before = await paper();
  for (const [h, dx, dy] of [['nw', 1, 0.6], ['e', -1.2, 0], ['s', 0, -0.5], ['se', 1.5, 0.8]]) {
    await page.evaluate(([h, dx, dy]) => { const S = plumb.sheets; const v = S.page().items.find((x) => x.type === 'view'); const o = JSON.parse(JSON.stringify(v)); const hd = S.handles(v).find((x) => x.k === h); S.dragHandle({ it: v, orig: o, h }, { x: hd.x + dx, y: hd.y + dy }, {}); S.render(true); }, [h, dx, dy]);
    assert.deepEqual(await paper(), before, `after dragging the ${h} handle`);
  }
  assert.deepEqual(t.errors, []);
  await page.close();
});

test('double-clicking a viewport enters it; right-click hides an object in that viewport only', async () => {
  const t = await app.open(); const { page } = t;
  const v = await sheetWithView(t); await page.waitForTimeout(2500);
  const q = await t.sheetPt(v.x + v.w * 0.5, v.y + v.h * 0.55);
  await page.mouse.click(q.x, q.y); await page.waitForTimeout(120); await page.mouse.click(q.x, q.y); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => plumb.sheets.adjust?.id), v.id, 'double-click enters the viewport');
  await page.mouse.click(q.x, q.y, { button: 'right' }); await page.waitForTimeout(300);
  const hide = page.locator('.menu >> text=/^Hide/'); assert.ok(await hide.count(), 'the menu offers to hide the object');
  await hide.first().click(); await page.waitForTimeout(300);
  const hidden = await page.evaluate(() => plumb.sheets.page().items.find((x) => x.type === 'view').hide);
  assert.equal(hidden?.length, 1);
  await page.evaluate(() => plumb.ui.setMode('model')); await page.waitForTimeout(800);
  assert.ok(await page.evaluate((id) => plumb.view.nodes.some((n) => n.path[0] === id), hidden[0]), 'still shown in the model itself');
  assert.deepEqual(t.errors, []);
  await page.close();
});

test('dimensions: horizontal, vertical or aligned by cursor position, and not left selected', async () => {
  const t = await app.open(); const { page } = t;
  await page.evaluate(() => plumb.ui.setMode('sheets')); await page.waitForTimeout(800);
  await page.evaluate(() => { const S = plumb.sheets; S.addPage(); S.render(true); S.setTool('dimension'); }); await page.waitForTimeout(300);
  for (const [cx, cy, dir, len] of [[4, 2.5, 'h', 3], [7, 4.5, 'v', 1.5], [2.5, 2.4, 'aligned', Math.hypot(3, 1.5)]]) {
    await t.click(await t.sheetPt(3, 5)); await t.click(await t.sheetPt(6, 3.5)); await t.click(await t.sheetPt(cx, cy));
    const d = await page.evaluate(() => { const S = plumb.sheets; const it = S.items().filter((x) => x.type === 'dim').at(-1); const a = S.anchorPoint(S.page(), it.a), b = S.anchorPoint(S.page(), it.b); return { dir: it.dir, a, b, sel: S.sel.size }; });
    assert.equal(d.dir, dir);
    const measured = dir === 'h' ? Math.abs(d.b.x - d.a.x) : dir === 'v' ? Math.abs(d.b.y - d.a.y) : Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y);
    assert.ok(Math.abs(measured - len) < 1e-6, `${dir} length`);
    assert.equal(d.sel, 0, 'a new dimension is not left selected');
  }
  assert.equal(await page.evaluate(() => getComputedStyle(plumb.sheets.stage).cursor), 'none', 'crosshair replaces the cursor');
  await page.close();
});
