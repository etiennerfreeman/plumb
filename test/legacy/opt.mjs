import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
const setup = (group) => p.evaluate((group) => { plumb.newModel(); const T = plumb.view.camera.position.constructor; const m = plumb.ctxDef().mesh; plumb.begin('a');
  const { keys } = m.addPolyline([new T(0,0,0), new T(40,0,0), new T(40,40,0), new T(0,40,0)], true); const made = m.heal(keys); m.pushPull(made[0], (m.faceNormal(made[0]).z > 0 ? 1 : -1) * 30); plumb.changed(plumb.ctxDef());
  if (group) { plumb.clearSel(false); m.f.forEach((_, k) => plumb.sel.faces.add(k)); m.e.forEach((_, k) => plumb.sel.edges.add(k)); plumb.makeGroup('group'); }
  plumb.view.setView('iso'); plumb.view.zoomExtents(); }, group);
const S = (x, y, z = 0) => p.evaluate(([x, y, z]) => { const v = plumb.view; const r = v.renderer.domElement.getBoundingClientRect(); const s = v.toScreen(new (v.camera.position.constructor)(x, y, z)); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y, z]);
const insts = () => p.evaluate(() => plumb.model.root.insts.map(i => [Math.round(i.m.elements[12]), Math.round(i.m.elements[13])]));
// MOVE: start moving, then Option → copy
await setup(true); await p.waitForTimeout(1500);
await p.keyboard.press('m'); let a = await S(40, 0, 30); await p.mouse.move(a.x, a.y, { steps: 2 }); await p.mouse.click(a.x, a.y);
let t = await S(100, 0, 30); await p.mouse.move(t.x, t.y, { steps: 5 }); await p.waitForTimeout(100);
console.log('moving', JSON.stringify(await insts()));
await p.keyboard.press('Alt'); await p.waitForTimeout(150); console.log('after option', JSON.stringify(await insts()));
await p.keyboard.press('Alt'); await p.waitForTimeout(150); console.log('option again', JSON.stringify(await insts()));
await p.keyboard.press('Alt'); await p.waitForTimeout(150);
await p.mouse.click(t.x, t.y); await p.waitForTimeout(150); console.log('placed copy', JSON.stringify(await insts()));
await p.keyboard.press('Control+z'); await p.waitForTimeout(150); console.log('undo', JSON.stringify(await insts()));
// ROTATE copy mid-op
await setup(true); await p.waitForTimeout(1500);
await p.evaluate(() => { plumb.clearSel(false); plumb.sel.insts.add(plumb.model.root.insts[0].id); plumb.selChanged(); });
await p.keyboard.press('q'); a = await S(0, 0, 0); await p.mouse.move(a.x, a.y, { steps: 2 }); await p.mouse.click(a.x, a.y);
let r = await S(40, 0, 0); await p.mouse.move(r.x, r.y, { steps: 2 }); await p.mouse.click(r.x, r.y);
t = await S(0, 40, 0); await p.mouse.move(t.x, t.y, { steps: 5 }); await p.keyboard.press('Alt'); await p.waitForTimeout(150); await p.mouse.click(t.x, t.y); await p.waitForTimeout(150);
console.log('rotate copies', await p.evaluate(() => plumb.model.root.insts.length));
// PUSH/PULL keep
await setup(false); await p.waitForTimeout(1500);
const before = await p.evaluate(() => plumb.ctxDef().mesh.f.size);
await p.keyboard.press('p'); await p.keyboard.press('Alt');
let top = await S(20, 20, 30); await p.mouse.move(top.x, top.y, { steps: 2 }); await p.mouse.click(top.x, top.y);
let up = await S(20, 20, 50); await p.mouse.move(up.x, up.y, { steps: 5 }); await p.keyboard.type('20'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
console.log('pp keep faces', before, '->', await p.evaluate(() => plumb.ctxDef().mesh.f.size), 'height', await p.evaluate(() => plumb.ctxDef().mesh.bbox().max.z), 'face at 30', await p.evaluate(() => { const m = plumb.ctxDef().mesh; return [...m.f.values()].filter(f => m.faceNormal(f).z > 0.9 && Math.abs(m.P(f.outer[0]).z - 30) < 0.01).length; }));
await p.evaluate(() => plumb.view.zoomExtents()); await p.waitForTimeout(800); await shot('ppkeep');
console.log(errs.join('\n')); await b.close();
