import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(2500);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
const plantScr = (frac = 0.6) => p.evaluate((frac) => { const v = plumb.view; const n = v.nodes.find(n => n.drawing && n.plantPicks && n.plantPicks.length); const pp = n.plantPicks.find(q => q.r > 40) || n.plantPicks[0]; const q = pp.c.clone(); q.z += pp.h * frac; const s = v.toScreen(q); const r = v.renderer.domElement.getBoundingClientRect(); const g = pp.c.clone(); const sg = v.toScreen(g); return { x: r.left + s.x, y: r.top + s.y, gx: r.left + sg.x, gy: r.top + sg.y, id: pp.id }; }, frac);
let pt = await plantScr();
await p.mouse.dblclick(pt.x, pt.y); await p.waitForTimeout(500);
console.log('dwEdit', await p.evaluate(() => [!!plumb.dwEdit, [...plumb.dwSel], plumb.toolName]), 'want', pt.id);
console.log(await p.evaluate(() => document.querySelector('#entity').innerText.replace(/\n/g, ' | ').slice(0, 200)));
await shot('dwe1');
// drag the plant 5 ft right (screen drag from canopy)
const before = await p.evaluate((id) => { const e = plumb.model.drawings[0].ents.find(x => x.id === id); return { ...e.p }; }, pt.id);
await p.mouse.move(pt.x, pt.y); await p.mouse.down(); await p.mouse.move(pt.x + 30, pt.y + 5, { steps: 4 }); await p.mouse.move(pt.x + 80, pt.y + 10, { steps: 4 }); await shot('dwe2'); await p.mouse.up(); await p.waitForTimeout(400);
const after = await p.evaluate((id) => { const e = plumb.model.drawings[0].ents.find(x => x.id === id); return { ...e.p }; }, pt.id);
console.log('moved', before, after);
// type a spread
await p.keyboard.type("6'"); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
console.log('spread', await p.evaluate((id) => plumb.model.drawings[0].ents.find(x => x.id === id).d, pt.id));
// undo restores
await p.keyboard.press('Control+z'); await p.waitForTimeout(300); await p.keyboard.press('Control+z'); await p.waitForTimeout(300);
console.log('after undo', await p.evaluate((id) => plumb.model.drawings[0].ents.find(x => x.id === id).p, pt.id), 'still editing', await p.evaluate(() => !!plumb.dwEdit));
// rotate tool with keyboard Q: select, center, ref, angle typed
await p.keyboard.press('q'); await p.waitForTimeout(100);
console.log('tool', await p.evaluate(() => [plumb.toolName, plumb.tools.dwedit.sub, plumb.dwSel.size]));
// erase via Delete
const n0 = await p.evaluate(() => plumb.model.drawings[0].ents.length);
await p.keyboard.press('Escape'); pt = await plantScr();
await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(200); await p.keyboard.press('Delete'); await p.waitForTimeout(300);
console.log('erase', n0, await p.evaluate(() => plumb.model.drawings[0].ents.length));
// box select a few lines (window)
await p.mouse.move(300, 300); await p.mouse.down(); await p.mouse.move(700, 600, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(300);
console.log('box sel', await p.evaluate(() => plumb.dwSel.size)); await shot('dwe3');
// Esc twice exits
await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
console.log('exited', await p.evaluate(() => [!!plumb.dwEdit, plumb.toolName, [...plumb.sel.insts].length]));
// plant tool: place on drawing and off drawing
await p.keyboard.press('k'); await p.waitForTimeout(200);
const into = await p.evaluate(() => { const v = plumb.view; const r = v.renderer.domElement.getBoundingClientRect(); const n = v.nodes.find(n => n.drawing); const b = plumb.instLocalBox(plumb.model.resolve(n.path).insts.slice(-1)[0]); const c = b.getCenter(new (b.min.constructor)()); c.z = 0; c.applyMatrix4(n.world); const s = v.toScreen(c); const far = c.clone(); far.x += (b.max.x - b.min.x) * 0.5 + 150; const s2 = v.toScreen(far); return { x: r.left + s.x + 60, y: r.top + s.y + 80, x2: r.left + s2.x, y2: r.top + s2.y }; });
const ents0 = await p.evaluate(() => plumb.model.drawings[0].ents.length);
await p.mouse.move(into.x, into.y); await p.waitForTimeout(100); await p.mouse.click(into.x, into.y); await p.waitForTimeout(400);
console.log('into drawing', ents0, await p.evaluate(() => plumb.model.drawings[0].ents.length));
await p.mouse.move(into.x2, into.y2); await shot('dwe4'); await p.mouse.click(into.x2, into.y2); await p.waitForTimeout(400);
console.log('model plants', await p.evaluate(() => plumb.model.root.insts.filter(i => plumb.model.def(i.def).kind === 'plant').length));
await p.keyboard.press('Escape'); await p.waitForTimeout(100);
await p.mouse.click(into.x2, into.y2 - 30); await p.waitForTimeout(300);
console.log('sel model plant', await p.evaluate(() => [...plumb.sel.insts].map(id => plumb.model.def(plumb.model.root.insts.find(i => i.id === id).def).kind)), await p.evaluate(() => document.querySelector('#entity').innerText.replace(/\n/g, ' | ').slice(0, 160)));
await shot('dwe5');
// save/load roundtrip keeps plant defs
const ok = await p.evaluate(() => { const j = JSON.parse(JSON.stringify(plumb.model.serialize())); plumb.model.load(j); plumb.reloadFromModel(); return plumb.model.root.insts.filter(i => plumb.model.def(i.def).kind === 'plant').length; });
console.log('roundtrip', ok);
console.log(errs.join('\n')); await b.close();
