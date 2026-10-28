import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = [];
p.on('pageerror', e => errs.push('PAGEERR ' + e.message + '\n' + e.stack.split('\n').slice(0,5).join('\n')));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(500);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1200);
await p.evaluate(() => plumb.newModel()); await p.waitForTimeout(200);
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(500);
await p.evaluate(() => { const d = plumb.drawings; d.v.cx = 120; d.v.cy = 60; d.v.z = 2.5; d.draw(); });
const W = (x, y) => p.evaluate(([x, y]) => { const d = plumb.drawings; const r = d.canvas.getBoundingClientRect(); const s = d.toScreen({ x, y }); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y]);
const click = async (x, y, o) => { const s = await W(x, y); await p.mouse.move(s.x, s.y, { steps: 3 }); await p.mouse.click(s.x, s.y, o); };
const cmd = async (t) => { await p.keyboard.type(t); await p.keyboard.press('Enter'); await p.waitForTimeout(50); };
const E = () => p.evaluate(() => plumb.drawings.dw.ents.map(e => e.t === 'line' ? `L(${[e.a.x,e.a.y,e.b.x,e.b.y].map(v=>+v.toFixed(1))})` : e.t === 'arc' ? `A(${+e.r.toFixed(1)})` : e.t).join(' '));
await cmd('L'); await cmd('0,0'); await cmd('100,0'); await p.keyboard.press('Enter');
await cmd('L'); await cmd('120,20'); await cmd('120,100'); await p.keyboard.press('Enter');
console.log('2 lines', await E());
await cmd('F'); await cmd('R'); await cmd('12'); await click(50, 0); await click(120, 60);
console.log('fillet', await E());
await cmd('L'); await cmd('0,40'); await cmd('60,40'); await p.keyboard.press('Enter');
await cmd('EX'); await click(58, 40); await p.keyboard.press('Enter');
console.log('extend', await E());
// window select the last line (left to right) and rotate copy 90
const a = await W(-5, 45), c = await W(130, 35);
await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(c.x, c.y, { steps: 5 }); await p.mouse.up();
console.log('selected', await p.evaluate(() => plumb.drawings.sel.size));
await cmd('RO'); await cmd('0,40'); await cmd('C'); await cmd('90');
console.log('rotate copy', await E());
// mirror the arc
await cmd('MI'); await click(108, 12); await p.keyboard.press('Enter'); await cmd('0,0'); await cmd('0,100'); await p.keyboard.press('Enter');
console.log('mirror', await E());
// grip edit: select first line, drag endpoint
await p.keyboard.press('Escape');
await click(30, 0);
const g = await W(0, 0), g2 = await W(-20, -20);
await p.mouse.move(g.x, g.y, { steps: 2 }); await p.mouse.down(); await p.mouse.move(g2.x, g2.y, { steps: 6 }); await p.mouse.up();
console.log('grip', await E());
// properties: change pen of selection
await p.keyboard.press('Escape'); await click(30, -10);
await p.selectOption('#p-pen', 'h'); 
console.log('pen', await p.evaluate(() => plumb.drawings.dw.ents.map(e => e.pen).join()));
await p.keyboard.press('Control+z'); await p.waitForTimeout(200);
console.log('after undo pen', await p.evaluate(() => plumb.drawings.dw.ents.map(e => e.pen).join()));
// copy array
await p.keyboard.press('Escape');
await cmd('C'); await cmd('200,60'); await cmd('10');
await click(210, 60); await p.waitForTimeout(50);
await cmd('CO'); await cmd('200,60'); await cmd('A'); await cmd('4'); await cmd('@30,0');
console.log('array', await p.evaluate(() => plumb.drawings.dw.ents.filter(e => e.t === 'circle').length));
await cmd('Z');
await p.screenshot({ path: '/tmp/claude-0/d5.png' });
console.log(errs.join('\n'));
await b.close();
