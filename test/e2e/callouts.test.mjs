// Detail tags in Drawings: circle an area, place the bubble, link it to a view on a sheet (or place a new detail
// view). The bubble shows the view's number over its sheet number and keeps up with renumbering; "?" when unlinked or
// the view is gone; double-click jumps to the view; it isn't drawn inside the view it points to.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './harness.mjs';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.stop(); });
const shot = async (page, name) => { if (process.env.PLUMB_SHOTS) await page.screenshot({ path: `${process.env.PLUMB_SHOTS}/${name}.png` }); };
const typ = async (page, ...cmds) => { for (const c of cmds) { await page.evaluate((c) => plumb.drawings.submit(c), c); await page.waitForTimeout(80); } };

async function setup(page) {
  await page.evaluate(() => plumb.ui.setMode('drawings')); await page.waitForTimeout(600);
  await page.evaluate(() => { const ed = plumb.drawings; ed.v.cx = 300; ed.v.cy = 250; ed.v.z = 1.2; ed.draw(); });
}
// the bubble's two texts as the drawing draws them (opts: e.g. { inView } for how a sheet view draws it)
const bubble = (page, opts = {}) => page.evaluate((o) => { const ed = plumb.drawings; const L = ed.G.drawList({ ...ed.dw, ents: ed.dw.ents.filter((e) => e.t === 'callout') }, ed.syms, ed.S, o); return L.texts.map((t) => t.text); }, opts);
const tag = (page) => page.evaluate(() => plumb.drawings.dw.ents.find((x) => x.t === 'callout'));

test('DT places a detail tag; with no typed views it offers a new detail view, which is linked and numbered', async () => {
  const { page, errors } = await app.open(); await setup(page);
  await typ(page, 'DT', '240,240', '60', '480,420');
  await page.waitForSelector('.modal #co-to'); assert.equal(await page.locator('#co-to').inputValue(), '_place');
  await page.selectOption('#co-page', '_new'); await page.click('.modal [data-ok]'); await page.waitForTimeout(500);
  const r = await page.evaluate(() => {
    const e = plumb.drawings.dw.ents.find((x) => x.t === 'callout'); const S = plumb.sheets; const pg = S.doc.pages.findIndex((p) => p.items.some((i) => i.id === e.target)); const it = S.doc.pages[pg]?.items.find((i) => i.id === e.target);
    return { vtype: it?.vtype, vnum: it?.vnum, scale: it?.scale, center: [it?.cx, it?.cy], sheet: S.doc.pages[pg]?.number };
  });
  assert.equal(r.vtype, 'detail'); assert.equal(r.vnum, '1'); assert.deepEqual(r.center, [240, 240]);
  assert.ok(r.scale < 48, `drawn larger than the plan (scale ${r.scale})`);
  assert.deepEqual(await bubble(page), ['1', r.sheet], 'number over sheet number');
  await page.evaluate(() => plumb.drawings.draw()); await page.waitForTimeout(200); await shot(page, 'detailtag');
  assert.deepEqual(errors, []);
});

