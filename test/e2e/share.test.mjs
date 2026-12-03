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

test('presence: the designer’s screen glows while someone looks, and each sees the other’s camera', async () => {
  const t = await app.open(); const link = await ownerWithShare(t);
  await t.page.locator('.modal [data-x]').click();
  const { v, errors } = await openViewer(t, link);
  await t.page.waitForFunction(() => document.body.classList.contains('watched'), null, { timeout: 15000 });
  assert.equal(await t.page.evaluate(() => plumb.view.peers.length), 1, 'a floating camera for the reviewer');
  assert.equal(await t.page.evaluate(() => plumb.view.peersG.children.length > 0), true);
  await v.waitForFunction(() => plumb.view.peers.some((p) => p.role === 'owner'), null, { timeout: 15000 });
  assert.equal(await v.evaluate(() => document.body.classList.contains('watched')), false, 'only the designer gets the glow');
  // the reviewer looks from the top; the designer sees their camera move there
  await v.evaluate(() => plumb.view.setView('top')); await v.waitForTimeout(700);
  const want = await v.evaluate(() => plumb.view.getPose().pos.map((n) => Math.round(n)));
  await t.page.waitForFunction((w) => { const p = plumb.view.peers[0]; return p && p.cam.pos.map(Math.round).join() === w.join(); }, want, { timeout: 10000 });
  // clicking their badge shows the model from their camera
  await t.page.bringToFront(); await t.page.locator('#peers .peer').click(); await t.page.waitForTimeout(700);
  assert.deepEqual(await t.page.evaluate(() => plumb.view.getPose().pos.map((n) => Math.round(n))), want);
  // they leave: the glow goes
  await v.close({ runBeforeUnload: true });
  await t.page.waitForFunction(() => !document.body.classList.contains('watched'), null, { timeout: 25000 });
  assert.deepEqual(errors, []);
  await t.page.close();
});

test('chat: reviewer and designer talk, and the conversation is kept for people who come later', async () => {
  const t = await app.open(); const link = await ownerWithShare(t);
  await t.page.locator('.modal [data-x]').click();
  await t.page.evaluate(() => localStorage.setItem('plumb-viewer-name', 'Ann'));
  const { v } = await openViewer(t, link);
  await v.locator('#chat-pill').click();
  await v.locator('#chat-input').fill('Love the deck!'); await v.locator('#chat-input').press('Enter');
  await t.page.waitForFunction(() => document.getElementById('chat-badge').textContent === '1', null, { timeout: 10000 });
  await t.page.locator('#chat-pill').click();
  assert.match(await t.page.locator('#chat-list').textContent(), /Ann.*Love the deck!/s);
  await t.page.locator('#chat-input').fill('Thanks Ann'); await t.page.locator('#chat-input').press('Enter');
  await v.waitForFunction(() => /Thanks Ann/.test(document.getElementById('chat-list').textContent), null, { timeout: 10000 });
  assert.match(await v.locator('.chat-msg.owner').textContent(), /Designer/);
  // someone opening the link later sees both messages
  const { v: v2 } = await openViewer(t, link);
  await v2.locator('#chat-pill').click();
  await v2.waitForFunction(() => document.querySelectorAll('.chat-msg').length === 2, null, { timeout: 10000 });
  await v.close(); await v2.close(); await t.page.close();
});

test('a new comment notifies the designer, and the notification brings the camera to it', async () => {
  const t = await app.open(); const link = await ownerWithShare(t);
  await t.page.locator('.modal [data-x]').click();
  const { v } = await openViewer(t, link);
  await v.evaluate(() => plumb.onComment({ anchor: [60, 40, 30], label: [90, 60, 50] }));
  await v.locator('#cm-body').fill('Can this corner be rounded?'); await v.locator('#cm-name').fill('Ben'); await v.locator('[data-ok]').click();
  await t.page.bringToFront();
  await t.page.waitForSelector('#notif-stack .notif', { timeout: 15000 });
  assert.match(await t.page.locator('#notif-stack .notif').textContent(), /Ben commented.*Can this corner be rounded\?/s);
  assert.equal(await t.page.locator('#notif-badge').textContent(), '1');
  assert.equal(await v.locator('#notif-stack .notif').count(), 0, 'the reviewer isn’t notified of their own comment');
  await t.page.locator('#notif-stack .notif').click();
  await t.page.locator('#notif-stack .notif [data-go]').click(); await t.page.waitForTimeout(700);
  const target = await t.page.evaluate(() => plumb.view.target.toArray());
  const want = [60 + 30 * 0.35, 40 + 20 * 0.35, 30 + 20 * 0.35];
  assert.ok(target.every((n, i) => Math.abs(n - want[i]) < 0.5), `camera looks at the comment: ${target}`);
  assert.equal(await t.page.locator('.cm-note.on').count(), 1, 'the comment is highlighted');
  // the bell keeps it
  await t.page.locator('#notif-btn').click();
  assert.equal(await t.page.locator('#notif-panel .notif').count(), 1);
  await v.close(); await t.page.close();
});

