import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = [];
p.on('pageerror', e => errs.push('PAGEERR ' + e.message + '\n' + e.stack.split('\n').slice(0,5).join('\n')));
p.on('console', m => { if (m.type() === 'error' && !m.text().includes('404')) errs.push(m.text()); });
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
await p.evaluate(() => plumb.setTool ? plumb.setTool('section') : plumb.tools.set('section'));
await p.mouse.move(700, 500, { steps: 4 }); await p.mouse.click(700, 500); await p.waitForTimeout(200);
await p.mouse.move(700, 470, { steps: 4 }); await p.keyboard.type('36'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
console.log(await p.evaluate(() => JSON.stringify(plumb.model.sections.map(s => [s.name, s.n.map(v=>+v.toFixed(2)), s.depth]))), await p.evaluate(() => plumb.model.activeSection));
await p.screenshot({ path: '/tmp/claude-0/s2a.png' });
// undo removes it
await p.keyboard.press('Escape'); await p.keyboard.press('Control+z'); await p.waitForTimeout(300);
console.log('after undo', await p.evaluate(() => plumb.model.sections.length));
// sheet schedule via menu
await p.click('[data-mode="sheets"]'); await p.waitForTimeout(800);
const before = await p.evaluate(() => plumb.sheets.page?.items?.length ?? -1);
const btn = await p.$$eval('button, [role=menuitem], .menu-item', els => els.map(e => e.textContent.trim()).filter(t => /symbol/i.test(t)).slice(0,5));
console.log('buttons', btn);
console.log(errs.join('\n'));
await b.close();