test('the bubble keeps up: renumbering the view or the sheet, moving it to another sheet; "?" once the view is deleted', async () => {
  const { page, errors } = await app.open(); await setup(page);
  // a typed view to link to, on the Overview sheet
  // (a light 2D drawing view: a big 3D model view takes too long to re-render in the test machine's software graphics)
  const tid = await page.evaluate(() => { const S = plumb.sheets; S.ensureDoc(); const p = S.doc.pages[0]; p.number = 'A-101'; const v = { id: 'wTarget', type: 'drawing', x: 1, y: 6, w: 3, h: 2, drawingId: plumb.model.drawings[0].id, scale: 96, cx: 0, cy: 0, hidden: [], caption: 'Plan', vtype: 'plan', vnum: '4' }; p.items.push(v); return v.id; });
  await typ(page, 'DT', '240,240', '60', '480,420');
  await page.waitForSelector('.modal #co-to'); await page.selectOption('#co-to', tid); await page.click('.modal [data-ok]'); await page.waitForTimeout(300);
  assert.equal((await tag(page)).target, tid);
  assert.deepEqual(await bubble(page), ['4', 'A-101']);
  await page.evaluate(() => { const v = plumb.sheets.doc.pages[0].items.find((i) => i.id === 'wTarget'); v.vnum = '7'; plumb.sheets.doc.pages[0].number = 'L-201'; });
  assert.deepEqual(await bubble(page), ['7', 'L-201'], 'renumbered');
  // moved to another sheet (keeps its id)
  await page.evaluate((tid) => { const S = plumb.sheets; S.ui.setMode('sheets'); S.pageIdx = 0; S.sel = new Set([tid]); S.moveToSheet('_new'); }, tid); await page.waitForTimeout(300);
  const no = await page.evaluate(() => { const S = plumb.sheets; return S.page().number; });
  assert.deepEqual(await bubble(page), ['7', no], 'moved');
  // it isn't drawn inside the view it points to
  assert.deepEqual(await bubble(page, { inView: tid }), []);
  // deleted: "?"
  await page.evaluate((tid) => { const S = plumb.sheets; S.sel = new Set([tid]); S.deleteSel(); }, tid);
  assert.deepEqual(await bubble(page), ['?', '?']);
  assert.deepEqual(errors, []);
});

test('double-click a linked tag to jump to its view; an unlinked one opens the link card; Entity Info and right-click', async () => {
  const { page, errors } = await app.open(); await setup(page);
  const tid = await page.evaluate(() => { const S = plumb.sheets; S.ensureDoc(); const p = S.doc.pages[0]; const v = { id: 'wTarget', type: 'drawing', x: 1, y: 6, w: 3, h: 2, drawingId: plumb.model.drawings[0].id, scale: 96, cx: 0, cy: 0, hidden: [], caption: 'Plan', vtype: 'plan', vnum: '2' }; p.items.push(v); return v.id; });
  await typ(page, 'DT', '240,240', '60', '480,420');
  await page.waitForSelector('.modal #co-to'); await page.click('.modal [data-x]'); // "Later": stays unlinked
  assert.equal((await tag(page)).target, undefined); assert.deepEqual(await bubble(page), ['?', '?']);
  // double-click the bubble: link card
  const b = await page.evaluate(() => { const ed = plumb.drawings; const e = ed.dw.ents.find((x) => x.t === 'callout'); const s = ed.toScreen(e.b); const r = ed.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; });
  await page.mouse.dblclick(b.x, b.y); await page.waitForSelector('.modal #co-to');
  await page.selectOption('#co-to', tid); await page.click('.modal [data-ok]'); await page.waitForTimeout(300);
  // Entity Info shows what it points to
  await page.evaluate(() => { const ed = plumb.drawings; ed.sel = new Set([ed.dw.ents.find((x) => x.t === 'callout').id]); ed.refreshPanels(); }); await page.waitForTimeout(200);
  assert.match(await page.evaluate(() => document.body.innerText), /Points to\s*2 \/ 1/);
  // right-click offers Go to view
  await page.mouse.click(b.x, b.y, { button: 'right' }); await page.waitForTimeout(200);
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('.menu button, .menu [role=menuitem]')].some((x) => x.textContent.trim() === 'Go to view')));
  await page.keyboard.press('Escape');
  // double-click jumps to the sheet with the view selected
  await page.mouse.dblclick(b.x, b.y); await page.waitForTimeout(600);
  const r = await page.evaluate((tid) => ({ mode: plumb.mode, sel: [...plumb.sheets.sel], page: plumb.sheets.pageIdx }), tid);
  assert.deepEqual(r, { mode: 'sheets', sel: [tid], page: 0 });
  await shot(page, 'detailtag-jump');
  assert.deepEqual(errors, []);
});

