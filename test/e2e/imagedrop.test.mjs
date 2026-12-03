// Images dragged in from the computer, into Drawings, Models and Sheets; the side panels that fold away;
// and the menu bar (logo, file name, File and Edit) above the space bar.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './harness.mjs';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.stop(); });
const shot = async (page, name) => { if (process.env.PLUMB_SHOTS) await page.screenshot({ path: `${process.env.PLUMB_SHOTS}/${name}.png` }); };

// drop a 200×100 PNG (or several) onto the element under (x, y), as Finder would
async function dropPNG(page, sel, n = 1) {
  await page.evaluate(async ([sel, n]) => {
    const el = document.querySelector(sel); const r = el.getBoundingClientRect();
    const c = document.createElement('canvas'); c.width = 200; c.height = 100; const g = c.getContext('2d'); g.fillStyle = '#c63'; g.fillRect(0, 0, 200, 100);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
    const dt = new DataTransfer(); for (let i = 0; i < n; i++) dt.items.add(new File([blob], `photo${i}.png`, { type: 'image/png' }));
    const at = { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true, dataTransfer: dt };
    el.dispatchEvent(new DragEvent('dragover', at)); el.dispatchEvent(new DragEvent('drop', at));
  }, [sel, n]);
  await page.waitForTimeout(700);
}

test('an image dropped into Drawings lands where it was dropped, the right shape, selected, one undo', async () => {
  const { page, errors } = await app.open();
  await page.evaluate(() => plumb.ui.setMode('drawings')); await page.waitForTimeout(800);
  const before = await page.evaluate(() => plumb.drawings.dw.ents.length);
  await dropPNG(page, '#draw-canvas');
  const r = await page.evaluate(() => {
    const ed = plumb.drawings; const im = ed.dw.ents.at(-1); const c = ed.canvas.getBoundingClientRect(); const mid = ed.toWorld(c.width / 2, c.height / 2);
    return { t: im.t, ratio: im.w / im.h, cx: im.p.x + im.w / 2, cy: im.p.y + im.h / 2, mid, px: im.w * ed.v.z, sel: ed.sel.has(im.id), n: ed.dw.ents.length, src: im.src.slice(0, 15) };
  });
  assert.equal(r.t, 'image'); assert.equal(r.n, before + 1); assert.ok(r.sel, 'selected');
  assert.ok(Math.abs(r.ratio - 2) < 0.02, 'keeps its proportions');
  assert.ok(Math.abs(r.cx - r.mid.x) < 1e-6 && Math.abs(r.cy - r.mid.y) < 1e-6, 'centred on the drop point');
  assert.ok(Math.abs(r.px - 420) < 1, 'about 420 px wide on screen');
  assert.match(r.src, /^data:image\//);
  await shot(page, 'imagedrop-drawings');
  await page.evaluate(() => plumb.undo?.() ?? plumb.ui.cmd?.('undo')); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => plumb.drawings.dw.ents.length), before, 'one undo takes it back out');
  assert.deepEqual(errors, []);
});

test('an image dropped into Sheets becomes an image item at the drop point', async () => {
  const { page, errors } = await app.open();
  await page.evaluate(() => { plumb.ui.setMode('sheets'); }); await page.waitForTimeout(800);
  await page.evaluate(() => { const S = plumb.sheets; S.addPage(); S.render(true); }); await page.waitForTimeout(300);
  await dropPNG(page, '#sheet-stage');
  const r = await page.evaluate(() => { const S = plumb.sheets; const it = S.items().at(-1); return { type: it.type, ratio: it.w / it.h, sel: S.sel.has(it.id) }; });
  assert.equal(r.type, 'image'); assert.ok(Math.abs(r.ratio - 2) < 0.02); assert.ok(r.sel);
  await shot(page, 'imagedrop-sheets');
  assert.deepEqual(errors, []);
});

