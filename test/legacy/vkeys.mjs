import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
await p.mouse.click(600, 400); await p.keyboard.press('Escape');
for (const k of ['3', '2', '4', '6', '5', '7', '1']) { await p.keyboard.press('Meta+' + k); await p.waitForTimeout(900); console.log(k, await p.evaluate(() => { const v = plumb.view; const d = v.camera.position.clone().sub(v.target).normalize(); return d.toArray().map((n) => +n.toFixed(2)).join(','); })); }
console.log(errs.join('\n')); await b.close();
