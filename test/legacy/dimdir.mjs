import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
const SP = '/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/';
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
await p.click('[data-mode="sheets"]'); await p.waitForTimeout(800);
await p.evaluate(() => { const S = plumb.sheets; S.addPage(); S.render(true); S.setTool('dimension'); });
await p.waitForTimeout(300);
const scr = (x, y) => p.evaluate(([x, y]) => { const S = plumb.sheets; const r = S.stage.getBoundingClientRect(); return { x: r.left + x * S.z, y: r.top + y * S.z }; }, [x, y]);
const clk = async (x, y) => { const q = await scr(x, y); await p.mouse.move(q.x, q.y, { steps: 3 }); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(120); };
for (const [label, cx, cy] of [['above → horizontal', 4, 2.5], ['beside → vertical', 7, 4.5], ['corner → aligned', 2.5, 2.4]]) {
  await clk(3, 5); await clk(6, 3.5); const q = await scr(cx, cy); await p.mouse.move(q.x, q.y, { steps: 4 }); await p.waitForTimeout(100); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(150);
  const d = await p.evaluate(() => { const S = plumb.sheets; const it = S.items().filter((x) => x.type === 'dim').at(-1); const C = S.ctx(S.page(), S.pageIdx); return it.dir + ' ' + C.dimValue(it, it.a, it.b) + ' off ' + it.off.toFixed(2); });
  console.log(label, ':', d);
}
await p.screenshot({ path: SP + 'dimdir.png' });
console.log(errs.join('\n')); await b.close();
