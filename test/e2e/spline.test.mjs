// SPLINE in Drawings: Fit points (through them) by default, CV with Method, Close, Undo, Enter to finish; it edits by
// its grips, snaps at its ends, prints on sheets and explodes into a polyline.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './harness.mjs';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.stop(); });
const shot = async (page, name) => { if (process.env.PLUMB_SHOTS) await page.screenshot({ path: `${process.env.PLUMB_SHOTS}/${name}.png` }); };
const typ = async (page, ...cmds) => { for (const c of cmds) { await page.evaluate((c) => plumb.drawings.submit(c), c); await page.waitForTimeout(60); } };
const last = (page) => page.evaluate(() => plumb.drawings.dw.ents.at(-1));
async function setup(page) { await page.evaluate(() => plumb.ui.setMode('drawings')); await page.waitForTimeout(500); await page.evaluate(() => { const ed = plumb.drawings; ed.v.cx = 70; ed.v.cy = 20; ed.v.z = 4; ed.draw(); }); }

test('SPL through four points (Enter finishes); Undo drops the last point', async () => {
  const { page, errors } = await app.open(); await setup(page);
  await typ(page, 'SPL', '0,0', '30,40', '99,99', 'U', '70,-10', '140,0', '');
  const e = await last(page);
  assert.equal(e.t, 'spline'); assert.equal(e.method, 'fit'); assert.equal(!!e.closed, false);
  assert.deepEqual(e.pts, [{ x: 0, y: 0 }, { x: 30, y: 40 }, { x: 70, y: -10 }, { x: 140, y: 0 }]);
  const through = await page.evaluate(() => { const ed = plumb.drawings; const e = ed.dw.ents.at(-1); const pr = ed.G.prims(e, ed.syms); return e.pts.map((q) => Math.min(...pr.map((p) => ed.G.primDist(q, p)))); });
  assert.ok(through.every((d) => d < 1e-6), `drawn through every point ${through}`);
  await page.evaluate(() => plumb.drawings.draw()); await page.waitForTimeout(150); await shot(page, 'spline');
  await page.evaluate(() => { const ed = plumb.drawings; ed.sel = new Set([ed.dw.ents.at(-1).id]); ed.refreshPanels(); }); await page.waitForTimeout(200);
  assert.match(await page.evaluate(() => document.body.innerText), /Spline \(fit points\)[\s\S]*Points\s*4/);
  assert.deepEqual(errors, []);
});

test('Method CV makes control vertices; Close makes a smooth loop; grips reshape it; it explodes to a polyline', async () => {
  const { page, errors } = await app.open(); await setup(page);
  await typ(page, 'SPL', 'M', 'CV', '0,0', '40,60', '100,60', '140,0', '');
  let e = await last(page); assert.equal(e.method, 'cv'); assert.equal(e.pts.length, 4);
  // the method is remembered for the next spline; Close
  await typ(page, 'SPL', '0,-50', '50,-50', '50,-100', 'C');
  e = await last(page); assert.equal(e.method, 'cv'); assert.equal(e.closed, true);
  // drag a grip: the curve follows
  const before = await page.evaluate(() => { const ed = plumb.drawings; return ed.G.entBox(ed.dw.ents.at(-1), ed.syms, ed.S).y0; });
  await page.evaluate(() => { const ed = plumb.drawings; const e = ed.dw.ents.at(-1); ed.commit('g', () => ed.replace(e, ed.G.setGrip(e, { k: 2 }, { x: 50, y: -160 }))); });
  const after = await page.evaluate(() => { const ed = plumb.drawings; return ed.G.entBox(ed.dw.ents.at(-1), ed.syms, ed.S).y0; });
  assert.ok(after < before - 20, `reshaped (${before} → ${after})`);
  // snaps at the open spline's ends
  const ends = await page.evaluate(() => { const ed = plumb.drawings; return ed.G.snapPts(ed.dw.ents.at(-2), ed.syms).map((s) => s.kind); });
  assert.deepEqual(ends, ['end', 'end']);
  // explode
  await page.evaluate(() => { const ed = plumb.drawings; ed.sel = new Set([ed.dw.ents.at(-2).id]); }); await typ(page, 'X');
  e = await last(page); assert.equal(e.t, 'pline'); assert.ok(e.pts.length > 20);
  // shows on a sheet without errors, and survives save/load
  const n = await page.evaluate(() => { const j = JSON.parse(JSON.stringify(plumb.model.serialize())); plumb.model.load(j); plumb.reloadFromModel(); return plumb.drawings.dw.ents.filter((x) => x.t === 'spline').length; });
  assert.equal(n, 1);
  await page.evaluate(() => plumb.ui.setMode('sheets')); await page.waitForTimeout(500);
  await page.evaluate(() => plumb.ui.setMode('model')); await page.waitForTimeout(500);
  assert.deepEqual(errors, []);
});
