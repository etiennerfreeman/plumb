// Groups in Drawings: make one, it selects and moves as one, double-click to edit inside (the rest fades and can't
// be picked), Esc or double-click outside to close; copies are new groups; ungroup; undo; save and load.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './harness.mjs';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.stop(); });
const shot = async (page, name) => { if (process.env.PLUMB_SHOTS) await page.screenshot({ path: `${process.env.PLUMB_SHOTS}/${name}.png` }); };

// a fresh drawing with two lines and a circle beside them
async function setup(t) {
  const { page } = t;
  await page.evaluate(() => plumb.ui.setMode('drawings')); await page.waitForTimeout(600);
  await page.evaluate(() => {
    const ed = plumb.drawings; ed.sel.clear(); ed.dw.ents = []; ed.dw.groups = []; ed.gctx = null;
    ed.commit('t', () => { ed.add({ t: 'line', a: { x: 0, y: 0 }, b: { x: 100, y: 0 } }); ed.add({ t: 'line', a: { x: 0, y: 40 }, b: { x: 100, y: 40 } }); ed.add({ t: 'circle', c: { x: 250, y: 20 }, r: 20 }); });
    ed.v.cx = 120; ed.v.cy = 20; ed.v.z = 3; ed.draw();
  });
  await page.waitForTimeout(200);
}
const ids = (page) => page.evaluate(() => plumb.drawings.dw.ents.map((e) => ({ id: e.id, t: e.t, grp: e.grp || null })));
const typ = async (page, ...cmds) => { for (const c of cmds) { await page.evaluate((c) => plumb.drawings.submit(c), c); await page.waitForTimeout(80); } };

test('make a group: it selects as one piece, moves as one, and shows no grips of its own', async () => {
  const t = await app.open(); const { page, errors } = t; await setup(t);
  // select the two lines and group them (G)
  await page.evaluate(() => { const ed = plumb.drawings; ed.sel = new Set(ed.dw.ents.filter((e) => e.t === 'line').map((e) => e.id)); });
  await typ(page, 'G');
  const ents = await ids(page); const g = ents[0].grp;
  assert.ok(g && ents[1].grp === g && !ents[2].grp, JSON.stringify(ents));
  assert.equal(await page.evaluate(() => plumb.drawings.dw.groups.length), 1);
  // a click on one line selects both
  await page.evaluate(() => plumb.drawings.sel.clear());
  await t.click(await t.drawPt(50, 0));
  assert.equal(await page.evaluate(() => plumb.drawings.sel.size), 2, 'the whole group');
  await shot(page, 'dgroup-selected');
  // MOVE moves both
  await typ(page, 'M', '0,0', '10,5');
  const lines = await page.evaluate(() => plumb.drawings.dw.ents.filter((e) => e.t === 'line').map((e) => [e.a.x, e.a.y]));
  assert.deepEqual(lines, [[10, 5], [10, 45]]);
  // TRIM, OFFSET and the like can't pick a grouped line from outside (open the group to change its insides)
  assert.equal(await page.evaluate(() => { const ed = plumb.drawings; const ln = ed.dw.ents[0]; return ed.loose(ln); }), false);
  assert.deepEqual(errors, []);
});

test('double-click a group to edit inside: the rest fades and can’t be picked; new lines join the group; Esc closes it', async () => {
  const t = await app.open(); const { page, errors } = t; await setup(t);
  await page.evaluate(() => { const ed = plumb.drawings; ed.sel = new Set(ed.dw.ents.filter((e) => e.t === 'line').map((e) => e.id)); });
  await typ(page, 'GROUP');
  const g = (await ids(page))[0].grp;
  const p = await t.drawPt(50, 40); await page.mouse.dblclick(p.x, p.y); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => plumb.drawings.ctx), g, 'open');
  // inside: a click picks one line
  await page.evaluate(() => plumb.drawings.sel.clear()); await t.click(await t.drawPt(50, 0));
  assert.equal(await page.evaluate(() => plumb.drawings.sel.size), 1, 'one line at a time inside');
  // the circle outside can't be selected
  await page.evaluate(() => plumb.drawings.sel.clear()); await t.click(await t.drawPt(270, 20));
  assert.equal(await page.evaluate(() => plumb.drawings.sel.size), 0, 'outside is faded and not pickable');
  await page.keyboard.press('Escape'); // that click on nothing started a selection window; cancel it
  assert.equal(await page.evaluate(() => plumb.drawings.box), null);
  // the outside is drawn faded: the circle's ink is much lighter than the group's
  const ink = await page.evaluate(([a, b]) => { const c = plumb.drawings.canvas; const g = c.getContext('2d'); const r = c.getBoundingClientRect(); const k = c.width / r.width;
    const dark = (q) => { const d = g.getImageData(Math.round((q.x - r.left) * k) - 3, Math.round((q.y - r.top) * k) - 3, 7, 7).data; let m = 255; for (let i = 0; i < d.length; i += 4) m = Math.min(m, (d[i] + d[i + 1] + d[i + 2]) / 3); return m; };
    return { line: dark(a), circle: dark(b) }; }, [await t.drawPt(50, 0), await t.drawPt(230, 20)]);
  assert.ok(ink.circle - ink.line > 60, `faded: ${JSON.stringify(ink)}`);
  await shot(page, 'dgroup-open');
  // a line drawn now belongs to the group
  await typ(page, 'L', '0,80', '100,80', '');
  const ents = await ids(page); const nl = ents.at(-1);
  assert.equal(nl.t, 'line'); assert.equal(nl.grp, g, 'new line is in the group');
  // Esc closes it, leaving the group selected
  await page.evaluate(() => { plumb.drawings.sel.clear(); plumb.drawings.input.focus(); }); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  const r = await page.evaluate(() => ({ ctx: plumb.drawings.ctx, sel: plumb.drawings.sel.size }));
  assert.equal(r.ctx, null); assert.equal(r.sel, 3, 'closed, and the whole group (now 3 lines) is selected');
  // double-click outside also closes
  await page.mouse.dblclick(p.x, p.y); await page.waitForTimeout(200);
  const empty = await t.drawPt(180, 120); await page.mouse.dblclick(empty.x, empty.y); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => plumb.drawings.ctx), null);
  assert.deepEqual(errors, []);
});

