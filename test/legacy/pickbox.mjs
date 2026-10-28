import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png`, clip: { x: 300, y: 250, width: 600, height: 400 } });
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(800); await p.click('#dw-add'); await p.waitForTimeout(300);
await p.evaluate(() => { const d = plumb.drawings; d.v.cx = 0; d.v.cy = 0; d.v.z = 3; d.draw(); });
const S = (x, y) => p.evaluate(([x, y]) => { const d = plumb.drawings; const s = d.toScreen({ x, y }); const r = d.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y]);
const type = async (t) => { await p.focus('#cmd-input'); await p.keyboard.type(t); await p.keyboard.press('Enter'); await p.waitForTimeout(80); };
await type('LINE'); await type('-60,0'); await type('60,0'); await p.keyboard.press('Escape');
let q = await S(10, 0.5);
for (const [cmd, name] of [['TRIM', 'trim'], ['TL', 'tl'], ['MOVE', 'move'], ['LINE', 'line']]) {
  await type(cmd); await p.mouse.move(q.x - 30, q.y - 20); await p.mouse.move(q.x, q.y, { steps: 3 }); await p.waitForTimeout(150);
  console.log(cmd, await p.evaluate(() => plumb.drawings.picking() + ' ' + plumb.drawings.req?.kind + ' ' + plumb.drawings.req?.prompt)); await shot('pb-' + name); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
}
console.log(errs.join('\n')); await b.close();
