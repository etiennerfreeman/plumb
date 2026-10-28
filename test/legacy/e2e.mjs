import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1400, height: 860 } });
const errs = [];
p.on('pageerror', e => errs.push('PAGEERR ' + e.message + '\n' + e.stack.split('\n').slice(0,4).join('\n')));
p.on('console', m => { if (m.type() === 'error' && !m.text().includes('404')) errs.push(m.text()); });
await p.goto('http://localhost:8765/test/index.html');
await p.waitForTimeout(1500);
const vp = await p.evaluate(() => { const r = document.querySelector('.viewport-canvas').getBoundingClientRect(); return { x: r.left, y: r.top }; });
const scr = (x, y, z) => p.evaluate(([x, y, z]) => { const s = plumb.view.toScreen(new (plumb.view.target.constructor)(x, y, z)); return s; }, [x, y, z]).then(s => ({ x: s.x + vp.x, y: s.y + vp.y }));
const clickW = async (x, y, z, opts) => { const s = await scr(x, y, z); await p.mouse.move(s.x, s.y, { steps: 3 }); await p.mouse.click(s.x, s.y, opts); return s; };
const moveW = async (x, y, z) => { const s = await scr(x, y, z); await p.mouse.move(s.x, s.y, { steps: 4 }); return s; };
const info = () => p.evaluate(() => { const m = plumb.model.root.mesh; return { f: m.f.size, e: m.e.size, v: m.v.size, insts: plumb.model.root.insts.length, undo: plumb.model.undoStack.length }; });
const log = async (label) => console.log(label, JSON.stringify(await info()));

await p.evaluate(() => { plumb.newModel(); });
await p.waitForTimeout(600);
// set a fixed iso view, no animation
await p.evaluate(() => { const v = plumb.view; const T = v.target.constructor; v.persp.position.set(-300, -380, 300); v.target.set(60, 40, 0); v.persp.lookAt(v.target); v.invalidate(true); });
await p.waitForTimeout(300);
await p.keyboard.press('r');
await clickW(0, 0, 0);
await moveW(50, 40, 0);
await p.keyboard.type("10',8'"); await p.keyboard.press('Enter');
await p.waitForTimeout(200); await log('rect');
await p.keyboard.press('p');
await moveW(60, 48, 0); await p.waitForTimeout(100);
await clickW(60, 48, 0);
await moveW(60, 48, 20);
await p.keyboard.type("4'"); await p.keyboard.press('Enter');
await p.waitForTimeout(200); await log('pushpull');
const bb = await p.evaluate(() => plumb.model.root.mesh.bbox().max.toArray()); console.log('bbox max', bb);
// line across top splitting
await p.keyboard.press('l');
await clickW(60, 0, 48); await clickW(60, 96, 48);
await p.keyboard.press('Escape');
await log('split');
// push one half up 2'
await p.keyboard.press('p');
await moveW(30, 48, 48); await p.waitForTimeout(100); await clickW(30, 48, 48); await moveW(30, 48, 60);
await p.keyboard.type("2'"); await p.keyboard.press('Enter'); await log('pp half');
const bb2 = await p.evaluate(() => plumb.model.root.mesh.bbox().max.toArray()); console.log('bbox max', bb2);
// rectangle on the front face (y=0) => hole + pushpull in (window)
await p.keyboard.press('r');
await clickW(80, 0, 10); await moveW(100, 0, 30); await p.keyboard.type('20,20'); await p.keyboard.press('Enter'); await log('rect on wall');
await p.keyboard.press('p');
await moveW(90, 0, 20); await p.waitForTimeout(100); await clickW(90, 0, 20); await moveW(90, 30, 20);
await p.keyboard.type('96'); await p.keyboard.press('Enter'); await log('through-cut');
await p.screenshot({ path: '/tmp/claude-0/e1.png' });
// select all, group, move copy, array
await p.keyboard.press(' ');
await p.keyboard.press('Control+a');
await p.keyboard.press('g'); await log('grouped');
await p.keyboard.press('m');
await clickW(0, 0, 0, {}); 
await p.keyboard.down('Alt'); await p.keyboard.up('Alt');
await log('after move click');
await moveW(0, -200, 0);
await p.keyboard.type("15'"); await p.keyboard.press('Enter'); await log('moved');
// copy with alt
await p.keyboard.press('Alt');
await clickW(0, 0, 0);
await moveW(200, 0, 0);
await p.keyboard.type("14'"); await p.keyboard.press('Enter');
await p.keyboard.type("3x"); await p.keyboard.press('Enter');
await log('array');
// circle + pushpull
await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
await p.keyboard.press('c'); await clickW(-100, 100, 0); await moveW(-80, 100, 0); await p.keyboard.type('24'); await p.keyboard.press('Enter'); await log('circle');
await p.keyboard.press('p'); await moveW(-100, 100, 0); await p.waitForTimeout(100); await clickW(-100, 100, 0); await moveW(-100, 100, 30); await p.keyboard.type('36'); await p.keyboard.press('Enter'); await log('cylinder');
const soft = await p.evaluate(() => [...plumb.model.root.mesh.e.values()].filter(e => e.soft).length); console.log('soft', soft);
// undo twice, redo
await p.keyboard.press('Control+z'); await log('undo'); await p.keyboard.press('Control+Shift+z'); await log('redo');
await p.evaluate(() => plumb.view.zoomExtents()); await p.waitForTimeout(600);
await p.screenshot({ path: '/tmp/claude-0/e2.png' });
// sketch style
await p.click('[data-style="sketch"]'); await p.waitForTimeout(500);
await p.screenshot({ path: '/tmp/claude-0/e3.png' });
await p.click('[data-style="pencil"]'); await p.waitForTimeout(500);
await p.screenshot({ path: '/tmp/claude-0/e4.png' });
// exports
const sizes = await p.evaluate(async () => {
  const io = {}; const ui = plumb.ui; const out = {};
  const caught = []; ui.fallbackSave = (n, d, k) => caught.push([n, d.size || d.length]);
  await ui.exportImage(2); await ui.exportFile('obj'); await ui.exportFile('stl'); await ui.exportFile('glb'); ui.save();
  await new Promise(r => setTimeout(r, 1500));
  return caught;
});
console.log('exports', JSON.stringify(sizes));
console.log(errs.join('\n'));
await b.close();
