import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(2500);
console.log(await p.evaluate(() => { const v = plumb.view; const n = v.nodes.find(n => n.drawing); const dw = plumb.model.drawings[0]; return JSON.stringify({ sheets: dw.sheets.map(s => [s.id, s.name, s.hidden]), inst: plumb.model.resolve(n.path).insts.slice(-1)[0].dsheets, ents: dw.ents.length }); }));
console.log(await p.evaluate(async () => { const m = await import('/src/dwedit.js').catch(() => null); return !!m; }));

console.log(await p.evaluate(() => { const v = plumb.view; const n = v.nodes.find(n => n.drawing); const b = plumb.instLocalBox(plumb.model.resolve(n.path).insts.slice(-1)[0]); const c = b.getCenter(new (b.min.constructor)()); c.z = 0; c.applyMatrix4(n.world); const far = c.clone(); far.x += (b.max.x - b.min.x) * 0.5 + 400; const s2 = v.toScreen(far); const t = plumb.tools.plant.target({ x: s2.x, y: s2.y }); return JSON.stringify({ b: [b.min, b.max], far, s2, p: t.p, dw: !!t.dw, inf: t.inf.type }); }));
await b.close();