test('an image dropped into Models lies on the ground as a placed drawing, and shows', async () => {
  const { page, errors } = await app.open();
  await page.evaluate(() => plumb.ui.setMode('model')); await page.waitForTimeout(800);
  const n0 = await page.evaluate(() => ({ d: plumb.model.drawings.length, i: plumb.ctxDef().insts.length }));
  await dropPNG(page, '#view canvas');
  const r = await page.evaluate(() => {
    const m = plumb.model; const dw = m.drawings.at(-1); const inst = plumb.ctxDef().insts.at(-1); const im = dw.ents[0];
    let planes = 0; plumb.view.drawingsG.traverse((o) => { if (o.isMesh && o.material?.map) planes++; });
    return { d: m.drawings.length, i: plumb.ctxDef().insts.length, name: dw.name, t: im.t, ratio: im.w / im.h, z: inst.m.elements[14], planes, sel: plumb.sel.insts.has(inst.id) };
  });
  assert.equal(r.d, n0.d + 1); assert.equal(r.i, n0.i + 1);
  assert.equal(r.name, 'Image: photo0'); assert.equal(r.t, 'image'); assert.ok(Math.abs(r.ratio - 2) < 0.02);
  assert.ok(r.z > 0 && r.z < 0.2, 'just above the ground'); assert.ok(r.planes >= 1, 'drawn as a textured plane'); assert.ok(r.sel);
  await shot(page, 'imagedrop-model');
  assert.deepEqual(errors, []);
});

test('several images at once each land, a little apart', async () => {
  const { page, errors } = await app.open();
  await page.evaluate(() => plumb.ui.setMode('drawings')); await page.waitForTimeout(800);
  await dropPNG(page, '#draw-canvas', 3);
  const ims = await page.evaluate(() => plumb.drawings.dw.ents.filter((e) => e.t === 'image').slice(-3).map((e) => e.p.x));
  assert.equal(ims.length, 3); assert.ok(ims[0] < ims[1] && ims[1] < ims[2]);
  assert.deepEqual(errors, []);
});

test('side panels fold away completely and come back; the choice is kept', async () => {
  const { page, errors } = await app.open();
  for (const mode of ['model', 'drawings', 'sheets']) {
    await page.evaluate((m) => plumb.ui.setMode(m), mode); await page.waitForTimeout(500);
    const w0 = await page.evaluate(() => document.querySelector('#view, .view')?.getBoundingClientRect().width || innerWidth);
    await page.click('.top [data-cmd="left-panel"]'); await page.click('.top [data-cmd="tray"]'); await page.waitForTimeout(400);
    const vis = await page.evaluate(() => [...document.querySelectorAll('.strip, .tray')].filter((e) => e.offsetParent).length);
    assert.equal(vis, 0, `${mode}: no side panel left showing`);
    await shot(page, `panels-hidden-${mode}`);
    await page.click('.top [data-cmd="left-panel"]'); await page.click('.top [data-cmd="tray"]'); await page.waitForTimeout(300);
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.tray')].some((e) => e.offsetParent)), `${mode}: back`);
    void w0;
  }
  await page.click('.top [data-cmd="left-panel"]');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('plumb-panels')).left), false, 'remembered');
  await page.click('.top [data-cmd="left-panel"]');
  assert.deepEqual(errors, []);
});

test('the menu bar holds the logo, the file name, File and Edit, above the space bar', async () => {
  const { page, errors } = await app.open();
  const r = await page.evaluate(() => {
    const mb = document.querySelector('.menubar').getBoundingClientRect(), top = document.querySelector('.top').getBoundingClientRect();
    return { above: mb.bottom <= top.top + 1, name: !!document.querySelector('.menubar #doc-name'), file: !!document.querySelector('.menubar [data-cmd="file-menu"]'), edit: !!document.querySelector('.menubar [data-cmd="edit-menu"]'), topHasFile: !!document.querySelector('.top [data-cmd="file-menu"]') };
  });
  assert.ok(r.above && r.name && r.file && r.edit && !r.topHasFile, JSON.stringify(r));
  await page.click('.menubar [data-cmd="file-menu"]'); await page.waitForTimeout(300);
  assert.ok(await page.evaluate(() => !!document.querySelector('.menu, .ctx-menu, .popmenu')), 'File menu opens');
  await shot(page, 'menubar');
  assert.deepEqual(errors, []);
});

