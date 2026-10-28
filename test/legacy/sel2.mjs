import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(800); await p.click('#dw-add'); await p.waitForTimeout(300);
await p.evaluate(() => { const d = plumb.drawings; d.v.cx = 50; d.v.cy = 0; d.v.z = 4; d.draw(); d.commit('t', () => { d.add({ t: 'line', a: { x: 0, y: 0 }, b: { x: 20, y: 0 } }); d.add({ t: 'line', a: { x: 40, y: 0 }, b: { x: 60, y: 0 } }); d.add({ t: 'line', a: { x: 80, y: -10 }, b: { x: 100, y: 10 } }); }); });
const S = (x, y) => p.evaluate(([x, y]) => { const d = plumb.drawings; const s = d.toScreen({ x, y }); const r = d.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y]);
const sel = () => p.evaluate(() => [...plumb.drawings.sel].map((id) => plumb.drawings.dw.ents.findIndex((e) => e.id === id)).sort().join(','));
const clear = () => p.evaluate(() => { plumb.drawings.sel.clear(); plumb.drawings.draw(); });
// click-click window around lines 0 and 1
let q = await S(-5, 8); await p.mouse.move(q.x, q.y); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(80);
q = await S(65, -8); await p.mouse.move(q.x, q.y, { steps: 6 }); await p.waitForTimeout(80); await shot('sel-win');
await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(80); console.log('click-click window', await sel());
// click-click crossing (right to left) touching line 1 and 2
await clear(); q = await S(90, 8); await p.mouse.move(q.x, q.y); await p.mouse.down(); await p.mouse.up(); q = await S(50, -8); await p.mouse.move(q.x, q.y, { steps: 5 }); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(80); console.log('click-click crossing', await sel());
// lasso drag clockwise starting to the right, around line 2 only
await clear(); const ring = []; for (let k = 0; k <= 24; k++) { const a = (k / 24) * Math.PI * 2; ring.push([90 + 18 * Math.cos(a), 18 * Math.sin(a)]); }
q = await S(...ring[0]); await p.mouse.move(q.x, q.y); await p.mouse.down(); for (const r of ring.slice(1)) { q = await S(...r); await p.mouse.move(q.x, q.y, { steps: 2 }); } await shot('sel-lasso'); await p.mouse.up(); await p.waitForTimeout(80); console.log('window lasso', await sel());
// crossing lasso: start moving left, small loop touching line 1 midpoint only partly
await clear(); const ring2 = [[55, 5], [45, 5], [45, -5], [55, -5]]; q = await S(...ring2[0]); await p.mouse.move(q.x, q.y); await p.mouse.down(); for (const r of ring2.slice(1)) { q = await S(...r); await p.mouse.move(q.x, q.y, { steps: 4 }); } await p.mouse.up(); await p.waitForTimeout(80); console.log('crossing lasso', await sel());
// esc cancels a pending window
await clear(); q = await S(-5, 8); await p.mouse.move(q.x, q.y); await p.mouse.down(); await p.mouse.up(); await p.focus('#cmd-input'); await p.keyboard.press('Escape'); q = await S(65, -8); await p.mouse.move(q.x, q.y); await p.waitForTimeout(80); console.log('after esc box', await p.evaluate(() => !!plumb.drawings.box), await sel());
// inside a command: MOVE select with click-click window
await p.focus('#cmd-input'); await p.keyboard.type('M'); await p.keyboard.press('Enter'); q = await S(-5, 8); await p.mouse.move(q.x, q.y); await p.mouse.down(); await p.mouse.up(); q = await S(25, -8); await p.mouse.move(q.x, q.y, { steps: 3 }); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(80);
console.log('move selbuf', await p.evaluate(() => plumb.drawings.selBuf.length));
console.log(errs.join('\n')); await b.close();
