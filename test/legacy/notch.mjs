import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
await p.evaluate(() => { plumb.newModel(); const T = plumb.view.camera.position.constructor; const m = plumb.ctxDef().mesh; plumb.begin('a');
  const { keys } = m.addPolyline([new T(0,0,0), new T(60,0,0), new T(60,40,0), new T(0,40,0)], true); const made = m.heal(keys); m.pushPull(made[0], (m.faceNormal(made[0]).z > 0 ? 1 : -1) * 30); plumb.changed(plumb.ctxDef()); plumb.view.setView('iso'); plumb.view.zoomExtents(); });
await p.waitForTimeout(1500);
const S = (x, y, z = 0) => p.evaluate(([x, y, z]) => { const v = plumb.view; const r = v.renderer.domElement.getBoundingClientRect(); const s = v.toScreen(new (v.camera.position.constructor)(x, y, z)); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y, z]);
const topFaces = () => p.evaluate(() => { const m = plumb.ctxDef().mesh; return [...m.f.values()].filter(f => m.faceNormal(f).z > 0.9 && m.P(f.outer[0]).z > 29).length; });
console.log('faces', await p.evaluate(() => plumb.ctxDef().mesh.f.size), 'top', await topFaces());
// select top front edge (y=0, z=30) by clicking it
let e = await S(30, 0, 30); await p.mouse.click(e.x, e.y); await p.waitForTimeout(100);
console.log('sel', await p.evaluate(() => [plumb.sel.edges.size, plumb.sel.faces.size]));
await p.keyboard.press('m'); await p.keyboard.press('Alt');
let a = await S(0, 0, 30); await p.mouse.move(a.x, a.y, { steps: 2 }); await p.mouse.click(a.x, a.y);
let t = await S(0, 20, 30); await p.mouse.move(t.x, t.y, { steps: 6 }); await p.waitForTimeout(100);
await p.keyboard.type('20'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
console.log('after copy: faces', await p.evaluate(() => plumb.ctxDef().mesh.f.size), 'top', await topFaces());
// push/pull one half down 10
await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.evaluate(() => plumb.clearSel());
await p.keyboard.press('p'); let h = await S(30, 10, 30); await p.mouse.move(h.x, h.y, { steps: 2 }); await p.mouse.click(h.x, h.y);
let d = await S(30, 10, 20); await p.mouse.move(d.x, d.y, { steps: 5 }); await p.keyboard.type('10'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
console.log('after notch: faces', await p.evaluate(() => plumb.ctxDef().mesh.f.size), 'bbox', await p.evaluate(() => plumb.ctxDef().mesh.bbox().max.z));
await shot('notch'); console.log('loops', await p.evaluate(() => { const m = plumb.ctxDef().mesh; return [...m.f.values()].map(f => f.outer.length + ':' + m.faceNormal(f).toArray().map(Math.round).join(',')); }), 'edges', await p.evaluate(() => plumb.ctxDef().mesh.e.size), 'verts', await p.evaluate(() => plumb.ctxDef().mesh.v.size));
// also: drag-move (not copy) an edge across: array copy test of edge x3
console.log(errs.join('\n')); await b.close();
