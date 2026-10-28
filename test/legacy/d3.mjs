import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
p.on('pageerror', e => console.log('PAGEERR ' + e.message));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(500);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
console.log(await p.evaluate(() => {
  const m = plumb.model; const dd = m.drawingDef(m.drawings[0].id); const inst = m.newInst(dd.id); inst.m.makeTranslation(0,0,0); m.root.insts.push(inst); plumb.changed(null);
  const before = [...m.root.mesh.f.values()].map(f => [f.mat, Math.round(m.root.mesh.faceArea(f)/144)]);
  plumb.imprint(inst.id);
  const after = [...m.root.mesh.f.values()].map(f => [f.mat, Math.round(m.root.mesh.faceArea(f)/144), f.holes.length, +m.root.mesh.faceNormal(f).z.toFixed(2)]);
  return JSON.stringify({ before, after });
}));
await b.close();
