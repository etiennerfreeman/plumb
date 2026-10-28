import { chromium } from 'playwright-core'; import fs from 'fs';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
const b64 = fs.readFileSync(process.argv[2]).toString('base64');
await p.evaluate(([b64]) => { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const f = new File([u], 'Amphitheater.dwg'); const dt = new DataTransfer(); dt.items.add(f);
  window.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, cancelable: true })); window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, cancelable: true })); }, [b64]);
await p.waitForSelector('#cad-units', { timeout: 60000 }); await p.click('.modal [data-ok]'); await p.waitForTimeout(2500);
console.log('drawings', await p.evaluate(() => plumb.model.drawings.map(d => d.name).join(', ')));
// place in model
const t0 = Date.now(); await p.click('#dw-place'); await p.waitForTimeout(1500);
const vp = await p.evaluate(() => { const r = plumb.view.renderer.domElement.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
await p.mouse.move(vp.x, vp.y); await p.waitForTimeout(300); await p.mouse.click(vp.x, vp.y); await p.waitForTimeout(2000); console.log('place ms', Date.now() - t0);
await p.evaluate(() => plumb.view.zoomExtents()); await p.waitForTimeout(1500); await shot('cad3d');
console.log(errs.join('\n')); await b.close();
