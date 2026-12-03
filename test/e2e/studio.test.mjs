// The Project space desk card: sample tasks, Approve / Revise / Talk it through, and click-through to sources.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './harness.mjs';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.stop(); });
const shot = async (page, name) => { if (process.env.PLUMB_SHOTS) await page.screenshot({ path: `${process.env.PLUMB_SHOTS}/${name}.png` }); };

test('the desk card: sample tasks, decisions, and tracing an invoice back', async () => {
  const { page, errors } = await app.open({ features: { crew: true, projectSpace: true } });
  await page.click('[data-mode="project"]');
  assert.equal(await page.evaluate(() => plumb.mode), 'project');
  assert.match(await page.textContent('#project-space'), /Nothing is waiting on you/);
  // File › Add sample desk tasks appears only in the Project space
  await page.click('[data-mode="model"]'); await page.click('[data-cmd="file-menu"]');
  assert.equal(await page.getByText('Add sample desk tasks').count(), 0, 'not offered outside the Project space');
  await page.keyboard.press('Escape'); await page.click('[data-mode="project"]');
  await page.click('[data-cmd="file-menu"]'); await page.getByText('Add sample desk tasks').click();
  await page.getByRole('button', { name: 'Add samples' }).click(); await page.waitForTimeout(100);
  const cards = page.locator('.ps-card');
  assert.equal(await cards.count(), 2);
  // newest first: the invoice was put on the desk last
  assert.match(await cards.nth(0).textContent(), /invoice/);
  assert.match(await cards.nth(0).locator('.ps-from').textContent(), /^From Books · ready /);
  assert.match(await cards.nth(1).locator('.ps-from').textContent(), /^From the Design Studio · ready /);
  for (let i = 0; i < 2; i++) assert.deepEqual(await cards.nth(i).locator('.ps-actions button').allTextContents(), ['Approve', 'Revise', 'Talk it through']);
  const lines = await cards.nth(0).locator('.ps-line span:first-child').allTextContents();
  assert.ok(lines.includes('Design time, 6.5 h → timesheet'), lines.join(' | '));
  assert.ok(lines.includes('Flagstone patio, 400 sq ft → Models'));
  assert.equal(await page.locator('.project-space .badge, .project-space .count').count(), 0);
  await shot(page, 'desk');

  // an invoice line clicks through to its source
  await cards.nth(0).locator('.ps-line', { hasText: 'Design time' }).click();
  assert.match(await page.textContent('.modal'), /Timesheet · Design time[\s\S]*6\.5/);
  await shot(page, 'timesheet');
  await page.keyboard.press('Escape');
  await cards.nth(0).locator('.ps-line', { hasText: 'Flagstone' }).click(); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => plumb.mode), 'model');
  await page.click('[data-mode="project"]');

  // the concept's preview opens its model
  await page.locator('.ps-card').nth(1).locator('[data-open="model"]').click(); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => plumb.mode), 'model');
  await page.click('[data-mode="project"]');

  // Talk it through: a note thread on the task
  const concept = page.locator('.ps-card').nth(1);
  await concept.getByRole('button', { name: 'Talk it through' }).click();
  await concept.locator('textarea').fill('Could the terrace sit a little further east?');
  await concept.getByRole('button', { name: 'Add note' }).click();
  assert.match(await page.locator('.ps-card').nth(1).textContent(), /Could the terrace sit a little further east\?/);
  await shot(page, 'talk');

  // Revise needs a note, then the task leaves the desk
  await page.locator('.ps-card').nth(1).getByRole('button', { name: 'Revise' }).click();
  await page.locator('.ps-card').nth(1).getByRole('button', { name: 'Send back' }).click();
  assert.equal(await page.locator('.ps-card').count(), 2, 'an empty revise note is refused');
  await page.locator('.ps-card').nth(1).locator('textarea').fill('Go warmer on the planting');
  await page.locator('.ps-card').nth(1).getByRole('button', { name: 'Send back' }).click();
  assert.equal(await page.locator('.ps-card').count(), 1);

  // Approve
  await page.locator('.ps-card').getByRole('button', { name: 'Approve' }).click();
  assert.equal(await page.locator('.ps-card').count(), 0);
  assert.match(await page.textContent('#project-space'), /Nothing is waiting on you/);
  const st = await page.evaluate(() => plumb.model.tasks.map((t) => [t.kind, t.status, t.log.at(-1).by]));
  assert.deepEqual(st.sort(), [['concept-send', 'revise', 'etienne'], ['invoice', 'approved', 'etienne']]);
  assert.match(await page.textContent('.ps-others'), /Sent back to revise[\s\S]*|Approved/);

  // the crew switch hides and deletes nothing
  await page.click('.ps-crew'); await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => plumb.model.settings.crew), false);
  assert.equal(await page.locator('.ps-task').count(), 2);
  await shot(page, 'after');

  // decisions are saved with the project
  const saved = await page.evaluate(() => JSON.parse(JSON.stringify(plumb.model.serialize())).tasks.length);
  assert.equal(saved, 2);
  assert.deepEqual(errors, []);
});
