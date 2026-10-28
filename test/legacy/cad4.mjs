import { chromium } from 'playwright-core'; import fs from 'fs';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
const b64 = fs.readFileSync(process.argv[2]).toString('base64');
console.log(await p.evaluate(async ([b64]) => { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  let t = performance.now(); const R = await plumbCAD.readCAD('a.dwg', u.buffer); const tr = performance.now() - t; t = performance.now();
  const N = plumbCAD.normalize(R.raw, R.kind); const r = plumbCAD.buildDrawing(N, 'A', {}); const tb = performance.now() - t;
  plumb.model.drawings.push(r.dw); Object.assign(plumb.model.symbols, r.syms);
  t = performance.now(); const g = plumb.view.drawingGeo({ drawing: r.dw.id, kind: 'drawing' }, r.dw, []); const tg = performance.now() - t;
  const L = window.__dl ? null : null; const cnt = { curve: 0, line: 0 }; const big = []; for (const s of plumb.view.drawingGeo({ drawing: r.dw.id, kind: "drawing", id: "x2" }, r.dw, []) && []) {}
  const cc = {}; for (const e of r.dw.ents) { const k = e.t; cc[k] = (cc[k] || 0) + 1; }
  const segs = (ents, d = 0) => { let n = 0; const by = {}; for (const e of ents) { let c = 0; if (e.t === 'line') c = 1; else if (e.t === 'pline') c = e.pts.length; else if (e.t === 'circle' || e.t === 'arc') c = 180; else if (e.t === 'insert') { const s = r.syms[e.sym] || plumb.model.symbols[e.sym]; c = s ? segs(s.ents, d + 1).n : 0; } n += c; by[e.t] = (by[e.t] || 0) + c; } return { n, by }; };
  const perSym = Object.values(r.syms).map((s) => [s.name, segs(s.ents).n, r.dw.ents.filter((e) => e.t === 'insert' && e.sym === s.id).length]).sort((a, b) => b[1] * b[2] - a[1] * a[2]).slice(0, 8);
  return JSON.stringify({ top: segs(r.dw.ents).by, perSym, tr, tb, tg, groups: g.groups.length, edges: g.edges.length, pos: g.groups.reduce((a, x) => a + x.pos.length, 0) });
}, [b64]));
// draw time in the 2D editor
await p.evaluate(() => plumb.ui.setMode('drawings', plumb.model.drawings.at(-1).id)); await p.waitForTimeout(1000);
console.log(await p.evaluate(() => { const t = performance.now(); for (let i = 0; i < 5; i++) plumb.drawings.draw(); return (performance.now() - t) / 5; }));
await b.close();
