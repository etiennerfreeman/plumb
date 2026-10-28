import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3500);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
await p.evaluate(() => { plumb.model.addModel('T'); plumb.switchModel(plumb.model.models.at(-1).id); });
await p.waitForTimeout(400);
const scr = (x, y, z) => p.evaluate(([x, y, z]) => { const s = plumb.view.toScreen(new plumb.view.camera.position.constructor(x, y, z)); const r = plumb.view.renderer.domElement.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y, z]);
// three groups (boxes) in a row
await p.evaluate(() => { const app = plumb; for (let k = 0; k < 3; k++) { app.begin('b'); const d = app.model.newDef('group', 'B' + k); const m = d.mesh; m.addPolyline([0, 24, 24, 0].map((x, i) => new plumb.view.camera.position.constructor(x, [0, 0, 24, 24][i], 0)), true); const T = new plumb.view.camera.matrix.constructor().makeTranslation(k * 60, 0, 0); app.model.root.insts.push(app.model.newInst(d.id, T)); } app.changed(null); app.view.setView('top'); });
await p.waitForTimeout(300); await p.evaluate(() => plumb.view.zoomExtents()); await p.waitForTimeout(900);
const sel = () => p.evaluate(() => plumb.sel.insts.size);
const clickAt = async (q) => { await p.mouse.move(q.x, q.y); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(80); };
// click-click window around first two
await p.waitForTimeout(800); const pts = []; for (const [x, y] of [[0,0],[24,0],[24,24],[0,24],[60,0],[84,0],[84,24],[60,24]]) pts.push(await scr(x, y, 0)); const X0 = Math.min(...pts.map(q=>q.x)) - 15, X1 = Math.max(...pts.map(q=>q.x)) + 15, Y0 = Math.min(...pts.map(q=>q.y)) - 15, Y1 = Math.max(...pts.map(q=>q.y)) + 15;
await clickAt({ x: X0, y: Y1 }); console.log('mode', await p.evaluate(() => plumb.toolName + ' ' + plumb.tool.mode + ' ' + JSON.stringify(plumb.tool.start) + ' ' + plumb.model.root.insts.length)); let q = { x: X1, y: Y0 }; console.log('box test', await p.evaluate(([a,b]) => { const r = plumb.view.renderer.domElement.getBoundingClientRect(); return plumb.boxSelect({x:a.x-r.left,y:a.y-r.top},{x:b.x-r.left,y:b.y-r.top}, false).length; }, [await scr(-10,-10,0), q])); await p.mouse.move(q.x, q.y, { steps: 5 }); await shot('ms1'); await clickAt(q); console.log('window', await sel());
// Esc clears; crossing right->left touching boxes 2 and 3
await p.keyboard.press('Escape'); await p.waitForTimeout(80); await clickAt(await scr(140, 30, 0)); await clickAt(await scr(80, 10, 0)); console.log('crossing', await sel());
// lasso around box 3 only (window lasso: start moving right)
await p.keyboard.press('Escape'); const ring = []; for (let k = 0; k <= 20; k++) { const a = -Math.PI / 2 + (k / 20) * Math.PI * 2; ring.push([132 + 30 * Math.cos(a), 12 + 30 * Math.sin(a)]); }
q = await scr(ring[0][0] - 3, ring[0][1], 0); await p.mouse.move(q.x, q.y); await p.mouse.down(); for (const r of ring) { q = await scr(r[0], r[1], 0); await p.mouse.move(q.x, q.y, { steps: 2 }); } console.log('lasso el', await p.evaluate(() => { const s = document.getElementById('sellasso'); const r = s.getBoundingClientRect(); return s.hidden + ' ' + JSON.stringify(r) + ' ' + s.querySelector('path').getAttribute('d').slice(0, 60) + ' mode ' + plumb.tool.mode; })); await shot('ms2'); await p.mouse.up(); await p.waitForTimeout(80);
console.log('lasso', await p.evaluate(() => [...plumb.sel.insts].map((id) => plumb.model.root.insts.findIndex((i) => i.id === id)).join(',')));
// shift-window removes
await clickAt(await scr(-10, -10, 0)); await p.keyboard.down('Shift'); q = await scr(150, 34, 0); await p.mouse.move(q.x, q.y); await p.mouse.down(); await p.mouse.up(); await p.keyboard.up('Shift'); console.log('shift removes', await sel());
// single click on a box still selects it; second click empty twice clears
await clickAt(await scr(12, 0, 0)); console.log('click box', await sel()); console.log('pre', await p.evaluate(() => plumb.tool.mode)); await clickAt({ x: X1 + 120, y: Y0 - 120 }); console.log('mid', await p.evaluate(() => plumb.tool.mode + JSON.stringify(plumb.tool.start)), X1+120, Y0-120); await clickAt({ x: X1 + 121, y: Y0 - 120 }); console.log('two clicks empty', await sel());
console.log(errs.join('\n')); await b.close();
