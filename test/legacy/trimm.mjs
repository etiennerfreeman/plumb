import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(800); await p.click('#dw-add'); await p.waitForTimeout(300);
await p.evaluate(() => { const d = plumb.drawings; d.v.cx = 50; d.v.cy = 10; d.v.z = 5; d.draw(); d.commit('t', () => { d.add({ t: 'line', a: { x: 0, y: 40 }, b: { x: 100, y: 40 } }); for (let k = 0; k < 5; k++) d.add({ t: 'line', a: { x: 10 + k * 20, y: -20 }, b: { x: 10 + k * 20, y: 10 + k * 3 } }); }); });
const S = (x, y) => p.evaluate(([x, y]) => { const d = plumb.drawings; const s = d.toScreen({ x, y }); const r = d.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y]);
const type = async (t) => { await p.focus('#cmd-input'); await p.keyboard.type(t); await p.keyboard.press('Enter'); await p.waitForTimeout(100); };
const L = () => p.evaluate(() => plumb.drawings.dw.ents.slice(1).map((e) => `${+e.a.y.toFixed(1)}..${+e.b.y.toFixed(1)}`).join(' '));
await type('EX');
// click-click box across the top ends
let q = await S(0, 30); await p.mouse.move(q.x, q.y); await p.mouse.down(); await p.mouse.up(); q = await S(95, 5); await p.mouse.move(q.x, q.y, { steps: 5 }); await shot('tm1'); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(150);
console.log('extend box:', await L(), '|', await p.evaluate(() => plumb.drawings.history.at(-1)));
await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
// trim: fence drag across lines at y=-10 with boundary = horizontal line at y=0 → add a horizontal cutter
await p.evaluate(() => { const d = plumb.drawings; d.commit('t2', () => d.add({ t: 'line', a: { x: 0, y: 0 }, b: { x: 100, y: 0 } })); });
await type('TR'); q = await S(0, -12); await p.mouse.move(q.x, q.y); await p.mouse.down(); for (const x of [20, 40, 60, 80, 100]) { const r = await S(x, -12); await p.mouse.move(r.x, r.y, { steps: 3 }); } await p.mouse.up(); await p.waitForTimeout(150);
console.log('trim fence:', await L(), '|', await p.evaluate(() => plumb.drawings.history.at(-1)));
await shot('tm2'); console.log(errs.join('\n')); await b.close();
