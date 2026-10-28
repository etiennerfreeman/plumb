import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3500);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
await p.click('[data-cmd="estimate"]'); await p.waitForTimeout(300);
console.log(await p.evaluate(() => [...document.querySelectorAll('table.est tbody tr')].map(r => r.innerText.replace(/\s+/g, ' ').trim()).slice(0, 40).join('\n')));
// set two prices
const inputs = await p.$$('[data-rate]'); await inputs[0].fill('45'); await inputs[0].press('Enter'); await p.waitForTimeout(150);
const i2 = (await p.$$('[data-rate]')).at(-1); await i2.fill('2.5'); await i2.press('Enter'); await p.waitForTimeout(150);
await p.fill('#est-markup', '15'); await p.press('#est-markup', 'Enter'); await p.waitForTimeout(150);
console.log('total', await p.textContent('tr.tot'));
await shot('est1');
await p.selectOption('#est-scope', 'all'); await p.waitForTimeout(200); console.log('all total', await p.textContent('tr.tot'));
await p.click('#est-sheet'); await p.waitForTimeout(1500); await shot('est2');
console.log('sheet items', await p.evaluate(() => plumb.sheets.page().items.map(i => i.type).join(',')));
console.log(errs.join('\n')); await b.close();
