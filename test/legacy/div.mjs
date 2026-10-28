import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
// MODEL: new empty model, draw rectangle via API-free: use tools
await p.evaluate(() => { plumb.newModel(); });
await p.waitForTimeout(300);
await p.evaluate(() => { const T = plumb.view.camera.position.constructor; const m = plumb.ctxDef().mesh; plumb.begin('r'); const { keys } = m.addPolyline([new T(0,0,0), new T(120,0,0), new T(120,60,0), new T(0,60,0)], true); m.heal(keys); plumb.changed(plumb.ctxDef()); plumb.view.zoomExtents(); });
await p.waitForTimeout(1500);
const ed = await p.evaluate(() => { const v = plumb.view; const r = v.renderer.domElement.getBoundingClientRect(); const T = v.camera.position.constructor; const a = v.toScreen(new T(0,0,0)), bb = v.toScreen(new T(120,0,0)); return { ax: r.left + a.x, ay: r.top + a.y, bx: r.left + bb.x, by: r.top + bb.y }; });
const at = (t) => ({ x: ed.ax + (ed.bx - ed.ax) * t, y: ed.ay + (ed.by - ed.ay) * t });
let m = at(0.5); await p.mouse.click(m.x, m.y, { button: 'right' }); await p.waitForTimeout(200);
console.log('menu', await p.$$eval('.menu button', bs => bs.map(b => b.textContent)));
await p.click('.menu button:has-text("Divide")'); await p.waitForTimeout(100);
m = at(0.92); await p.mouse.move(m.x, m.y, { steps: 5 }); await p.waitForTimeout(150); await shot('div1');
console.log('n', await p.evaluate(() => plumb.tools.divide.n), await p.evaluate(() => document.querySelector('#tip').textContent));
await p.keyboard.type('4'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
console.log('edges', await p.evaluate(() => plumb.ctxDef().mesh.e.size), 'faces', await p.evaluate(() => plumb.ctxDef().mesh.f.size), 'face loop', await p.evaluate(() => [...plumb.ctxDef().mesh.f.values()][0].outer.length));
// DRAWINGS
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(500);
await p.evaluate(() => { const ed = plumb.drawings; ed.app.begin('t'); ed.add({ t: 'line', a: { x: 0, y: 0 }, b: { x: 240, y: 0 } }); ed.add({ t: 'circle', c: { x: 120, y: 200 }, r: 60 }); ed.changed(); ed.v.cx = 120; ed.v.cy = 100; ed.v.z = 2; ed.draw(); });
const S = (x, y) => p.evaluate(([x, y]) => { const ed = plumb.drawings; const s = ed.toScreen({ x, y }); const r = document.querySelector('#draw-canvas').getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y]);
let q = await S(120, 0); await p.mouse.click(q.x, q.y, { button: 'right' }); await p.waitForTimeout(200);
console.log('dmenu', await p.$$eval('.menu button', bs => bs.map(b => b.textContent)));
await p.click('.menu button:has-text("Divide")'); await p.waitForTimeout(100);
q = await S(225, 0); await p.mouse.move(q.x, q.y + 3, { steps: 4 }); await p.waitForTimeout(150); await shot('div2');
console.log('tip', await p.evaluate(() => document.querySelector('#draw-tip').textContent));
await p.mouse.click(q.x, q.y + 3); await p.waitForTimeout(200);
console.log('lines', await p.evaluate(() => plumb.drawings.dw.ents.filter(e => e.t === 'line' && Math.abs(e.a.y) < 1e-6 && e.a.x >= 0 && e.b.x <= 240.001).length));
// circle via typed command
await p.click('#cmd-input'); await p.keyboard.type('div'); await p.keyboard.press('Enter'); q = await S(180, 200); await p.mouse.click(q.x, q.y); await p.waitForTimeout(100); await p.keyboard.type('6'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
console.log('arcs', await p.evaluate(() => plumb.drawings.dw.ents.filter(e => e.t === 'arc' && Math.abs(e.r - 60) < 1e-6).length));
console.log(errs.join('\n')); await b.close();
