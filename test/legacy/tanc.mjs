import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(800); await p.click('#dw-add'); await p.waitForTimeout(300);
await p.evaluate(() => { const d = plumb.drawings; d.v.cx = 0; d.v.cy = 0; d.v.z = 3; d.draw(); });
const S = (x, y) => p.evaluate(([x, y]) => { const d = plumb.drawings; const s = d.toScreen({ x, y }); const r = d.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y]);
const type = async (t) => { await p.focus('#cmd-input'); await p.keyboard.type(t); await p.keyboard.press('Enter'); await p.waitForTimeout(100); };
// two crossing lines: horizontal and 60°
await type('LINE'); await type('-100,0'); await type('100,0'); await p.keyboard.press('Escape');
await type('LINE'); await type('-50,-86.6025'); await type('50,86.6025'); await p.keyboard.press('Escape');
await type('TC');
let q = await S(0.5, 0.3); await p.mouse.move(q.x, q.y, { steps: 2 }); await p.waitForTimeout(150); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(150);
console.log(await p.evaluate(() => document.getElementById('cmd-prompt').innerText));
q = await S(60, 20); await p.mouse.move(q.x, q.y, { steps: 4 }); await p.waitForTimeout(200); await shot('tc1');
await type('24'); // diameter 24
console.log(await p.evaluate(() => { const c = plumb.drawings.dw.ents.at(-1); return JSON.stringify({ t: c.t, c: [c.c.x.toFixed(3), c.c.y.toFixed(3)], r: c.r }); }));
// check tangency: distance from center to both lines == r
console.log(await p.evaluate(() => { const c = plumb.drawings.dw.ents.at(-1); const d1 = Math.abs(c.c.y); const d2 = Math.abs(Math.sin(Math.PI / 3) * c.c.x - Math.cos(Math.PI / 3) * c.c.y); return [d1.toFixed(4), d2.toFixed(4)].join(' '); }));
// second: other corner, Enter reuses the last diameter
await type('TC'); q = await S(0.3, 0.2); await p.mouse.move(q.x, q.y); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(100);
q = await S(-40, 30); await p.mouse.move(q.x, q.y, { steps: 4 }); await p.waitForTimeout(150); await p.focus('#cmd-input'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
console.log(await p.evaluate(() => { const c = plumb.drawings.dw.ents.at(-1); return JSON.stringify({ c: [c.c.x.toFixed(3), c.c.y.toFixed(3)], r: c.r }); }));
// via CIRCLE > Ttr, with feet
await type('C'); await type('T'); q = await S(0, 0); await p.mouse.move(q.x + 1, q.y + 1); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(100);
q = await S(10, -60); await p.mouse.move(q.x, q.y, { steps: 4 }); await p.waitForTimeout(150); await type("3'");
console.log(await p.evaluate(() => { const c = plumb.drawings.dw.ents.at(-1); return JSON.stringify({ c: [c.c.x.toFixed(3), c.c.y.toFixed(3)], r: c.r }); }));
await shot('tc2'); console.log(errs.join('\n')); await b.close();
