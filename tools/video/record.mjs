// Records the Plumb intro video by driving the app in a headless browser.
//   node tools/video/record.mjs <out dir> [scene names…]
// The app is filmed frame by frame on a virtual clock: every step of a cursor move, every typed letter and every
// step of a camera turn is one screenshot with the time it should last, so the video plays smoothly however slowly
// the headless browser draws. Each scene is encoded to its own 1920×1080 30 fps file, then they're joined.
// A drawn cursor, captions and title cards are added inside the page.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.resolve(process.argv[2] || 'video-out'); const ONLY = process.argv.slice(3);
const STILLS = process.env.STILLS === '1'; // just save a still at each caption, to check the framing
fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.PLUMB_CHROMIUM || ['/opt/pw-browsers/chromium', '/opt/pw-browsers/chromium-linux/chrome'].find((p) => fs.existsSync(p));
const W = 1280, H = 720, DPR = 1.5;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- a static server for the repo ----------
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.json': 'application/json', '.ttf': 'font/ttf' };
const server = http.createServer((req, res) => { const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)); fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(d); }); });
await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); const BASE = `http://127.0.0.1:${server.address().port}/test/index.html`;

// ---------- in-page overlay: cursor, captions, title cards ----------
const OVERLAY = () => {
  const css = `
  #rv-cursor{position:fixed;left:0;top:0;width:22px;height:22px;z-index:2147483647;pointer-events:none;transform:translate(-3px,-2px);transition:opacity .2s}
  #rv-cursor svg{width:22px;height:22px;filter:drop-shadow(0 1px 2px rgba(0,0,0,.4))}
  .rv-ring{position:fixed;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:3px solid #1d63ff;z-index:2147483646;pointer-events:none;animation:rvring .45s ease-out forwards}
  @keyframes rvring{from{transform:scale(.3);opacity:.9}to{transform:scale(1.25);opacity:0}}
  #rv-cap{position:fixed;left:50%;bottom:58px;transform:translate(-50%,16px);z-index:2147483645;pointer-events:none;opacity:0;max-width:min(860px,86vw);
    background:rgba(18,20,19,.86);backdrop-filter:blur(8px);color:#fff;border-radius:14px;padding:14px 22px 15px;box-shadow:0 10px 40px rgba(0,0,0,.3);font:400 17px/1.4 "IBM Plex Sans",system-ui,sans-serif;text-align:left}
  #rv-cap.on{transform:translate(-50%,0)}
  #rv-cap.rv-top{bottom:auto;top:96px}
  #rv-cap b{display:block;font-size:22px;font-weight:600;margin-bottom:3px;letter-spacing:-.01em}
  #rv-cap b i{font-style:normal;color:#8fb0ff;font-weight:500;font-size:15px;margin-right:10px;letter-spacing:.06em;text-transform:uppercase}
  #rv-title{position:fixed;inset:0;z-index:2147483644;display:grid;place-items:center;background:radial-gradient(ellipse at 50% 40%,#1f2a3f,#0d1016 70%);color:#fff;opacity:0;pointer-events:none;font-family:"IBM Plex Sans",system-ui,sans-serif;text-align:center}
  
  #rv-title h1{font-size:76px;font-weight:600;margin:14px 0 6px;letter-spacing:-.02em}
  #rv-title p{font-size:24px;margin:0;color:#c8d2e6} #rv-title .steps{margin-top:26px;font-size:18px;color:#8fb0ff;letter-spacing:.04em}
  #rv-title svg{width:64px;height:64px;color:#8fb0ff}`;
  const s = document.createElement('style'); s.textContent = css;
  const add = () => {
    document.head.appendChild(s);
    const c = document.createElement('div'); c.id = 'rv-cursor'; c.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 2v18l5-5 3.5 7 3-1.5L11 13.5h7z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>'; document.body.appendChild(c);
    addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
    addEventListener('mousedown', (e) => { const r = document.createElement('div'); r.className = 'rv-ring'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; document.body.appendChild(r); setTimeout(() => r.remove(), 500); }, true);
    const cap = document.createElement('div'); cap.id = 'rv-cap'; document.body.appendChild(cap);
    const ti = document.createElement('div'); ti.id = 'rv-title'; document.body.appendChild(ti);
  };
  if (document.body) add(); else addEventListener('DOMContentLoaded', add);
  window.__cap = (title, text, tag, top) => { const c = document.getElementById('rv-cap'); c.classList.toggle('rv-top', !!top); if (!title) { c.classList.remove('on'); return; } c.innerHTML = `<b>${tag ? `<i>${tag}</i>` : ''}${title}</b>${text || ''}`; c.classList.add('on'); };
  window.__title = (html) => { const t = document.getElementById('rv-title'); if (!html) { t.classList.remove('on'); return; } t.innerHTML = `<div>${html}</div>`; t.classList.add('on'); };
  window.__fade = (id, o) => { const e = document.getElementById(id); if (e) e.style.opacity = o; };
  window.__cursor = (on) => { document.getElementById('rv-cursor').style.opacity = on ? 1 : 0; };
};