test('reviewers can delete their own comments (even after reopening the link), not other people’s', async () => {
  const t = await app.open(); const link = await ownerWithShare(t);
  await t.page.locator('.modal [data-x]').click();
  const { v } = await openViewer(t, link);
  await v.evaluate(() => plumb.onComment({ anchor: [60, 40, 30], label: [90, 60, 50] }));
  await v.locator('#cm-body').fill('Mine'); await v.locator('#cm-name').fill('Ann'); await v.locator('[data-ok]').click();
  await v.waitForFunction(() => plumbViewer.comments.length === 1, null, { timeout: 10000 });
  // a second reviewer (another browser) sees it but can't delete it
  // (same browser storage, so it gets a different private token for this page, then the author's is put back)
  const mine = await v.evaluate(() => localStorage.getItem('plumb-viewer-token'));
  const o = await t.page.context().newPage(); await o.addInitScript(() => { if (!sessionStorage.getItem('tokset')) { sessionStorage.setItem('tokset', '1'); localStorage.setItem('plumb-viewer-token', 'someoneelse_someoneelse_someone1'); } });
  await o.setViewportSize({ width: 1440, height: 900 });
  await o.goto(link); await o.waitForFunction(() => window.plumbViewer && plumbViewer.version > 0, null, { timeout: 30000 });
  await v.evaluate((k) => localStorage.setItem('plumb-viewer-token', k), mine);
  await o.waitForFunction(() => plumbViewer.comments.length === 1, null, { timeout: 10000 });
  assert.equal(await o.locator('#comments [data-mine]').count(), 0, 'no Delete on someone else’s comment');
  await o.locator('.cm-note').click({ button: 'right' });
  assert.equal(await o.locator('.menu button:not([disabled])').count(), 0, 'its menu offers nothing');
  await o.keyboard.press('Escape');
  // the author reopens the link: still theirs
  const { v: again } = await openViewer(t, link); await v.close();
  await again.waitForFunction(() => plumbViewer.comments.length === 1, null, { timeout: 10000 });
  await again.locator('#comments [data-mine]').click(); await again.locator('.modal [data-ok]').last().click();
  await again.waitForFunction(() => plumbViewer.comments.length === 0, null, { timeout: 10000 });
  await t.page.waitForFunction(() => plumb.sharing.comments.length === 0, null, { timeout: 25000 });
  await o.waitForFunction(() => plumbViewer.comments.length === 0, null, { timeout: 25000 });
  await again.close(); await o.close(); await t.page.close();
});

