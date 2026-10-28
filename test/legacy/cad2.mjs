import { chromium } from 'playwright-core';
const FILE = process.argv[2]; const pre = process.argv[3] || 'cz';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
await p.click('[data-cmd="file-menu"]'); await p.waitForTimeout(200);
const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=Import DWG / DXF…')]);
await fc.setFiles(FILE); await p.waitForSelector('#cad-units', { timeout: 60000 });
await p.click('.modal [data-ok]'); await p.waitForTimeout(2500);
const views = JSON.parse(process.argv[4] || '[]');
let i = 0;
for (const v of views) {
  await p.evaluate((v) => { const d = plumb.drawings; const dw = d.dw; let box = null;
    if (v.sym) { const s = Object.values(d.syms).find((s) => s.name === v.sym); const ins = dw.ents.filter((e) => e.t === 'insert' && e.sym === s.id)[v.k || 0];
      const pts = []; const walk = (ents, m) => { for (const e of ents) { const T = (q) => ({ x: m.a * q.x + m.c * q.y + m.e, y: m.b * q.x + m.d * q.y + m.f }); if (e.t === 'line') pts.push(T(e.a), T(e.b)); if (e.t === 'pline') pts.push(...e.pts.map(T)); if (e.t === 'insert') { const n = e.m; walk(d.syms[e.sym]?.ents || [], { a: m.a * n.a + m.c * n.b, b: m.b * n.a + m.d * n.b, c: m.a * n.c + m.c * n.d, d: m.b * n.c + m.d * n.d, e: m.a * n.e + m.c * n.f + m.e, f: m.b * n.e + m.d * n.f + m.f }); } } }; walk(s.ents, ins.m);
      const xs = pts.map((q) => q.x).sort((a, b) => a - b), ys = pts.map((q) => q.y).sort((a, b) => a - b); box = { x0: xs[0], x1: xs.at(-1), y0: ys[0], y1: ys.at(-1) }; }
    else box = v.box;
    d.v.cx = (box.x0 + box.x1) / 2; d.v.cy = (box.y0 + box.y1) / 2; d.v.z = Math.min(d.v.W * 0.9 / (box.x1 - box.x0), d.v.H * 0.9 / (box.y1 - box.y0)); d.draw(); }, v);
  await p.waitForTimeout(400); await shot(pre + (i++));
}
console.log(errs.join('\n')); await b.close();
