import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3500);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
// new empty model with a 4' cube group
await p.evaluate(() => { plumb.model.addModel('T'); plumb.switchModel(plumb.model.models.at(-1).id); });
await p.waitForTimeout(500);
const scr = (x, y, z) => p.evaluate(([x, y, z]) => { const s = plumb.view.toScreen(new plumb.view.camera.position.constructor(x, y, z)); const r = plumb.view.renderer.domElement.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y, z]);
const click = async (x, y, z) => { const q = await scr(x, y, z); await p.mouse.move(q.x, q.y, { steps: 2 }); await p.waitForTimeout(80); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(120); };
const type = async (t) => { await p.keyboard.type(t); await p.keyboard.press('Enter'); await p.waitForTimeout(250); };
await p.keyboard.press('r'); await click(0, 0, 0); await type("48,48");
await p.keyboard.press('p'); await click(24, 24, 0); await p.mouse.move(700, 300, { steps: 3 }); await type('48');
await p.keyboard.press('Space'); await p.keyboard.press('Meta+a'); await p.keyboard.press('Meta+g'); await p.waitForTimeout(300);
await p.evaluate(() => plumb.view.zoomExtents()); await p.waitForTimeout(800);
const box = () => p.evaluate(() => { const b = plumb.selWorldBox(); return [b.min, b.max].map((v) => [v.x, v.y, v.z].map((n) => +n.toFixed(2)).join(',')).join(' → '); });
console.log('start', await box());
await p.keyboard.press('s'); await p.waitForTimeout(200);
// hover the top far corner grip
let q = await scr(48, 48, 48); await p.mouse.move(q.x, q.y, { steps: 3 }); await p.waitForTimeout(200); await shot('sc1');
console.log('hot', await p.evaluate(() => JSON.stringify(plumb.tool.hot?.idx)));
await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(100);
q = await scr(96, 96, 96); await p.mouse.move(q.x, q.y, { steps: 5 }); await p.waitForTimeout(200); await shot('sc2');
await type('2'); console.log('uniform x2', await box());
await type('1.5'); console.log('retype 1.5', await box());
// face grip: +x face center, non-uniform, type a length
q = await scr(72, 36, 36); await p.mouse.move(q.x, q.y, { steps: 3 }); await p.waitForTimeout(200); console.log('hot2', await p.evaluate(() => JSON.stringify(plumb.tool.hot?.idx)));
await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(100); await p.mouse.move(q.x + 60, q.y + 10, { steps: 3 }); await p.waitForTimeout(150); await shot('sc3');
await type("10'"); console.log('red to 10ft', await box());
// center scaling with Option on an edge grip
q = await scr(120, 36, 72); await p.mouse.move(q.x, q.y, { steps: 3 }); await p.waitForTimeout(150); console.log('hot3', await p.evaluate(() => JSON.stringify(plumb.tool.hot?.idx)));
await p.keyboard.down('Alt'); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(100); await type('0.5,2'); await p.keyboard.up('Alt'); console.log('edge about center', await box());
await type('-1'); console.log('mirror retype', await box());
await p.keyboard.press('Meta+z'); await p.waitForTimeout(200); console.log('undo', await box());
console.log(errs.join('\n')); await b.close();