test('reviewers delete their own dimensions by right-clicking them; the designer’s stay', async () => {
  const t = await app.open(); const link = await ownerWithShare(t);
  await t.page.locator('.modal [data-x]').click();
  // the designer dimensions the front edge (live, so it reaches the link)
  await t.page.evaluate(() => { const V = plumb.view.camera.position.constructor; plumb.begin('Dimension'); plumb.model.dims.push({ a: new V(0, 0, 0), b: new V(60, 0, 0), off: new V(0, -12, 0) }); plumb.changed(null); });
  await t.page.waitForTimeout(3500);
  const { v } = await openViewer(t, link);
  assert.equal(await v.evaluate(() => plumb.model.dims.length), 1);
  await v.evaluate(() => { const V = plumb.view.camera.position.constructor; plumb.begin('Dimension'); plumb.model.dims.push({ a: new V(60, 0, 0), b: new V(60, 40, 0), off: new V(12, 0, 0) }); plumb.changed(null); });
  await v.waitForTimeout(400);
  const at = (i) => v.evaluate((i) => { const w = plumb.view; const m = w.dimMids[i].mid; const s = w.toScreen(m); const r = w.renderer.domElement.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, i);
  // the designer's: can't
  let p = await at(0); await v.mouse.click(p.x, p.y, { button: 'right' });
  assert.match(await v.locator('.menu').textContent(), /designer’s dimension/); assert.equal(await v.locator('.menu button:has-text("Delete dimension")').count(), 0);
  await v.keyboard.press('Escape'); await v.evaluate(() => document.querySelectorAll('.menu').forEach((m) => m.remove()));
  // a live update keeps the reviewer's own dimension without doubling the designer's
  await t.page.bringToFront();
  await t.page.evaluate(() => { const m = plumb.model.root.mesh; const top = [...m.f.entries()].find(([, f]) => m.faceNormal(f).z > 0.9)[0]; plumb.begin('pp'); m.pushPull(top, 10); plumb.changed(plumb.model.root); });
  await v.waitForFunction(() => plumb.model.root.mesh.bbox().max.z > 39, null, { timeout: 30000 });
  await v.bringToFront(); await v.waitForTimeout(300);
  assert.equal(await v.evaluate(() => plumb.model.dims.length), 2);
  // their own: right-click → Delete dimension
  p = await at(1); await v.mouse.click(p.x, p.y, { button: 'right' });
  await v.locator('.menu button:has-text("Delete dimension")').click();
  assert.equal(await v.evaluate(() => plumb.model.dims.length), 1);
  assert.equal(await v.evaluate(() => plumb.model.dims[0].b.x), 60, 'the designer’s is the one left');
  // tape guides: "Delete all my measurements"
  await v.evaluate(() => { const V = plumb.view.camera.position.constructor; plumb.begin('g'); plumb.model.guides.push({ type: 'point', p: new V(10, 10, 0) }); plumb.changed(null); });
  await v.mouse.click(300, 200, { button: 'right' });
  await v.locator('.menu button:has-text("Delete all my measurements")').click();
  assert.equal(await v.evaluate(() => plumb.model.guides.length), 0);
  assert.equal(await v.evaluate(() => plumb.model.dims.length), 1);
  await v.close(); await t.page.close();
});

test('a viewer page older than the designer’s Plumb still shows the model, and says it is out of date', async () => {
  const t = await app.open(); const link = await ownerWithShare(t);
  // the designer's Plumb moves to a newer file format than this viewer knows
  await t.page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('plumb-mem:share:')) { const s = JSON.parse(localStorage.getItem(k)); if (!s) continue; const d = JSON.parse(s.data); d.format = 99; d.futureThing = { x: 1 }; s.data = JSON.stringify(d); localStorage.setItem(k, JSON.stringify(s)); } });
  const { v, errors } = await openViewer(t, link);
  assert.equal(await v.evaluate(() => plumb.model.root.mesh.f.size), 6, 'the model came through');
  await v.waitForTimeout(1500);
  assert.match(await v.evaluate(() => document.body.innerText), /viewer page is older/);
  assert.deepEqual(errors, []);
  await v.close(); await t.page.close();
});

test('a sharing server that stops answering: the designer is told how to restart it, and a reviewer is told what’s wrong', async () => {
  const t = await app.open();
  await t.page.evaluate(() => localStorage.setItem('plumb-share-config', JSON.stringify({ url: 'http://127.0.0.1:9', key: 'pub', viewer: location.href.split('#')[0] })));
  const r = await t.page.evaluate(() => plumb.sharing.keepAwake()); assert.equal(r.ok, false);
  await t.page.waitForTimeout(200);
  assert.match(await t.page.evaluate(() => document.body.innerText), /sharing server isn’t answering.*Restore project/s);
  const v = await t.page.context().newPage(); const errors = []; v.on('pageerror', (e) => errors.push(e.message));
  await v.goto(t.page.url().split('#')[0] + '#share=abcdefghijklmnopqrstuv&sb=' + encodeURIComponent('http://127.0.0.1:9') + '&k=pub');
  await v.waitForTimeout(4000);
  assert.match(await v.evaluate(() => document.body.innerText), /sharing server isn’t answering. Let the designer know/);
  assert.deepEqual(errors, []);
  await v.close(); await t.page.close();
});
