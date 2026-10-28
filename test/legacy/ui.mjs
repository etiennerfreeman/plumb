import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
for (const [w,h,scheme,name] of [[400,800,'light','phone'],[1300,800,'dark','dark']]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, colorScheme: scheme });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(1800);
  const ov = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  console.log(name, 'overflow', ov);
  if (name==='dark') { await p.click('[data-cmd="export-menu"]'); await p.waitForTimeout(200); }
  await p.screenshot({ path: `/tmp/claude-0/ui-${name}.png` });
}
await b.close();
