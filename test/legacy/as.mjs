import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(600);
const W = (x, y) => p.evaluate(([x, y]) => { const d = plumb.drawings; const r = d.canvas.getBoundingClientRect(); const s = d.toScreen({ x, y }); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y]);
const sel = () => p.evaluate(() => [...plumb.drawings.sel].map(id => { const e = plumb.drawings.ent(id); return e.t + '@' + plumb.drawings.dw.sheets.find(s => s.id === e.sheet).name; }).join(','));
// property line (Survey sheet) at x=-144; deck rect (Concept) at x=0
let s = await W(-144, 0); await p.mouse.click(s.x, s.y); await p.waitForTimeout(100);
console.log('click survey line:', await sel(), '|', await p.evaluate(() => document.querySelector('#cmd-history').innerText.split('\n').slice(-1)[0]));
s = await W(0, 100); await p.mouse.click(s.x, s.y); console.log('click deck:', await sel());
await p.keyboard.press('Escape');
// window everything
const a = await W(-200, -250), c = await W(560, 400); await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(c.x, c.y, { steps: 5 }); await p.mouse.up();
console.log('window all:', (await sel()).split(',').map(x => x.split('@')[1]).reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {}));
await p.keyboard.press('Escape');
// trim still uses survey lines as edges: switch to survey sheet and select
await p.click('[data-sheet] .nm >> text=Survey'); s = await W(-144, 0); await p.mouse.click(s.x, s.y); console.log('after switching:', await sel());
console.log(errs.join('\n')); await b.close();
