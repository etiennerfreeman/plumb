import { chromium } from 'playwright-core';
import fs from 'fs';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
p.on('console', m => console.log('LOG', m.text().slice(0,300))); p.on('pageerror', e => console.log('PAGEERR ' + e.message + '\n' + e.stack.split('\n').slice(0,5).join('\n')));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(1200);
await p.evaluate(() => localStorage.clear());
await p.click('[data-mode="sheets"]'); await p.waitForTimeout(4000);
await p.fill('[data-info="company"]', 'Freeman Development'); await p.fill('[data-info="client"]', 'The Garcia family'); await p.fill('[data-info="address"]', '1420 Linden Ave');
await p.evaluate(() => { const s = plumb.sheets; const pg = s.page(); pg.items.push({ id: 'tt1', type: 'text', x: 0.75, y: 9.55, w: 0, text: 'Backyard deck — concept A', style: 'title', size: 24 }); s.doc.settings.dpi = 150; s.render(true); });
const r = await p.evaluate(async () => {
  const caught = {}; plumb.ui.fallbackSave = async (n, d, k) => { const buf = new Uint8Array(await d.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode(...buf.subarray(i, i + 8192)); caught[k] = btoa(s); };
  const t0=performance.now(); await plumb.sheets.exportPNG(); await new Promise(r=>setTimeout(r,1500));
  return caught;
});
for (const [k, v] of Object.entries(r)) fs.writeFileSync(`/tmp/claude-0/out.${k}`, Buffer.from(v, 'base64'));
await b.close();
