import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3500);
const click = async (q, mods = []) => { for (const m of mods) await p.keyboard.down(m); await p.mouse.move(q.x, q.y, { steps: 2 }); await p.mouse.down(); await p.mouse.up(); for (const m of mods) await p.keyboard.up(m); await p.waitForTimeout(250); };
// ---- Models
await p.evaluate(() => { plumb.model.addModel('T'); plumb.switchModel(plumb.model.models.at(-1).id); });
await p.waitForTimeout(300);
await p.evaluate(() => { const V3 = plumb.view.camera.position.constructor; plumb.begin('x'); const m = plumb.model.root.mesh; m.addEdge(m.addPoint(new V3(0, 0, 0)), m.addPoint(new V3(100, 0, 0))); m.addEdge(m.addPoint(new V3(0, 60, 0)), m.addPoint(new V3(100, 60, 0))); m.addEdge(m.addPoint(new V3(0, 120, 0)), m.addPoint(new V3(100, 120, 0))); plumb.changed(plumb.model.root); plumb.view.setView('top'); plumb.view.zoomExtents(); });
await p.waitForTimeout(900); await p.keyboard.press('Escape'); await p.keyboard.press(' ');
const ms = (x, y) => p.evaluate(([x, y]) => { const s = plumb.view.toScreen(new plumb.view.camera.position.constructor(x, y, 0)); const r = plumb.view.renderer.domElement.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y]);
const mc = () => p.evaluate(() => plumb.selCount());
await click(await ms(50, 0)); const a1 = await mc(); await p.waitForTimeout(400);
await click(await ms(30, 60)); const a2 = await mc(); await p.waitForTimeout(400);
await click(await ms(70, 120), ['Shift']); const a3 = await mc(); await p.waitForTimeout(400);
await click(await ms(30, 60), ['Shift']); const a4 = await mc();
console.log('models: click', a1, 'click other', a2, 'shift add', a3, 'shift again removes', a4);
// window replaces
await p.waitForTimeout(400); let q0, q1; { const A = await ms(0, 0), B = await ms(100, 0); q0 = { x: Math.min(A.x, B.x) - 15, y: Math.max(A.y, B.y) + 15 }; q1 = { x: Math.max(A.x, B.x) + 15, y: Math.min(A.y, B.y) - 15 }; } await click(q0); console.log('mode', await p.evaluate(() => plumb.tool.mode)); await p.waitForTimeout(500); await click(q1); console.log('models: window replaces', await mc(), await p.evaluate(([a, b]) => { const r = plumb.view.renderer.domElement.getBoundingClientRect(); return plumb.boxSelect({ x: a.x - r.left, y: a.y - r.top }, { x: b.x - r.left, y: b.y - r.top }, false).length; }, [q0, q1]), JSON.stringify(q0), JSON.stringify(q1), await p.evaluate(() => { const m = plumb.ctxDef().mesh; const r = plumb.view.renderer.domElement.getBoundingClientRect(); return [...m.e.values()].map((e) => [m.P(e.a), m.P(e.b)].map((q) => { const s = plumb.view.toScreen(q); return (r.left + s.x).toFixed(0) + ',' + (r.top + s.y).toFixed(0); }).join('>')).join(' | ') + ' ctx ' + plumb.ctxPath.length; }));
// ---- Drawings
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(800);
await p.evaluate(() => { const ed = plumb.drawings; ed.dw.ents = []; ed.commit('t', () => { ed.add({ t: 'line', a: { x: 0, y: 0 }, b: { x: 100, y: 0 } }); ed.add({ t: 'line', a: { x: 0, y: 60 }, b: { x: 100, y: 60 } }); ed.add({ t: 'line', a: { x: 0, y: 120 }, b: { x: 100, y: 120 } }); }); ed.sel.clear(); ed.v.cx = 50; ed.v.cy = 60; ed.v.z = 3; ed.draw(); });
const ds = (x, y) => p.evaluate(([x, y]) => { const ed = plumb.drawings; const s = ed.toScreen({ x, y }); const r = ed.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y]);
const dc = () => p.evaluate(() => plumb.drawings.sel.size);
await click(await ds(50, 0)); const d1 = await dc(); await p.waitForTimeout(400);
await click(await ds(30, 60)); const d2 = await dc(); await p.waitForTimeout(400);
await click(await ds(70, 120), ['Shift']); const d3 = await dc(); await p.waitForTimeout(400);
await click(await ds(30, 60), ['Shift']); const d4 = await dc(); await p.waitForTimeout(400);
console.log('drawings: click', d1, 'click other', d2, 'shift add', d3, 'shift again removes', d4);
q0 = await ds(-10, -10); q1 = await ds(110, 70); await click(q0); console.log('box', await p.evaluate(() => JSON.stringify(plumb.drawings.box && plumb.drawings.box.mode)), JSON.stringify(q0), JSON.stringify(q1)); await p.waitForTimeout(500); await click(q1); console.log(await p.evaluate(() => [...plumb.drawings.sel].map((id) => JSON.stringify(plumb.drawings.ent(id).a)).join(' '))); console.log('drawings: window replaces', await dc());
console.log(errs.join('\n')); await b.close();
