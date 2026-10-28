import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3500);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
await p.evaluate(() => { plumb.model.addModel('T'); plumb.switchModel(plumb.model.models.at(-1).id); });
await p.waitForTimeout(400);
const scr = (x, y, z = 0) => p.evaluate(([x, y, z]) => { const s = plumb.view.toScreen(new plumb.view.camera.position.constructor(x, y, z)); const r = plumb.view.renderer.domElement.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y, z]);
const clickW = async (x, y, z = 0) => { const q = await scr(x, y, z); await p.mouse.move(q.x - 2, q.y - 2); await p.mouse.move(q.x, q.y, { steps: 3 }); await p.waitForTimeout(80); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(100); };
const type = async (t) => { await p.keyboard.type(t); await p.keyboard.press('Enter'); await p.waitForTimeout(150); };
// lines: (0,0)-(100,60) and (0,60)-(100,0) on the ground; a third line raised 30" from (50,-20,30) to (50,80,30); a circle at (150,30) r 20
await p.evaluate(() => { const V3 = plumb.view.camera.position.constructor; plumb.begin('x'); const m = plumb.model.root.mesh; m.addEdge(m.addPoint(new V3(0, 0, 0)), m.addPoint(new V3(100, 60, 0))); plumb.changed(plumb.model.root); });
await p.keyboard.press('l'); await clickW(0, 60); await clickW(100, 0); await p.keyboard.press('Escape');
await p.evaluate(() => { const V3 = plumb.view.camera.position.constructor; plumb.begin('x'); plumb.model.root.mesh.addEdge(plumb.model.root.mesh.addPoint(new V3(80, -20, 30)), plumb.model.root.mesh.addPoint(new V3(80, 80, 30))); plumb.changed(plumb.model.root); });
await p.keyboard.press('c'); await clickW(150, 30); await type('20');
await p.keyboard.press('Escape'); await p.evaluate(() => { plumb.view.setView('top'); }); await p.waitForTimeout(1200); await p.evaluate(() => plumb.view.zoomExtents()); await p.waitForTimeout(1200);
await p.keyboard.press('l');
const probe = async (label, x, y, z = 0) => { const q = await scr(x, y, z); await p.mouse.move(q.x + 3, q.y + 3); await p.mouse.move(q.x + 1, q.y, { steps: 3 }); await p.waitForTimeout(120); console.log(label, await p.evaluate(() => { const i = plumb.lastInf; return i.type + ' ' + [i.p.x, i.p.y, i.p.z].map((n) => +n.toFixed(3)).join(','); })); };
await probe('crossing:', 50, 30);
console.log('edges', await p.evaluate(() => plumb.model.root.mesh.e.size + ' verts ' + plumb.model.root.mesh.v.size));
console.log('E', await p.evaluate(() => { const m = plumb.model.root.mesh; return [...m.e.values()].slice(0, 4).map((e) => [m.P(e.a), m.P(e.b)].map((v) => [v.x, v.y, v.z].map((n) => +n.toFixed(1)).join(',')).join('→')).join(' | '); }));
console.log('dbg', await p.evaluate(() => { const V = plumb.view; const V3 = V.camera.position.constructor; const P = V.toScreen(new V3(50, 30, 0)); const near = V.worldEdges.filter((e) => { const a = V.toScreen(e.A), b = V.toScreen(e.B); const dx = b.x - a.x, dy = b.y - a.y; const t = Math.max(0, Math.min(1, ((P.x - a.x) * dx + (P.y - a.y) * dy) / (dx * dx + dy * dy))); return Math.hypot(a.x + dx * t - P.x, a.y + dy * t - P.y) < 11; }); return near.length + ' ' + near.map((e) => [e.A, e.B].map((v) => [v.x, v.y, v.z].map((n) => +n.toFixed(1)).join(',')).join('→') + (e.soft ? ' soft' : '')).join(' | ') + ' pw ' + V.pixelWorld(new V3(50, 30, 0)); }));
await p.evaluate(() => { const V3 = plumb.view.camera.position.constructor; plumb.begin('y'); const m = plumb.model.root.mesh; m.addEdge(m.addPoint(new V3(30, -10, 0)), m.addPoint(new V3(30, 80, 0)), {}); plumb.changed(plumb.model.root); });
await probe('crossing2 (30,18):', 30, 18);
await shot('msn1');
// raised line crosses the first ground line at x=80 → y=48 in plan
await p.evaluate(() => { const V3 = plumb.view.camera.position.constructor; const M4 = plumb.view.camera.matrix.constructor; plumb.begin('g'); const d = plumb.model.newDef('group', 'G'); d.mesh.addEdge(d.mesh.addPoint(new V3(60, -10, 0)), d.mesh.addPoint(new V3(60, 80, 0))); plumb.model.root.insts.push(plumb.model.newInst(d.id, new M4())); plumb.changed(null); });
await p.waitForTimeout(200); await probe('group crossing (60,36):', 60, 36); await shot('msn3');
await probe('apparent:', 80, 48);
await probe('center:', 150, 30);
// perpendicular: start a line at (0,0), then near the foot on the second line
await clickW(0, 0); const t = (0 * 100 + 60 * -60) / (100 * 100 + 60 * 60); // foot of (0,0) on line (0,60)->(100,0)
const fx = 0 + 100 * ((0 - 0) * 100 + (0 - 60) * -60) / (100 * 100 + 60 * 60), fy = 60 - 60 * ((0 - 0) * 100 + (0 - 60) * -60) / (100 * 100 + 60 * 60);
await probe('perpendicular (expect ' + fx.toFixed(3) + ',' + fy.toFixed(3) + '):', fx, fy);
await shot('msn2'); console.log(errs.join('\n')); await b.close();
