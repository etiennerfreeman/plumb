import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3500);
await p.evaluate(() => { plumb.model.addModel('T'); plumb.switchModel(plumb.model.models.at(-1).id); });
await p.waitForTimeout(400);
const V = 'plumb.view.camera.position.constructor';
await p.evaluate(() => { const app = plumb; const V3 = app.view.camera.position.constructor; const M4 = app.view.camera.matrix.constructor;
  app.begin('b'); const d = app.model.newDef('group', 'Slab'); d.mesh.addPolyline([new V3(0,0,0), new V3(48,0,0), new V3(48,24,0), new V3(0,24,0)], true);
  app.model.root.insts.push(app.model.newInst(d.id, new M4().makeRotationZ(31.3 * Math.PI / 180)));
  // a post elsewhere to aim at
  const d2 = app.model.newDef('group', 'Post'); d2.mesh.addPolyline([new V3(0,0,0), new V3(4,0,0), new V3(4,4,0), new V3(0,4,0)], true); app.model.root.insts.push(app.model.newInst(d2.id, new M4().makeTranslation(70, 40, 0)));
  app.changed(null); app.view.setView('top'); });
await p.waitForTimeout(1500); await p.evaluate(() => plumb.view.zoomExtents()); await p.waitForTimeout(1500);
const scr = (x, y, z = 0) => p.evaluate(([x, y, z]) => { const s = plumb.view.toScreen(new plumb.view.camera.position.constructor(x, y, z)); const r = plumb.view.renderer.domElement.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y, z]);
const ang = () => p.evaluate(() => { const m = plumb.model.root.insts[0].m.elements; return (Math.atan2(m[1], m[0]) * 180 / Math.PI).toFixed(6); });
const clickW = async (x, y) => { const q = await scr(x, y); await p.mouse.move(q.x - 3, q.y - 2); await p.mouse.move(q.x, q.y, { steps: 3 }); await p.waitForTimeout(120); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(120); };
const t = 31.3 * Math.PI / 180; const C = (x, y) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)];
// select the slab, rotate about its corner, reference = its long edge, aim along the red axis
await clickW(...C(24, 0)); console.log('sel', await p.evaluate(() => plumb.sel.insts.size));
await p.keyboard.press('q'); await clickW(0, 0); await clickW(...C(48, 0));
let q = await scr(60, 0.4); await p.mouse.move(q.x, q.y, { steps: 6 }); await p.waitForTimeout(200);
console.log('inference:', await p.evaluate(() => plumb.lastInf?.type + ' ' + (plumb.lastInf?.label || '')), 'vcb', await p.inputValue('#vcb-input'));
await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(150);
console.log('angle after aligning to red:', await ang());
// now rotate again aiming the long edge's end at the post's corner (70,40)
await p.keyboard.press('Space'); await p.keyboard.press('q'); await clickW(0, 0); await clickW(48, 0);
q = await scr(70, 40); await p.mouse.move(q.x + 2, q.y + 2); await p.mouse.move(q.x, q.y, { steps: 4 }); await p.waitForTimeout(200);
console.log('inference:', await p.evaluate(() => plumb.lastInf?.type));
await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(150);
console.log('angle to post corner:', await ang(), 'expected', (Math.atan2(40, 70) * 180 / Math.PI).toFixed(6));
console.log(errs.join('\n')); await b.close();
