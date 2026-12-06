// Sheets: views and drawings can be typed Plan / Section / Elevation / Detail (none by default) and numbered per sheet;
// a typed one gets a US-style view title: drawing number over sheet number in a split bubble, title on a line, scale.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './harness.mjs';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.stop(); });
const shot = async (page, name) => { if (process.env.PLUMB_SHOTS) await page.screenshot({ path: `${process.env.PLUMB_SHOTS}/${name}.png` }); };

// a new sheet with two drawings on it, the first selected
async function setup(page) {
  await page.evaluate(() => plumb.ui.setMode('sheets')); await page.waitForTimeout(800);
  await page.evaluate(() => {
    const S = plumb.sheets; S.addPage(); const p = S.page(); p.number = 'A-301'; const dw = plumb.model.drawings[0];
    const mk = (x, cap) => ({ id: 'w' + Math.random().toString(36).slice(2, 8), type: 'drawing', x, y: 1, w: 4, h: 3, drawingId: dw.id, scale: 96, cx: 0, cy: 0, hidden: [], frame: true, caption: cap });
    S.begin('t'); p.items.push(mk(0.8, 'Deck framing'), mk(5.5, 'Rail post')); S.sel = new Set([p.items[0].id]); S.done(true); S.renderPanel();
  });
  await page.waitForTimeout(500);
}
const svgText = (page) => page.evaluate(() => plumb.sheets.svg.textContent);

test('drawings on sheets start untyped, with their plain caption', async () => {
  const { page, errors } = await app.open(); await setup(page);
  assert.equal(await page.locator('[data-vtype]').inputValue(), '', 'None by default');
  assert.equal(await page.locator('[data-vnum]').count(), 0, 'no number until typed');
  const t = await svgText(page); assert.match(t, /DECK FRAMING/); assert.doesNotMatch(t, /SCALE:/);
  assert.deepEqual(errors, []);
});

test('typing a drawing numbers it and gives it a view title; numbers are per sheet, editable, and duplicates are flagged', async () => {
  const { page, errors } = await app.open(); await setup(page);
  await page.selectOption('[data-vtype]', 'section'); await page.waitForTimeout(300);
  let it = await page.evaluate(() => { const i = plumb.sheets.page().items[0]; return { vtype: i.vtype, vnum: i.vnum }; });
  assert.deepEqual(it, { vtype: 'section', vnum: '1' });
  let t = await svgText(page);
  assert.match(t, /DECK FRAMING/); assert.match(t, /SCALE: 1\/8″ = 1′-0″/i);
  // the view title's bubble holds the view number alone (no sheet number: that's for callouts)
  const bubble = await page.evaluate(() => [...plumb.sheets.svg.querySelectorAll('text')].filter((t) => t.textContent === '1').length);
  assert.ok(bubble >= 1);
  // the bubble: a circle with a line across it, and a heavier title line running out of it
  const shapes = await page.evaluate(() => ({ circles: plumb.sheets.svg.querySelectorAll('circle').length }));
  assert.ok(shapes.circles >= 1);
  await shot(page, 'viewtitle');
  // the second one, typed, gets 2
  await page.evaluate(() => { const S = plumb.sheets; S.sel = new Set([S.page().items[1].id]); S.renderPanel(); });
  await page.selectOption('[data-vtype]', 'detail'); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => plumb.sheets.page().items[1].vnum), '2');
  // renumber it to 1: warned as a duplicate
  await page.fill('[data-vnum]', '1'); await page.dispatchEvent('[data-vnum]', 'change'); await page.waitForTimeout(200);
  assert.match(await page.evaluate(() => document.body.innerText), /Number 1 is used twice on this sheet/);
  // a duplicate (⌘D) of a typed drawing gets the next free number
  await page.evaluate(() => { const S = plumb.sheets; S.sel = new Set([S.page().items[0].id]); S.duplicateSel(); });
  assert.equal(await page.evaluate(() => plumb.sheets.page().items.at(-1).vnum), '2');
  // duplicates get a red ring on the sheet (on screen only)
  assert.equal(await page.evaluate(() => plumb.sheets.svg.querySelectorAll('.dup-ring').length), 2);
  // a blank sheet number falls back to the sheet's position, and the panel says so
  await page.evaluate(() => { const S = plumb.sheets; S.begin('n'); S.page().number = ''; S.sel.clear(); S.done(true); S.render(true); S.renderPanel(); }); await page.waitForTimeout(300);
  assert.match(await page.evaluate(() => document.body.innerText), /No number: the title block and callouts use its position/);
  assert.equal(await page.evaluate(() => plumb.sheets.ctx(plumb.sheets.page(), plumb.sheets.pageIdx).sheetNo), await page.evaluate(() => String(plumb.sheets.pageIdx + 1)));
  // back to None: plain caption again, number gone
  await page.evaluate(() => { const S = plumb.sheets; S.sel = new Set([S.page().items[0].id]); S.renderPanel(); });
  await page.selectOption('[data-vtype]', ''); await page.waitForTimeout(200);
  it = await page.evaluate(() => { const i = plumb.sheets.page().items[0]; return [i.vtype ?? null, i.vnum ?? null]; });
  assert.deepEqual(it, [null, null]);
  // undo brings the type back
  await page.evaluate(() => plumb.undo()); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => plumb.sheets.page().items[0].vtype), 'section');
  assert.deepEqual(errors, []);
});

