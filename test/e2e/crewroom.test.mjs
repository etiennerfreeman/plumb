// The Crew window: chat with the company crew, crew members asking each other, thinking, the activity log,
// the budget caps and the 3-question limit, against a stand-in for Claude (no key, no network).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './harness.mjs';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.stop(); });
const shot = async (page, name) => { if (process.env.PLUMB_SHOTS) await page.screenshot({ path: `${process.env.PLUMB_SHOTS}/${name}.png` }); };

// a stand-in Claude that plays each member from the role line in its instructions
async function stubCrew(page, opts = {}) {
  await page.evaluate((o) => {
    window.__sent = [];
    const who = (body) => /You are the in-app (.+?)\. Your handover/.exec(body.system[1].text)[1];
    window.__plumbCrewTransport = async (body) => {
      window.__sent.push(JSON.parse(JSON.stringify(body)));
      await new Promise((r) => setTimeout(r, 120));
      const me = who(body); const last = body.messages.at(-1);
      const usage = { input_tokens: 3000, output_tokens: 400, cache_read_input_tokens: 9000 };
      const think = { type: 'thinking', thinking: `${me} weighs the question.`, signature: 'sig-' + me };
      // the COO, asked on the Floor, checks with the Plumb developer once (or keeps asking, to test the limit)
      if (me === 'COO' && typeof last.content === 'string' && /file format/i.test(last.content)) {
        return { ok: true, body: { usage, content: [think, { type: 'tool_use', id: 'ask1', name: 'ask_crew_member', input: { to: 'dev-plumb', question: 'Does the room move need a file format bump?' } }] } };
      }
      if (me === 'COO' && o.greedy && Array.isArray(last.content) && last.content[0]?.type === 'tool_result' && !last.content[0].is_error) {
        return { ok: true, body: { usage, content: [{ type: 'tool_use', id: 'ask' + Math.random(), name: 'ask_crew_member', input: { to: 'dev-studio', question: 'And you?' } }] } };
      }
      if (me === 'COO' && Array.isArray(last.content) && last.content[0]?.type === 'tool_result') {
        return { ok: true, body: { usage, content: [think, { type: 'text', text: `Checked with Dev Plumb: ${last.content[0].content}` }] } };
      }
      return { ok: true, body: { usage, content: [think, { type: 'text', text: `${me} here. **Noted.**` }] } };
    };
  }, opts);
}
const send = async (page, text) => { await page.fill('.crew-compose textarea', text); await page.keyboard.press('Enter'); };

test('talk with a crew member: their reply, its thinking, its cost; it’s kept for next time', async () => {
  const { page, errors } = await app.open({ features: { crew: true, projectSpace: true } }); await stubCrew(page);
  await page.click('[data-cmd="crew"]'); await page.waitForSelector('.crew-win');
  assert.equal(await page.locator('.crew-side .crew-item').count() >= 9, true, 'Floor, seven members and Activity');
  await page.click('[data-view="dm:dev-plumb"]');
  await send(page, 'Hi, how is Plumb doing?');
  await page.waitForFunction(() => document.querySelectorAll('.crew-msg').length === 2, null, { timeout: 10000 });
  assert.match(await page.textContent('.crew-msg:not(.me) .crew-text'), /Software Developer – Plumb here\. Noted\./);
  assert.equal(await page.locator('.crew-msg:not(.me) .crew-text strong').count(), 1, 'Markdown bold');
  assert.match(await page.textContent('.crew-msg:not(.me) .crew-think'), /weighs the question/);
  assert.match(await page.textContent('.crew-msg:not(.me) .crew-who'), /in-app crew.*\$0\.0[0-9]/s);
  // what went to Claude: the shared docs cached, the role and handover after, thinking on, the one tool
  const b = await page.evaluate(() => window.__sent[0]);
  assert.deepEqual(b.system[0].cache_control, { type: 'ephemeral' });
  assert.match(b.system[0].text, /<company_charter>[\s\S]*Undisclosed Society[\s\S]*<engineering_notes>/);
  assert.match(b.system[1].text, /in-app Software Developer – Plumb[\s\S]*<your_handover>[\s\S]*Handover: Software Developer – Plumb/);
  assert.deepEqual(b.thinking, { type: 'adaptive', display: 'summarized' });
  assert.deepEqual(b.tools.map((t) => t.name), ['ask_crew_member']);
  assert.deepEqual(b.messages, [{ role: 'user', content: 'Etienne: Hi, how is Plumb doing?' }]);
  await shot(page, 'crew-dm');
  // saved as company data, not in the project
  await page.evaluate(() => plumb.crewRoom.saveNow());
  assert.equal(await page.evaluate(() => JSON.stringify(plumb.model.serialize()).includes('how is Plumb doing')), false);
  await page.reload(); await page.waitForFunction(() => window.plumb?.view); await stubCrew(page);
  await page.click('[data-cmd="crew"]'); await page.click('[data-view="dm:dev-plumb"]');
  assert.equal(await page.locator('.crew-msg').count(), 2, 'still there after a reload');
  assert.deepEqual(errors, []);
  await page.close();
});