test('groups inside groups; copies are new groups; ungroup takes one level apart; erasing a group drops it; undo', async () => {
  const t = await app.open(); const { page, errors } = t; await setup(t);
  const sel = (fn) => page.evaluate((src) => { const ed = plumb.drawings; ed.sel = new Set(ed.dw.ents.filter(new Function('e', 'return ' + src)).map((e) => e.id)); }, fn);
  await sel("e.t === 'line'"); await typ(page, 'G');
  await sel('true'); await typ(page, 'G'); // the line group and the circle, grouped
  let st = await page.evaluate(() => { const d = plumb.drawings.dw; return { groups: d.groups.map((g) => ({ id: g.id, parent: g.parent })), ents: d.ents.map((e) => e.grp) }; });
  assert.equal(st.groups.length, 2); const outer = st.groups.find((g) => !g.parent).id; const inner = st.groups.find((g) => g.parent).id;
  assert.equal(st.groups.find((g) => g.id === inner).parent, outer);
  // at the top, a click on a line selects everything (the outer group)
  await page.evaluate(() => plumb.drawings.sel.clear()); await t.click(await t.drawPt(50, 0));
  assert.equal(await page.evaluate(() => plumb.drawings.sel.size), 3);
  // open the outer group: a click on a line selects the inner group (2 lines)
  let p = await t.drawPt(50, 0); await page.mouse.dblclick(p.x, p.y); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => plumb.drawings.ctx), outer);
  await page.evaluate(() => plumb.drawings.sel.clear()); await t.click(await t.drawPt(50, 0));
  assert.equal(await page.evaluate(() => plumb.drawings.sel.size), 2, 'the inner group');
  await page.evaluate(() => { plumb.drawings.sel.clear(); plumb.drawings.closeGroup(); plumb.drawings.sel.clear(); });
  // copy the outer group: a separate pair of groups
  await sel('true'); await typ(page, 'CO', '0,0', '0,200', '');
  st = await page.evaluate(() => { const d = plumb.drawings.dw; return { n: d.ents.length, groups: d.groups.length, tops: d.groups.filter((g) => !g.parent).length, copyGrps: [...new Set(d.ents.slice(3).map((e) => e.grp))] }; });
  assert.equal(st.n, 6); assert.equal(st.groups, 4); assert.equal(st.tops, 2);
  assert.ok(st.copyGrps.every((g) => g !== outer && g !== inner), 'copies use their own groups');
  // ungroup the copy: its circle comes loose, its lines stay a group
  await sel("e.c && e.c.y > 100 || (e.a && e.a.y > 100)"); await typ(page, 'UNGROUP');
  st = await page.evaluate(() => { const d = plumb.drawings.dw; return { groups: d.groups.length, circ: d.ents.filter((e) => e.t === 'circle').map((e) => e.grp || null) }; });
  assert.equal(st.groups, 3); assert.equal(st.circ[1], null);
  // erase the original outer group: its group records go too
  await page.evaluate(() => plumb.drawings.sel.clear()); await t.click(await t.drawPt(50, 0)); await typ(page, 'E');
  st = await page.evaluate(() => ({ n: plumb.drawings.dw.ents.length, groups: plumb.drawings.dw.groups.length }));
  assert.equal(st.n, 3); assert.equal(st.groups, 1, 'only the copy’s line group is left');
  // undo brings them back
  await page.evaluate(() => plumb.undo()); await page.waitForTimeout(300);
  st = await page.evaluate(() => ({ n: plumb.drawings.dw.ents.length, groups: plumb.drawings.dw.groups.length }));
  assert.equal(st.n, 6); assert.equal(st.groups, 3);
  assert.deepEqual(errors, []);
});

