import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
const setup = () => p.evaluate(() => { plumb.newModel(); const T = plumb.view.camera.position.constructor; const m = plumb.ctxDef().mesh; plumb.begin('a');
  const { keys } = m.addPolyline([new T(0,0,0), new T(4,0,0), new T(4,4,0), new T(0,4,0)], true); const made = m.heal(keys); m.pushPull(made[0], (m.faceNormal(made[0]).z > 0 ? 1 : -1) * 36);
  plumb.changed(plumb.ctxDef()); plumb.clearSel(false); m.f.forEach((_, k) => plumb.sel.faces.add(k)); m.e.forEach((_, k) => plumb.sel.edges.add(k)); const g = plumb.makeGroup('group');
  // a loose guide edge from (0,40) to (120,40)
  const a = m.addPoint(new T(0, 40, 0)), bb = m.addPoint(new T(120, 40, 0)); m.addEdge(a, bb); plumb.changed(plumb.ctxDef());
  plumb.clearSel(false); plumb.sel.insts.add(g.id); plumb.selChanged(); plumb.view.setView('iso'); plumb.view.zoomExtents(); });
const S = (x, y, z = 0) => p.evaluate(([x, y, z]) => { const v = plumb.view; const r = v.renderer.domElement.getBoundingClientRect(); const s = v.toScreen(new (v.camera.position.constructor)(x, y, z)); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y, z]);
const posts = () => p.evaluate(() => plumb.model.root.insts.map(i => [i.m.elements[12], i.m.elements[13], i.m.elements[14]].map(v => +v.toFixed(2))));
// 1) right-click → Array…, two points
await setup(); await p.waitForTimeout(1500);
let c = await S(2, 2, 36); await p.mouse.click(c.x, c.y, { button: 'right' }); await p.waitForTimeout(150);
await p.click('.menu button:has-text("Array")'); await p.waitForTimeout(100);
let a = await S(0, 0, 0); await p.mouse.move(a.x, a.y, { steps: 3 }); await p.mouse.click(a.x, a.y);
let e = await S(120, 0, 0); await p.mouse.move(e.x, e.y, { steps: 5 }); await p.mouse.click(e.x, e.y);
let m = await S(110, 0, 0); await p.mouse.move(m.x, m.y, { steps: 5 }); await p.waitForTimeout(150); await shot('a1');
console.log('tip', await p.textContent('#tip'));
await p.keyboard.type('5'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
console.log('points', JSON.stringify(await posts()));
// 2) line mode
await setup(); await p.waitForTimeout(1500);
await p.evaluate(() => plumb.setTool('array')); await p.keyboard.press('Alt');
let l = await S(60, 40, 0); await p.mouse.move(l.x, l.y, { steps: 3 }); await p.waitForTimeout(100); await p.mouse.click(l.x, l.y);
await p.keyboard.type('4'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
console.log('line', JSON.stringify(await posts()));
// 3) axis + typed distance
await setup(); await p.waitForTimeout(1500);
await p.evaluate(() => plumb.setTool('array')); await p.keyboard.press('ArrowLeft');
await p.keyboard.type("10'"); await p.keyboard.press('Enter'); await p.keyboard.type('3'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
console.log('axis', JSON.stringify(await posts()));
console.log(errs.join('\n')); await b.close();
