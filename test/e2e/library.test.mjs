// Components library: construction kit seeding, and upgrading an older library.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './harness.mjs';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.stop(); });

test('a new library gets the starter objects and the construction kit', async () => {
  const t = await app.open(); const { page } = t;
  const L = await page.evaluate(() => JSON.parse(localStorage.getItem('plumb-library')));
  assert.ok(L.items.some((i) => i.id === 'starter-bench'));
  assert.ok(L.items.filter((i) => i.id.startsWith('kit-')).length >= 80);
  for (const c of ['lumber', 'sheet', 'masonry', 'footing', 'hardware', 'steel', 'site']) assert.ok(L.schema.cats.some((x) => x.id === c), c);
  await page.close();
});

test('an older library keeps its items and gains the kit without re-adding deleted starters', async () => {
  const t = await app.open(); const { page } = t;
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('plumb-library', JSON.stringify({ app: 'plumb-library', format: 1, seeded: true, plants: [], items: [{ id: 'mine', name: 'My thing', cat: 'other' }], plantInfo: {} })); });
  await page.reload(); await page.waitForFunction(() => window.plumb && window.plumb.view); await page.waitForTimeout(2500);
  const L = await page.evaluate(() => JSON.parse(localStorage.getItem('plumb-library')));
  assert.equal(L.seedVer, 2);
  assert.ok(L.items.some((i) => i.id === 'mine'), 'user item kept');
  assert.ok(!L.items.some((i) => i.id === 'starter-bench'), 'deleted starter not re-added');
  assert.ok(L.items.filter((i) => i.id.startsWith('kit-')).length >= 80);
  await page.close();
});

test('a kit component places into a model', async () => {
  const t = await app.open(); const { page } = t;
  await t.emptyModel();
  const n = await page.evaluate(() => plumb.model.root.insts.length);
  await page.locator('#sec-plants summary').click(); await page.waitForTimeout(300);
  await page.locator('#mplants [data-tab="objects"]').click(); await page.waitForTimeout(300);
  await page.locator('#mplants .cp-cat').selectOption('hardware'); await page.waitForTimeout(300);
  await page.locator('[data-item="kit-hanger-2x8"]').click(); await page.waitForTimeout(300);
  const r = await page.evaluate(() => plumb.view.renderer.domElement.getBoundingClientRect());
  await t.click({ x: r.left + r.width / 2, y: r.top + r.height / 2 }); await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => plumb.model.root.insts.length), n + 1);
  assert.match(await page.evaluate(() => plumb.model.def(plumb.model.root.insts.at(-1).def).name), /Joist hanger/);
  await page.close();
});
