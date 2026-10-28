import { chromium } from 'playwright-core';
import fs from 'fs';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = [];
p.on('pageerror', e => errs.push('PAGEERR ' + e.message + '\n' + e.stack.split('\n').slice(0,5).join('\n')));
p.on('console', m => { if (m.type() === 'error' && !m.text().includes('404')) errs.push(m.text()); });
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(1200);
await p.evaluate(() => localStorage.clear());
await p.click('[data-mode="sheets"]'); await p.waitForTimeout(5000);
const S = (x, y) => p.evaluate(([x, y]) => { const r = document.getElementById('sheet-stage').getBoundingClientRect(); const z = plumb.sheets.z; return { x: r.left + x * z, y: r.top + y * z }; }, [x, y]);
const click = async (x, y, o) => { const s = await S(x, y); await p.mouse.move(s.x, s.y, { steps: 3 }); await p.mouse.click(s.x, s.y, o); };
const drag = async (x0, y0, x1, y1) => { const a = await S(x0, y0), c = await S(x1, y1); await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(c.x, c.y, { steps: 8 }); await p.mouse.up(); };
const items = () => p.evaluate(() => plumb.sheets.page().items.map(i => i.type + (i.text ? ':' + i.text : '')).join(', '));
await p.screenshot({ path: '/tmp/claude-0/sh2a.png' });
const pv = await p.evaluate(() => plumb.sheets.page().items.find(i => i.scale)); 
console.log('plan view', pv.x.toFixed(2), pv.y.toFixed(2), pv.w.toFixed(2), pv.h.toFixed(2));
// select plan view
await click(pv.x + 1, pv.y + 1); await p.waitForTimeout(300);
console.log('panel', await p.evaluate(() => document.getElementById('sheet-props-title').textContent));
// text
await p.keyboard.press('t'); await click(1.0, 9.6); await p.waitForTimeout(200);
await p.keyboard.type('Concept A: cedar deck with pergola'); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
await p.evaluate(() => { const s = plumb.sheets; const t = s.page().items.find(i => i.type === 'text'); s.sel = new Set([t.id]); s.render(true); });
await p.waitForTimeout(200);
await p.selectOption('#sheet-props select[data-prop="style"]', 'title'); await p.waitForTimeout(200);
console.log('items', await items());
// label: snap onto a model point in plan view: find a snap
const snap = await p.evaluate(() => { const s = plumb.sheets; const v = s.page().items.find(i => i.scale); const sn = s.proj.snaps(v).filter(q => q.kind === 'end'); return sn[Math.floor(sn.length/2)]; });
console.log('snap', snap && [snap.x.toFixed(2), snap.y.toFixed(2)]);
await p.keyboard.press('l'); await click(snap.x, snap.y); await click(snap.x + 0.8, snap.y + 1.2); await p.waitForTimeout(200);
await p.keyboard.type('Planter, redwood'); await p.keyboard.press('Escape');
const lab = await p.evaluate(() => plumb.sheets.page().items.find(i => i.type === 'label').pts[0]); console.log('label anchored', !!lab.view);
// dimension between two snaps in plan view
const sn2 = await p.evaluate(() => { const s = plumb.sheets; const v = s.page().items.find(i => i.scale); return [s.proj.toPaper(v, [0, 24, 18]), s.proj.toPaper(v, [336, 24, 18])]; });
console.log('dim pts', JSON.stringify(sn2.map(q => q && [q.x.toFixed(2), q.y.toFixed(2)])));
await p.keyboard.press('d'); await click(sn2[0].x, sn2[0].y); await click(sn2[1].x, sn2[1].y); await p.mouse.move(0,0); await click((sn2[0].x+sn2[1].x)/2, sn2[0].y + 0.3);
console.log('dim', await p.evaluate(() => { const s = plumb.sheets; const d = s.page().items.find(i => i.type === 'dim'); return d && [!!d.a.view, !!d.b.view, s._C.dimValue(d, s.anchorPoint(s.page(), d.a), s.anchorPoint(s.page(), d.b))]; }));
await p.keyboard.press('Escape');
// rectangle
await p.keyboard.press('r'); await drag(0.8, 9.4, 6.5, 10.3); await p.keyboard.press('Escape');
await p.evaluate(() => { const s = plumb.sheets; const r = s.page().items.find(i => i.type === 'rect'); s.sel = new Set([r.id]); s.arrange(false); });
console.log('items', await items());
await p.waitForTimeout(1500);
await p.screenshot({ path: '/tmp/claude-0/sh2b.png' });
// title block edit: dblclick company
await p.keyboard.press('Escape');
const s0 = await S(15, 0.8); await p.mouse.dblclick(s0.x, s0.y); await p.waitForTimeout(300);
console.log('tplMode', await p.evaluate(() => plumb.sheets.tplMode));
await p.screenshot({ path: '/tmp/claude-0/sh2c.png' });
await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
// info
await p.fill('[data-info="company"]', 'Freeman Development'); await p.fill('[data-info="client"]', 'The Garcias'); 
// paper size 24x36
await p.evaluate(() => { plumb.sheets.sel.clear(); plumb.sheets.render(true); }); await p.waitForTimeout(200);
await p.selectOption('#sheet-props select[data-page="size"]', 'archD'); await p.waitForTimeout(4000);
await p.screenshot({ path: '/tmp/claude-0/sh2d.png' });
// add page & undo
await p.click('#pg-add'); await p.waitForTimeout(300);
console.log('pages', await p.evaluate(() => plumb.sheets.doc.pages.length));
await p.keyboard.press('Control+z'); await p.waitForTimeout(300);
console.log('pages after undo', await p.evaluate(() => plumb.sheets.doc.pages.length));
// exports
const out = await p.evaluate(async () => {
  const caught = []; plumb.ui.fallbackSave = async (n, d, k) => { const buf = await d.arrayBuffer(); caught.push([n, k, Array.from(new Uint8Array(buf))]); };
  await plumb.sheets.exportPNG(); await plumb.sheets.exportPDF();
  await new Promise(r => setTimeout(r, 4000));
  return caught.map(c => [c[0], c[1], c[2].length]);
});
console.log('exports', JSON.stringify(out));
const files = await p.evaluate(async () => { return null; });
console.log(errs.join('\n'));
await b.close();
