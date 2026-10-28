import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = [];
p.on('pageerror', e => errs.push('PAGEERR ' + e.message + '\n' + e.stack.split('\n').slice(0,5).join('\n')));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(500);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1200);
await p.evaluate(() => { plumb.newModel(); });
await p.waitForTimeout(300);
// a 20' x 10' x 12' block
await p.evaluate(() => { const T = plumb.view.target.constructor; const m = plumb.model.root.mesh; const r = m.addPolyline([new T(0,0,0), new T(240,0,0), new T(240,120,0), new T(0,120,0)], true); const f = m.heal(r.keys, new T(0,0,1e4)); m.pushPull(f[0], 144); plumb.changed(plumb.model.root); const v = plumb.view; v.persp.position.set(-200, -520, 260); v.target.set(120, 60, 72); v.persp.lookAt(v.target); v.invalidate(true); });
// elevation drawing: facade with door + 2 windows, drawn via command line
await p.click('[data-mode="drawings"]'); await p.waitForTimeout(500);
const cmd = async (t) => { await p.keyboard.type(t); await p.keyboard.press('Enter'); await p.waitForTimeout(50); };
await cmd('REC'); await cmd('0,0'); await cmd("@20',12'");
await cmd('REC'); await cmd("3',0"); await cmd("@3',7'");
await cmd('REC'); await cmd("9',3'"); await cmd("@4',4'");
await cmd('REC'); await cmd("15',3'"); await cmd("@3',4'");
await cmd('DLI'); await cmd('0,0'); await cmd("20',0"); await cmd("10',-2'");
console.log('ents', await p.evaluate(() => plumb.drawings.dw.ents.length));
await p.screenshot({ path: '/tmp/claude-0/d4a.png' });
// place on the front face (y=0)
await p.click('#dw-place'); await p.waitForTimeout(400);
const s = await p.evaluate(() => { const v = plumb.view; const r = v.renderer.domElement.getBoundingClientRect(); const q = v.toScreen(new (v.target.constructor)(0, 0, 0)); return { x: r.left + q.x, y: r.top + q.y }; });
// hover the face first so orientation is from the face, then snap to the corner endpoint
const s2 = await p.evaluate(() => { const v = plumb.view; const r = v.renderer.domElement.getBoundingClientRect(); const q = v.toScreen(new (v.target.constructor)(20, 0, 20)); return { x: r.left + q.x, y: r.top + q.y }; });
await p.mouse.move(s2.x, s2.y, { steps: 3 }); await p.mouse.move(s.x + 1, s.y - 1, { steps: 6 }); await p.mouse.click(s.x + 1, s.y - 1);
await p.waitForTimeout(300);
const inst = await p.evaluate(() => { const i = plumb.model.root.insts.at(-1); return i.m.elements.map(x => +x.toFixed(2)); });
console.log('placed matrix', JSON.stringify(inst));
await p.screenshot({ path: '/tmp/claude-0/d4b.png' });
const f0 = await p.evaluate(() => plumb.model.root.mesh.f.size);
await p.evaluate(() => plumb.imprint(plumb.model.root.insts.at(-1).id));
const f1 = await p.evaluate(() => plumb.model.root.mesh.f.size);
console.log('faces', f0, '->', f1);
// push the window faces in 6"
const r = await p.evaluate(() => { const m = plumb.model.root.mesh; const T = plumb.view.target.constructor; const out = [];
  for (const [id, f] of [...m.f]) { const c = m.faceCenter(f); const n = m.faceNormal(f); if (n.y < -0.9 && Math.abs(m.faceArea(f) - 16*144) < 2) out.push(id); }
  plumb.begin('pp'); for (const id of out) m.pushPull(id, -6); plumb.changed(plumb.model.root); return [out.length, m.f.size]; });
console.log('windows pushed', r);
await p.evaluate(() => { const i = plumb.model.root.insts.at(-1); i.hidden = true; plumb.changed(null); });
await p.waitForTimeout(400);
await p.screenshot({ path: '/tmp/claude-0/d4c.png' });
console.log(errs.join('\n'));
await b.close();
