// The Site Analyst from the Project space, against a stand-in for Claude (no key, no network).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './harness.mjs';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.stop(); });
const shot = async (page, name) => { if (process.env.PLUMB_SHOTS) await page.screenshot({ path: `${process.env.PLUMB_SHOTS}/${name}.png` }); };

test('ask the Site Analyst for a site brief, send it back, approve it', async () => {
  const { page, errors } = await app.open({ features: { crew: true, projectSpace: true } });
  await page.evaluate(() => {
    plumb.model.settings.site = { name: 'Keizer', lat: 44.9901, lon: -123.0262, zone: '8b', tz: -8, dst: true, north: 0 };
    window.__sent = [];
    let n = 0;
    window.__plumbCrewTransport = async (body) => {
      window.__sent.push(body); n++;
      await new Promise((r) => setTimeout(r, 300));
      const brief = n === 1
        ? '## Location and climate\nKeizer, zone **8b**. Wet winters, dry summers.\n\n## Sun and orientation\n- Summer noon sun is high in the south.\n- Winter sun stays low.'
        : '## Sun and orientation\nAfternoon sun reaches the back yard from the south-west after 2 PM in summer.';
      return { ok: true, status: 200, body: { stop_reason: 'tool_use', usage: { input_tokens: 4000, output_tokens: 900 },
        content: [{ type: 'tool_use', id: 'tu' + n, name: 'submit_site_brief', input: { brief, gaps: ['No property survey in the project'], questions: ['Is the big oak staying?'] } }] } };
    };
  });
  await page.click('[data-mode="project"]');
  await page.waitForSelector('#ps-ask-brief');
  assert.match(await page.textContent('.ps-ask'), /Sonnet 5\.5, stops at \$2\.00/);
  await page.click('#ps-ask-brief');
  await page.waitForSelector('.ps-working'); await shot(page, 'crew-working');
  await page.waitForSelector('.ps-card .ps-brief');
  const card = page.locator('.ps-card');
  assert.equal(await card.count(), 1);
  assert.match(await card.locator('.ps-from').textContent(), /^From the Survey Room · ready /);
  assert.match(await card.locator('.ps-brief h4').first().textContent(), /Location and climate/);
  assert.equal(await card.locator('.ps-brief strong').textContent(), '8b');
  assert.match(await card.textContent(), /Missing before design[\s\S]*No property survey[\s\S]*Questions for you[\s\S]*big oak/);
  assert.match(await page.textContent('.ps-costline'), /Crew API cost on this project: \$0\.02/);
  const sent = await page.evaluate(() => window.__sent[0]);
  assert.equal(sent.model, 'claude-sonnet-5-5'); assert.match(sent.messages[0].content, /Keizer/);
  await shot(page, 'crew-brief');

  // Revise: the Site Analyst picks it straight back up with the note
  await card.getByRole('button', { name: 'Revise' }).click();
  await card.locator('textarea').fill('More on afternoon sun in the back yard');
  await card.getByRole('button', { name: 'Send back' }).click();
  await page.waitForFunction(() => window.__sent.length === 2);
  assert.match(await page.evaluate(() => window.__sent[1].messages[0].content), /More on afternoon sun/);
  await page.waitForSelector('.ps-card .ps-brief');
  assert.match(await page.locator('.ps-card .ps-brief').textContent(), /after 2 PM/);

  await page.locator('.ps-card').getByRole('button', { name: 'Approve' }).click();
  assert.equal(await page.locator('.ps-card').count(), 0);
  const t = await page.evaluate(() => { const t = plumb.model.tasks[0]; return { status: t.status, runs: t.log.filter((e) => e.action === 'run').length, cost: t.cost.length, gated: t.gated }; });
  assert.deepEqual(t, { status: 'approved', runs: 2, cost: 2, gated: false });
  await page.locator('.ps-task summary').click();
  assert.match(await page.textContent('.ps-task'), /Site Analyst worked on it · \$0\.02 API cost[\s\S]*Etienne sent it back: “More on afternoon sun/);
  await shot(page, 'crew-after');

  // Crew settings opens; with the crew off, nobody can be asked
  await page.click('#ps-crew-settings'); assert.match(await page.textContent('.modal'), /Most one job may spend/);
  // a message shown while a window is open is on top of it, not hidden behind it
  await page.evaluate(() => plumb.ui.toast('Visible over windows'));
  const onTop = await page.evaluate(() => { const t = [...document.querySelectorAll('.toast')].find((x) => x.textContent.includes('Visible over windows')); t.parentElement.style.pointerEvents = 'auto'; t.style.pointerEvents = 'auto'; const r = t.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return t.contains(hit); });
  assert.equal(onTop, true);
  await page.selectOption('#cs-model', 'claude-haiku-5-5'); await page.click('.modal [data-x]');
  assert.match(await page.textContent('.ps-ask'), /Haiku 5\.5/);
  await page.click('.ps-crew'); await page.waitForTimeout(100);
  assert.equal(await page.locator('.ps-ask').count(), 0);
  assert.equal(await page.locator('.ps-task').count(), 1, 'the work is still there');
  assert.deepEqual(errors, []);
});

test('a failed call is reported, and the job can be run again', async () => {
  const { page, errors } = await app.open({ features: { crew: true, projectSpace: true } });
  await page.evaluate(() => { window.__plumbCrewTransport = async () => ({ ok: false, status: 401, error: 'invalid x-api-key' }); });
  await page.click('[data-mode="project"]');
  await page.waitForSelector('#ps-ask-brief'); await page.click('#ps-ask-brief');
  await page.waitForSelector('[data-run-again]', { state: 'attached' });
  await page.locator('.ps-task summary').click(); assert.ok(await page.locator('[data-run-again]').isVisible());
  assert.match(await page.textContent('.toast-wrap, body'), /couldn’t finish: invalid x-api-key/);
  assert.equal(await page.locator('.ps-card').count(), 0);
  assert.deepEqual(errors, []);
});
