import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3500);
await p.evaluate(() => { plumb.model.addModel('T'); plumb.switchModel(plumb.model.models.at(-1).id); });
await p.waitForTimeout(400);
await p.evaluate(() => { const V3 = plumb.view.camera.position.constructor; plumb.begin('x'); const m = plumb.model.root.mesh; m.addEdge(m.addPoint(new V3(0, 0, 0)), m.addPoint(new V3(100, 0, 0))); m.addEdge(m.addPoint(new V3(0, 0, 0)), m.addPoint(new V3(0, 0, 100))); plumb.changed(plumb.model.root); });
const scr = (x, y, z = 0) => p.evaluate(([x, y, z]) => { const s = plumb.view.toScreen(new plumb.view.camera.position.constructor(x, y, z)); const r = plumb.view.renderer.domElement.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y, z]);
const inf = () => p.evaluate(() => { const i = plumb.lastInf; return i.type + ' ' + [i.p.x, i.p.y, i.p.z].map((n) => +n.toFixed(2)).join(',') + ' ' + (i.label || ''); });
for (const [view, tgt, off] of [['top', [60, 34.64, 0], [2, 1]], ['front', [50, 0, 50], [2, -1]], ['iso', [50, 0, 50], [1, 1]], ['iso', [60, 34.64, 0], [1, 1]], ['right', [0, 40, 40], [1, 2]]]) {
  await p.evaluate((v) => { plumb.view.setView(v); plumb.view.zoomExtents(); }, view); await p.waitForTimeout(700);
  await p.keyboard.press('Escape'); await p.keyboard.press('l');
  let q = await scr(0, 0, 0); await p.mouse.move(q.x, q.y, { steps: 3 }); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(100);
  q = await scr(...tgt); await p.mouse.move(q.x + off[0], q.y + off[1], { steps: 6 }); await p.waitForTimeout(150);
  console.log(view, tgt.join(','), '→', await inf());
}
console.log(errs.join('\n')); await b.close();