test('Drawings: right-click an image → Scale image, two points, the real distance: the image is resized to match', async () => {
  const { page, errors } = await app.open();
  await page.evaluate(() => plumb.ui.setMode('drawings')); await page.waitForTimeout(800);
  await dropPNG(page, '#draw-canvas');
  const im0 = await page.evaluate(() => { const ed = plumb.drawings; ed.sel.clear(); const im = ed.dw.ents.at(-1); return { id: im.id, p: im.p, w: im.w, h: im.h }; });
  // right-click the image: the menu offers Scale image
  const at = await page.evaluate(({ p, w, h }) => { const ed = plumb.drawings; const r = ed.canvas.getBoundingClientRect(); const s = { x: (p.x + w / 2 - ed.v.cx) * ed.v.z + ed.v.W / 2, y: -(p.y + h / 2 - ed.v.cy) * ed.v.z + ed.v.H / 2 }; return { x: r.left + s.x, y: r.top + s.y }; }, im0);
  await page.mouse.click(at.x, at.y, { button: 'right' }); await page.waitForTimeout(200);
  await page.click('.menu >> text=Scale image…'); await page.waitForTimeout(200);
  // first point: its lower-left corner; second: 0.5 of its width along; then 10' between them
  const typ = async (t) => { await page.evaluate((t) => plumb.drawings.submit(t), t); await page.waitForTimeout(120); };
  await typ(`${im0.p.x},${im0.p.y}`); await typ(`${im0.p.x + im0.w / 2},${im0.p.y}`); await typ(`10'`);
  const im1 = await page.evaluate((id) => { const e = plumb.drawings.ent(id); return { p: e.p, w: e.w, h: e.h }; }, im0.id);
  assert.ok(Math.abs(im1.w / 2 - 120) < 1e-6, `half its width is now 10' (got ${im1.w / 2})`);
  assert.ok(Math.abs(im1.w / im1.h - im0.w / im0.h) < 1e-9, 'proportions kept');
  assert.ok(Math.abs(im1.p.x - im0.p.x) < 1e-6 && Math.abs(im1.p.y - im0.p.y) < 1e-6, 'the first point stays put');
  await page.evaluate(() => plumb.undo()); await page.waitForTimeout(200);
  assert.ok(Math.abs(await page.evaluate((id) => plumb.drawings.ent(id).w, im0.id) - im0.w) < 1e-9, 'one undo');
  assert.deepEqual(errors, []);
});

test('Models: right-click a placed image → Scale image, click two points on it, type the distance', async () => {
  const { page, errors } = await app.open();
  await page.evaluate(() => { plumb.ui.setMode('model'); plumb.view.setView?.('top'); }); await page.waitForTimeout(800);
  await dropPNG(page, '#view canvas');
  const r = await page.evaluate(() => {
    const app = plumb; const inst = app.ctxDef().insts.at(-1); const dw = app.model.drawings.at(-1); const im = dw.ents[0];
    const W = app.ctxWorld().multiply(inst.m); const THREE_V = (x, y) => app.view.modelCenter().clone().set(x, y, 0).applyMatrix4(W);
    const a = THREE_V(im.p.x, im.p.y), b = THREE_V(im.p.x + im.w, im.p.y);
    return { id: inst.id, w0: im.w, p0: im.p, sa: app.view.toScreen(a), sb: app.view.toScreen(b) };
  });
  // the right-click menu has it
  const items = await page.evaluate((id) => { const app = plumb; app.clearSel(false); app.selItem({ type: 'inst', id }); app.selChanged(); app.ui.contextMenu(100, 100, { type: 'inst', id }); return [...document.querySelectorAll('.menu button, .menu [role=menuitem]')].map((b) => b.textContent); }, r.id);
  assert.ok(items.some((t) => /Scale image/.test(t)), items.join('|'));
  await page.click('.menu >> text=Scale image…'); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => plumb.toolName), 'scaleimage');
  await page.evaluate(({ sa, sb }) => { const t = plumb.tool; t.move({ x: sa.x, y: sa.y }); t.click({ x: sa.x, y: sa.y }); t.move({ x: sb.x, y: sb.y }); t.click({ x: sb.x, y: sb.y }); }, r);
  const ok = await page.evaluate(() => plumb.tool.vcb(`20'`));
  assert.ok(ok, 'the typed distance applies');
  const im = await page.evaluate(() => { const e = plumb.model.drawings.at(-1).ents[0]; return { w: e.w, p: e.p }; });
  assert.ok(Math.abs(im.w - 240) < 0.5, `the clicked width is now 20' (got ${im.w})`);
  assert.ok(Math.abs(im.p.x - r.p0.x) < 0.5 && Math.abs(im.p.y - r.p0.y) < 0.5, 'scaled around the first point');
  assert.equal(await page.evaluate(() => plumb.toolName), 'select', 'back to Select');
  await shot(page, 'scaleimage-model');
  assert.deepEqual(errors, []);
});

