import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(800);
// new empty drawing, simple view
await p.click('#dw-add'); await p.waitForTimeout(400);
await p.evaluate(() => { const d = plumb.drawings; d.v.cx = 0; d.v.cy = 0; d.v.z = 2; d.draw(); });
const S = (x, y) => p.evaluate(([x, y]) => { const d = plumb.drawings; const s = d.toScreen({ x, y }); const r = d.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y]);
const type = async (t) => { await p.focus('#cmd-input'); await p.keyboard.type(t); await p.keyboard.press('Enter'); await p.waitForTimeout(100); };
// a line from (0,0) to (100,60)
await type('LINE'); await type('0,0'); await type('100,60'); await p.keyboard.press('Escape');
// a second line starting at (-100,-80); pause on the first line's end (100,60), then move down to y≈-80 under it
await type('LINE'); await type('-100,-80');
let q = await S(100, 60); await p.mouse.move(q.x + 2, q.y + 1); await p.waitForTimeout(700);
console.log('acq', await p.evaluate(() => JSON.stringify(plumb.drawings.acq.map((a) => [a.p, a.kind, a.ext]))));
q = await S(102, -78); await p.mouse.move(q.x - 20, q.y, { steps: 3 }); await p.mouse.move(q.x, q.y, { steps: 3 }); await p.waitForTimeout(200);
console.log('track', await p.evaluate(() => { const t = plumb.drawings.track; return JSON.stringify({ p: t.p, kind: t.kind, paths: t.paths?.map((x) => x.kind + ':' + x.deg) }); }));
await shot('ds1');
// extension of the first line beyond (100,60)
q = await S(150, 90.5); await p.mouse.move(q.x, q.y, { steps: 4 }); await p.waitForTimeout(200);
console.log('ext', await p.evaluate(() => { const t = plumb.drawings.track; return JSON.stringify({ p: t.p, kind: t.kind, paths: t.paths?.map((x) => x.kind + ':' + x.deg) }); }));
await shot('ds2');
await p.keyboard.press('Escape');
// settings card from the status bar
await p.click('[data-dtoggle="osnap"]', { button: 'right' }); await p.waitForTimeout(200); await shot('ds3');
await p.click('.menu >> text=Object snap settings…'); await p.waitForTimeout(300); await shot('ds4');
await p.click('[data-inc="45"]'); await p.check('#ds-useextra'); await p.click('#ds-addextra'); await p.keyboard.type('12'); await p.uncheck('[data-snap="near"]'); await p.check('[data-snap="tan"]');
await p.click('.modal [data-ok]'); await p.waitForTimeout(200);
console.log('ds', await p.evaluate(() => JSON.stringify({ inc: plumb.drawings.ds.inc, extra: plumb.drawings.ds.extra, near: plumb.drawings.ds.snaps.near, tan: plumb.drawings.ds.snaps.tan, saved: !!localStorage.getItem('plumb-dsettings') })));
// polar at the extra angle 12°
await type('LINE'); await type('0,-150'); q = await S(100, -150 + 100 * Math.tan(12 * Math.PI / 180) + 0.8); await p.mouse.move(q.x, q.y, { steps: 3 }); await p.waitForTimeout(150);
console.log('polar12', await p.evaluate(() => { const t = plumb.drawings.track; return JSON.stringify({ kind: t.kind, paths: t.paths?.map((x) => x.kind + ':' + x.deg) }); }));
await shot('ds5');
console.log(errs.join('\n')); await b.close();
