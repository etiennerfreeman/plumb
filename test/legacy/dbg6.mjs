import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(2500);
console.log(await p.evaluate(() => { globalThis.__pdbg = []; const C = plumb.comps; const items = C.starterItems(plumb.model); const it = items.find(i => i.id === 'starter-pot'); const d = C.importTree(plumb.model, it.model, 'x', 'pot'); const M = new (plumb.view.camera.matrix.constructor)(); const ents = C.planEnts(plumb.model, d, M); return JSON.stringify(globalThis.__pdbg.slice(-1)[0]); }));
await b.close();
