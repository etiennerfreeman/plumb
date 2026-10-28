import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = [];
p.on('pageerror', e => errs.push('PAGEERR ' + e.message + '\n' + e.stack.split('\n').slice(0,5).join('\n')));
p.on('console', m => { if (m.type() === 'error' && !m.text().includes('404')) errs.push(m.text()); });
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(1200);
await p.evaluate(() => localStorage.clear());
await p.click('[data-mode="sheets"]'); await p.waitForTimeout(3500);
const S = (x, y) => p.evaluate(([x, y]) => { const r = document.getElementById('sheet-stage').getBoundingClientRect(); const z = plumb.sheets.z; return { x: r.left + x * z, y: r.top + y * z }; }, [x, y]);
// add page 2, sketch view
await p.click('#pg-add'); await p.waitForTimeout(300);
await p.keyboard.press('w'); { const a = await S(1, 1), c = await S(12.5, 9.5); await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(c.x, c.y, { steps: 6 }); await p.mouse.up(); }
await p.waitForTimeout(300);
await p.selectOption('#sheet-props select[data-scene]', { label: 'Sketch view' }); await p.waitForTimeout(3000);
await p.screenshot({ path: '/tmp/claude-0/sh4a.png' });
// adjust camera: dblclick, drag
{ const c = await S(7, 5); await p.mouse.dblclick(c.x, c.y); await p.waitForTimeout(200); await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.move(c.x + 120, c.y + 20, { steps: 10 }); await p.mouse.up(); }
await p.waitForTimeout(2500);
console.log('linked after orbit', await p.evaluate(() => plumb.sheets.page().items[0].linked));
await p.screenshot({ path: '/tmp/claude-0/sh4b.png' });
await p.keyboard.press('Escape');
// template: switch to bottom band
await p.selectOption('#tb-pick', 's:band'); await p.waitForTimeout(800);
// edit template: drag company text right a bit
await p.click('#tb-edit'); await p.waitForTimeout(300);
const comp = await p.evaluate(() => { const s = plumb.sheets; const t = s.tplItems.find(i => i.text === '{Company}'); return { x: t.x + 0.3, y: t.y + 0.1 }; });
{ const a = await S(comp.x, comp.y), c = await S(comp.x + 0.5, comp.y); await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(c.x, c.y, { steps: 5 }); await p.mouse.up(); }
console.log('tpl company', await p.evaluate(() => { const t = plumb.sheets.doc.template.items.find(i => i.text === '{Company}'); return [t.x.toFixed(2), t.ax, t.pinX]; }));
await p.keyboard.press('t'); { const c = await S(3, 9.7); await p.mouse.click(c.x, c.y); } await p.waitForTimeout(150); await p.keyboard.type('Prepared for {Client}'); await p.keyboard.press('Escape');
await p.click('#tpl-done'); await p.waitForTimeout(500);
await p.click('#tb-save'); await p.waitForTimeout(200); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
console.log('library', await p.evaluate(() => JSON.parse(localStorage.getItem('plumb-tb-library')||'[]').map(t=>t.name)));
await p.fill('[data-info="client"]', 'The Garcias');
await p.waitForTimeout(800);
await p.screenshot({ path: '/tmp/claude-0/sh4c.png' });
// undo twice
await p.keyboard.press('Escape');
await p.keyboard.press('Control+z'); await p.keyboard.press('Control+z'); await p.waitForTimeout(300);
// back to model
await p.click('[data-mode="model"]'); await p.waitForTimeout(1500);
await p.screenshot({ path: '/tmp/claude-0/sh4d.png' });
console.log(errs.join('\n'));
await b.close();
