import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
const SP = '/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/';
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
await p.click('[data-mode="sheets"]'); await p.waitForTimeout(800);
const info = await p.evaluate(() => { const S = plumb.sheets; let pi = S.doc.pages.findIndex((pg) => pg.items.some((x) => x.type === 'view')); if (pi < 0) { S.addPage(); const it = S.newView(1, 1, 6, 4); S.page().items.push(it); pi = S.pageIdx; } S.pageIdx = pi; S.render(true); const v = S.page().items.find((x) => x.type === 'view'); return { id: v.id, box: [v.x, v.y, v.w, v.h], scale: v.scale || 0 }; });
console.log('view', JSON.stringify(info));
await p.waitForTimeout(4000); await p.screenshot({ path: SP + 'crop0.png' });
const pts = [[0, 0, 0], [120, 80, 0], [240, 0, 30]];
const paper = () => p.evaluate((pts) => { const S = plumb.sheets; const v = S.page().items.find((x) => x.type === 'view'); return pts.map((q) => { const r = S.proj.toPaper(v, q); return r.x.toFixed(3) + ',' + r.y.toFixed(3); }).join(' | '); }, pts);
console.log('before', await paper());
for (const [h, dx, dy] of [['nw', 1, 0.6], ['e', -1.2, 0], ['s', 0, -0.5], ['se', 1.5, 0.8]]) {
  await p.evaluate(([h, dx, dy]) => { const S = plumb.sheets; const v = S.page().items.find((x) => x.type === 'view'); const o = JSON.parse(JSON.stringify(v)); const hd = S.handles(v).find((x) => x.k === h); S.dragHandle({ it: v, orig: o, h }, { x: hd.x + dx, y: hd.y + dy }, {}); S.render(true); }, [h, dx, dy]);
  console.log('after ' + h, await paper(), await p.evaluate(() => JSON.stringify(plumb.sheets.page().items.find((x) => x.type === 'view').crop)));
}
await p.waitForTimeout(300); await p.screenshot({ path: SP + 'crop1.png' });
await p.waitForTimeout(5000); await p.screenshot({ path: SP + 'crop2.png' });
console.log(errs.join('\n')); await b.close();