test('model views can be typed too', async () => {
  const { page, errors } = await app.open();
  await page.evaluate(() => plumb.ui.setMode('sheets')); await page.waitForTimeout(800);
  const r = await page.evaluate(() => {
    const S = plumb.sheets; S.pageIdx = S.doc.pages.findIndex((pg) => pg.items.some((x) => x.type === 'view')); S.render(true);
    const v = S.page().items.find((x) => x.type === 'view'); S.sel = new Set([v.id]); S.renderPanel(); return { has: !!document.querySelector('[data-vtype]') };
  });
  assert.ok(r.has);
  await page.selectOption('[data-vtype]', 'elevation'); await page.waitForTimeout(300);
  const out = await page.evaluate(() => { const S = plumb.sheets; const v = S.page().items.find((x) => x.type === 'view'); return { vnum: v.vnum, txt: S.svg.textContent.includes('SCALE:') }; });
  assert.equal(out.vnum, '1'); assert.ok(out.txt);
  assert.deepEqual(errors, []);
});

test('title blocks say what paper to print on; older title blocks get it next to their scale, once', async () => {
  const { page, errors } = await app.open();
  await page.evaluate(() => plumb.ui.setMode('sheets')); await page.waitForTimeout(800);
  assert.match(await page.evaluate(() => plumb.sheets.svg.textContent), /Print on 11 × 17/);
  // a sheet on 24 × 36 says so
  await page.evaluate(() => { const S = plumb.sheets; S.begin('p'); S.page().size = 'archD'; S.done(true); S.render(true); }); await page.waitForTimeout(400);
  assert.match(await page.evaluate(() => plumb.sheets.svg.textContent), /Print on 24 × 36/);
  // a title block from before: its scale text gains the paper, once
  const r = await page.evaluate(() => {
    const S = plumb.sheets; const d = S.doc; delete d.paperNoted; for (const it of d.template.items) if (it.text) it.text = it.text.replace(/\s*·?\s*Print on \{Paper\}/g, '').replace(/\nPrint on \{Paper\}/g, '');
    S.refresh(); const once = d.template.items.filter((it) => /\{Paper\}/.test(it.text || '')).length;
    for (const it of d.template.items) if (it.text) it.text = it.text.replace(/\nPrint on \{Paper\}/g, ''); S.refresh(); // edited out by the user: stays out
    return { once, after: d.template.items.filter((it) => /\{Paper\}/.test(it.text || '')).length, flag: d.paperNoted };
  });
  assert.deepEqual(r, { once: 1, after: 0, flag: true });
  assert.deepEqual(errors, []);
});

test('Move to sheet keeps a view’s id and place; a number taken there is renumbered; cut and paste keeps the id too', async () => {
  const { page, errors } = await app.open(); await setup(page);
  await page.evaluate(() => { const S = plumb.sheets; const [a, b] = S.page().items.slice(-2); a.vtype = 'detail'; a.vnum = '1'; b.vtype = 'detail'; b.vnum = '2'; S.render(true); });
  const id = await page.evaluate(() => plumb.sheets.page().items.at(-2).id);
  // a third sheet that already has a "1"
  await page.evaluate(() => { const S = plumb.sheets; const here = S.pageIdx; S.addPage(); S.begin('x'); S.page().items.push({ id: 'wother', type: 'drawing', x: 1, y: 1, w: 2, h: 2, drawingId: plumb.model.drawings[0].id, scale: 96, cx: 0, cy: 0, hidden: [], vtype: 'plan', vnum: '1' }); S.done(true); S.pageIdx = here; S.render(true); });
  await page.evaluate((id) => { const S = plumb.sheets; S.sel = new Set([id]); S.renderPanel(); }, id);
  await page.click('[data-cmd="moveto"]'); await page.waitForTimeout(200);
  const dest = await page.evaluate(() => plumb.sheets.doc.pages.length - 1);
  await page.selectOption('#mv-to', String(dest)); await page.click('.modal [data-ok]'); await page.waitForTimeout(300);
  const r = await page.evaluate((id) => { const S = plumb.sheets; const it = S.page().items.find((i) => i.id === id); return { on: S.pageIdx, found: !!it, x: it?.x, vnum: it?.vnum, leftBehind: S.doc.pages.some((p, i) => i !== S.pageIdx && p.items.some((x) => x.id === id)) }; }, id);
  assert.deepEqual(r, { on: dest, found: true, x: 0.8, vnum: '2', leftBehind: false });
  // undo puts it back
  await page.evaluate(() => plumb.undo()); await page.waitForTimeout(200);
  assert.equal(await page.evaluate((id) => plumb.sheets.doc.pages.findIndex((p) => p.items.some((x) => x.id === id)), id), dest - 1);
  // cut and paste on another sheet keeps the id; pasting a copy while the original exists gets a new one
  await page.evaluate((id) => { const S = plumb.sheets; S.pageIdx = S.doc.pages.findIndex((p) => p.items.some((x) => x.id === id)); S.sel = new Set([id]); S.copySel(); S.deleteSel(); S.pageIdx = 0; S.render(true); S.paste(); }, id);
  assert.equal(await page.evaluate((id) => plumb.sheets.doc.pages[0].items.some((x) => x.id === id), id), true, 'cut + paste keeps the id');
  await page.evaluate(() => plumb.sheets.paste());
  assert.equal(await page.evaluate((id) => plumb.sheets.doc.pages[0].items.filter((x) => x.id === id).length, id), 1, 'a second paste is a new item');
  assert.deepEqual(errors, []);
});
