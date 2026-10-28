import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3500);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
// select the placed site-plan drawing
await p.evaluate(() => { const m = plumb.model; const inst = m.root.insts.find((i) => m.def(i.def).kind === 'drawing'); plumb.clearSel(false); plumb.sel.insts.add(inst.id); plumb.selChanged(); document.getElementById('sec-entity').open = true; });
await p.waitForTimeout(300);
await p.click('[data-dstyle="marker"]'); await p.waitForTimeout(2500); await shot('sd1');
await p.evaluate(() => { plumb.view.shadows = true; plumb.view.applyStyle(); plumb.ui.renderStyles(); plumb.ui.renderEntity(); }); await p.waitForTimeout(2500); await shot('sd2');
console.log('entity', await p.evaluate(() => document.getElementById('entity').innerText.replace(/\s+/g, ' ').slice(0, 400)));
// group: cast shadows off
await p.evaluate(() => { const m = plumb.model; const inst = m.root.insts.find((i) => ['group', 'component'].includes(m.def(i.def).kind)); plumb.clearSel(false); plumb.sel.insts.add(inst.id); plumb.selChanged(); });
await p.waitForTimeout(300); await p.uncheck('[data-shc="castShadow"]'); await p.waitForTimeout(2000); await shot('sd3');
// send menu in model -> sheets
await p.click('[data-cmd="send-to"]'); await p.waitForTimeout(200); await shot('sd4');
await p.click('.menu >> text=Sheets: this view as a viewport…'); await p.waitForTimeout(300); await p.click('.modal [data-ok]'); await p.waitForTimeout(3000); await shot('sd5');
console.log('sheets', await p.evaluate(() => plumb.mode + ' ' + plumb.sheets.page().name + ' ' + plumb.sheets.page().items.map((i) => i.type).join(',')));
// drawings -> sheets marker
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(800);
await p.click('[data-cmd="send-to"]'); await p.waitForTimeout(200); await p.click('.menu >> text=Sheets: put this drawing on a sheet…'); await p.waitForTimeout(300);
await p.selectOption('#st-style', 'marker'); await p.click('.modal [data-ok]'); await p.waitForTimeout(3500); await shot('sd6');
console.log('sheets2', await p.evaluate(() => plumb.sheets.page().name + ' ' + JSON.stringify(plumb.sheets.page().items.filter((i) => i.type === 'drawing').map((i) => [i.scale, i.style]))));
// model -> another model
await p.click('[data-mode="model"]'); await p.waitForTimeout(800);
await p.evaluate(() => { const m = plumb.model; m.addModel('Option B'); plumb.ui.refresh(); });
await p.click('[data-cmd="send-to"]'); await p.waitForTimeout(200); await p.click('.menu >> text=Another model: place a copy of this one…'); await p.waitForTimeout(300); await p.click('.modal [data-ok]'); await p.waitForTimeout(2500); await shot('sd7');
console.log('model', await p.evaluate(() => plumb.model.modelEntry().name + ' ' + plumb.model.root.insts.length + ' ' + plumb.model.def(plumb.model.root.insts[0].def).kind));
await p.keyboard.press('Meta+z'); await p.waitForTimeout(500); console.log('undo', await p.evaluate(() => plumb.model.modelEntry().name + ' ' + plumb.model.root.insts.length));
console.log(errs.join('\n')); await b.close();