test('a detail tag moves, copies and saves like other drawing objects; copies keep their link', async () => {
  const { page, errors } = await app.open(); await setup(page);
  await page.evaluate(() => { const ed = plumb.drawings; ed.commit('t', () => ed.add({ t: 'callout', kind: 'detail', c: { x: 0, y: 0 }, r: 30, b: { x: 100, y: 100 }, target: 'wX' })); ed.sel = new Set([ed.dw.ents.at(-1).id]); });
  await typ(page, 'M', '0,0', '10,10');
  let e = await tag(page); assert.deepEqual([e.c, e.b], [{ x: 10, y: 10 }, { x: 110, y: 110 }]);
  await page.evaluate(() => { const ed = plumb.drawings; ed.sel = new Set([ed.dw.ents.find((x) => x.t === 'callout').id]); });
  await typ(page, 'CO', '0,0', '0,200', '');
  const tags = await page.evaluate(() => plumb.drawings.dw.ents.filter((x) => x.t === 'callout').map((x) => x.target));
  assert.deepEqual(tags, ['wX', 'wX']);
  const back = await page.evaluate(() => { const j = JSON.parse(JSON.stringify(plumb.model.serialize())); plumb.model.load(j); plumb.reloadFromModel(); return plumb.drawings.dw.ents.filter((x) => x.t === 'callout').length; });
  assert.equal(back, 2);
  // and it shows in a model placement and on a sheet without errors
  await page.evaluate(() => plumb.ui.setMode('model')); await page.waitForTimeout(600);
  await page.evaluate(() => plumb.ui.setMode('sheets')); await page.waitForTimeout(600);
  assert.deepEqual(errors, []);
});

// like a railing sheet: an elevation and a section through a post, both parts of one drawing, on one sheet
async function railingSheet(page) {
  await page.evaluate(() => plumb.ui.setMode('drawings')); await page.waitForTimeout(400);
  return page.evaluate(() => {
    const ed = plumb.drawings; const dw = ed.dw; dw.ents = []; dw.groups = [{ id: 'gElev', name: 'Railing elevation', parent: null }, { id: 'gSec', name: 'Post section', parent: null }];
    const sh = dw.sheets[0].id; const L = (a, b, grp) => dw.ents.push({ id: 'e' + Math.random().toString(36).slice(2, 8), t: 'line', a, b, sheet: sh, grp });
    L({ x: 0, y: 0 }, { x: 240, y: 0 }, 'gElev'); L({ x: 0, y: 42 }, { x: 240, y: 42 }, 'gElev'); for (const x of [0, 60, 120, 180, 240]) L({ x, y: 0 }, { x, y: 42 }, 'gElev');
    L({ x: 0, y: -100 }, { x: 4, y: -100 }, 'gSec'); L({ x: 0, y: -96 }, { x: 4, y: -96 }, 'gSec'); L({ x: 0, y: -100 }, { x: 0, y: -96 }, 'gSec'); L({ x: 4, y: -100 }, { x: 4, y: -96 }, 'gSec');
    plumb.ui.setMode('sheets'); const S = plumb.sheets; S.addPage(); const p = S.page(); p.number = 'A-501';
    const elev = { id: 'wElev', type: 'drawing', x: 1, y: 1, w: 9, h: 3, drawingId: dw.id, dgroup: 'gElev', scale: 32, cx: 120, cy: 21, hidden: [], frame: true, caption: 'Railing elevation', vtype: 'elevation', vnum: '1' };
    const sec = { id: 'wSec', type: 'drawing', x: 1, y: 6, w: 2.5, h: 1.6, drawingId: dw.id, dgroup: 'gSec', scale: 4, cx: 2, cy: -98, hidden: [], frame: true, caption: 'Post section', vtype: 'section', vnum: '2' };
    S.begin('t'); p.items.push(elev, sec); S.done(true); S.render(true); return S.pageIdx;
  });
}
const svgText = (page) => page.evaluate(() => plumb.sheets.svg.textContent);

