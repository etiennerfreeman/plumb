import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(600);
console.log('lib', await p.evaluate(() => plumb.drawings.plantLib().length));
await p.evaluate(() => document.querySelector('#dpanel-plants').scrollIntoView());
await p.fill('#dpanel-plants .pb-q', 'maple'); await p.waitForTimeout(200);
console.log('maple rows', await p.$$eval('#dpanel-plants .pb-list [data-plant]', r => r.length));
await p.fill('#dpanel-plants .pb-q', ''); await p.check('#dpanel-plants .pb-nat'); await p.waitForTimeout(200);
console.log('native rows', await p.$$eval('#dpanel-plants .pb-list [data-plant]', r => r.length), (await p.$$eval('#dpanel-plants .pb-list .pl-head', r => r.map(x => x.textContent))).join(', '));
await p.click('#dpanel-plants .pb-list [data-plant]:nth-of-type(3)'); await p.waitForTimeout(200);
await p.screenshot({ path: '/tmp/claude-0/pb1.png', clip: { x: 1144, y: 43, width: 296, height: 820 } });
// codes unique
console.log('dup codes', await p.evaluate(() => { const c = {}; plumb.drawings.plantLib().forEach(p => c[p.code] = (c[p.code]||0)+1); return Object.entries(c).filter(([k,v]) => v>1).length; }));
console.log(errs.join('\n')); await b.close();
