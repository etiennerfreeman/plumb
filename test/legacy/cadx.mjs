import { chromium } from 'playwright-core'; import fs from 'fs';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
await p.goto('http://localhost:8765/test/index.html'); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
const D = '/tmp/claude-0/-home-claude/f9097bb1-0ea1-5462-86b5-98f239713663/scratchpad/cad/';
// 1) sample site plan drawing -> DXF
const t1 = await p.evaluate(() => { const dw = plumb.model.drawings[0]; return plumbCAD.drawingDXF(dw, plumb.model.symbols); });
fs.writeFileSync(D + 'out_sample.dxf', t1);
// 2) DWG import -> DXF
for (const [f, out] of [[process.argv[2], 'out_dwg.dxf'], [D + 'site.dxf', 'out_site.dxf']]) {
  const bytes = fs.readFileSync(f).toString('base64');
  const r = await p.evaluate(async ([name, b64]) => { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const R = await plumbCAD.readCAD(name, u.buffer); const N = plumbCAD.normalize(R.raw, R.kind); const r = plumbCAD.buildDrawing(N, name, { recenter: true });
    const syms = { ...plumb.model.symbols, ...r.syms }; return { dxf: plumbCAD.drawingDXF(r.dw, syms), n: r.dw.ents.length }; }, [f.split('/').pop(), bytes]);
  fs.writeFileSync(D + out, r.dxf); console.log(out, r.n, r.dxf.length);
}
console.log(errs.join('\n')); await b.close();
