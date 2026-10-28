import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
const shot = (n) => p.screenshot({ path: `/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/${n}.png` });
const r = await p.evaluate(() => { plumb.newModel(); const T = plumb.view.camera.position.constructor; const m = plumb.ctxDef().mesh; plumb.begin('a');
  const { keys } = m.addPolyline([new T(0,0,0), new T(60,0,0), new T(60,40,0), new T(0,40,0)], true); const made = m.heal(keys); m.pushPull(made[0], (m.faceNormal(made[0]).z > 0 ? 1 : -1) * 30);
  // two loose edges across the top, as if copied there
  const ks = []; for (const y of [15, 25]) { const a = m.newVert(new T(0, y, 30)), bb = m.newVert(new T(60, y, 30)); ks.push(m._setEdge(a, bb)); }
  m.integrate(ks, new T(30, 20, 200));
  const tops = [...m.f.entries()].filter(([k, f]) => m.faceNormal(f).z > 0.9 && m.P(f.outer[0]).z > 29);
  const mid = tops.find(([k, f]) => { const c = m.faceCenter(f); return Math.abs(c.y - 20) < 1; });
  const r1 = tops.length; m.pushPull(mid[0], -10);
  const out = { topsAfterSplit: r1, faces: m.f.size, v: m.v.size, e: m.e.size, loops: [...m.f.values()].map(f => f.outer.length).join(',') };
  // pull the back strip up 10 (sides should grow)
  const back = [...m.f.entries()].find(([k, f]) => m.faceNormal(f).z > 0.9 && m.faceCenter(f).y > 30);
  m.pushPull(back[0], 10); out.after2 = { faces: m.f.size, v: m.v.size, e: m.e.size, loops: [...m.f.values()].map(f => f.outer.length).join(',') };
  plumb.changed(plumb.ctxDef()); plumb.view.setView('iso'); plumb.view.zoomExtents(); return out; });
console.log(JSON.stringify(r)); await p.waitForTimeout(1200); await shot('groove');
console.log(errs.join('\n')); await b.close();
