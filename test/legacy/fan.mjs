import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(800); await p.click('#dw-add'); await p.waitForTimeout(300);
await p.evaluate(() => { const d = plumb.drawings; d.v.cx = 60; d.v.cy = 40; d.v.z = 4; d.draw(); });
const S = (x, y) => p.evaluate(([x, y]) => { const d = plumb.drawings; const s = d.toScreen({ x, y }); const r = d.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y]);
const clickAt = async (x, y) => { const q = await S(x, y); await p.mouse.move(q.x, q.y, { steps: 2 }); await p.waitForTimeout(60); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(100); };
const type = async (t, enter = true) => { await p.focus('#cmd-input'); await p.keyboard.type(t); if (enter) await p.keyboard.press('Enter'); await p.waitForTimeout(100); };
// two lines that would meet at (0,0): along 10° and 70°, not touching
await p.evaluate(() => { const d = plumb.drawings; const P = (r, a) => ({ x: r * Math.cos(a * Math.PI / 180), y: r * Math.sin(a * Math.PI / 180) }); d.commit('t', () => { d.add({ t: 'line', a: P(40, 10), b: P(110, 10) }); d.add({ t: 'line', a: P(30, 70), b: P(90, 70) }); }); });
await type('AB'); await clickAt(...await p.evaluate(() => { const e = plumb.drawings.dw.ents[0]; return [(e.a.x + e.b.x) / 2, (e.a.y + e.b.y) / 2]; }));
await clickAt(...await p.evaluate(() => { const e = plumb.drawings.dw.ents[1]; return [(e.a.x + e.b.x) / 2, (e.a.y + e.b.y) / 2]; }));
await clickAt(...await p.evaluate(() => { const e = plumb.drawings.dw.ents[0]; return [(e.a.x + e.b.x) / 2, (e.a.y + e.b.y) / 2]; }));
console.log(await p.evaluate(() => document.getElementById('cmd-prompt').innerText));
await type('5', false); await p.waitForTimeout(200); await shot('fan1'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
console.log(await p.evaluate(() => plumb.drawings.dw.ents.slice(2).map((e) => (Math.atan2(e.a.y, e.a.x) * 180 / Math.PI).toFixed(2) + '° r' + Math.hypot(e.a.x, e.a.y).toFixed(1) + '-' + Math.hypot(e.b.x, e.b.y).toFixed(1)).join(' | ')));
console.log(await p.evaluate(() => plumb.drawings.history.at(-1)));
// blend, preselected via right-click flow
await type('U'); await p.evaluate(() => { const d = plumb.drawings; d.sel = new Set(d.dw.ents.slice(0, 2).map((e) => e.id)); });
await type('AB'); await clickAt(...await p.evaluate(() => { const e = plumb.drawings.dw.ents[1]; return [(e.a.x + e.b.x) / 2, (e.a.y + e.b.y) / 2]; }));
await type('B'); await type('3');
console.log('blend', await p.evaluate(() => plumb.drawings.dw.ents.slice(2).map((e) => (Math.atan2(e.a.y, e.a.x) * 180 / Math.PI).toFixed(2) + '° r' + Math.hypot(e.a.x, e.a.y).toFixed(1) + '-' + Math.hypot(e.b.x, e.b.y).toFixed(1)).join(' | ')));
await shot('fan2'); console.log(errs.join('\n')); await b.close();
