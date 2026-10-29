// Sheets: project info typed in the side panel shows up in the title block.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './harness.mjs';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.stop(); });

const tbText = (page) => page.evaluate(() => [...plumb.sheets.stage.querySelectorAll('text')].map((t) => t.textContent).join(' | '));

test('project info typed in the panel appears in the title block, also after an undo', async () => {
  const t = await app.open(); const { page } = t;
  await page.evaluate(() => plumb.ui.setMode('sheets')); await page.waitForTimeout(1000);
  const client = page.locator('#sheet-info [data-info="client"]');
  await client.fill('Willzer Family'); await page.waitForTimeout(300);
  assert.match(await tbText(page), /Willzer Family/, 'first edit shows');
  // an undo (or opening a file) replaces the sheets document; the panel must keep editing the live one
  await page.evaluate(() => { plumb.sheets.begin('nudge'); plumb.sheets.page().items[0] && (plumb.sheets.page().items[0].x += 0.01); plumb.sheets.done(true); });
  await page.evaluate(() => { window.__d0 = plumb.model.doc; }); await page.mouse.click(700, 880); await page.evaluate(() => plumb.undo()); await page.waitForTimeout(300);
  assert.notEqual(await page.evaluate(() => window.__d0 === plumb.model.doc), true, 'undo really replaced the document');
  await page.locator('#sheet-info [data-info="project"]').fill('Backyard Retreat'); await page.waitForTimeout(300);
  assert.match(await tbText(page), /Backyard Retreat/, 'edit after undo shows');
  assert.equal(await page.evaluate(() => plumb.model.doc.info.project), 'Backyard Retreat');
  await page.close();
});

