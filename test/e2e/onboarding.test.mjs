// First steps: the share-link name prompt, welcome slides and tour; Plumb's welcome window and tutorial tour.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './harness.mjs';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.stop(); });

const tourTitle = (p) => p.locator('.tour-card h3').textContent();
const waitTitle = (p, re, ms = 8000) => p.waitForFunction((src) => new RegExp(src).test(document.querySelector('.tour-card h3')?.textContent || ''), re.source, { timeout: ms });

test('a share link asks for a name first, then shows five welcome slides and a guided tour', async () => {
  const t = await app.open(); const { page } = t;
  await page.evaluate(() => localStorage.setItem('plumb-share-config', JSON.stringify({ url: 'memory', key: 'local', viewer: location.href.split('#')[0] })));
  await t.emptyModel(); await t.box();
  await page.locator('[data-cmd="share"]').click(); await page.locator('[data-create]').click(); await page.waitForTimeout(800);
  const link = await page.locator('#sh-link').inputValue(); await page.locator('.modal [data-x]').click();
  await page.evaluate(() => { localStorage.removeItem('plumb-viewer-name'); localStorage.removeItem('plumb-viewer-onboarded'); });
  const v = await page.context().newPage(); const errors = []; v.on('pageerror', (e) => errors.push(e.message));
  await v.setViewportSize({ width: 1440, height: 900 }); await v.goto(link);
  // the name: required, and Escape or clicking outside doesn't skip it
  await v.waitForSelector('#ask-name', { timeout: 30000 });
  await v.keyboard.press('Escape'); await v.mouse.click(20, 880); assert.equal(await v.locator('#ask-name').count(), 1);
  await v.locator('.name-form button').click(); assert.equal(await v.locator('#ask-name').count(), 1, 'an empty name isn’t accepted');
  await v.locator('#ask-name').fill('Ann Lee'); await v.locator('#ask-name').press('Enter');
  assert.equal(await v.evaluate(() => localStorage.getItem('plumb-viewer-name')), 'Ann Lee');
  // the designer sees the name, not "Guest"
  await page.waitForFunction(() => [...plumb.sharing.room.peers.values()].some((p) => p.name === 'Ann Lee'), null, { timeout: 15000 });
  // five slides
  await v.waitForSelector('.slides');
  const titles = [];
  for (let i = 0; i < 5; i++) { titles.push(await v.locator('.slide-text h2').textContent()); await v.locator('.slides [data-next]').click(); }
  assert.deepEqual(titles, ['Welcome', 'Look around', 'Measure and hide', 'Comment on anything', 'Chat and see each other']);
  // the tour: turning the model moves it on by itself
  await waitTitle(v, /Turn the model/);
  const b = await v.locator('#view').boundingBox();
  await v.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await v.mouse.down(); await v.mouse.move(b.x + b.width / 2 + 160, b.y + b.height / 2 + 40, { steps: 8 }); await v.mouse.up();
  await waitTitle(v, /Standard views/);
  await v.locator('.tour-card [data-next]').click(); await v.locator('.tour-card [data-next]').click(); await v.locator('.tour-card [data-next]').click();
  assert.equal(await tourTitle(v), 'Leave a comment');
  await v.keyboard.press('n'); await waitTitle(v, /All the comments/);
  while (await v.locator('.tour-card').count()) await v.locator('.tour-card [data-next]').click();
  assert.equal(await v.evaluate(() => document.body.classList.contains('touring')), false);
  // it doesn't come back next time; Help offers it again
  const v2 = await page.context().newPage(); await v2.goto(link); await v2.waitForFunction(() => window.plumbViewer?.version > 0, null, { timeout: 30000 }); await v2.waitForTimeout(800);
  assert.equal(await v2.locator('.slides, #ask-name').count(), 0);
  await v2.locator('[data-cmd="help"]').click(); await v2.locator('[data-a="tour"]').click();
  await waitTitle(v2, /Turn the model/);
  assert.deepEqual(errors, []);
  await v2.close(); await v.close(); await page.close();
});

test('first launch: the welcome window opens the tutorial project and its hands-on tour', async () => {
  const t = await app.open({ firstRun: true }); const { page } = t;
  await page.waitForSelector('.welcome-card', { timeout: 5000 });
  assert.equal(await page.locator('.welcome-card').count(), 3);
  await page.locator('[data-a="tutorial"]').click();
  await waitTitle(page, /Welcome to the tutorial/);
  assert.equal(await page.evaluate(() => plumb.model.settings.name), 'Plumb tutorial');
  assert.equal(await page.evaluate(() => plumb.model.modelEntry().name), 'Your turn');
  await page.locator('.tour-card [data-next]').click(); await page.locator('.tour-card [data-next]').click();
  await waitTitle(page, /Draw a rectangle/);
  // draw a rectangle on the ground, then pull it up
  await page.evaluate(() => { plumb.view.setView('iso'); }); await page.waitForTimeout(600);
  await t.click(await t.modelPt(0, 0, 0)); await t.click(await t.modelPt(240, 100, 0));
  await waitTitle(page, /Pull it up/);
  await t.click(await t.modelPt(120, 50, 0)); const top = await t.modelPt(120, 50, 0); await t.hover({ x: top.x, y: top.y - 80 }); await page.keyboard.type("8'"); await page.keyboard.press('Enter');
  await waitTitle(page, /Look around/);
  await page.evaluate(() => plumb.view.setView('top')); await waitTitle(page, /Paint it/);
  for (let i = 0; i < 3; i++) await page.locator('.tour-card [data-next]').click();
  await waitTitle(page, /Drawings/); await page.locator('[data-mode="drawings"]').click();
  await waitTitle(page, /Sheets/); await page.locator('[data-mode="sheets"]').click();
  await waitTitle(page, /Share with clients/, 15000); // the Sheets switch can be slow when the machine is busy
  assert.equal(await page.evaluate(() => plumb.mode), 'model', 'back in Models to show Share');
  await page.locator('.tour-card [data-next]').click(); await page.locator('.tour-card [data-next]').click();
  assert.equal(await page.locator('.tour-card').count(), 0);
  // the welcome doesn't come back on its own
  await page.reload(); await page.waitForFunction(() => window.plumb?.view); await page.waitForTimeout(1200);
  assert.equal(await page.locator('.welcome').count(), 0);
  assert.deepEqual(t.errors, []);
  await page.close();
});

test('Help offers the intro video, the tutorial and the welcome again', async () => {
  const t = await app.open(); const { page } = t;
  await page.locator('[data-cmd="help"]').click();
  assert.equal(await page.locator('.help-actions .btn').count(), 3);
  await page.locator('[data-h="video"]').click();
  // (there's no video file in the test build: the window says so instead of showing a broken player)
  await page.waitForFunction(() => { const v = document.querySelector('.intro-video'); return v && (v.readyState > 0 || !document.querySelector('.intro-miss').hidden); }, null, { timeout: 10000 });
  await page.locator('.modal [data-x]').click();
  await page.locator('[data-cmd="help"]').click(); await page.locator('[data-h="welcome"]').click();
  assert.equal(await page.locator('.welcome-card').count(), 3);
  await page.close();
});
