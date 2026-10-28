import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack)); p.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
const SP = '/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/';
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
// an older library: seeded once, with a user item and a deleted starter
await p.evaluate(() => { localStorage.clear(); localStorage.setItem('plumb-library', JSON.stringify({ app: 'plumb-library', format: 1, seeded: true, plants: [], items: [{ id: 'mine', name: 'My thing', cat: 'other' }], plantInfo: {} })); });
await p.reload(); await p.waitForTimeout(4000);
const L = await p.evaluate(() => JSON.parse(localStorage.getItem('plumb-library')));
console.log('seedVer', L.seedVer, 'items', L.items.length, 'kit', L.items.filter((i) => i.id.startsWith('kit-')).length, 'starter re-added?', L.items.some((i) => i.id === 'starter-bench'), 'mine kept', L.items.some((i) => i.id === 'mine'));
console.log('cats', L.schema.cats.map((c) => c.name).join(' | '));
console.log('bytes', JSON.stringify(L).length);
const tab = p.locator('#sec-plants summary'); await tab.click().catch(() => console.log('no tab')); await p.waitForTimeout(300); await p.locator('#mplants [data-tab="objects"]').click();
await p.waitForTimeout(500);
const sel = p.locator('#mplants .cp-cat'); console.log('options', await sel.evaluate((s) => [...s.options].map((o) => o.textContent).join(' | ')).catch((e) => 'none ' + e.message));
for (const c of ['hardware', 'lumber', 'steel', 'site', 'masonry']) { await sel.selectOption(c).catch(() => {}); await p.waitForTimeout(300); await p.locator('.cp-cat').screenshot({ path: SP + 'k0.png' }).catch(() => {}); await p.screenshot({ path: SP + `kit-${c}.png` }); }
// place one in the model
await sel.selectOption('hardware'); await p.waitForTimeout(300);
await p.locator('[data-item="kit-hanger-2x8"]').click(); await p.waitForTimeout(300);
const r = await p.evaluate(() => plumb.view.renderer.domElement.getBoundingClientRect()); await p.mouse.move(r.left + r.width / 2, r.top + r.height / 2, { steps: 4 }); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(500);
console.log('placed', await p.evaluate(() => plumb.model.root.insts.map((i) => plumb.model.def(i.def)?.name).join(', ')));
console.log(errs.join('\n')); await b.close();
