// Sharing a model: create a link, open it as a reviewer, see live edits, and comment.
// Uses the in-browser stand-in for Supabase (two tabs of one browser share it).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './harness.mjs';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.stop(); });

async function ownerWithShare(t) {
  const { page } = t;
  await page.evaluate(() => localStorage.setItem('plumb-share-config', JSON.stringify({ url: 'memory', key: 'local', viewer: location.href.split('#')[0] })));
  await t.emptyModel(); await t.box();
  await page.locator('[data-cmd="share"]').click(); await page.waitForTimeout(300);
  await page.locator('[data-create]').click(); await page.waitForTimeout(800);
  const link = await page.locator('#sh-link').inputValue();
  return link;
}
async function openViewer(t, link) {
  const v = await t.page.context().newPage(); const errors = []; v.on('pageerror', (e) => errors.push(e.message));
  await v.setViewportSize({ width: 1440, height: 900 });
  await v.goto(link); await v.waitForFunction(() => window.plumbViewer && window.plumbViewer.version > 0, null, { timeout: 30000 }); await v.waitForTimeout(500);
  return { v, errors };
}

test('Share makes a link; the link opens the model read-only', async () => {
  const t = await app.open(); const link = await ownerWithShare(t);
  assert.match(link, /#share=[a-z0-9]{22}&sb=memory&k=local$/);
  const { v, errors } = await openViewer(t, link);
  assert.equal(await v.evaluate(() => document.body.classList.contains('viewer')), true);
  assert.equal(await v.evaluate(() => plumb.model.root.mesh.f.size), 6, 'the model came through');
  const tools = await v.evaluate(() => [...document.querySelectorAll('#tools [data-tool]')].map((b) => b.dataset.tool));
  assert.deepEqual(tools.sort(), ['comment', 'dimension', 'orbit', 'pan', 'select', 'tape', 'zoom'].sort());
  // editing is off: tool keys and Delete do nothing to the model
  await v.mouse.click(700, 450); await v.keyboard.press('l'); assert.notEqual(await v.evaluate(() => plumb.toolName), 'line');
  await v.evaluate(() => plumb.selectAll()); await v.keyboard.press('Delete'); await v.waitForTimeout(200);
  assert.equal(await v.evaluate(() => plumb.model.root.mesh.f.size), 6);
  assert.equal(await v.evaluate(() => [...document.querySelectorAll('[data-cmd="file-menu"],[data-mode]')].every((b) => !b.offsetParent)), true, 'no File menu or mode switch');
  assert.deepEqual(errors, []);
  await v.close(); await t.page.close();
});

test('live: the reviewer sees the owner’s edits without reloading, and keeps their camera', async () => {
  const t = await app.open(); const link = await ownerWithShare(t);
  const { v } = await openViewer(t, link);
  await v.evaluate(() => plumb.view.setView('top')); await v.waitForTimeout(800);
  const pose = await v.evaluate(() => plumb.view.getPose().pos.map((n) => +n.toFixed(2)).join(','));
  // owner pushes the top up 10″ (in their own window, in front)
  await t.page.bringToFront();
  await t.page.evaluate(() => { const m = plumb.model.root.mesh; const top = [...m.f.entries()].find(([, f]) => m.faceNormal(f).z > 0.9)[0]; plumb.begin('pp'); m.pushPull(top, 10); plumb.changed(plumb.model.root); });
  await v.waitForFunction(() => plumb.model.root.mesh.bbox().max.z > 39, null, { timeout: 30000 });
  assert.equal(await v.evaluate(() => plumb.model.root.mesh.bbox().max.z), 40);
  assert.equal(await v.evaluate(() => plumb.view.getPose().pos.map((n) => +n.toFixed(2)).join(',')), pose, 'camera kept');
  await v.close(); await t.page.close();
});

test('a reviewer comments with a leader; the owner sees it and resolves it', async () => {
  const t = await app.open(); const link = await ownerWithShare(t);
  const { v } = await openViewer(t, link);
  await v.keyboard.press('n'); assert.equal(await v.evaluate(() => plumb.toolName), 'comment');
  const pt = (x, y, z) => v.evaluate(([x, y, z]) => { const w = plumb.view; const s = w.toScreen(new w.camera.position.constructor(x, y, z)); const r = w.renderer.domElement.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y, z]);
  const a = await pt(30, 20, 30); await v.mouse.move(a.x, a.y, { steps: 3 }); await v.mouse.click(a.x, a.y); await v.waitForTimeout(150);
  await v.mouse.move(a.x + 120, a.y - 80, { steps: 4 }); await v.mouse.click(a.x + 120, a.y - 80); await v.waitForTimeout(300);
  await v.locator('#cm-body').fill('Can the top be cedar?'); await v.locator('#cm-name').fill('Ann'); await v.locator('[data-ok]').click();
  await v.waitForFunction(() => document.querySelectorAll('.cm-note').length === 1, null, { timeout: 10000 });
  const c = await v.evaluate(() => window.plumbViewer.comments[0]);
  assert.equal(c.body, 'Can the top be cedar?'); assert.equal(c.author, 'Ann');
  assert.deepEqual(c.anchor.map(Math.round), [30, 20, 30], 'the leader starts at the clicked point');
  // the owner gets it live: a note in the model, the panel and the badge
  await t.page.waitForFunction(() => plumb.sharing.comments.length === 1, null, { timeout: 25000 });
  await t.page.bringToFront(); await t.page.waitForTimeout(500);
  assert.equal(await t.page.evaluate(() => document.querySelectorAll('.cm-note').length), 1, 'a note in the owner’s model');
  assert.equal(await t.page.locator('#share-badge').textContent(), '1');
  await t.page.locator('.modal [data-x]').click();
  await t.page.locator('#comments [data-res]').click();
  await v.waitForFunction(() => window.plumbViewer.comments[0]?.resolved === true, null, { timeout: 25000 });
  assert.equal(await t.page.evaluate(() => document.getElementById('share-badge').hidden), true);
  await v.close(); await t.page.close();
});

test('stopping sharing ends the link', async () => {
  const t = await app.open(); const link = await ownerWithShare(t);
  await t.page.locator('[data-stop]').click(); await t.page.locator('.modal [data-ok]').last().click(); await t.page.waitForTimeout(400);
  const v = await t.page.context().newPage(); await v.goto(link); await v.waitForTimeout(3000);
  assert.match(await v.locator('#doc-name').textContent(), /no longer shared/);
  await v.close(); await t.page.close();
});
