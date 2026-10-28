import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = [];
p.on('pageerror', e => errs.push('PAGEERR ' + e.message + '\n' + e.stack.split('\n').slice(0,5).join('\n')));
p.on('console', m => { if (m.type() === 'error' && !m.text().includes('404')) errs.push(m.text()); });
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(500);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(1200);
await p.screenshot({ path: '/tmp/claude-0/d2a.png' });
// place in model on ground
await p.click('#dw-place'); await p.waitForTimeout(500);
const s = await p.evaluate(() => { const v = plumb.view; const r = v.renderer.domElement.getBoundingClientRect(); const q = v.toScreen(new (v.target.constructor)(-150, -200, 0)); return { x: r.left + q.x, y: r.top + q.y }; });
await p.mouse.move(s.x, s.y, { steps: 4 }); await p.mouse.click(s.x, s.y); await p.waitForTimeout(400);
console.log('placed', await p.evaluate(() => { const i = plumb.model.root.insts.at(-1); return [plumb.model.def(i.def).kind, i.m.elements.slice(12,15).map(x=>+x.toFixed(1))]; }));
// move it to the origin exactly via Move tool typed? set matrix directly for test
await p.evaluate(() => { const i = plumb.model.root.insts.at(-1); i.m.makeTranslation(0, 0, 0.05); plumb.changed(null); plumb.view.setView('iso'); });
await p.waitForTimeout(800);
await p.screenshot({ path: '/tmp/claude-0/d2b.png' });
// place a drawing on a vertical face: a simple box first
const f0 = await p.evaluate(() => plumb.model.root.mesh.f.size);
console.log('snap edges from drawing', await p.evaluate(() => plumb.view.worldEdges.filter(e => e.drawing).length));
// imprint
await p.evaluate(() => plumb.imprint(plumb.model.root.insts.at(-1).id)); await p.waitForTimeout(500);
console.log('faces before/after imprint', f0, await p.evaluate(() => plumb.model.root.mesh.f.size));
await p.screenshot({ path: '/tmp/claude-0/d2c.png' });
// sheets: add a drawing item
await p.click('[data-mode="sheets"]'); await p.waitForTimeout(2500);
await p.click('#pg-add'); await p.waitForTimeout(300);
await p.keyboard.press('g');
const S = (x, y) => p.evaluate(([x, y]) => { const r = document.getElementById('sheet-stage').getBoundingClientRect(); const z = plumb.sheets.z; return { x: r.left + x * z, y: r.top + y * z }; }, [x, y]);
{ const a = await S(0.8, 0.8), c = await S(13.5, 10.3); await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(c.x, c.y, { steps: 6 }); await p.mouse.up(); }
await p.waitForTimeout(800);
await p.screenshot({ path: '/tmp/claude-0/d2d.png' });
const r = await p.evaluate(async () => {
  const caught = {}; plumb.ui.fallbackSave = async (n, d, k) => { const buf = new Uint8Array(await d.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode(...buf.subarray(i, i + 8192)); caught[k] = btoa(s); };
  plumb.sheets.doc.settings.dpi = 150; await plumb.sheets.exportPDF(); await new Promise(r => setTimeout(r, 1500)); return caught;
});
(await import('fs')).writeFileSync('/tmp/claude-0/d2.pdf', Buffer.from(r.pdf, 'base64'));
console.log(errs.join('\n'));
await b.close();