test('Sheets: pick the drawing, then draw the cut starting outside it, and point it at the section view', async () => {
  const t = await app.open(); const { page, errors } = t; await railingSheet(page);
  const cur = () => page.evaluate(() => getComputedStyle(plumb.sheets.stage).cursor);
  assert.equal(await cur(), 'default', 'arrow while selecting');
  await page.click('[data-stool="secmark"]');
  assert.match(await cur(), /^url\(/, 'a square: pick the drawing');
  await t.click(await t.sheetPt(3, 2.5)); // picks the elevation; nothing is drawn yet
  assert.deepEqual(await page.evaluate(() => [[...plumb.sheets.sel], plumb.model.drawings[0].ents.filter((x) => x.t === 'callout').length]), [['wElev'], 0]);
  assert.equal(await cur(), 'crosshair', 'crosshair: draw the cut');
  // the cut starts above the frame and ends below it, across the middle post (x = 120″ in the drawing → 5.5″ on paper)
  const a = await t.sheetPt(5.5, 0.6), b = await t.sheetPt(5.52, 4.4), side = await t.sheetPt(6.2, 2.5);
  await t.click(a); await t.click(b); await t.click(side);
  await page.waitForSelector('.modal #co-to');
  assert.equal(await page.locator('#co-to').inputValue(), 'wSec', 'the section view is offered first');
  await page.click('.modal [data-ok]'); await page.waitForTimeout(400);
  const e = await page.evaluate(() => plumb.model.drawings[0].ents.find((x) => x.t === 'callout'));
  assert.equal(e.kind, 'section'); assert.equal(e.target, 'wSec'); assert.equal(e.grp, 'gElev', 'it belongs to the elevation part');
  assert.ok(Math.abs(e.p1.x - 120) < 1 && Math.abs(e.p2.x - 120) < 1, `stored in drawing coordinates, straightened (${e.p1.x}, ${e.p2.x})`);
  assert.ok(Math.abs(e.p1.y - (21 + 1.9 * 32)) < 0.5, `starts where clicked, outside the frame (${e.p1.y})`);
  assert.equal(e.side, 1, 'looking toward +x (side +1 = left of p1→p2 in the drawing, which runs downward here)');
  // both bubbles read 2 over A-501; it's not drawn inside the section view itself
  const bubbles = await page.evaluate(() => [...plumb.sheets.svg.querySelectorAll('text')].map((t) => t.textContent));
  assert.equal(bubbles.filter((x) => x === 'A-501').length >= 3, true, JSON.stringify(bubbles)); // two bubbles + title block
  await shot(page, 'sectionmark-sheet');
  // the panel lists it on the elevation: flip, then delete
  await page.evaluate(() => { const S = plumb.sheets; S.sel = new Set(['wElev']); S.renderPanel(); });
  assert.match(await page.evaluate(() => document.body.innerText), /Section mark\s*→ 2 \/ A-501/);
  await page.click(`[data-co-flip="${e.id}"]`); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => plumb.model.drawings[0].ents.find((x) => x.t === 'callout').side), -1, 'flipped');
  await page.click(`[data-co-del="${e.id}"]`); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => plumb.model.drawings[0].ents.filter((x) => x.t === 'callout').length), 0);
  await page.evaluate(() => plumb.undo()); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => plumb.model.drawings[0].ents.filter((x) => x.t === 'callout').length), 1, 'undo brings it back');
  assert.deepEqual(errors, []);
});

test('Sheets: a section mark must start on a drawing; Esc cancels; Drawings has SM too', async () => {
  const t = await app.open(); const { page, errors } = t; await railingSheet(page);
  await page.click('[data-stool="secmark"]');
  await t.click(await t.sheetPt(12, 8)); // empty paper
  assert.match(await page.evaluate(() => document.body.innerText), /a section mark goes on the drawing it cuts through/);
  // with the elevation already selected, the tool goes straight to drawing the cut
  await page.keyboard.press('Escape'); assert.equal(await page.evaluate(() => plumb.sheets.tool), 'select', 'Esc leaves the tool');
  await page.evaluate(() => { const S = plumb.sheets; S.sel = new Set(['wElev']); S.render(true); });
  await page.click('[data-stool="secmark"]');
  assert.equal(await page.evaluate(() => getComputedStyle(plumb.sheets.stage).cursor), 'crosshair');
  await page.keyboard.press('Escape');
  // in Drawings: SM, two points, a side; link to the section view
  await page.evaluate(() => plumb.ui.setMode('drawings')); await page.waitForTimeout(300);
  await typ(page, 'SM', '60,-10', '60,60', '80,20');
  await page.waitForSelector('.modal #co-to'); await page.click('.modal [data-ok]'); await page.waitForTimeout(200);
  const e = await page.evaluate(() => plumb.drawings.dw.ents.find((x) => x.t === 'callout' && x.kind === 'section'));
  assert.equal(e.target, 'wSec'); assert.equal(e.side, -1);
  assert.deepEqual(await bubble(page), ['2', 'A-501', '2', 'A-501']);
  assert.deepEqual(errors, []);
});