test('groups are saved with the project, and are on the right-click menu', async () => {
  const t = await app.open(); const { page, errors } = t; await setup(t);
  await page.evaluate(() => { const ed = plumb.drawings; ed.sel = new Set(ed.dw.ents.filter((e) => e.t === 'line').map((e) => e.id)); });
  await typ(page, 'G');
  const p = await t.drawPt(50, 0); await page.mouse.click(p.x, p.y, { button: 'right' }); await page.waitForTimeout(200);
  const items = await page.evaluate(() => [...document.querySelectorAll('.menu button, .menu [role=menuitem]')].map((b) => b.textContent));
  assert.ok(items.some((s) => /Edit group/.test(s)) && items.some((s) => /Ungroup/.test(s)), items.join('|'));
  await page.click('.menu >> text=Edit group'); await page.waitForTimeout(200);
  assert.ok(await page.evaluate(() => !!plumb.drawings.ctx));
  await page.evaluate(() => plumb.drawings.closeGroup());
  // save and load
  const back = await page.evaluate(() => { const j = JSON.parse(JSON.stringify(plumb.model.serialize())); plumb.model.load(j); plumb.reloadFromModel(); const d = plumb.drawings.dw; return { groups: d.groups?.length, grouped: d.ents.filter((e) => e.grp).length }; });
  assert.deepEqual(back, { groups: 1, grouped: 2 });
  // the toolbar has a Group button
  assert.equal(await page.locator('#draw-tools [data-cmd="GROUP"]').count(), 1);
  // a drawing with groups still places in a model
  await page.evaluate(() => plumb.ui.setMode('model')); await page.waitForTimeout(600);
  assert.deepEqual(errors, []);
});

test('a selected group shows as a Group in Entity Info, where it can be renamed, opened or taken apart', async () => {
  const t = await app.open(); const { page, errors } = t; await setup(t);
  await page.evaluate(() => { const ed = plumb.drawings; ed.sel = new Set(ed.dw.ents.filter((e) => e.t === 'line').map((e) => e.id)); });
  await typ(page, 'G'); await page.waitForTimeout(200);
  assert.equal(await page.locator('#dsec-props-title').textContent(), 'Group');
  await page.fill('#p-gname', 'Deck boards'); await page.press('#p-gname', 'Enter'); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => plumb.drawings.dw.groups[0].name), 'Deck boards');
  await page.click('#p-gedit'); await page.waitForTimeout(200);
  assert.ok(await page.evaluate(() => !!plumb.drawings.ctx));
  await page.evaluate(() => plumb.drawings.closeGroup()); await page.waitForTimeout(200);
  await page.click('#p-gun'); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => plumb.drawings.dw.groups.length), 0);
  assert.deepEqual(errors, []);
});

test('the Hand in Drawings: drag to pan (the grabbed point stays under the cursor), mid-command too, Esc to stop', async () => {
  const t = await app.open(); const { page, errors } = t; await setup(t);
  // the toolbar's Hand turns it on
  await page.click('#draw-tools [data-cmd="PAN"]');
  assert.equal(await page.evaluate(() => plumb.drawings.hand), true);
  assert.equal(await page.evaluate(() => document.querySelector('#draw-tools [data-cmd="PAN"]').classList.contains('on')), true);
  const grab = await t.drawPt(50, 0);
  await page.mouse.move(grab.x, grab.y); await page.mouse.down(); await page.mouse.move(grab.x + 120, grab.y + 60, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(150);
  const now = await t.drawPt(50, 0);
  assert.ok(Math.abs(now.x - (grab.x + 120)) < 1 && Math.abs(now.y - (grab.y + 60)) < 1, `grabbed point followed the cursor: ${JSON.stringify([grab, now])}`);
  assert.equal(await page.evaluate(() => plumb.drawings.sel.size), 0, 'dragging with the Hand selects nothing');
  assert.equal(await page.evaluate(() => plumb.drawings.dw.ents.length), 3, 'and changes nothing');
  await page.evaluate(() => plumb.drawings.input.focus()); await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => plumb.drawings.hand), false, 'Esc stops it');
  // typed P works too, and in the middle of LINE it pans without ending the line
  await typ(page, 'L', '0,100');
  await typ(page, 'P'); assert.equal(await page.evaluate(() => plumb.drawings.hand), true);
  assert.equal(await page.evaluate(() => plumb.drawings.cur?.name), 'LINE', 'the line is still going');
  const a = await t.drawPt(0, 0); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(a.x - 80, a.y, { steps: 4 }); await page.mouse.up();
  await page.evaluate(() => plumb.drawings.input.focus()); await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => plumb.drawings.hand), false);
  await typ(page, '100,100', '');
  const last = await page.evaluate(() => { const e = plumb.drawings.dw.ents.at(-1); return [e.t, e.a.x, e.a.y, e.b.x, e.b.y]; });
  assert.deepEqual(last, ['line', 0, 100, 100, 100], 'the line finished where it should');
  assert.deepEqual(errors, []);
});
