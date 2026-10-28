import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(800); await p.click('#dw-add'); await p.waitForTimeout(300);
// two sheets: source on "Base" (heavy dashed), targets on a new active sheet
await p.evaluate(() => { const d = plumb.drawings; d.v.cx = 50; d.v.cy = 0; d.v.z = 5; const base = d.dw.sheets[0].id; d.commit('t', () => { d.add({ t: 'line', a: { x: 0, y: 20 }, b: { x: 100, y: 20 }, pen: 'h', lt: 'dashed', sheet: base }); }); const s2 = { id: 'sx', name: 'Trace 2', tint: 'canary', pen: 'm', lt: 'solid' }; d.dw.sheets.push(s2); d.dw.active = 'sx'; d.commit('t2', () => { for (let k = 0; k < 4; k++) d.add({ t: 'line', a: { x: k * 25, y: -10 }, b: { x: k * 25 + 20, y: -10 } }); }); d.draw(); });
const S = (x, y) => p.evaluate(([x, y]) => { const d = plumb.drawings; const s = d.toScreen({ x, y }); const r = d.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y]);
const clickAt = async (x, y) => { const q = await S(x, y); await p.mouse.move(q.x, q.y); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(100); };
const st = () => p.evaluate(() => plumb.drawings.dw.ents.map((e) => `${e.pen}/${e.lt ?? '-'}/${e.sheet === 'sx' ? 'T2' : 'B'}`).join(' '));
await p.focus('#cmd-input'); await p.keyboard.type('MA'); await p.keyboard.press('Enter');
await clickAt(50, 20); // source on the other sheet
await clickAt(10, -10); console.log('after one click:', await st());
// box across the rest
let q = await S(22, -4); await p.mouse.move(q.x, q.y); await p.mouse.down(); await p.mouse.up(); q = await S(98, -16); await p.mouse.move(q.x, q.y, { steps: 3 }); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(100);
console.log('after box:', await st());
await p.focus('#cmd-input'); await p.keyboard.press('Enter'); await p.waitForTimeout(100);
console.log(await p.evaluate(() => plumb.drawings.history.slice(-3).join(' / ')));
console.log(errs.join('\n')); await b.close();
