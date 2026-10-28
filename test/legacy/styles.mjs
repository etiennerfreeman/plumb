import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1200, height: 760 } });
p.on('pageerror', e => console.log('PAGEERR ' + e.message));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(1500);
for (const st of (process.argv[2]||'sketch').split(',')) {
  await p.evaluate((st) => { const v = plumb.view; v.style = st; v.shadows = st==='shaded'; v.applyStyle(); }, st);
  await p.waitForTimeout(700);
  await p.screenshot({ path: `/tmp/claude-0/st-${st}.png`, clip: { x: 92, y: 44, width: 860, height: 640 } });
}
await b.close();
