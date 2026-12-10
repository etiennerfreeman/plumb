// The rectangle tool on the side of a box: started at a corner or edge, it follows the face the cursor moves onto;
// arrow keys put it in the red / green / blue plane at any time, also after the first click.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './harness.mjs';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.stop(); });
const shot = async (page, name) => { if (process.env.PLUMB_SHOTS) await page.screenshot({ path: `${process.env.PLUMB_SHOTS}/${name}.png` }); };
// does the model have a vertex at (x, y, z)?
// how many vertices lie in a vertical plane (axis 'x' or 'y' = value), above the ground
const upIn = (page, ax, val) => page.evaluate(([ax, val]) => { let n = 0; for (const v of plumb.model.root.mesh.v.values()) if (Math.abs(v[ax] - val) < 0.01 && v.z > 1) n++; return n; }, [ax, val]);
const hasV = (page, x, y, z) => page.evaluate(([x, y, z]) => { const m = plumb.model.root.mesh; for (const v of m.v.values()) if (Math.abs(v.x - x) < 0.6 && Math.abs(v.y - y) < 0.6 && Math.abs(v.z - z) < 0.6) return true; return false; }, [x, y, z]);

test('started at the top corner of a box, a rectangle goes down its front face when the cursor moves there', async () => {
  const t = await app.open(); const { page, errors } = t;
  await t.emptyModel(); await t.box(); // 60 × 40 × 30; the front face is y = 0
  await page.keyboard.press('Escape'); await page.keyboard.press('r');
  await t.click(await t.modelPt(0, 0, 30)); // the corner
  await t.hover(await t.modelPt(30, 0, 12)); await t.hover(await t.modelPt(40, 0, 10)); // across the front face
  await shot(page, 'rect-side-preview');
  await t.click(await t.modelPt(40, 0, 10));
  assert.ok(await hasV(page, 40, 0, 10), 'the far corner is on the front face, 20″ down');
  assert.ok(await hasV(page, 40, 0, 30) && await hasV(page, 0, 0, 10), 'all four corners in the plane y = 0');
  // the same on the left side face (x = 0, the other face this view sees), starting on its top edge
  await t.click(await t.modelPt(0, 10, 30)); await t.hover(await t.modelPt(0, 25, 18)); await t.hover(await t.modelPt(0, 30, 15));
  await t.click(await t.modelPt(0, 30, 15));
  assert.ok(await hasV(page, 0, 30, 15) && await hasV(page, 0, 10, 15), 'a rectangle on the side face x = 0');
  assert.deepEqual(errors, []);
});

test('arrow keys after the first click put the rectangle in that plane', async () => {
  const t = await app.open(); const { page, errors } = t;
  await t.emptyModel(); await page.evaluate(() => plumb.view.setView('iso')); await page.waitForTimeout(400);
  await page.keyboard.press('Escape'); await page.keyboard.press('r');
  await t.click(await t.modelPt(40, 20, 0)); // on the ground, clear of the origin
  await t.hover(await t.modelPt(60, 40, 0));
  await page.keyboard.press('ArrowRight'); // red: the plane facing red (x = 40)
  await t.hover(await t.modelPt(40, 60, 30)); await t.click(await t.modelPt(40, 60, 30));
  assert.equal(await upIn(page, 'x', 40), 2, 'standing up in the plane x = 40 (its two top corners)');
  await page.keyboard.press('ArrowRight'); // release
  await t.click(await t.modelPt(-40, -30, 0)); await t.hover(await t.modelPt(-30, -20, 0));
  await page.keyboard.press('ArrowLeft'); // green: the plane facing green (y = -30)
  await t.hover(await t.modelPt(-70, -30, 25)); await t.click(await t.modelPt(-70, -30, 25));
  assert.equal(await upIn(page, 'y', -30), 2, 'standing up in the plane y = -30');
  await page.keyboard.press('ArrowLeft');
  assert.deepEqual(errors, []);
});
