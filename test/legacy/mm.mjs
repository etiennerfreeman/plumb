import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(2500);
await p.screenshot({ path: '/tmp/claude-0/mm1.png' });
// new model
await p.click('#md-add'); await p.waitForTimeout(200); await p.fill('#pr-in', 'Existing conditions'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
// draw a box in it
await p.evaluate(() => { const app = plumb; app.begin('t'); const THREE = null; });
await p.keyboard.press('r'); const c = { x: 600, y: 500 }; await p.mouse.click(c.x, c.y); await p.mouse.click(c.x + 150, c.y + 60); await p.waitForTimeout(300);
await p.keyboard.press('p'); await p.mouse.click(c.x + 70, c.y + 30); await p.mouse.move(c.x + 70, c.y - 60, { steps: 4 }); await p.mouse.click(c.x + 70, c.y - 60); await p.waitForTimeout(300);
await p.keyboard.press('Space');
console.log('models', await p.evaluate(() => plumb.model.models.map(m => m.name + (m.id === plumb.model.activeModel ? '*' : '') + ':' + (m.geo ? m.geo.defs.length : plumb.model.defs.size)).join(' ')));
await p.waitForTimeout(2000);
await p.screenshot({ path: '/tmp/claude-0/mm2.png' });
// switch back
await p.click('#model-strip [data-model]:first-child'); await p.waitForTimeout(1200);
console.log('after switch', await p.evaluate(() => [plumb.model.modelEntry().name, plumb.model.defs.size, plumb.model.scenes.length]));
// undo switch
await p.keyboard.press('Control+z'); await p.waitForTimeout(800);
console.log('after undo', await p.evaluate(() => plumb.model.modelEntry().name));
await p.keyboard.press('Control+Shift+z'); await p.waitForTimeout(800);
// sheets: overview page view of model 1 while model 1 active; switch model to 2 then check sheet renders
await p.click('[data-mode="sheets"]'); await p.waitForTimeout(2500);
await p.screenshot({ path: '/tmp/claude-0/mm3.png' });
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(1200);
await p.screenshot({ path: '/tmp/claude-0/mm4.png' });
console.log(errs.join('\n')); await b.close();