// ---------- the browser ----------
const browser = await chromium.launch({ executablePath: CHROME, args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--font-render-hinting=none'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR });
await ctx.addInitScript(OVERLAY);
const owner = await ctx.newPage();
await owner.goto(BASE);
await owner.evaluate(() => { localStorage.clear(); localStorage.setItem('plumb-welcomed', '1'); localStorage.setItem('plumb-viewer-onboarded', '1'); localStorage.setItem('plumb-viewer-name', 'Maya Chen'); localStorage.setItem('plumb-share-name', 'Etienne'); localStorage.setItem('plumb-share-config', JSON.stringify({ url: 'memory', key: 'local', viewer: location.href.split('#')[0] })); });
await owner.reload(); await owner.waitForFunction(() => window.plumb?.view && window.plumb?.sheets);
await owner.evaluate(() => { document.querySelectorAll('.toast').forEach((t) => t.remove()); });
await sleep(1500);

// ---------- helpers (each step is one frame of the video) ----------
let mouse = { x: W / 2, y: H / 2 }; let F = null, CUR = null; const FR = 1000 / 30;
const shot = async (ms = FR) => { if (!F) return; F.push({ buf: await CUR.screenshot({ type: 'jpeg', quality: 92 }), ms }); };
const hold = async (ms) => { await sleep(Math.min(ms, 450)); if (F) await shot(ms); };
const anim = async (n = 12) => { for (let i = 0; i < n; i++) { await sleep(32); await shot(); } }; // the app animating on its own (a camera move)
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
const glide = async (page, x, y, ms = 500) => { const n = Math.max(4, Math.round(ms / FR)); const a = { ...mouse }; for (let i = 1; i <= n; i++) { const e = ease(i / n); await page.mouse.move(a.x + (x - a.x) * e, a.y + (y - a.y) * e); await shot(); } mouse = { x, y }; };
const click = async (page, x, y, ms = 500) => { await glide(page, x, y, ms); await shot(110); await page.mouse.down(); await page.mouse.up(); for (let i = 0; i < 5; i++) { await sleep(70); await shot(); } await hold(120); };
const clickEl = async (page, sel, ms = 550) => { const l = page.locator(sel).first(); await l.scrollIntoViewIfNeeded().catch(() => {}); const b = await l.boundingBox(); await click(page, b.x + b.width / 2, b.y + b.height / 2, ms); };
const type = async (page, text, delay = 85) => { for (const ch of text) { await page.keyboard.type(ch); await sleep(10); await shot(delay); } };
const fade = async (page, id, from, to, n = 9) => { for (let i = 1; i <= n; i++) { await page.evaluate(([id, o]) => window.__fade(id, o), [id, from + (to - from) * (i / n)]); await shot(); } };
const cap = async (page, title, text, tag, holdMs = 0, top = false) => {
  if (await page.evaluate(() => document.getElementById('rv-cap').classList.contains('on'))) await fade(page, 'rv-cap', 1, 0, 6);
  await page.evaluate(([a, b, c, d]) => { window.__fade('rv-cap', 0); window.__cap(a, b, c, d); }, [title, text, tag, top]); await fade(page, 'rv-cap', 0, 1, 9);
  if (STILLS) await still(page, title); if (holdMs) await hold(holdMs);
};
const uncap = async (page) => { await fade(page, 'rv-cap', 1, 0, 8); await page.evaluate(() => window.__cap(null)); };
const titleCard = async (page, html) => { await page.evaluate((h) => { window.__fade('rv-title', 0); window.__title(h); }, html); await fade(page, 'rv-title', 0, 1, 18); };
const titleOff = async (page) => { await fade(page, 'rv-title', 1, 0, 20); await page.evaluate(() => window.__title(null)); };
const turn = async (page, dx, dy, n) => { for (let i = 0; i < n; i++) { const k = Math.sin(Math.PI * (i + 0.5) / n) * 1.57; await page.evaluate(([a, b]) => { const v = plumb.view; v.orbit(a, b, v._turnC || (v._turnC = v.modelCenter())); }, [dx * k, dy * k]); await shot(); } await page.evaluate(() => { plumb.view._turnC = null; }); };
const modelPt = (page, x, y, z = 0) => page.evaluate(([x, y, z]) => { const v = plumb.view; const s = v.toScreen(new v.camera.position.constructor(x, y, z)); const r = v.renderer.domElement.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y, z]);
const drawPt = (page, x, y) => page.evaluate(([x, y]) => { const ed = plumb.drawings; const s = ed.toScreen({ x, y }); const r = ed.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y]);
let stillN = 0; const still = async (page, label) => { await sleep(700); await page.screenshot({ path: path.join(OUT, `still-${String(++stillN).padStart(2, '0')}.jpg`), quality: 80 }); console.log('still', stillN, label); };

// ---------- filming ----------
async function film(name, page, fn) {
  if (ONLY.length && !ONLY.includes(name)) return;
  console.log('scene', name); const t0 = Date.now();
  CUR = page; F = STILLS ? null : [];
  await fn();
  const frames = F; F = null; if (STILLS) return;
  const dir = path.join(OUT, 'frames', name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  let list = 'ffconcat version 1.0\n'; let total = 0;
  frames.forEach((f, i) => { const file = `${String(i).padStart(5, '0')}.jpg`; fs.writeFileSync(path.join(dir, file), f.buf); list += `file ${file}\nduration ${(f.ms / 1000).toFixed(4)}\n`; total += f.ms; });
  list += `file ${String(frames.length - 1).padStart(5, '0')}.jpg\n`;
  fs.writeFileSync(path.join(dir, 'list.txt'), list);
  const tmp = path.join(OUT, `${name}.part.mp4`), fin = path.join(OUT, `${name}.mp4`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'), '-vf', `scale=${W * DPR}:${H * DPR}:flags=lanczos,fps=30,format=yuv420p`, '-c:v', 'libx264', '-crf', '20', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-r', '30', '-video_track_timescale', '15360', '-f', 'mp4', tmp]);
  fs.renameSync(tmp, fin);
  console.log(`  ${frames.length} frames, ${(total / 1000).toFixed(1)} s of video (${((Date.now() - t0) / 1000).toFixed(0)} s to film) → ${path.basename(fin)}`);
}

let PLANTER = [0, 0, 0];
const LOGO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1.5v6"/><path d="M8.5 7.5h7"/><path d="M12 7.5c-2.9 0-4.6 2.2-4.6 4.8 0 3 4.6 9.7 4.6 9.7s4.6-6.7 4.6-9.7c0-2.6-1.7-4.8-4.6-4.8z"/></svg>';

// ================= the scenes =================
await film('01-title', owner, async () => {
  await owner.evaluate(() => window.__cursor(false));
  await owner.evaluate(() => { window.__title('<span></span>'); window.__fade('rv-title', 1); }); // start on black
  await titleCard(owner, `${LOGO}<h1>Plumb</h1><p>Design software for landscape, architecture, interiors and products</p><div class="steps">DRAW · MODEL · DOCUMENT · PRICE · SHARE</div>`);
  await hold(3800); await titleOff(owner); await hold(500);
  await owner.evaluate(() => window.__cursor(true));
  await cap(owner, 'One project, three spaces', 'Drawings for 2D, Models for 3D, Sheets for print. They share everything, so a change in one shows up in the others.', '', 0);
  await clickEl(owner, '.mode-seg [data-mode="drawings"]', 900); await hold(300); await glide(owner, 640, 300, 500);
  await hold(3200);
});

await film('02-drawings', owner, async () => {
  
  await hold(600);
  await cap(owner, 'Drawings', 'Draft in 2D with AutoCAD-style commands. Type a command, or its short alias, then pick points or type sizes.', '2D', 0, true);
  // a patio: REC, a corner, then a typed size
  await clickEl(owner, '#cmd-input', 700); await type(owner, 'REC'); await owner.keyboard.press('Enter'); await hold(500);
  const a = await drawPt(owner, -100, -112); await click(owner, a.x, a.y, 700); await hold(300);
  await type(owner, '@132,84'); await hold(250); await owner.keyboard.press('Enter'); await hold(1300);
  await cap(owner, 'Plants that know what they are', 'Each plant symbol carries its species, size, and price. Pick one and click to place it.', '2D', 0, true);
  await owner.evaluate(() => { const ed = plumb.drawings; const pl = ed.plantLib().find((p) => p.id === 'lavandula-angustifolia-hidcote'); if (pl) { ed.dw.plant = pl.id; ed.refreshPanels?.(); } });
  await clickEl(owner, '#cmd-input', 600); await type(owner, 'PT'); await owner.keyboard.press('Enter'); await hold(400);
  for (const [x, y] of [[-88, -14], [-56, -14], [-24, -14], [8, -14]]) { const p = await drawPt(owner, x, y); await click(owner, p.x, p.y, 450); await hold(250); }
  await owner.keyboard.press('Escape'); await hold(1800);
});

await film('03-models', owner, async () => {
  await cap(owner, 'Models', 'The same site plan, in 3D. Placed in a model, a drawing stands its plants and components up, including the lavender just drawn.', '3D', 0);
  await clickEl(owner, '.mode-seg [data-mode="model"]', 800); await hold(1500);
  await owner.evaluate(() => { plumb.view.zoomExtents(); }); await anim(14); await hold(500);
  // a slow turn around the yard
  await turn(owner, -2.4, 0, 110);
  await hold(500);
  await cap(owner, 'Draw, push and pull', 'Familiar SketchUp-style tools with snapping and inference. Type a size at any point.', '3D', 0);
  // a planter box beside the deck
  const bx = await owner.evaluate(() => { const b = plumb.view.modelBox(); return { x: b.max.x + 40, y: b.min.y + 20 }; }); PLANTER = [bx.x + 48, bx.y + 18, 24];
  await owner.evaluate(([x, y]) => { const v = plumb.view; const V = v.camera.position.constructor; v.animateTo(new V(x - 260, y - 360, 260), new V(x + 40, y + 60, 0)); }, [bx.x, bx.y]); await anim(14); await hold(300);
  await clickEl(owner, '#tools [data-tool="rect"]', 700);
  const p1 = await modelPt(owner, bx.x, bx.y, 0); await click(owner, p1.x, p1.y, 700); await hold(200);
  await type(owner, "8',3'"); await owner.keyboard.press('Enter'); await hold(700);
  await clickEl(owner, '#tools [data-tool="pushpull"]', 600);
  const mid = await modelPt(owner, bx.x + 48, bx.y + 18, 0); await click(owner, mid.x, mid.y, 600);
  await glide(owner, mid.x, mid.y - 60, 600); await type(owner, "2'"); await owner.keyboard.press('Enter'); await hold(900);
  await cap(owner, 'Real materials', 'Textures with true scale, colors, and a transparency slider for glass and water.', '3D', 0);
  const brick = await owner.locator('#materials .sw[data-name*="rick"]').first().boundingBox().catch(() => null);
  if (brick) await click(owner, brick.x + brick.width / 2, brick.y + brick.height / 2, 700); else await clickEl(owner, '#tools [data-tool="paint"]');
  for (const [dx, dy, dz] of [[48, 0, 12], [96, 18, 12], [48, 18, 24]]) { const q = await modelPt(owner, bx.x + dx, bx.y + dy, dz); await click(owner, q.x, q.y, 450); }
  await hold(1200);
  await cap(owner, 'Components from 2D to 3D', 'Framing, fences, furniture and your own pieces. Every component can carry a cost, so it counts in your estimate.', '3D', 0);
  await owner.evaluate(() => { const s = document.getElementById('sec-plants'); s.open = true; plumb.ui._cst = { tab: 'objects', q: '', cat: '' }; plumb.ui._mpKey = null; plumb.ui.renderModelPlants?.(); document.getElementById('sec-materials').open = false; }); await hold(700);
  const card = owner.locator('#mplants .cp-card').nth(0); await card.scrollIntoViewIfNeeded();
  const cb = await card.boundingBox(); await click(owner, cb.x + cb.width / 2, cb.y + cb.height / 2, 700); await hold(300);
  const pl = await modelPt(owner, bx.x + 30, bx.y + 110, 0); await glide(owner, pl.x, pl.y, 900); await hold(300); await click(owner, pl.x, pl.y, 200); await hold(400);
  await owner.keyboard.press('Escape'); await hold(1500);
});

await film('04-estimate', owner, async () => {
  await owner.evaluate(() => { plumb.view.setView('iso'); plumb.setTool('select'); }); await anim(14); await owner.evaluate(() => plumb.view.zoomExtents()); await anim(14);
  await cap(owner, 'Estimates from the model', 'Plumb counts the plants, components, areas and lengths you’ve drawn. Price them once and every project uses those prices.', '$', 0);
  await clickEl(owner, '[data-cmd="estimate"]', 800); await hold(900);
  const costs = ['14', '18', '24', '165', '210', '340'];
  const boxes = owner.locator('.modal [data-rate]');
  const n = Math.min(4, await boxes.count());
  for (let i = 0; i < n; i++) { const b = await boxes.nth(i).boundingBox(); if (!b) continue; await click(owner, b.x + b.width / 2, b.y + b.height / 2, 380); await type(owner, costs[i], 60); await owner.keyboard.press('Tab'); await hold(200); }
  const mk = owner.locator('#est-markup'); const mb = await mk.boundingBox().catch(() => null);
  if (mb) { await click(owner, mb.x + mb.width / 2, mb.y + mb.height / 2, 500); await type(owner, '15'); await owner.keyboard.press('Tab'); }
  await hold(1600);
  await owner.evaluate(() => { const s = document.querySelector('.modal .est-body'); if (s) s.scrollTo({ top: s.scrollHeight, behavior: 'smooth' }); }); await hold(2200);
  await clickEl(owner, '.modal .btn.primary', 700); await hold(600);
});

await film('05-sheets', owner, async () => {
  await cap(owner, 'Sheets', 'Lay out views, dimensions, notes and a title block, then export a PDF. Views stay linked, so they update as the design changes.', 'PRINT', 0);
  await clickEl(owner, '.mode-seg [data-mode="sheets"]', 800);
  await owner.waitForFunction(() => !document.body.textContent.includes('Rendering view'), null, { timeout: 60000 }).catch(() => {});
  await hold(1200);
  await glide(owner, 420, 330, 900); await hold(600); await glide(owner, 780, 300, 900); await hold(600);
  const tb = await owner.locator('#sheet-info').boundingBox().catch(() => null); if (tb) await glide(owner, tb.x + 120, tb.y + 30, 900);
  await hold(2600);
});

let viewer = null;
await film('06-share', owner, async () => {
  await cap(owner, 'Share a live link', 'Clients open it in any browser. No install, no account, and nothing they do can change your model.', 'SHARE', 0);
  await clickEl(owner, '.mode-seg [data-mode="model"]', 800); await hold(800);
  await owner.evaluate(() => { plumb.view.zoomExtents(); }); await anim(14);
  await clickEl(owner, '[data-cmd="share"]', 800); await hold(700);
  await clickEl(owner, '[data-create]', 700); await hold(1600);
  await clickEl(owner, '.modal [data-x]', 600); await hold(500);
});

const link = await owner.evaluate(() => { const s = plumb.sharing?.current?.(); return s ? location.href.split('#')[0] + `#share=${s.id}&sb=memory&k=local` : null; });
if (link) { viewer = await ctx.newPage(); await viewer.goto(link); await viewer.waitForFunction(() => window.plumbViewer?.version > 0, null, { timeout: 60000 }); await hold(1500);
mouse = { x: W / 2, y: H / 2 }; }

if (viewer) await film('07-viewer', viewer, async () => {
  await cap(viewer, 'What your client sees', 'They look around, measure, hide parts, and see your changes appear live.', 'CLIENT', 0);
  await turn(viewer, 2.4, 0, 70); await hold(400);
  await cap(viewer, 'Comments with leaders', 'Pick Comment, click the part you mean, then where the note goes. You’re notified right away.', 'CLIENT', 0);
  await viewer.keyboard.press('n'); await hold(300);
  const deck = await viewer.evaluate(() => { const b = plumb.view.modelBox(); const V = plumb.view.camera.position.constructor; const c = b.getCenter(new V()); const s = plumb.view.toScreen(c); const r = plumb.view.renderer.domElement.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; });
  await click(viewer, deck.x - 40, deck.y + 10, 900); await click(viewer, deck.x + 120, deck.y - 150, 700); await hold(500);
  await viewer.locator('#cm-body').click(); await type(viewer, 'Could the planter be a little taller?', 45); await hold(400);
  await clickEl(viewer, '.modal [data-ok]', 600); await hold(1400);
  await cap(viewer, 'Chat, together', 'Talk it through right in the model. Everyone shows up as a little camera, so you can see where each person is looking.', 'CLIENT', 0, true);
  await clickEl(viewer, '#chat-pill', 700); await hold(400); await type(viewer, 'Love the lavender along the patio!', 45); await viewer.keyboard.press('Enter'); await hold(2500);
});

await owner.bringToFront(); mouse = { x: W / 2, y: H / 2 };
await film('08-owner-live', owner, async () => {
  await cap(owner, 'You see them, live', 'An orange glow while someone’s looking, their camera in your model, and each comment as a notification.', 'SHARE', 0, true);
  await owner.evaluate(() => { const v = plumb.view; const V = v.camera.position.constructor; const b = v.modelBox(); const c = b.getCenter(new V()); v.animateTo(c.clone().add(new V(1500, 1700, 1100)), c); }); await anim(16); await hold(1200);
  // the client adds another comment while you watch: it pops up as a notification
  await viewer.evaluate(async (P) => { const v = window.plumbViewer; const b = v.room.b; await b.addComment(v.room.id, { author: 'Maya Chen', body: 'Is there room for a second bench by the planter?', anchor: P, label: [P[0] + 40, P[1] - 30, P[2] + 70], token: localStorage.getItem('plumb-viewer-token') }); v.room.send('comment', {}); }, PLANTER).catch((e) => console.log('comment failed', e.message));
  await owner.waitForSelector('#notif-stack .notif', { timeout: 20000 }).catch(() => {}); await hold(1600);
  const n = owner.locator('#notif-stack .notif').first(); if (await n.count()) { const b = await n.boundingBox(); await click(owner, b.x + b.width / 2, b.y + 20, 900); await hold(700); await clickEl(owner, '#notif-stack .notif [data-go]', 600); }
  await hold(1800);
  await clickEl(owner, '#chat-pill', 700); await hold(500); await type(owner, 'Thanks Maya! Raising it to 30″.', 45); await owner.keyboard.press('Enter'); await hold(2200);
});

await film('09-end', owner, async () => {
  await uncap(owner); await owner.evaluate(() => window.__cursor(false));
  await titleCard(owner, `${LOGO}<h1>Plumb</h1><p>From the first line to a priced, shared design.</p><div class="steps">Open Help → Tutorial project to try it yourself</div>`);
  await hold(5200);
});

await browser.close(); server.close();
if (STILLS) process.exit(0);
// join the scenes
const parts = fs.readdirSync(OUT).filter((f) => /^\d\d-.*\.mp4$/.test(f) && !f.includes('.part')).sort();
fs.writeFileSync(path.join(OUT, 'parts.txt'), parts.map((p) => `file '${path.join(OUT, p)}'`).join('\n'));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(OUT, 'parts.txt'), '-c', 'copy', '-movflags', '+faststart', path.join(OUT, 'plumb-intro.part.mp4')]);
fs.renameSync(path.join(OUT, 'plumb-intro.part.mp4'), path.join(OUT, 'plumb-intro.mp4'));
console.log('done', parts.length, 'scenes');
