import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(600);
const order = () => p.evaluate(() => plumb.drawings.dw.sheets.map(s => s.name + ':' + s.tint).join(' < '));
await p.click('#sh-new'); await p.click('#sh-new'); console.log('new', await order());
const ids = await p.evaluate(() => plumb.drawings.dw.sheets.map(s => s.id));
await p.click(`[data-tint="${ids[3]}"]`); console.log('tint', await order());
await p.click(`[data-tint="${ids[3]}"]`); console.log('tint2', await order());
// drag the top sheet (Trace 4, first in list) below Survey (last in list)
await p.dragAndDrop(`[data-sheet="${ids[3]}"] .nm`, `[data-sheet="${ids[0]}"] .nm`, { targetPosition: { x: 10, y: 14 } });
await p.waitForTimeout(200); console.log('drag', await p.evaluate(() => plumb.drawings.dw.sheets.map(s => s.name).join(' < ')));
await p.keyboard.press('Control+z'); await p.waitForTimeout(200); console.log('undo', await p.evaluate(() => plumb.drawings.dw.sheets.map(s => s.name).join(' < ')));
await p.screenshot({ path: '/tmp/claude-0/tr.png', clip: { x: 1144, y: 370, width: 296, height: 260 } });
console.log(errs.join('\n')); await b.close();