test('on the Floor the COO answers and checks with another member; that exchange is readable and logged', async () => {
  const { page, errors } = await app.open({ features: { crew: true, projectSpace: true } }); await stubCrew(page);
  await page.click('[data-cmd="crew"]');
  await send(page, 'What does moving to rooms mean for the file format?');
  await page.waitForFunction(() => [...document.querySelectorAll('.crew-msg:not(.me) .crew-text')].some((x) => /Checked with Dev Plumb/.test(x.textContent)), null, { timeout: 15000 });
  assert.match(await page.textContent('.crew-msgs'), /Checked with Dev Plumb: Software Developer – Plumb here/);
  // the COO's second request carried its first turn back unchanged (thinking included) with the answer
  const second = await page.evaluate(() => window.__sent.filter((b) => /in-app COO/.test(b.system[1].text))[1]);
  const asst = second.messages.at(-2); const res = second.messages.at(-1);
  assert.equal(asst.role, 'assistant'); assert.deepEqual(asst.content[0], { type: 'thinking', thinking: 'COO weighs the question.', signature: 'sig-COO' });
  assert.equal(res.content[0].type, 'tool_result'); assert.equal(res.content[0].tool_use_id, 'ask1');
  // the exchange between them
  await page.click('[data-view="pair:coo+dev-plumb"]');
  assert.match(await page.textContent('.crew-main header'), /COO ↔ Dev Plumb/);
  assert.equal(await page.locator('.crew-msg').count(), 2);
  assert.equal(await page.locator('.crew-compose').count(), 0, 'read-only for the Founder');
  await page.click('[data-view="activity"]');
  const log = await page.textContent('.crew-logs');
  assert.match(log, /COO asked Dev Plumb/); assert.match(log, /with you/);
  await shot(page, 'crew-activity');
  // @mentions pick who answers on the Floor
  await page.click('[data-view="floor"]'); await page.evaluate(() => { window.__sent = []; });
  await send(page, '@cdo and @ux plumb: quick hello');
  await page.waitForFunction(() => window.__sent.length === 2 && document.querySelectorAll('.crew-msg:not(.me)').length >= 3, null, { timeout: 10000 });
  assert.deepEqual(await page.evaluate(() => window.__sent.map((b) => /in-app (.+?)\. Your/.exec(b.system[1].text)[1])), ['CDO', 'UI/UX Designer – Plumb']);
  assert.deepEqual(errors, []);
  await page.close();
});

test('limits: 3 questions per exchange, the daily budget, the crew’s own share, and pause', async () => {
  const { page } = await app.open({ features: { crew: true, projectSpace: true } }); await stubCrew(page, { greedy: true });
  await page.click('[data-cmd="crew"]');
  await send(page, 'Plan the file format work');
  await page.waitForFunction(() => window.__sent.some((b) => b.messages.at(-1).content?.[0]?.is_error), null, { timeout: 20000 });
  const err = await page.evaluate(() => window.__sent.map((b) => b.messages.at(-1).content?.[0]).find((c) => c?.is_error).content);
  assert.match(err, /limit of 3 questions/);
  assert.equal(await page.evaluate(() => plumb.crewRoom.data.log.filter((e) => e.kind === 'ask').length), 3);
  // the crew's own time stops at its share, while the Founder can still talk
  await page.evaluate(() => { const r = plumb.crewRoom; r.setSettings({ crewCap: 0.01 }); r.addSpend('crew', 0.02); });
  assert.equal(await page.evaluate(() => plumb.crewRoom.ownTime()), null);
  await page.click('[data-view="dm:cdo"]'); await send(page, 'Still there?');
  await page.waitForFunction(() => document.querySelectorAll('.crew-msg:not(.me)').length === 1, null, { timeout: 10000 });
  // the whole budget, then pause
  await page.evaluate(() => { const r = plumb.crewRoom; r.setSettings({ dayCap: 0.05 }); r.addSpend('founder', 1); });
  await send(page, 'And now?');
  await page.waitForSelector('.crew-note', { timeout: 10000 });
  assert.match(await page.textContent('.crew-note'), /reached today’s \$0\.05 budget/);
  assert.match(await page.textContent('.crew-budget'), /Today \$\d+\.\d\d of \$0\.05/);
  await page.evaluate(() => { const r = plumb.crewRoom; r.setSettings({ dayCap: 50 }); });
  await page.click('.crew-switch'); assert.equal(await page.evaluate(() => plumb.crewRoom.settings.paused), true); await send(page, 'Hello?');
  await page.waitForFunction(() => /paused/.test(document.querySelectorAll('.crew-note')[1]?.textContent || ''), null, { timeout: 10000 });
  await page.close();
});

