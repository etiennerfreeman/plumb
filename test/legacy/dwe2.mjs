import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(2500);
const S = (q) => p.evaluate((q) => { const v = plumb.view; const r = v.renderer.domElement.getBoundingClientRect(); const s = v.toScreen(new (v.camera.position.constructor)(q.x, q.y, q.z || 0)); return { x: r.left + s.x, y: r.top + s.y }; }, q);
// enter via context menu path
const inst = await p.evaluate(() => plumb.model.root.insts.find(i => plumb.model.def(i.def).kind === 'drawing').id);
await p.evaluate((id) => plumb.enterDrawing(id), inst); await p.waitForTimeout(300);
const pl = await p.evaluate(() => { const f = plumb.tools.dwedit.f; const e = f.editable.find(x => x.t === 'plant'); const w = new (plumb.view.camera.position.constructor)(e.p.x, e.p.y, 0).applyMatrix4(f.world); return { id: e.id, p: e.p, w: { x: w.x, y: w.y, z: w.z } }; });
let s = await S(pl.w); await p.mouse.click(s.x, s.y); await p.waitForTimeout(200);
console.log('sel', await p.evaluate(() => [...plumb.dwSel]), pl.id);
await p.keyboard.press('m'); s = await S(pl.w); await p.mouse.click(s.x, s.y); await p.waitForTimeout(100);
const s2 = await S({ x: pl.w.x + 60, y: pl.w.y, z: pl.w.z }); await p.mouse.move(s2.x, s2.y, { steps: 3 }); await p.keyboard.type("10'"); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
console.log('moved 10ft', pl.p, await p.evaluate((id) => plumb.model.drawings[0].ents.find(x => x.id === id).p, pl.id));
// rotate a line 90deg
const ln = await p.evaluate(() => { const f = plumb.tools.dwedit.f; const e = f.editable.find(x => x.t === 'line' || x.t === 'pline'); return e.id; });
await p.evaluate((id) => { plumb.dwSel = new Set([id]); }, ln);
await p.keyboard.press('q'); s = await S(pl.w); await p.mouse.click(s.x, s.y); await p.keyboard.type('90'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
console.log('rotate typed before ref', await p.evaluate(() => [plumb.tools.dwedit.pts.length, plumb.model.undoStack.slice(-1)[0].label]));
await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
console.log('exit', await p.evaluate(() => [!!plumb.dwEdit, plumb.toolName]));
// drawings space sees the change
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(500);
console.log('drawing ent', await p.evaluate((id) => plumb.drawings.dw.ents.find(x => x.id === id).p, pl.id));
console.log(errs.join('\n')); await b.close();
