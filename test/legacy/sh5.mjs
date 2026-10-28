import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
for (const [w,h,scheme,name] of [[1300,820,'dark','dark'],[400,800,'light','phone']]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, colorScheme: scheme });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(1200);
  await p.evaluate(() => localStorage.clear());
  await p.click('[data-mode="sheets"]'); await p.waitForTimeout(4000);
  if (name === 'dark') { const r = await p.evaluate(() => { const v = plumb.sheets.page().items[0]; const s = document.getElementById('sheet-stage').getBoundingClientRect(); return { x: s.left + (v.x + 1) * plumb.sheets.z, y: s.top + (v.y + 1) * plumb.sheets.z }; }); await p.mouse.click(r.x, r.y); await p.waitForTimeout(400); }
  console.log(name, 'overflow', await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth));
  await p.screenshot({ path: `/tmp/claude-0/sh5-${name}.png` });
}
await b.close();
