import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3500);
await p.evaluate(() => { plumb.model.addModel('T'); plumb.switchModel(plumb.model.models.at(-1).id); });
await p.waitForTimeout(400);
const instId = await p.evaluate(() => {
  const V3 = plumb.view.camera.position.constructor; const M4 = plumb.model.root.insts.constructor; plumb.begin('x');
  const box = (m, x0, y0, z0, x1, y1, z1) => { const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]].map(([x, y, z]) => m.newVert(new V3(x, y, z))); for (const [ids, n] of [[[0, 3, 2, 1], [0, 0, -1]], [[4, 5, 6, 7], [0, 0, 1]], [[0, 1, 5, 4], [0, -1, 0]], [[1, 2, 6, 5], [1, 0, 0]], [[2, 3, 7, 6], [0, 1, 0]], [[3, 0, 4, 7], [-1, 0, 0]]]) m.addFace(ids.map((i) => v[i]), [], {}, new V3(...n)); };
  const d = plumb.model.newDef('group', 'G'); box(d.mesh, 0, 0, 0, 20, 20, 20);
  const mm = new (plumb.view.camera.matrix.constructor)(); const inst = plumb.model.newInst(d.id, mm); plumb.model.root.insts.push(inst);
  { const c = plumb.view.camera.position; } // a wall in front of the group (outside it)
  plumb.view.setView('front'); const cy = plumb.view.camera.position.y > 0 ? 1 : -1; box(plumb.model.root.mesh, -40, cy * 50, 0, 60, cy * 60, 40); plumb.changed(plumb.model.root); plumb.view.rebuild(); window._cy = cy; return inst.id;
});
await p.waitForTimeout(1000); await p.evaluate(() => plumb.view.zoomExtents()); await p.waitForTimeout(800);
let window_cy = 1; const scr = (x, y, z = 0) => p.evaluate(([x, y, z]) => { const s = plumb.view.toScreen(new plumb.view.camera.position.constructor(x, y, z)); const r = plumb.view.renderer.domElement.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y, z]);
const inf = () => p.evaluate(() => { const i = plumb.lastInf; return i.type + ' ' + [i.p.x, i.p.y, i.p.z].map((n) => +n.toFixed(2)).join(','); });
window_cy = await p.evaluate(() => window._cy); console.log('cam side', window_cy);
await p.keyboard.press('l');
let q = await scr(20, 0, 20); await p.mouse.move(q.x + 3, q.y + 2, { steps: 4 }); await p.waitForTimeout(150); console.log('outside the group:', await inf(), await p.evaluate(([x,y]) => { const r = plumb.view.renderer.domElement.getBoundingClientRect(); const h = plumb.view.pickFace(x - r.left, y - r.top); return h ? h.point.toArray().map(n=>+n.toFixed(1)).join(',') + ' faded=' + h.node.faded : 'nohit'; }, [q.x+3, q.y+2]));
await p.keyboard.press('Escape'); await p.evaluate((id) => plumb.enterContext(id), instId); await p.waitForTimeout(600);
await p.keyboard.press('l');
q = await scr(20, 0, 20); await p.mouse.move(q.x + 3, q.y + 2, { steps: 4 }); await p.waitForTimeout(150); console.log('inside the group, corner:', await inf());
q = await scr(10, 0, 20); await p.mouse.move(q.x + 2, q.y + 1, { steps: 4 }); await p.waitForTimeout(150); console.log('inside, midpoint:', await inf());
q = await scr(10, 0, 10); await p.mouse.move(q.x, q.y, { steps: 4 }); await p.waitForTimeout(150); console.log('inside, face:', await inf());
q = await scr(60, 50 * window_cy, 40); await p.mouse.move(q.x + 2, q.y + 2, { steps: 4 }); await p.waitForTimeout(150); console.log('outside point while inside (nothing near in group):', await inf());
console.log(errs.join('\n')); await b.close();
