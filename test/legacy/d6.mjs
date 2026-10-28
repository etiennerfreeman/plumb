import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
for (const [w,h,scheme,name] of [[1300,820,'dark','dark'],[400,800,'light','phone']]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, colorScheme: scheme });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(500);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1200);
  await p.click('[data-mode="drawings"]'); await p.waitForTimeout(1000);
  if (name === 'dark') { await p.keyboard.type('C'); await p.keyboard.press('Enter'); const r = await p.evaluate(() => { const d = plumb.drawings; const c = d.canvas.getBoundingClientRect(); const s = d.toScreen({ x: 168, y: 108 }); return { x: c.left + s.x, y: c.top + s.y }; }); await p.mouse.move(r.x, r.y, { steps: 3 }); await p.mouse.click(r.x, r.y); await p.mouse.move(r.x + 60, r.y - 20, { steps: 5 }); await p.waitForTimeout(200); }
  console.log(name, 'overflow', await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth));
  await p.screenshot({ path: `/tmp/claude-0/d6-${name}.png` });
}
await b.close();
