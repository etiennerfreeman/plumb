import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => { localStorage.clear(); localStorage.setItem('plumb-dsettings', JSON.stringify({ trackAll: false })); }); await p.reload(); await p.waitForTimeout(3000);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(800); await p.click('#dw-add'); await p.waitForTimeout(300);
console.log('migrated', await p.evaluate(() => JSON.stringify({ trackAll: plumb.drawings.ds.trackAll, otrack: plumb.drawings.otrack })));
await p.evaluate(() => { const d = plumb.drawings; d.v.cx = 20; d.v.cy = 10; d.v.z = 5; d.draw(); });
const S = (x, y) => p.evaluate(([x, y]) => { const d = plumb.drawings; const s = d.toScreen({ x, y }); const r = d.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y]);
const type = async (t) => { await p.focus('#cmd-input'); await p.keyboard.type(t); await p.keyboard.press('Enter'); await p.waitForTimeout(80); };
const tr = () => p.evaluate(() => { const t = plumb.drawings.track; return JSON.stringify({ p: [+t.p.x.toFixed(3), +t.p.y.toFixed(3)], kind: t.kind, paths: t.paths?.map((x) => x.kind + ':' + (+x.deg.toFixed(2))) }); });
await type('LINE'); await type('0,0'); await type('40,30'); await p.keyboard.press('Escape');
await type('LINE'); await type('-30,-20');
let q = await S(40, 30); await p.mouse.move(q.x + 1, q.y, { steps: 2 }); await p.waitForTimeout(650);
// perpendicular from the end
q = await S(22.2, 54.1); await p.mouse.move(q.x, q.y, { steps: 5 }); await p.waitForTimeout(150); console.log('perp', await tr()); await shot('ot1');
// extension beyond the end
q = await S(64, 48.3); await p.mouse.move(q.x, q.y, { steps: 5 }); await p.waitForTimeout(150); console.log('ext', await tr());
// 45° polar from the acquired point
q = await S(60.2, 50); await p.mouse.move(q.x, q.y, { steps: 5 }); await p.waitForTimeout(150); console.log('polar45', await tr()); await shot('ot2');
console.log(errs.join('\n')); await b.close();
