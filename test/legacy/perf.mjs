import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage(); const errs=[]; p.on('pageerror', e => errs.push(e.message));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(2500);
const r = await p.evaluate(() => { const lib = plumb.drawings.plantLib(); const t = performance.now(); let maxV = 0, maxId = '', tot = 0; const bad = [];
  for (const pl of lib) { try { const g = __plants.plantGeometry(pl); let v = 0; for (const k of ['canopy','trunk','bloom','plume']) if (g[k]) { v += g[k].attributes.position.count; for (const x of g[k].attributes.position.array) if (!isFinite(x)) { bad.push(pl.id); break; } } tot += v; if (v > maxV) { maxV = v; maxId = pl.id; } __plants.plantStrokes(pl, 60, 'x'); } catch (e) { bad.push(pl.id + ':' + e.message); } }
  return { n: lib.length, ms: Math.round(performance.now() - t), avgV: Math.round(tot / lib.length), maxV, maxId, bad: bad.slice(0, 10), nbad: bad.length }; });
console.log(JSON.stringify(r), errs.join('\n')); await b.close();
