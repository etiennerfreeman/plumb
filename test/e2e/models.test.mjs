// Models space in the browser: drawing on faces, erasing, view shortcuts, selection.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './harness.mjs';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.stop(); });

test('the app starts in every space without errors', async () => {
  const t = await app.open();
  for (const mode of ['drawings', 'sheets', 'model']) {
    await t.page.evaluate((m) => plumb.ui.setMode(m), mode); await t.page.waitForTimeout(1500);
    assert.equal(await t.page.evaluate(() => plumb.mode), mode);
  }
  assert.deepEqual(t.errors, []);
  await t.page.close();
});

test('a line drawn across a box top, edge to edge, splits the face (with and without helper snaps)', async () => {
  const t = await app.open(); const { page } = t;
  await t.emptyModel();
  for (const helpers of [true, false]) {
    await page.evaluate((on) => { const s = plumb.drawings.ds.snaps; s.perp = on; s.mid = on; }, helpers);
    for (const [x, off] of [[13, [0, 0]], [22.3, [1, 1]], [44, [2, -1]], [50.5, [0, 3]]]) {
      await t.box(); await page.keyboard.press('Escape'); await page.keyboard.press('l');
      await t.click(await t.modelPt(x, 0, 30));
      const q = await t.modelPt(x, 40, 30); await t.click({ x: q.x + off[0], y: q.y + off[1] });
      assert.equal(await t.faces(), 7, `line at x=${x} (helper snaps ${helpers ? 'on' : 'off'}) should split the top`);
      await page.evaluate(() => { const m = plumb.model.root.mesh; m.f.clear(); m.e.clear(); m.v.clear(); });
    }
  }
  assert.deepEqual(t.errors, []);
  await page.close();
});

test('selecting that line and pressing Delete merges the face back instead of deleting it', async () => {
  const t = await app.open(); const { page } = t;
  await t.emptyModel(); await t.box();
  await page.keyboard.press('l'); await t.click(await t.modelPt(20, 0, 30)); await t.click(await t.modelPt(20, 40, 30));
  assert.equal(await t.faces(), 7);
  await page.keyboard.press('Escape'); await page.keyboard.press(' ');
  await t.click(await t.modelPt(20, 20, 30));
  assert.deepEqual(await page.evaluate(() => [plumb.sel.edges.size, plumb.sel.faces.size]), [1, 0]);
  await page.keyboard.press('Delete'); await page.waitForTimeout(200);
  assert.equal(await t.faces(), 6);
  assert.equal(await page.evaluate(() => plumb.model.root.mesh.e.size), 12);
  await page.close();
});

test('⌘1–⌘7 switch to the standard views', async () => {
  const t = await app.open(); const { page } = t;
  await page.mouse.click(600, 400); await page.keyboard.press('Escape');
  const expect = { 3: [0, -1, 0], 2: [0, 0, 1], 4: [1, 0, 0], 6: [-1, 0, 0], 5: [0, 1, 0], 7: [0, 0, -1] };
  for (const [k, dir] of Object.entries(expect)) {
    await page.keyboard.press('Meta+' + k);
    // wait for the camera animation to settle (slow machines render it in fewer, longer frames)
    const dirNow = () => page.evaluate(() => { const v = plumb.view; return v.camera.position.clone().sub(v.target).normalize().toArray().map((n) => Math.round(n * 100) / 100); });
    let d = await dirNow(); for (let i = 0; i < 30; i++) { await page.waitForTimeout(200); const n = await dirNow(); if (JSON.stringify(n) === JSON.stringify(d) && i > 2) break; d = n; }
    assert.deepEqual(d.map((n) => n + 0), dir.map((n) => n + 0), `⌘${k}`);
  }
  await page.close();
});

test('selection: click replaces, Shift adds and removes, a window replaces', async () => {
  const t = await app.open(); const { page } = t;
  await t.emptyModel();
  await page.evaluate(() => { const V3 = plumb.view.camera.position.constructor; plumb.begin('x'); const m = plumb.model.root.mesh; for (const y of [0, 60, 120]) m.addEdge(m.addPoint(new V3(0, y, 0)), m.addPoint(new V3(100, y, 0))); plumb.changed(plumb.model.root); plumb.view.setView('top'); plumb.view.zoomExtents(); });
  await page.waitForTimeout(900); await page.keyboard.press('Escape'); await page.keyboard.press(' ');
  const n = () => page.evaluate(() => plumb.selCount());
  await t.click(await t.modelPt(50, 0)); assert.equal(await n(), 1); await page.waitForTimeout(400);
  await t.click(await t.modelPt(30, 60)); assert.equal(await n(), 1, 'a plain click replaces'); await page.waitForTimeout(400);
  await t.click(await t.modelPt(70, 120), ['Shift']); assert.equal(await n(), 2, 'Shift adds'); await page.waitForTimeout(400);
  await t.click(await t.modelPt(30, 60), ['Shift']); assert.equal(await n(), 1, 'Shift on a selected one removes it'); await page.waitForTimeout(400);
  const A = await t.modelPt(0, 0), B = await t.modelPt(100, 0);
  await t.click({ x: Math.min(A.x, B.x) - 15, y: Math.max(A.y, B.y) + 15 }); await page.waitForTimeout(300);
  await t.click({ x: Math.max(A.x, B.x) + 15, y: Math.min(A.y, B.y) - 15 });
  assert.equal(await n(), 1, 'a window replaces the selection');
  await page.close();
});

