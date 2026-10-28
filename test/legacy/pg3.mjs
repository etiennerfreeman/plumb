import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(2000);
const groups = JSON.parse(process.argv[2]);
await p.evaluate(() => { plumb.ui.setMode('drawings'); });
await p.waitForTimeout(500);
const res = await p.evaluate((groups) => {
  const app = plumb; const m = app.model; const d = app.drawings; app.begin('t');
  // empty model with one drawing holding a row of plants; plants spaced by their size
  m.root.insts = []; m.root.mesh = new m.root.mesh.constructor(); m.sections = []; m.activeSection = null;
  const dw = d.dw; dw.ents = []; const sh = d.activeSheet().id; const lib = d.plantLib(); let x = 0; const miss = [];
  for (const id of groups) { const pl = lib.find(q => q.id === id); if (!pl) { miss.push(id); continue; } const D = pl.d; dw.ents.push({ id: 'p' + id, t: 'plant', plant: id, p: { x: x + D / 2, y: 0 }, rot: 0, d: null, sheet: sh }); dw.ents.push({ id: 't' + id, t: 'text', p: { x: x, y: -D / 2 - 30 }, text: pl.common || pl.name, size: 1/8, rot: 0, align: 'left', font: 'sans', sheet: sh }); x += D + 24; }
  const def = m.drawingDef(dw.id); const inst = m.newInst(def.id); m.root.insts.push(inst); app.changed(null);
  const maxH = Math.max(...groups.map(id => (lib.find(q => q.id === id) || {}).h || 0)); return { miss, width: x, maxH };
}, groups);
console.log(JSON.stringify(res));
await p.evaluate(() => plumb.ui.setMode('model')); await p.waitForTimeout(1200);
await p.evaluate(([w, H]) => { const v = plumb.view; v.isOrtho = false; v.persp.up.set(0,0,1); const D = Math.max(w * 1.25, H * 1.9); v.persp.position.set(w / 2, -D, Math.max(H * 0.42, D * 0.12)); v.target.set(w / 2, 0, H * 0.45); v.persp.lookAt(v.target); v.invalidate(true); }, [res.width, res.maxH]);
await p.evaluate(() => { plumb.view.style = 'shaded'; plumb.view.applyStyle && plumb.view.applyStyle(); });
await p.waitForTimeout(1500);
await p.screenshot({ path: process.argv[3], clip: { x: 132, y: 86, width: 1012, height: 776 } });
console.log(errs.join('\n')); await b.close();
