import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1400, height: 860 } });
const errs = [];
p.on('pageerror', e => errs.push('PAGEERR ' + e.message + '\n' + e.stack.split('\n').slice(0,4).join('\n')));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(1200);
const vp = await p.evaluate(() => { const r = document.querySelector('.viewport-canvas').getBoundingClientRect(); return { x: r.left, y: r.top }; });
const scr = (x, y, z) => p.evaluate(([x, y, z]) => plumb.view.toScreen(new (plumb.view.target.constructor)(x, y, z)), [x, y, z]).then(s => ({ x: s.x + vp.x, y: s.y + vp.y }));
const clickW = async (x, y, z, o) => { const s = await scr(x, y, z); await p.mouse.move(s.x, s.y, { steps: 3 }); await p.mouse.click(s.x, s.y, o); };
const dblW = async (x, y, z) => { const s = await scr(x, y, z); await p.mouse.move(s.x, s.y, { steps: 2 }); await p.mouse.dblclick(s.x, s.y); };
const moveW = async (x, y, z) => { const s = await scr(x, y, z); await p.mouse.move(s.x, s.y, { steps: 4 }); };
const typ = async (t) => { await p.keyboard.type(t); await p.keyboard.press('Enter'); };
const root = () => p.evaluate(() => { const m = plumb.model.root.mesh; return { f: m.f.size, e: m.e.size, insts: plumb.model.root.insts.length, ctx: plumb.ctxPath.length, sel: [plumb.sel.faces.size, plumb.sel.edges.size, plumb.sel.insts.size] }; });
const log = async (l) => console.log(l, JSON.stringify(await root()));
await p.evaluate(() => plumb.newModel()); await p.waitForTimeout(500);
await p.evaluate(() => { const v = plumb.view; v.persp.position.set(-250, -330, 260); v.target.set(40, 40, 0); v.persp.lookAt(v.target); v.invalidate(true); });
await p.waitForTimeout(200);
// arc: closed shape with lines -> face
await p.keyboard.press('l'); await clickW(0,0,0); await clickW(60,0,0); await clickW(60,30,0); await p.keyboard.press('Escape');
await p.keyboard.press('a'); await clickW(60,30,0); await clickW(0,0,0); await moveW(10,40,0); await typ('10'); await log('arc');
// press-drag-release rectangle
await p.keyboard.press('r'); { const a = await scr(100,0,0), c = await scr(160,40,0); await p.mouse.move(a.x,a.y); await p.mouse.down(); await p.mouse.move(c.x,c.y,{steps:8}); await p.mouse.up(); } await log('drag rect');
// offset that rectangle inward 4
await p.keyboard.press('f'); await moveW(130,20,0); await clickW(130,20,0); await moveW(130,15,0); await typ('4'); await log('offset');
// pushpull inner up 10 (double click repeat later)
await p.keyboard.press('p'); await moveW(130,20,0); await clickW(130,20,0); await moveW(130,20,8); await typ('10'); await log('pp');
// follow me: draw a rect profile on vertical plane and a path
// select tool: double-click top face of raised inner part to select face+edges
await p.keyboard.press(' '); await clickW(130,20,10); await log('select face');
// Make component of selection: open prompt via shift+G
await p.keyboard.press('Control+a'); await p.keyboard.press('Shift+G'); await p.waitForTimeout(200); await p.keyboard.type('Planter'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); await log('component');
const comps = await p.evaluate(() => [...plumb.model.defs.values()].filter(d=>d.kind==='component').map(d=>d.name)); console.log('comps', comps);
// double click to enter, check ctx
await p.keyboard.press(' '); await dblW(130,20,10); await log('entered');
await p.screenshot({ path: '/tmp/claude-0/f1.png' });
await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await log('exited');
// rotate the component 90 deg about its corner
await p.keyboard.press(' '); await clickW(130,20,10); await log('sel comp');
await p.keyboard.press('q'); await clickW(0,0,0); await clickW(60,0,0); await moveW(0,60,0); await typ('90'); await log('rotated');
const m = await p.evaluate(() => plumb.model.root.insts[0]?.m.elements.map(x=>+x.toFixed(2))); console.log('m', m);
// scale
await p.keyboard.press('s'); await moveW(0,0,0); await clickW(-20,100,0); await moveW(-40,120,0); await typ('2'); await log('scaled');
// tape guide from edge
await p.keyboard.press('t'); await clickW(30,0,0); await moveW(30,-20,0); await typ('24'); 
console.log('guides', await p.evaluate(() => plumb.model.guides.map(g=>[g.type, g.p.toArray().map(x=>+x.toFixed(1))])));
// dimension
await p.keyboard.press('d'); await clickW(0,0,0); await clickW(60,0,0); await moveW(30,-30,0); await clickW(30,-30,0);
console.log('dims', await p.evaluate(() => plumb.model.dims.length));
// paint the arc face
await p.evaluate(() => plumb.setPaint('brick')); await clickW(30,10,0); 
console.log('paint', await p.evaluate(() => [...plumb.model.root.mesh.f.values()].map(f=>f.mat)));
// eraser on the line 60,0 - 60,30 edge
await p.keyboard.press('e'); await clickW(60,15,0); await log('erase');
// follow me: path = circle; profile = small rect on vertical plane xz at circle edge
await p.evaluate(() => plumb.newModel()); await p.waitForTimeout(500);
await p.evaluate(() => { const v = plumb.view; v.persp.position.set(-150, -200, 160); v.target.set(0, 0, 0); v.persp.lookAt(v.target); v.invalidate(true); });
await p.keyboard.press('c'); await clickW(0,0,0); await moveW(30,0,0); await typ('30');
await p.evaluate(() => { const m = plumb.model.root.mesh; const T = plumb.view.target.constructor; plumb.begin('x'); const r = m.addPolyline([new T(30,0,0), new T(36,0,0), new T(36,0,8), new T(30,0,8)], true); m.heal(r.keys); plumb.changed(plumb.model.root); });
await log('profile');
// select the circle face to use its edge as path
await p.keyboard.press(' '); await clickW(0,0,0); await log('path sel');
await p.evaluate(() => plumb.setTool('followme'));
await clickW(33,0,4); await log('followme');
await p.screenshot({ path: '/tmp/claude-0/f2.png' });
console.log(errs.join('\n'));
await b.close();
