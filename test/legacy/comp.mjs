import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack)); p.on('console', m => { if (m.type() === 'error' && !m.text().includes('404')) errs.push(m.text()); });
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
console.log('lib', await p.evaluate(() => JSON.parse(localStorage.getItem('plumb-library') || '{}').items?.map(i => [i.name, i.plan.length])));
await p.evaluate(() => { document.querySelector('#sec-plants').open = true; document.querySelector('#sec-entity').open = false; document.querySelector('#sec-materials').open = false; });
await p.click('#mplants [data-tab="objects"]'); await p.waitForTimeout(300);
await shot('c1');
// place bench into drawing (center) and boulder outside
const pts = await p.evaluate(() => { const v = plumb.view; const r = v.renderer.domElement.getBoundingClientRect(); const s = v.toScreen(new (v.camera.position.constructor)(200, 60, 0)); const s2 = v.toScreen(new (v.camera.position.constructor)(700, -100, 0)); return { x: r.left + s.x, y: r.top + s.y, x2: r.left + s2.x, y2: r.top + s2.y }; });
await p.click('#mplants [data-item="starter-bench"]'); await p.waitForTimeout(100);
await p.mouse.move(pts.x, pts.y); await p.waitForTimeout(100); await p.mouse.click(pts.x, pts.y); await p.waitForTimeout(400);
console.log('bench inserts', await p.evaluate(() => plumb.model.drawings[0].ents.filter(e => e.t === 'insert').length), await p.evaluate(() => [...plumb.model.defs.values()].filter(d => d.lib).map(d => d.name)));
await p.keyboard.press('Escape');
await p.click('#mplants [data-item="starter-boulder-l"]'); await p.mouse.move(pts.x2, pts.y2); await p.mouse.click(pts.x2, pts.y2); await p.waitForTimeout(400); await p.keyboard.press('Escape');
console.log('boulder insts', await p.evaluate(() => plumb.model.root.insts.filter(i => plumb.model.def(i.def).lib).length));
await shot('c2');
// save the pergola group? select first component/group inst
const gid = await p.evaluate(() => { const i = plumb.model.root.insts.find(i => ['group','component'].includes(plumb.model.def(i.def).kind) && plumb.model.def(i.def).mesh.f.size > 4); plumb.clearSel(false); plumb.sel.insts.add(i.id); plumb.selChanged(); return plumb.model.def(i.def).name; });
console.log('saving', gid);
await p.evaluate(() => plumb.saveSelectionToLibrary()); await p.waitForTimeout(300); await shot('c3');
await p.fill('#sv-name', 'Test planter box'); await p.click('.modal [data-ok]'); await p.waitForTimeout(400);
console.log('lib now', await p.evaluate(() => JSON.parse(localStorage.getItem('plumb-library')).items.map(i => i.name + ':' + i.plan.length)));
// drawings: objects tab, insert bench
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(600);
await p.click('#dpanel-plants [data-tab="objects"]'); await p.waitForTimeout(300); await shot('c4');
await p.click('#dpanel-plants [data-item="starter-bench"]'); await p.waitForTimeout(200);
const c = await p.evaluate(() => { const r = document.querySelector('#draw-canvas, .draw-stage canvas, canvas.draw')?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; });
console.log('canvas', c);
if (c) { await p.mouse.click(c.x, c.y); await p.waitForTimeout(150); await p.keyboard.press('Enter'); await p.waitForTimeout(300); }
console.log('inserts', await p.evaluate(() => plumb.drawings.dw.ents.filter(e => e.t === 'insert').length));
await shot('c5');
console.log(errs.join('\n')); await b.close();
