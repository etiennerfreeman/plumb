import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
await p.evaluate(() => { plumb.model.addModel('T'); plumb.switchModel(plumb.model.models.at(-1).id); });
await p.waitForTimeout(300);
const setup = () => p.evaluate(() => { const V3 = plumb.view.camera.position.constructor; plumb.begin('x'); const m = plumb.model.root.mesh; for (const k of [...m.f.keys()]) m.f.delete(k); m.e.clear(); m.v.clear(); const ids = [[0, 0, 0], [60, 0, 0], [60, 40, 0], [0, 40, 0]].map(([x, y, z]) => m.newVert(new V3(x, y, z))); const f = m.addFace(ids, [], {}, new V3(0, 0, -1)); m.pushPull(f, -30); plumb.changed(plumb.model.root); plumb.view.setView('iso'); plumb.view.zoomExtents(); return m.f.size; });
await setup(); await p.waitForTimeout(1200);
const scr = (x, y, z) => p.evaluate(([x, y, z]) => { const s = plumb.view.toScreen(new plumb.view.camera.position.constructor(x, y, z)); const r = plumb.view.renderer.domElement.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y, z]);
const nf = () => p.evaluate(() => plumb.model.root.mesh.f.size);
const inf = () => p.evaluate(() => { const i = plumb.lastInf; return i.type + ' ' + i.p.toArray().map((n) => +n.toFixed(3)).join(',') + ' ' + (i.label || ''); });
await p.evaluate(() => { plumb.drawings.ds.snaps.perp = false; plumb.drawings.ds.snaps.mid = false; });
let ok = 0, n = 0;
for (const [x, off] of [[13, [0, 0]], [22.3, [1, 1]], [31.7, [-1, 2]], [44, [2, -1]], [50.5, [0, 3]], [8.2, [3, 0]]]) {
  await setup(); await p.waitForTimeout(500); await p.keyboard.press('Escape'); await p.keyboard.press('l');
  let q = await scr(x, 0, 30); await p.mouse.move(q.x, q.y, { steps: 3 }); await p.waitForTimeout(80); const i0 = await inf(); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(80);
  q = await scr(x, 40, 30); await p.mouse.move(q.x + off[0], q.y + off[1], { steps: 6 }); await p.waitForTimeout(100); const i1 = await inf(); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(150);
  const f = await nf(); n++; if (f === 7) ok++; console.log(x, 'faces', f, '|', i0, '|', i1);
}
console.log('split ok', ok, '/', n);
// delete the split line: select it and press Delete
await p.keyboard.press('Escape'); await p.keyboard.press(' ');
let q = await scr(8.2, 20, 30); await p.mouse.click(q.x, q.y); await p.waitForTimeout(200); console.log('selected', await p.evaluate(() => JSON.stringify({ e: plumb.sel.edges.size, f: plumb.sel.faces.size })));
await p.keyboard.press('Delete'); await p.waitForTimeout(200); console.log('after delete faces', await nf(), 'edges', await p.evaluate(() => plumb.model.root.mesh.e.size));
console.log(errs.join('\n')); await b.close();
