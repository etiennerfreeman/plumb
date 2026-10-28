import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = [];
p.on('pageerror', e => errs.push('PAGEERR ' + e.message + '\n' + e.stack.split('\n').slice(0,6).join('\n')));
p.on('console', m => { if (m.type() === 'error' && !m.text().includes('404')) errs.push(m.text()); });
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(500);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(2000);
await p.screenshot({ path: '/tmp/claude-0/s1a.png' });
// activate section A
await p.click('#sec-sections summary'); await p.waitForTimeout(100);
await p.click('[data-sec="sec-a"] .nm'); await p.waitForTimeout(1500);
await p.evaluate(() => plumb.view.setView('front')); await p.waitForTimeout(800);
await p.screenshot({ path: '/tmp/claude-0/s1b.png' });
await p.evaluate(() => plumb.view.setView('iso')); await p.waitForTimeout(800);
await p.screenshot({ path: '/tmp/claude-0/s1c.png' });
// make section drawing
const t0 = Date.now();
await p.click('#sec-draw'); await p.waitForTimeout(2500);
console.log('made in', Date.now() - t0, 'ms; mode', await p.evaluate(() => plumb.mode), await p.evaluate(() => { const d = plumb.drawings.dw; return [d.name, d.scale, d.ents.length, d.sheets.map(s => s.name + ':' + d.ents.filter(e => e.sheet === s.id).length).join(' ')]; }));
await p.screenshot({ path: '/tmp/claude-0/s1d.png' });
console.log(errs.join('\n'));
await b.close();
