import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(2000);
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(600);
const ids = ['quercus-garryana','acer-macrophyllum','acer-palmatum-bloodgood','olea-europaea-arbequina','lagerstroemia-natchez','cercis-canadensis-ruby-falls','pseudotsuga-menziesii','thuja-occidentalis-emerald-green','trachycarpus-fortunei','magnolia-grandiflora-little-gem','rhododendron','buxus-sempervirens','hydrangea-macrophylla-nikko-blue','lavandula-angustifolia-hidcote','polystichum-munitum','calamagrostis-x-acutiflora-karl-foerster','phormium-sundowner','arctostaphylos-uva-ursi-massachusetts','cornus-sericea','mahonia-aquifolium'];
const miss = await p.evaluate((ids) => {
  const d = plumb.drawings; d.app.begin('t'); const G = null; const dw = d.dw; const sh = d.activeSheet().id; dw.ents = [];
  const lib = d.plantLib(); let x = 0, y = 0, rowH = 0; const miss = [];
  for (const id of ids) { const pl = lib.find(q => q.id === id); if (!pl) { miss.push(id); continue; } const D = Math.min(pl.d, 300); if (x + D > 1400) { x = 0; y -= rowH + 60; rowH = 0; }
    dw.ents.push({ id: 'p'+id, t: 'plant', plant: id, p: { x: x + D/2, y: y - D/2 }, rot: 0.3, d: D, sheet: sh });
    dw.ents.push({ id: 't'+id, t: 'text', p: { x, y: y - D - 24 }, text: pl.name, size: 3/32, rot: 0, align: 'left', font: 'sans', sheet: sh });
    x += D + 50; rowH = Math.max(rowH, D + 30); }
  d.changed(); d.zoomExtents(); return miss;
}, ids);
console.log('missing', miss);
await p.waitForTimeout(500); await p.screenshot({ path: '/tmp/claude-0/pg1.png', clip: { x: 132, y: 86, width: 1012, height: 776 } });
// place in model: put an instance at origin
await p.evaluate(() => { const app = plumb; const m = app.model; const dw = app.drawings.dw; app.begin('place'); const def = m.drawingDef(dw.id); const inst = m.newInst(def.id); inst.m.makeTranslation(-200, -800, 0); m.root.insts.push(inst); app.changed(null); });
await p.click('[data-mode="model"]'); await p.waitForTimeout(1500);
await p.evaluate(() => { const v = plumb.view; v.persp.up.set(0,0,1); v.persp.position.set(450, -3300, 1300); v.target.set(450, -700, 120); v.persp.lookAt(v.target); v.invalidate(true); });
await p.waitForTimeout(1500);
await p.screenshot({ path: '/tmp/claude-0/pg2.png', clip: { x: 132, y: 86, width: 1012, height: 776 } });
console.log(errs.join('\n')); await b.close();
