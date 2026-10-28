import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack)); p.on('console', m => { if (m.type() === 'error' && !m.text().includes('404')) errs.push(m.text()); });
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
const W = (x, y, z = 0) => p.evaluate(([x, y, z]) => { const v = plumb.view; const r = v.renderer.domElement.getBoundingClientRect(); const s = v.toScreen(new (v.camera.position.constructor)(x, y, z)); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y, z]);
await p.evaluate(() => { document.querySelector('#sec-plants').open = true; });
await p.click('#mplants [data-tab="objects"]');
for (const [id, x, y] of [['starter-bench', 420, -120], ['starter-pot', 330, -200], ['starter-boulder-l', -60, -200]]) {
  await p.click(`#mplants [data-item="${id}"]`); const s = await W(x, y); await p.mouse.move(s.x, s.y); await p.waitForTimeout(80); await p.mouse.click(s.x, s.y); await p.waitForTimeout(300); await p.keyboard.press('Escape');
}
console.log('inserts in drawing', await p.evaluate(() => plumb.model.drawings[0].ents.filter(e => e.t === 'insert').map(e => plumb.model.symbols[e.sym].name)));
console.log('3D nodes from drawing', await p.evaluate(() => plumb.view.nodes.filter(n => n.path.some(x => String(x).startsWith('x'))).length));
await shot('d1');
// double-click the bench → edit drawing with bench selected, rotate 90 by typing
const s = await W(420, -120, 17); await p.mouse.dblclick(s.x, s.y); await p.waitForTimeout(400);
console.log('dwEdit sel', await p.evaluate(() => [!!plumb.dwEdit, [...plumb.dwSel].map(id => plumb.model.drawings[0].ents.find(e => e.id === id)?.t)]));
await p.keyboard.press('q'); await p.mouse.click(s.x, s.y); await p.keyboard.type('90'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
await shot('d2'); console.log('rot m', await p.evaluate(() => JSON.stringify(plumb.model.drawings[0].ents.find(e => e.t === 'insert').m)), await p.evaluate(() => plumb.model.undoStack.slice(-2).map(u => u.label)));
await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
// undo x2
await p.keyboard.press('Control+z'); await p.waitForTimeout(200);
console.log('after undo', await p.evaluate(() => plumb.model.drawings[0].ents.filter(e => e.t === 'insert').length));
console.log(errs.join('\n')); await b.close();