test('a project double-clicked in Finder opens (asking first when the open one isn’t saved)', async () => {
  const { page, errors } = await app.open();
  const text = await page.evaluate(() => { plumb.model.settings.name = 'From Finder'; return JSON.stringify(plumb.model.serialize()); });
  await page.evaluate(() => plumb.newModel()); await page.waitForTimeout(300);
  await page.evaluate((text) => plumb.ui.openFromFinder({ text, name: 'From Finder.plumb', path: '/Users/x/Plumb/Projects/From Finder.plumb' }), text);
  await page.waitForTimeout(200);
  assert.match(await page.evaluate(() => document.querySelector('.modal')?.innerText || ''), /hasn’t been saved/);
  await page.click('.modal [data-ok]'); await page.waitForTimeout(500);
  const r = await page.evaluate(() => ({ name: plumb.model.settings.name, path: plumb.filePath, faces: plumb.model.root.mesh.f.size }));
  assert.equal(r.name, 'From Finder'); assert.equal(r.path, '/Users/x/Plumb/Projects/From Finder.plumb');
  // the same file again, unchanged: nothing to ask, it's already open
  await page.evaluate((text) => plumb.ui.openFromFinder({ text, name: 'From Finder.plumb', path: '/Users/x/Plumb/Projects/From Finder.plumb' }), text);
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => !!document.querySelector('.modal')), false);
  // an unreadable file is reported
  await page.evaluate(() => plumb.ui.openFromFinder({ error: 'Couldn’t open X.plumb: permission denied' })); await page.waitForTimeout(200);
  assert.match(await page.evaluate(() => document.body.innerText), /permission denied/);
  assert.deepEqual(errors, []);
});

test('Project and Crew are switched off for now: no buttons, no way in, and the crew doesn’t run', async () => {
  const { page, errors } = await app.open();
  const r = await page.evaluate(() => ({
    project: document.querySelectorAll('[data-mode="project"]').length, crew: document.querySelectorAll('[data-cmd="crew"]').length,
    modes: [...document.querySelectorAll('[data-mode]')].map((b) => b.textContent.trim()),
  }));
  assert.equal(r.project, 0); assert.equal(r.crew, 0); assert.deepEqual(r.modes, ['Drawings', 'Models', 'Sheets']);
  await page.evaluate(() => plumb.ui.setMode('project')); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => plumb.mode), 'model', 'asking for the Project space lands in Models');
  await page.evaluate(() => plumb.ui.cmd?.('crew')); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => !!document.querySelector('.crew-window, .crew-back')), false, 'no Crew window');
  assert.equal(await page.evaluate(() => !!plumb.crewRoom), false, 'the crew runtime never started');
  assert.deepEqual(errors, []);
});