test('own time: a member checks in on their own; it goes to the activity log, on the crew’s share', async () => {
  const { page } = await app.open({ features: { crew: true, projectSpace: true } }); await stubCrew(page);
  await page.evaluate(async () => {
    window.__plumbCrewTransport = async () => ({ ok: true, body: { usage: { input_tokens: 2000, output_tokens: 50 }, content: [{ type: 'text', text: 'PASS' }] } });
    await plumb.crewRoom.ownTime();
  });
  const e = await page.evaluate(() => plumb.crewRoom.data.log.at(-1));
  assert.equal(e.kind, 'pass'); assert.equal(e.origin, 'crew'); assert.equal(e.from, 'coo');
  assert.ok(await page.evaluate(() => plumb.crewRoom.spentToday().crew > 0));
  assert.equal(await page.evaluate(() => Object.keys(plumb.crewRoom.data.threads).some((k) => k.startsWith('own:'))), false, 'no stray thread');
  await page.close();
});

test('a reply that hangs can be stopped or times out, your messages never wait behind the crew’s own talk, and quick messages get one answer', async () => {
  const { page, errors } = await app.open({ features: { crew: true, projectSpace: true } });
  await page.evaluate(() => {
    window.__sent = []; window.__hang = true;
    // the crew's own-time call and (while __hang) every call to the COO never answer
    window.__plumbCrewTransport = (body) => {
      window.__sent.push(body);
      const me = /You are the in-app (.+?)\. Your handover/.exec(body.system[1].text)[1];
      if (/own time/.test(JSON.stringify(body.messages)) || (me === 'COO' && window.__hang)) return new Promise(() => {});
      return new Promise((ok) => setTimeout(() => ok({ ok: true, body: { usage: { input_tokens: 100, output_tokens: 20 }, content: [{ type: 'text', text: `${me} answering ${body.messages.at(-1).content.split('\n\n').length} message(s).` }] } }), 150));
    };
  });
  // the crew's own time is stuck, but a chat with the CDO still gets its answer
  await page.evaluate(() => { plumb.crewRoom.data.rotation = 0; plumb.crewRoom.ownTime(); });
  await page.click('[data-cmd="crew"]'); await page.click('[data-view="dm:cdo"]');
  await send(page, 'One'); await send(page, 'Two'); await send(page, 'Three');
  // "One" is answered at once; "Two" and "Three", sent while that answer was coming, get one answer together
  await page.waitForFunction(() => document.querySelectorAll('.crew-msg:not(.me)').length >= 2, null, { timeout: 10000 });
  await page.waitForTimeout(800);
  const cdo = await page.$$eval('.crew-msg:not(.me) .crew-text', (xs) => xs.map((x) => x.textContent.trim()));
  assert.equal(cdo.length, 2, cdo.join(' | '));
  assert.deepEqual(await page.$$eval('.crew-msg .crew-text', (xs) => xs.map((x) => x.textContent.trim().slice(0, 20))), ['One', 'CDO answering 1 mess', 'Two', 'Three', 'CDO answering 2 mess'], 'each answer sits after what it read');
  assert.match(cdo[1], /answering 2 message/, `the second answer has read both: ${cdo.join(' | ')}`);
  // the COO hangs: Stop ends it, then "Ask COO to reply" tries again
  await page.click('[data-view="dm:coo"]'); await send(page, 'Are you there?');
  await page.waitForSelector('[data-stop]', { timeout: 5000 });
  assert.match(await page.textContent('.crew-typing'), /COO is thinking/);
  await page.click('[data-stop]');
  await page.waitForSelector('.crew-note', { timeout: 5000 });
  assert.match(await page.textContent('.crew-note'), /COO stopped/);
  await page.evaluate(() => { window.__hang = false; });
  await page.click('[data-again]');
  await page.waitForFunction(() => /COO answering/.test(document.querySelector('.crew-msgs').textContent), null, { timeout: 10000 });
  // a call that never answers times out on its own
  await page.evaluate(() => { window.__hang = true; plumb.crewRoom.callTimeout = 800; });
  await send(page, 'Hello again?');
  await page.waitForFunction(() => /didn’t answer in time/.test(document.querySelector('.crew-msgs').textContent), null, { timeout: 10000 });
  assert.deepEqual(errors, []);
  await page.close();
});

test('Settings opens on top of the Crew window and its changes apply', async () => {
  const { page } = await app.open({ features: { crew: true, projectSpace: true } });
  await page.click('[data-cmd="crew"]'); await page.click('#crew-settings');
  await page.waitForSelector('.crew-settings');
  // it's the topmost thing where it sits, so it can be clicked
  const top = await page.evaluate(() => { const b = document.querySelector('#cr-day').getBoundingClientRect(); const el = document.elementFromPoint(b.x + 5, b.y + 5); return el && el.id; });
  assert.equal(top, 'cr-day');
  await page.fill('#cr-day', '7'); await page.fill('#cr-own', '1.5'); await page.click('.crew-settings [data-x]');
  assert.deepEqual(await page.evaluate(() => [plumb.crewRoom.settings.dayCap, plumb.crewRoom.settings.crewCap]), [7, 1.5]);
  assert.match(await page.textContent('.crew-budget'), /of \$7\.00.*of \$1\.50/s);
  await page.close();
});