test('cursors agree in every space: arrow when nothing is in progress, a square to pick, a crosshair to draw', async () => {
  const t = await app.open(); const { page, errors } = t;
  // Drawings: idle arrow; LINE draws its own crosshair (system cursor hidden); ERASE asks to pick (its own square)
  await page.evaluate(() => plumb.ui.setMode('drawings')); await page.waitForTimeout(400);
  const dw = () => page.evaluate(() => { plumb.drawings._draw(); return { cur: plumb.drawings.canvas.style.cursor, pick: plumb.drawings.picking() }; });
  assert.deepEqual(await dw(), { cur: 'default', pick: false });
  await typ(page, 'L'); assert.deepEqual(await dw(), { cur: 'none', pick: false });
  await page.evaluate(() => plumb.drawings.cancel()); await page.evaluate(() => plumb.drawings.sel.clear());
  await typ(page, 'E'); assert.deepEqual(await dw(), { cur: 'none', pick: true });
  await page.evaluate(() => plumb.drawings.cancel()); assert.deepEqual(await dw(), { cur: 'default', pick: false });
  // Models: Select is the arrow, Paint Bucket picks (square), Line draws (crosshair)
  await page.evaluate(() => plumb.ui.setMode('model')); await page.waitForTimeout(400);
  const mc = (tool) => page.evaluate((tool) => { plumb.setTool(tool); return getComputedStyle(document.querySelector('.viewport-canvas')).cursor; }, tool);
  assert.equal(await mc('select'), 'default'); assert.match(await mc('paint'), /^url\(/); assert.equal(await mc('line'), 'crosshair');
  await page.evaluate(() => plumb.setTool('select'));
  assert.deepEqual(errors, []);
});

// a plan with two elevation views on the sheet to point at
async function planSheet(page) {
  await page.evaluate(() => plumb.ui.setMode('drawings')); await page.waitForTimeout(300);
  return page.evaluate(() => {
    const ed = plumb.drawings; const dw = ed.dw; dw.ents = []; dw.groups = []; const sh = dw.sheets[0].id;
    for (const [a, b] of [[[0, 0], [200, 0]], [[200, 0], [200, 120]], [[200, 120], [0, 120]], [[0, 120], [0, 0]]]) dw.ents.push({ id: 'e' + Math.random().toString(36).slice(2, 8), t: 'line', a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, sheet: sh });
    plumb.ui.setMode('sheets'); const S = plumb.sheets; S.addPage(); const p = S.page(); p.number = 'A-201';
    p.items.push({ id: 'wPlan', type: 'drawing', x: 1, y: 1, w: 6, h: 4, drawingId: dw.id, scale: 48, cx: 100, cy: 60, hidden: [], frame: true, caption: 'Plan', vtype: 'plan', vnum: '1' },
      { id: 'wE', type: 'drawing', x: 8, y: 1, w: 3, h: 2, drawingId: dw.id, scale: 96, cx: 100, cy: 60, hidden: [], frame: true, caption: 'East elevation', vtype: 'elevation', vnum: '2' },
      { id: 'wN', type: 'drawing', x: 8, y: 4, w: 3, h: 2, drawingId: dw.id, scale: 96, cx: 100, cy: 60, hidden: [], frame: true, caption: 'North elevation', vtype: 'elevation', vnum: '3' });
    S.render(true);
  });
}

test('Sheets: an elevation mark with two pointers links each to its own elevation; sheet number in the middle', async () => {
  const t = await app.open(); const { page, errors } = t; await planSheet(page);
  await page.click('[data-stool="elevmark"]');
  assert.match(await page.evaluate(() => getComputedStyle(plumb.sheets.stage).cursor), /^url\(/, 'square: pick the plan');
  await t.click(await t.sheetPt(3, 3)); // the plan
  await t.click(await t.sheetPt(4, 3)); // centre
  await t.click(await t.sheetPt(5, 3.05)); // east (snaps)
  await t.click(await t.sheetPt(4.04, 2)); // north
  await page.keyboard.press('Enter');
  await page.waitForSelector('.modal [data-arrow]');
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.modal [data-arrow]')].map((s) => s.value)), ['wE', 'wN'], 'each pointer offered the next elevation');
  assert.match(await page.locator('.modal').innerText(), /Looking east[\s\S]*Looking north/);
  await page.click('.modal [data-ok]'); await page.waitForTimeout(300);
  const e = await page.evaluate(() => plumb.model.drawings[0].ents.find((x) => x.kind === 'elevation'));
  assert.deepEqual(e.arrows.map((a) => [+a.ang.toFixed(4), a.target]), [[0, 'wE'], [+(Math.PI / 2).toFixed(4), 'wN']]);
  const L = await page.evaluate(() => { const ed = plumb.drawings; const dw = plumb.model.drawings[0]; return ed.G.drawList({ ...dw, ents: dw.ents.filter((x) => x.t === 'callout') }, ed.syms, 48).texts.map((t) => t.text); });
  assert.deepEqual(L, ['A-201', '2', '3'], 'sheet in the middle, each pointer its number');
  await shot(page, 'elevmark');
  // not drawn inside either elevation it points to
  assert.equal(await page.evaluate(() => { const ed = plumb.drawings; const dw = plumb.model.drawings[0]; return ed.G.drawList({ ...dw, ents: dw.ents.filter((x) => x.t === 'callout') }, ed.syms, 48, { inView: 'wN' }).texts.length; }), 0);
  // the panel lists it with both targets
  await page.evaluate(() => { const S = plumb.sheets; S.sel = new Set(['wPlan']); S.renderPanel(); });
  assert.match(await page.evaluate(() => document.body.innerText), /Elevation mark\s*→ 2 \/ A-201, 3 \/ A-201/);
  assert.deepEqual(errors, []);
});

test('Drawings: EM with one pointer is a split bubble; double-clicking a two-pointer mark offers both views', async () => {
  const t = await app.open(); const { page, errors } = t; await planSheet(page);
  await page.evaluate(() => plumb.ui.setMode('drawings')); await page.waitForTimeout(300);
  await page.evaluate(() => { const ed = plumb.drawings; ed.v.cx = 100; ed.v.cy = 60; ed.v.z = 2; ed.draw(); });
  await typ(page, 'EM', '100,60', '160,62', '');
  await page.waitForSelector('.modal [data-arrow]'); await page.click('.modal [data-ok]'); await page.waitForTimeout(200);
  assert.deepEqual(await bubble(page), ['2', 'A-201'], 'one pointer: number over sheet');
  // a two-pointer mark: double-click → choose
  await page.evaluate(() => { const ed = plumb.drawings; ed.dw.ents = ed.dw.ents.filter((x) => x.t !== 'callout'); ed.commit('t', () => ed.add({ t: 'callout', kind: 'elevation', c: { x: 100, y: 60 }, arrows: [{ ang: 0, target: 'wE' }, { ang: Math.PI / 2, target: 'wN' }] })); });
  const c = await t.drawPt(100, 60); await page.mouse.dblclick(c.x, c.y); await page.waitForTimeout(300);
  const items = await page.evaluate(() => [...document.querySelectorAll('.menu button')].map((b) => b.textContent));
  assert.equal(items.length, 2); assert.match(items[1], /3 \/ A-201\s+North elevation/);
  await page.click('.menu >> text=North elevation'); await page.waitForTimeout(400);
  assert.deepEqual(await page.evaluate(() => [plumb.mode, [...plumb.sheets.sel]]), ['sheets', ['wN']]);
  assert.deepEqual(errors, []);
});
