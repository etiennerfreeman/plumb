import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
const SP = '/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/';
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
await p.click('[data-mode="sheets"]'); await p.waitForTimeout(800);
await p.evaluate(() => { const S = plumb.sheets; S.pageIdx = S.doc.pages.findIndex((pg) => pg.items.some((x) => x.type === 'view')); S.render(true); });
await p.waitForTimeout(3500);
const scr = (x, y) => p.evaluate(([x, y]) => { const S = plumb.sheets; const r = S.stage.getBoundingClientRect(); return { x: r.left + x * S.z, y: r.top + y * S.z }; }, [x, y]);
const v = await p.evaluate(() => { const v = plumb.sheets.page().items.find((x) => x.type === 'view'); return { id: v.id, x: v.x, y: v.y, w: v.w, h: v.h }; });
let q = await scr(v.x + v.w * 0.5, v.y + v.h * 0.55);
await p.mouse.click(q.x, q.y); await p.waitForTimeout(120); await p.mouse.click(q.x, q.y); await p.waitForTimeout(300);
console.log('adjust after double-click:', await p.evaluate(() => JSON.stringify(plumb.sheets.adjust)));
// right-click inside: menu
await p.mouse.click(q.x, q.y, { button: 'right' }); await p.waitForTimeout(300);
const menu = await p.evaluate(() => [...document.querySelectorAll('.menu button, .menu [role=menuitem], .menu div')].map((x) => x.textContent.trim()).filter(Boolean).slice(0, 6).join(' / '));
console.log('menu:', menu);
await shotAfter('vp0');
const hideBtn = p.locator('.menu >> text=/^Hide/'); if (await hideBtn.count()) { await hideBtn.first().click(); await p.waitForTimeout(300); }
console.log('hidden:', await p.evaluate(() => JSON.stringify(plumb.sheets.page().items.find((x) => x.type === 'view').hide)));
await p.waitForTimeout(5000); await p.screenshot({ path: SP + 'vp1.png' });
// panel list
await p.keyboard.press('Escape'); await p.evaluate((id) => { const S = plumb.sheets; S.sel = new Set([id]); S.render(true); S.renderPanel(); }, v.id); await p.waitForTimeout(400);
console.log('panel objects:', await p.evaluate(() => [...document.querySelectorAll('[data-vobj]')].map((c) => (c.checked ? '+' : '-') + c.parentElement.textContent.trim()).join(', ')));
// dimension
await p.evaluate(() => plumb.sheets.setTool('dimension')); await p.waitForTimeout(200);
const a = await scr(1, 10.6), c2 = await scr(4, 10.6), d = await scr(3, 10.2);
await p.mouse.move(a.x, a.y, { steps: 3 }); await p.mouse.down(); await p.mouse.up(); await p.mouse.move(c2.x, c2.y, { steps: 3 }); await p.mouse.down(); await p.mouse.up(); await p.mouse.move(d.x, d.y, { steps: 3 }); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(300);
console.log('dims', await p.evaluate(() => plumb.sheets.items().filter((x) => x.type === 'dim').length), 'selected after:', await p.evaluate(() => plumb.sheets.sel.size), 'cursor', await p.evaluate(() => getComputedStyle(plumb.sheets.stage).cursor), 'cross', await p.evaluate(() => !!plumb.sheets.cross));
await p.mouse.move(d.x + 30, d.y - 20); await p.waitForTimeout(200); await p.screenshot({ path: SP + 'vp2.png', clip: { x: d.x - 200, y: d.y - 120, width: 400, height: 240 } });
await p.click('[data-mode="model"]'); await p.waitForTimeout(800); console.log('models hideIds', await p.evaluate(() => String(plumb.view.hideIds && plumb.view.hideIds.size)), 'deck node', await p.evaluate(() => plumb.view.nodes.some((n) => (plumb.model.doc.pages.flatMap((pg) => pg.items).find((x) => x.hide)?.hide || []).includes(n.path[0]))));
console.log(errs.join('\n')); await b.close();
console.log(errs.join('\n')); await b.close();
async function shotAfter(n) { await p.screenshot({ path: SP + n + '.png' }); }
