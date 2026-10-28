import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(600);
await p.evaluate(() => {
  const d = plumb.drawings; const dw = d.dw; const sh = d.activeSheet().id;
  dw.ents = dw.ents.filter(e => false);
  const ids = ['que-agr','ace-rub','ace-pal','ole-eur','lag-ind','cup-sem','ced-deo','was-rob','arc-den','hyd-mac','bux-sem','ros-off','lav-ang','nas-ten','fes-gla','aga-ame','thy-ser'];
  const lib = d.plantLib(); let x = 0, y = 0, rowH = 0;
  dw.ents.push({ id: 'lawn', t: 'hatch', sheet: sh, loops: [[{x:-100,y:200},{x:1800,y:200},{x:1800,y:-1200},{x:-100,y:-1200}]], pat: 'lawn', sc: 1, ang: 0 });
  for (const id of ids) { const pl = lib.find(q => q.id === id); const D = Math.min(pl.d, 240); if (x + D > 1700) { x = 0; y -= rowH + 70; rowH = 0; }
    dw.ents.push({ id: 'p'+id, t: 'plant', plant: id, p: { x: x + D/2, y: y - D/2 }, rot: 0.3, d: D, sheet: sh });
    dw.ents.push({ id: 't'+id, t: 'text', p: { x: x, y: y - D - 30 }, text: pl.name, size: 3/32, rot: 0, align: 'left', font: 'sans', sheet: sh });
    x += D + 60; rowH = Math.max(rowH, D + 30); }
  d.zoomExtents(); d.preview = 'marker'; d._mk = null; d.refreshPanels(); d._draw();
});
await p.waitForTimeout(600);
await p.evaluate(() => { const d = plumb.drawings; d.v.z *= 2.1; d.v.cx = 760; d.v.cy = -180; d._mk = null; d._draw(); });
await p.waitForTimeout(300); await p.screenshot({ path: '/tmp/claude-0/mk4.png', clip: { x: 92, y: 43, width: 1052, height: 820 } });
await p.evaluate(() => { const d = plumb.drawings; d.v.cx = 760; d.v.cy = -520; d._mk = null; d._draw(); });
await p.waitForTimeout(300); await p.screenshot({ path: '/tmp/claude-0/mk5.png', clip: { x: 92, y: 43, width: 1052, height: 820 } });
console.log(errs.join('\n')); await b.close();