test('with a site north, the side view buttons show compass names', async () => {
  const t = await app.open(); const { page } = t;
  await page.evaluate(() => { plumb.model.settings.site = { lat: 44.9, lon: -123, north: 0 }; plumb.ui.refresh(); });
  const labels = () => page.evaluate(() => [...document.querySelectorAll('[data-view]')].map((b) => b.textContent).join(','));
  assert.equal(await labels(), 'Iso,Top,South,East,North,West');
  assert.match(await page.evaluate(() => document.querySelector('[data-view="front"]').title), /South elevation \(Front\) \(⌘3\)/);
  await page.evaluate(() => { plumb.model.settings.site.north = 90; plumb.ui.refresh(); });
  assert.equal(await labels(), 'Iso,Top,West,South,East,North');
  await page.evaluate(() => { delete plumb.model.settings.site; plumb.ui.refresh(); });
  assert.equal(await labels(), 'Iso,Top,Front,Right,Back,Left');
  await page.close();
});

test('material transparency slider: live in the view, saved with the material, one undo step', async () => {
  const t = await app.open(); const { page } = t;
  await t.emptyModel(); await t.box();
  await page.evaluate(() => { const m = plumb.model.root.mesh; for (const f of m.f.values()) f.mat = 'brick'; plumb.changed(plumb.model.root); plumb.setPaint('brick'); });
  await page.waitForTimeout(400);
  const slider = page.locator('#mat-op'); assert.equal(await slider.count(), 1, 'textured materials get the slider too');
  assert.equal(await slider.inputValue(), '0');
  await slider.evaluate((el) => { for (const v of [10, 30, 60]) { el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); } el.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(400);
  assert.ok(Math.abs(await page.evaluate(() => plumb.model.materials.get('brick').opacity) - 0.4) < 1e-9);
  assert.equal(await page.locator('#mat-op-v').textContent(), '60%');
  const live = await page.evaluate(() => { const ms = [...plumb.view.matCache].filter(([k]) => k.startsWith('brick|front|0')).map(([, m]) => [m.transparent, +m.opacity.toFixed(2)]); return ms[0]; });
  assert.deepEqual(live, [true, 0.4]);
  const saved = await page.evaluate(() => plumb.model.serialize().materials.find((m) => m.id === 'brick')?.opacity);
  assert.ok(Math.abs(saved - 0.4) < 1e-9, 'saved in the project');
  await page.evaluate(() => plumb.undo()); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => plumb.model.materials.get('brick').opacity ?? 1), 1, 'one undo restores it');
  assert.deepEqual(t.errors, []);
  await page.close();
});

test('pan keeps the grabbed point under the cursor, in perspective and parallel, near and far', async () => {
  const t = await app.open(); const { page } = t;
  await t.emptyModel(); await t.box();
  // a far-away second box makes the old pan speed (taken at the camera target) wrong for the near one
  await page.evaluate(() => { const V3 = plumb.view.camera.position.constructor; const m = plumb.model.root.mesh; const ids = [[3000, 3000, 0], [3060, 3000, 0], [3060, 3040, 0], [3000, 3040, 0]].map(([x, y, z]) => m.newVert(new V3(x, y, z))); m.pushPull(m.addFace(ids, [], {}, new V3(0, 0, -1)), -30); plumb.changed(plumb.model.root); plumb.view.setView('iso'); plumb.view.zoomExtents(); });
  await page.waitForTimeout(1000);
  for (const ortho of [false, true]) {
    await page.evaluate((o) => plumb.view.setProjection(o), ortho); await page.waitForTimeout(500);
    await page.keyboard.press('Escape'); await page.keyboard.press('h');
    for (const target of [[30, 20, 30], [3030, 3020, 30]]) {
      await page.evaluate(() => plumb.view.zoomExtents()); await page.waitForTimeout(700);
      const a = await t.modelPt(...target);
      await page.mouse.move(a.x, a.y); await page.mouse.down();
      const path = [[60, 20], [140, -50], [210, 90]];
      for (const [dx, dy] of path) await page.mouse.move(a.x + dx, a.y + dy, { steps: 5 });
      await page.mouse.up(); await page.waitForTimeout(200);
      const b = await t.modelPt(...target); const [dx, dy] = path.at(-1);
      assert.ok(Math.hypot(b.x - (a.x + dx), b.y - (a.y + dy)) < 1.5, `${ortho ? 'parallel' : 'perspective'}: point ${target} ended ${Math.hypot(b.x - a.x - dx, b.y - a.y - dy).toFixed(2)}px from the cursor`);
    }
  }
  await page.close();
});
