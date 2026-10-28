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
const clickAt = async (x, y) => { const q = await S(x, y); await p.mouse.move(q.x, q.y, { steps: 2 }); await p.waitForTimeout(80); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(120); };
const moveTo = async (x, y) => { const q = await S(x, y); await p.mouse.move(q.x, q.y, { steps: 4 }); await p.waitForTimeout(150); };
const type = async (t) => { await p.focus('#cmd-input'); await p.keyboard.type(t); await p.keyboard.press('Enter'); await p.waitForTimeout(100); };
const last = () => p.evaluate(() => { const c = plumb.drawings.dw.ents.at(-1); return c.t + ' ' + JSON.stringify({ c: [+c.c.x.toFixed(3), +c.c.y.toFixed(3)], r: c.r }); });
await type('LINE'); await type('-100,0'); await type('100,0'); await p.keyboard.press('Escape');
await type('LINE'); await type('-50,-86.6025'); await type('50,86.6025'); await p.keyboard.press('Escape');
await type('TL'); await clickAt(70, 0.2); console.log(await p.evaluate(() => document.getElementById('cmd-prompt').innerText));
await type('40,0'); await moveTo(42, 15); await shot('tl1'); await type('20'); console.log('above', await last());
await type('TL'); await clickAt(-80, 0); await clickAt(-30, 0.3); await moveTo(-30, -9); await p.focus('#cmd-input'); await p.keyboard.press('Enter'); await p.waitForTimeout(100); console.log('below, Enter', await last());
// along the slanted line, via CIRCLE > Tline, size by click
await type('C'); await type('TL'); await clickAt(25, 43.30); await clickAt(-25, -43.3); await moveTo(-40, -20); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(120); console.log('slanted click', await last());
console.log(await p.evaluate(() => { const c = plumb.drawings.dw.ents.at(-1); const d = Math.abs(Math.sin(Math.PI / 3) * c.c.x - Math.cos(Math.PI / 3) * c.c.y); return 'dist to line ' + d.toFixed(4) + ' r ' + c.r.toFixed(4); }));
// TC on a single line point
await type('TC'); await clickAt(80, 0); await moveTo(80, 12); await type('10'); console.log('TC on one line', await last());
await shot('tl2'); console.log(errs.join('\n')); await b.close();
