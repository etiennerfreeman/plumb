import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(800); await p.click('#dw-add'); await p.waitForTimeout(300);
await p.evaluate(() => { const d = plumb.drawings; d.v.cx = 50; d.v.cy = 0; d.v.z = 4; d.draw(); });
const S = (x, y) => p.evaluate(([x, y]) => { const d = plumb.drawings; const s = d.toScreen({ x, y }); const r = d.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y]);
const clickAt = async (x, y, mod) => { const q = await S(x, y); await p.mouse.move(q.x, q.y); if (mod) await p.keyboard.down(mod); await p.mouse.down(); await p.mouse.up(); if (mod) await p.keyboard.up(mod); await p.waitForTimeout(100); };
const type = async (t) => { await p.focus('#cmd-input'); await p.keyboard.type(t); await p.keyboard.press('Enter'); await p.waitForTimeout(100); };
const L = () => p.evaluate(() => plumb.drawings.dw.ents.filter((e) => e.t === 'line').map((e) => `(${+e.a.x.toFixed(2)},${+e.a.y.toFixed(2)}→${+e.b.x.toFixed(2)},${+e.b.y.toFixed(2)})`).join(' '));
// horizontal line 0..100 at y=0; verticals at x=30 (y -20..20), x=60 (y -20..20), and a short line at x=80 y 5..15 (doesn't reach y=0)
await p.evaluate(() => { const d = plumb.drawings; d.commit('t', () => { d.add({ t: 'line', a: { x: 0, y: 0 }, b: { x: 100, y: 0 } }); d.add({ t: 'line', a: { x: 30, y: -20 }, b: { x: 30, y: 20 } }); d.add({ t: 'line', a: { x: 60, y: -20 }, b: { x: 60, y: 20 } }); d.add({ t: 'line', a: { x: 80, y: 5 }, b: { x: 80, y: 15 } }); }); });
// TRIM with boundary = x=60 only: clicking the horizontal at x=10 should cut back to 60 (ignoring x=30)
await type('TR'); await type('B'); await clickAt(60, 10); await p.focus('#cmd-input'); await p.keyboard.press('Enter'); await p.waitForTimeout(100);
await clickAt(10, 0); console.log('trim to boundary:', await L());
// shift-click: extend the x=80 line down to the boundary? boundary is x=60 (vertical) → can't; switch boundary to the horizontal
await type('B'); await clickAt(90, 0); await p.focus('#cmd-input'); await p.keyboard.press('Enter'); await p.waitForTimeout(100);
await clickAt(80, 6, 'Shift'); console.log('shift extend:', await L()); await shot('tb1');
await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
// EXTEND with edge extend: x=30 line boundary is the short (now 80, 0..15) line? use horizontal shortened (60..100): extend x=30 line? test: extend horizontal leftward to x=30 line with Edge mode off → reaches; 
await type('EX'); await type('E'); await type('B'); await clickAt(30, 15); await p.focus('#cmd-input'); await p.keyboard.press('Enter'); await p.waitForTimeout(100); await clickAt(62, 0); console.log('extend to x=30:', await L());
console.log(await p.evaluate(() => plumb.drawings.history.slice(-3).join(' / ')));
console.log(errs.join('\n')); await b.close();
