// Shared setup for browser tests: a tiny static server for the repo, a headless Chromium,
// and helpers that turn model/sheet coordinates into screen positions.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.css': 'text/css', '.ttf': 'font/ttf', '.png': 'image/png', '.svg': 'image/svg+xml' };
const CHROME = process.env.PLUMB_CHROMIUM || ['/opt/pw-browsers/chromium', '/opt/pw-browsers/chromium-linux/chrome'].find((p) => fs.existsSync(p));

function serve() {
  const server = http.createServer((req, res) => {
    if (req.url.startsWith('/test/__blank__')) { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><title>blank</title>'); return; }
    const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!p.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
    fs.readFile(p, (err, data) => {
      if (err) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(data);
    });
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

// one browser + server per test file; a fresh page (empty storage) per call to open()
export async function startApp() {
  if (!fs.existsSync(path.join(ROOT, 'test/index.html'))) throw new Error('test/index.html is missing: run `npm run build` first');
  const server = await serve(); const port = server.address().port;
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  async function open(opts = {}) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const page = await ctx.newPage(); page.once('close', () => { if (!ctx.pages().length) ctx.close().catch(() => {}); });
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    // set up storage on a blank page of the same origin first: if Plumb were already running, its own
    // startup timers (the first-run welcome marks itself seen after 700 ms) could race the setup
    await page.goto(`http://127.0.0.1:${port}/test/__blank__`);
    // fresh storage, but past the first-run welcome and the share-link name prompt and tour (tested on their own)
    await page.evaluate((first) => { try { localStorage.clear(); if (!first) { localStorage.setItem('plumb-welcomed', '1'); localStorage.setItem('plumb-viewer-onboarded', '1'); localStorage.setItem('plumb-viewer-name', 'Tester'); } } catch (e) { /* ignore */ } }, !!opts.firstRun);
    // parts switched off in the app (src/features.js) can be switched on for their own tests: open({ features: { crew: true } })
    if (opts.features) await page.addInitScript((f) => { window.PLUMB_FEATURES = f; }, opts.features);
    await page.goto(`http://127.0.0.1:${port}/test/index.html`);
    await page.waitForFunction(() => window.plumb && window.plumb.view && window.plumb.sheets && window.plumb.drawings, null, { timeout: 30000 });
    await page.waitForTimeout(600);
    return { page, errors, ...helpers(page) };
  }
  async function stop() { await browser.close(); await new Promise((ok) => server.close(ok)); }
  return { open, stop };
}

function helpers(page) {
  return {
    // a model point → page pixel
    modelPt: (x, y, z = 0) => page.evaluate(([x, y, z]) => { const v = plumb.view; const s = v.toScreen(new v.camera.position.constructor(x, y, z)); const r = v.renderer.domElement.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y, z]),
    // a drawing point → page pixel
    drawPt: (x, y) => page.evaluate(([x, y]) => { const ed = plumb.drawings; const s = ed.toScreen({ x, y }); const r = ed.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y]),
    // a sheet point (inches) → page pixel
    sheetPt: (x, y) => page.evaluate(([x, y]) => { const S = plumb.sheets; const r = S.stage.getBoundingClientRect(); return { x: r.left + x * S.z, y: r.top + y * S.z }; }, [x, y]),
    lastInf: () => page.evaluate(() => { const i = plumb.lastInf; return i ? { type: i.type, p: i.p.toArray().map((n) => +n.toFixed(3)), label: i.label || '' } : null; }),
    async click(q, mods = []) { for (const m of mods) await page.keyboard.down(m); await page.mouse.move(q.x, q.y, { steps: 3 }); await page.mouse.down(); await page.mouse.up(); for (const m of mods) await page.keyboard.up(m); await page.waitForTimeout(150); },
    async hover(q, dx = 0, dy = 0) { await page.mouse.move(q.x + dx, q.y + dy, { steps: 5 }); await page.waitForTimeout(150); },
    // a fresh empty model to work in
    async emptyModel() { await page.evaluate(() => { plumb.model.addModel('Test'); plumb.switchModel(plumb.model.models.at(-1).id); }); await page.waitForTimeout(300); },
    // a 60 × 40 × 30 box in the active model, seen in iso
    async box() {
      await page.evaluate(() => {
        const V3 = plumb.view.camera.position.constructor; plumb.begin('box'); const m = plumb.model.root.mesh;
        const ids = [[0, 0, 0], [60, 0, 0], [60, 40, 0], [0, 40, 0]].map(([x, y, z]) => m.newVert(new V3(x, y, z)));
        m.pushPull(m.addFace(ids, [], {}, new V3(0, 0, -1)), -30); plumb.changed(plumb.model.root); plumb.view.setView('iso'); plumb.view.zoomExtents();
      });
      await page.waitForTimeout(1200);
    },
    faces: () => page.evaluate(() => plumb.model.root.mesh.f.size),
  };
}

export const near = (a, b, tol) => Math.abs(a - b) <= tol;
