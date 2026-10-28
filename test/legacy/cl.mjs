import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(600);
await p.mouse.click(600, 400); await p.keyboard.press('Escape');
const hist = () => p.evaluate(() => document.querySelector('#cmd-history').innerText.split('\n').slice(-2).join(' | ') + ' || ' + document.querySelector('#cmd-prompt').innerText);
for (const w of (process.argv[2] || 'line,trim,polyline,rectangle,erase,dimension,mtext,qleader,chamfer,tirm,lin,_line,properties').split(',')) {
  await p.keyboard.type(w); await p.keyboard.press('Enter'); await p.waitForTimeout(80);
  console.log(w.padEnd(12), await hist());
  await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(50);
}
console.log(errs.join('\n')); await b.close();
