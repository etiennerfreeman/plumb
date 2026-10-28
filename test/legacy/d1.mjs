import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = [];
p.on('pageerror', e => errs.push('PAGEERR ' + e.message + '\n' + e.stack.split('\n').slice(0,5).join('\n')));
p.on('console', m => { if (m.type() === 'error' && !m.text().includes('404')) errs.push(m.text()); });
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(1200);
await p.evaluate(() => localStorage.clear());
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(800);
const W = (x, y) => p.evaluate(([x, y]) => { const d = plumb.drawings; const r = d.canvas.getBoundingClientRect(); const s = d.toScreen({ x, y }); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y]);
const click = async (x, y) => { const s = await W(x, y); await p.mouse.move(s.x, s.y, { steps: 3 }); await p.mouse.click(s.x, s.y); };
const cmd = async (t) => { await p.keyboard.type(t); await p.keyboard.press('Enter'); await p.waitForTimeout(60); };
const ents = () => p.evaluate(() => plumb.drawings.dw.ents.map(e => e.t).join(','));
// rectangle 40'x30' via typed coords
await cmd('REC'); await cmd('0,0'); await cmd("@40',30'");
console.log('rec', await ents());
// line with polar/ direct distance: L from 0,0 , then type 10' with mouse to the right
await cmd('L'); await click(0, 0); { const s = await W(200, 0); await p.mouse.move(s.x, s.y, { steps: 3 }); } await cmd("10'"); await p.keyboard.press('Escape');
console.log('line', await p.evaluate(() => { const l = plumb.drawings.dw.ents.find(e => e.t === 'line'); return l && [l.a, l.b]; }));
// circle
await cmd('C'); await cmd("20',15'"); await cmd("4'");
// offset rect inward 6"
await cmd('O'); await cmd('6'); await click(480, 200); await click(240, 180); await p.keyboard.press('Escape');
console.log('offset', await ents());
// trim: line through circle
await cmd('L'); await cmd("10',15'"); await cmd("30',15'"); await p.keyboard.press('Enter');
await cmd('TR'); await click(240, 180); await p.keyboard.press('Escape');
console.log('trim', await ents());
// dimension
await cmd('DLI'); await click(0, 0); await click(480, 0); await click(240, -40);
console.log('dim', await p.evaluate(() => { const d = plumb.drawings.dw.ents.find(e => e.t === 'dim'); return d && d.kind; }));
// text
await cmd('T'); await click(60, 420); await p.waitForTimeout(100); await p.keyboard.type('SITE PLAN'); await p.keyboard.press('Enter'); await p.waitForTimeout(100);
// hatch inside the inner rectangle but outside circle
await cmd('H'); await click(30, 30); await p.keyboard.press('Enter');
console.log('hatch', await p.evaluate(() => { const h = plumb.drawings.dw.ents.find(e => e.t === 'hatch'); return h && h.loops.map(l => l.length); }));
// new sheet over and draw on it
await p.click('#sh-new'); await p.waitForTimeout(100);
await cmd('C'); await cmd("35',25'"); await cmd("3'");
// symbol: block the last circle
await cmd('B'); await cmd('Tree'); await cmd("35',25'"); await click(35*12+36, 25*12); await p.keyboard.press('Enter');
await cmd('I'); await cmd('Tree'); await click(100, 300); await p.keyboard.press('Enter');
console.log('final', await ents(), await p.evaluate(() => plumb.drawings.dw.sheets.length));
await p.evaluate(() => plumb.drawings.zoomExtents());
await p.waitForTimeout(300);
await p.screenshot({ path: '/tmp/claude-0/d1.png' });
console.log(errs.join('\n'));
await b.close();
