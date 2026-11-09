// Models snapping: groups first, circle centers, object snap tracking, polar angles from the axes.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, near } from './harness.mjs';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.stop(); });

test('inside a group, its points snap even behind geometry outside the group', async () => {
  const t = await app.open(); const { page } = t;
  await t.emptyModel();
  const instId = await page.evaluate(() => {
    const V3 = plumb.view.camera.position.constructor; plumb.begin('x');
    const box = (m, x0, y0, z0, x1, y1, z1) => { const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]].map(([x, y, z]) => m.newVert(new V3(x, y, z))); for (const [ids, n] of [[[0, 3, 2, 1], [0, 0, -1]], [[4, 5, 6, 7], [0, 0, 1]], [[0, 1, 5, 4], [0, -1, 0]], [[1, 2, 6, 5], [1, 0, 0]], [[2, 3, 7, 6], [0, 1, 0]], [[3, 0, 4, 7], [-1, 0, 0]]]) m.addFace(ids.map((i) => v[i]), [], {}, new V3(...n)); };
    const d = plumb.model.newDef('group', 'G'); box(d.mesh, 0, 0, 0, 20, 20, 20);
    const inst = plumb.model.newInst(d.id, new (plumb.view.camera.matrix.constructor)()); plumb.model.root.insts.push(inst);
    plumb.view.setView('front'); const cy = plumb.view.camera.position.y > 0 ? 1 : -1;
    box(plumb.model.root.mesh, -40, cy * 50, 0, 60, cy * 60, 40); // a wall between the camera and the group
    plumb.changed(plumb.model.root); plumb.view.rebuild(); return inst.id;
  });
  await page.waitForTimeout(1000); await page.evaluate(() => plumb.view.zoomExtents()); await page.waitForTimeout(800);
  await page.keyboard.press('l');
  await t.hover(await t.modelPt(20, 0, 20), 3, 2);
  assert.equal((await t.lastInf()).type, 'face', 'outside the group, the wall hides the corner');
  await page.keyboard.press('Escape'); await page.evaluate((id) => plumb.enterContext(id), instId); await page.waitForTimeout(600); await page.keyboard.press('l');
  await t.hover(await t.modelPt(20, 0, 20), 3, 2);
  assert.deepEqual(await t.lastInf().then((i) => [i.type, i.p]), ['endpoint', [20, 0, 20]]);
  await t.hover(await t.modelPt(10, 0, 20), 2, 1);
  assert.deepEqual(await t.lastInf().then((i) => [i.type, i.p]), ['midpoint', [10, 0, 20]]);
  // the faded geometry outside the group still snaps, with about the same reach as the group's own
  const cy = await page.evaluate(() => (plumb.view.camera.position.y > 0 ? 1 : -1));
  await t.hover(await t.modelPt(60, cy * 50, 40), 5, 4);
  assert.deepEqual(await t.lastInf().then((i) => [i.type, i.p]), ['endpoint', [60, cy * 50, 40]], 'an outside corner');
  await t.hover(await t.modelPt(40, cy * 50, 40), 0, 5);
  assert.equal((await t.lastInf()).type, 'edge', 'an outside edge');
  await page.close();
});

test('the center of a pushed-up circle snaps, and wakes up after passing over the rim', async () => {
  const t = await app.open(); const { page } = t;
  await t.emptyModel();
  await page.evaluate(() => { const V3 = plumb.view.camera.position.constructor; plumb.begin('x'); const m = plumb.model.root.mesh; const pts = []; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; pts.push(new V3(Math.cos(a) * 30, Math.sin(a) * 30, 0)); } const ids = pts.map((q) => m.newVert(q)); const fid = m.addFace(ids, [], {}, new V3(0, 0, 1)); for (const e of m.e.values()) e.curve = 777; m.pushPull(fid, 40); plumb.changed(plumb.model.root); plumb.view.setView('iso'); plumb.view.zoomExtents(); });
  await page.waitForTimeout(1200); await page.keyboard.press('l');
  await t.hover(await t.modelPt(0, 0, 40), 8, 5);
  assert.deepEqual(await t.lastInf().then((i) => [i.type, i.p]), ['center', [0, 0, 40]], 'near the center');
  await t.hover(await t.modelPt(30, 0, 40), 0, 1); // over the rim
  await t.hover(await t.modelPt(0, 0, 40), 25, 18);
  assert.deepEqual(await t.lastInf().then((i) => [i.type, i.p]), ['center', [0, 0, 40]], 'woken center catches from farther away');
  await page.close();
});

test('object snap tracking: paths from two picked-up points cross and snap', async () => {
  const t = await app.open(); const { page } = t;
  await t.emptyModel();
  await page.evaluate(() => { const V3 = plumb.view.camera.position.constructor; plumb.begin('x'); const m = plumb.model.root.mesh; m.addEdge(m.addPoint(new V3(0, 0, 0)), m.addPoint(new V3(40, 0, 0))); m.addEdge(m.addPoint(new V3(100, 60, 0)), m.addPoint(new V3(100, 100, 0))); plumb.changed(plumb.model.root); plumb.view.setView('top'); });
  await page.waitForTimeout(1000); await page.evaluate(() => plumb.view.zoomExtents()); await page.waitForTimeout(1000);
  await page.keyboard.press('l');
  await t.click(await t.modelPt(0, 60));
  for (const [x, y] of [[40, 0], [100, 60]]) { const q = await t.modelPt(x, y); await page.mouse.move(q.x + 2, q.y); await page.mouse.move(q.x + 1, q.y, { steps: 2 }); await page.waitForTimeout(650); }
  assert.equal(await page.evaluate(() => plumb.acq.length), 2, 'two points picked up');
  await t.hover(await t.modelPt(41, 61));
  const i = await t.lastInf(); assert.equal(i.type, 'track'); assert.deepEqual(i.p, [40, 60, 0]);
  await page.close();
});

test('polar tracking measures angles from the red, green and blue axes, not the screen', async () => {
  const t = await app.open(); const { page } = t;
  await t.emptyModel();
  await page.evaluate(() => { const V3 = plumb.view.camera.position.constructor; plumb.begin('x'); const m = plumb.model.root.mesh; m.addEdge(m.addPoint(new V3(0, 0, 0)), m.addPoint(new V3(100, 0, 0))); m.addEdge(m.addPoint(new V3(0, 0, 0)), m.addPoint(new V3(0, 0, 100))); plumb.changed(plumb.model.root); });
  for (const [view, tgt, off, label] of [['top', [60, 34.64, 0], [2, 1], '30° from Red toward Green'], ['front', [50, 0, 50], [2, -1], '45° from Red toward Blue'], ['right', [0, 40, 40], [1, 2], '45° from Green toward Blue']]) {
    await page.evaluate((v) => { plumb.view.setView(v); plumb.view.zoomExtents(); }, view); await page.waitForTimeout(800);
    await page.keyboard.press('Escape'); await page.keyboard.press('l');
    await t.click(await t.modelPt(0, 0, 0));
    await t.hover(await t.modelPt(...tgt), ...off);
    const i = await t.lastInf();
    assert.equal(i.type, 'track', view); assert.ok(i.label.startsWith(label), `${view}: ${i.label}`);
    const r = Math.hypot(...tgt); const dir = tgt.map((v) => v / r); const len = Math.hypot(...i.p);
    i.p.forEach((v, k) => assert.ok(near(v / len, dir[k], 0.01), `${view}: point lies on the angle`));
  }
  await page.close();
});
