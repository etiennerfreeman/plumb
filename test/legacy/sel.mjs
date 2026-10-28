import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(2500);
// click on a plant of the placed site plan: project its 3D location to screen
const pt = await p.evaluate(() => { const v = plumb.view; const n = v.nodes.find(n => n.plantPicks && n.plantPicks.length); const pp = n.plantPicks.find(q => q.r > 40) || n.plantPicks[0]; const q = pp.c.clone(); q.z += pp.h * 0.6; const s = v.toScreen(q); const r = v.renderer.domElement.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y, id: pp.id }; });
await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(300);
console.log('plant click ->', await p.evaluate(() => { const s = [...plumb.sel.insts || []]; return JSON.stringify(plumb.selCount()) + ' ' + JSON.stringify([...(plumb.sel?.insts ?? [])]); }));
console.log(await p.evaluate(() => document.querySelector('#entity').innerText.slice(0, 120)));
// drawings: scroll list, select plant, check scroll retained
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(600);
await p.evaluate(() => { const l = document.querySelector('#dpanel-plants .pb-list'); l.scrollTop = 900; l.dispatchEvent(new Event('scroll')); });
const before = await p.evaluate(() => document.querySelector('#dpanel-plants .pb-list').scrollTop);
const row = await p.evaluateHandle(() => { const l = document.querySelector('#dpanel-plants .pb-list'); const rs = [...l.querySelectorAll('[data-plant]')]; return rs.find(r => r.offsetTop > l.scrollTop + 40); });
await row.click(); await p.waitForTimeout(300);
const after = await p.evaluate(() => document.querySelector('#dpanel-plants .pb-list').scrollTop);
await p.click('#pl-place'); await p.waitForTimeout(300);
const after2 = await p.evaluate(() => document.querySelector('#dpanel-plants .pb-list').scrollTop);
console.log('scroll', before, after, after2);
console.log(errs.join('\n')); await b.close();
