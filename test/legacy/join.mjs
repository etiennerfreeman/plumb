import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(800); await p.click('#dw-add'); await p.waitForTimeout(300);
await p.evaluate(() => { const d = plumb.drawings; d.v.cx = 60; d.v.cy = 0; d.v.z = 2.5; d.draw(); });
const type = async (t) => { await p.focus('#cmd-input'); await p.keyboard.type(t); await p.keyboard.press('Enter'); await p.waitForTimeout(80); };
const ents = () => p.evaluate(() => plumb.drawings.dw.ents.map((e) => e.t + (e.t === 'pline' ? `(${e.pts.length}${e.closed ? ',closed' : ''})` : e.t === 'line' ? `(${e.a.x},${e.a.y}→${e.b.x},${e.b.y})` : e.t === 'arc' ? `(${(e.a0*180/Math.PI).toFixed(0)}..${(e.a1*180/Math.PI).toFixed(0)})` : '')).join(' '));
const all = () => p.evaluate(() => { const d = plumb.drawings; d.sel = new Set(d.dw.ents.map((e) => e.id)); });
// 1) square from 4 separate lines -> closed polyline
for (const [a, b] of [['0,0', '40,0'], ['40,0', '40,40'], ['40,40', '0,40'], ['0,40', '0,0']]) { await type('LINE'); await type(a); await type(b); await p.keyboard.press('Escape'); }
await all(); await type('J'); console.log('square:', await ents(), '|', await p.evaluate(() => plumb.drawings.history.at(-1)));
await type('U'); await p.waitForTimeout(150); console.log('undo:', await ents());
await type('ERASE'); await all(); await p.evaluate(() => { const d = plumb.drawings; d.commit('x', () => { d.dw.ents = []; }); });
// 2) collinear with a gap -> one line
for (const [a, b] of [['0,-20', '30,-20'], ['50,-20', '90,-20'], ['25,-20', '35,-20']]) { await type('LINE'); await type(a); await type(b); await p.keyboard.press('Escape'); }
await all(); await type('J'); console.log('collinear:', await ents());
await p.evaluate(() => { const d = plumb.drawings; d.commit('x', () => { d.dw.ents = []; }); });
// 3) two arcs of one circle -> circle; plus line + arc chain -> polyline
await p.evaluate(() => { const d = plumb.drawings; d.commit('arcs', () => { d.add({ t: 'arc', c: { x: 0, y: 0 }, r: 20, a0: 0, a1: Math.PI }); d.add({ t: 'arc', c: { x: 0, y: 0 }, r: 20, a0: Math.PI, a1: 2 * Math.PI }); d.add({ t: 'line', a: { x: 60, y: 0 }, b: { x: 100, y: 0 } }); d.add({ t: 'arc', c: { x: 110, y: 0 }, r: 10, a0: Math.PI, a1: 2 * Math.PI }); d.add({ t: 'pline', pts: [{ x: 120, y: 0 }, { x: 120, y: 30 }, { x: 140, y: 30 }], closed: false }); }); });
await all(); await type('J'); console.log('arcs/chain:', await ents(), '|', await p.evaluate(() => plumb.drawings.history.at(-1)));
await p.evaluate(() => plumb.drawings.zoomExtents()); await p.waitForTimeout(200); await shot('join');
console.log(errs.join('\n')); await b.close();
