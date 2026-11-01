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

test('double-clicking a dimension edits its text in place; <> keeps the measurement', async () => {
  const t = await app.open(); const { page } = t;
  await page.evaluate(() => plumb.ui.setMode('sheets')); await page.waitForTimeout(800);
  await page.evaluate(() => { const S = plumb.sheets; S.addPage(); S.render(true); S.setTool('dimension'); }); await page.waitForTimeout(300);
  await t.click(await t.sheetPt(3, 5)); await t.click(await t.sheetPt(6, 5)); await t.click(await t.sheetPt(4.5, 4.4));
  await page.evaluate(() => plumb.sheets.setTool('select')); await page.waitForTimeout(200);
  const label = () => page.evaluate(() => { const S = plumb.sheets; const it = S.items().find((x) => x.type === 'dim'); return [...S.stage.querySelectorAll('text')].map((n) => n.textContent).find((s) => /″|'|′/.test(s) || /TYP|VERIFY/.test(s)) || ''; });
  const measured = await label(); assert.match(measured, /3/);
  const pos = await page.evaluate(() => { const S = plumb.sheets; const it = S.items().find((x) => x.type === 'dim'); const h = S.handles(it).find((x) => x.k === 'txt'); const r = S.stage.getBoundingClientRect(); return { x: r.left + h.x * S.z, y: r.top + h.y * S.z }; });
  await page.mouse.dblclick(pos.x, pos.y); await page.waitForTimeout(300);
  const inp = page.locator('input.dim-edit'); assert.equal(await inp.count(), 1, 'an in-place editor opens');
  assert.equal(await inp.inputValue(), '<>');
  await page.keyboard.type(' TYP.'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => plumb.sheets.items().find((x) => x.type === 'dim').text), '<> TYP.');
  assert.equal(await label(), measured + ' TYP.', 'measurement plus suffix');
  // replace the measurement entirely, then cancel an edit with Esc
  await page.mouse.dblclick(pos.x, pos.y); await page.waitForTimeout(300);
  await page.locator('input.dim-edit').fill('VERIFY'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  assert.equal(await label(), 'VERIFY');
  await page.mouse.dblclick(pos.x, pos.y); await page.waitForTimeout(300);
  await page.locator('input.dim-edit').fill('oops'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  assert.equal(await label(), 'VERIFY', 'Esc cancels');
  // putting <> back measures again
  await page.mouse.dblclick(pos.x, pos.y); await page.waitForTimeout(300);
  await page.locator('input.dim-edit').fill('<>'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  assert.equal(await label(), measured);
  assert.deepEqual(t.errors, []);
  await page.close();
});

test('dragging a dimension\'s text slides it along the line', async () => {
  const t = await app.open(); const { page } = t;
  await page.evaluate(() => plumb.ui.setMode('sheets')); await page.waitForTimeout(800);
  await page.evaluate(() => { const S = plumb.sheets; S.addPage(); S.render(true); S.setTool('dimension'); }); await page.waitForTimeout(300);
  await t.click(await t.sheetPt(3, 5)); await t.click(await t.sheetPt(6, 5)); await t.click(await t.sheetPt(4.5, 4.4));
  await page.evaluate(() => { const S = plumb.sheets; S.setTool('select'); const it = S.items().find((x) => x.type === 'dim'); S.sel = new Set([it.id]); S.render(true); });
  const h = await page.evaluate(() => { const S = plumb.sheets; const it = S.items().find((x) => x.type === 'dim'); const h = S.handles(it).find((x) => x.k === 'txt'); const r = S.stage.getBoundingClientRect(); return { x: r.left + h.x * S.z, y: r.top + h.y * S.z, z: S.z }; });
  await page.mouse.move(h.x, h.y); await page.mouse.down(); await page.mouse.move(h.x + 1.2 * h.z, h.y, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(200);
  const tp = await page.evaluate(() => plumb.sheets.items().find((x) => x.type === 'dim').tpos);
  assert.ok(tp > 0.8 && tp < 1.0, `text moved toward the right end (tpos ${tp})`);
  await page.close();
});

test('the green snap ring disappears once a dimension end is dropped (it is never part of the sheet)', async () => {
  const t = await app.open(); const { page } = t;
  await page.evaluate(() => plumb.ui.setMode('sheets')); await page.waitForTimeout(800);
  await page.evaluate(() => { const S = plumb.sheets; S.addPage(); S.render(true); S.setTool('dimension'); }); await page.waitForTimeout(300);
  await t.click(await t.sheetPt(3, 5)); await t.click(await t.sheetPt(6, 5)); await t.click(await t.sheetPt(4.5, 4.4));
  await page.evaluate(() => { const S = plumb.sheets; S.setTool('select'); const it = S.items().find((x) => x.type === 'dim'); S.sel = new Set([it.id]); S.render(true); });
  const h = await t.sheetPt(6, 5);
  await page.mouse.move(h.x, h.y); await page.mouse.down(); await page.mouse.move(h.x + 30, h.y + 5, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => plumb.sheets.snapMark), null);
  assert.equal(await page.evaluate(() => plumb.sheets.stage.querySelectorAll('.ov circle').length), 0);
  // what gets printed is painted without the screen overlay
  const svg = await page.evaluate(() => { const S = plumb.sheets; const { SvgPainter } = window.__plumbPaint || {}; return S.stage.querySelector('svg').innerHTML; });
  assert.ok(!/rgba\(31,168,59/.test(svg.replace(/<g class="ov">[\s\S]*<\/g>$/, '')), 'no snap ring in the page itself');
  await page.close();
});

test('right-clicking a group in a viewport (without entering it) offers to hide it and outlines it', async () => {
  const t = await app.open(); const { page } = t;
  const v = await sheetWithView(t); await page.waitForTimeout(2500);
  let found = false;
  for (let i = 3; i < 17 && !found; i += 2) for (let j = 4; j < 17 && !found; j += 2) {
    const q = await t.sheetPt(v.x + v.w * i / 20, v.y + v.h * j / 20);
    await page.mouse.click(q.x, q.y, { button: 'right' }); await page.waitForTimeout(150);
    const labels = await page.evaluate(() => [...document.querySelectorAll('.menu button')].map((b) => b.textContent.trim()));
    if (labels.some((l) => l.startsWith('Hide “'))) { found = true; assert.ok(await page.evaluate(() => !!plumb.sheets.hl), 'the object is outlined'); }
    await page.keyboard.press('Escape'); await page.mouse.click(5, 5); await page.waitForTimeout(100);
  }
  assert.ok(found, 'some spot on the model offers Hide');
  assert.deepEqual(t.errors, []);
  await page.close();
});
