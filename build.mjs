import * as esbuild from 'esbuild';
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const minify = !process.argv.includes('--dev');
const r = await esbuild.build({ entryPoints: ['src/main.js'], bundle: true, format: 'esm', write: false, external: ['three', 'three/addons/*', 'node:*'], minify, target: 'es2020', legalComments: 'none', loader: { '.md': 'text' } });
let js = r.outputFiles[0].text;
if (js.includes('</script')) js = js.replace(/<\/script/g, '<\\/script');
const wasmTag = (() => { const z = require('zlib'); const b = z.gzipSync(fs.readFileSync('node_modules/@mlightcad/libredwg-web/wasm/libredwg-web.wasm'), { level: 9 }); return `<script type="text/plain" id="plumb-dwg-wasm">${b.toString('base64')}</script>`; })();
const tpl = fs.readFileSync('src/index.html', 'utf8') + '\n' + wasmTag;
const V = '0.160.0';
const map = (base) => `<script type="importmap">${JSON.stringify({ imports: { three: `${base}/build/three.module.js`, 'three/addons/': `${base}/examples/jsm/` } })}</script>`;
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/plumb.html', tpl + '\n<script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>\n' + map(`https://cdn.jsdelivr.net/npm/three@${V}`) + `\n<script type="module">\n${js}\n</script>\n`);
// local test page: full document, local three
fs.writeFileSync('test/index.html', `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light}body{margin:0;font:14px system-ui}[hidden]{display:none!important}</style></head><body>${tpl}\n<script src="/node_modules/jspdf/dist/jspdf.umd.min.js"></script>\n${map('/node_modules/three')}\n<script type="module">\n${js}\n</script></body></html>`);
console.log('bundle', (js.length / 1024).toFixed(0) + 'KB');
// hosted viewer for share links: a full page, three.js from the CDN, opens only share links
{
  fs.mkdirSync('dist/viewer', { recursive: true });
  const cfg = process.env.PLUMB_SUPABASE_URL ? `window.PLUMB_SHARE=${JSON.stringify({ url: process.env.PLUMB_SUPABASE_URL, key: process.env.PLUMB_SUPABASE_KEY })};` : '';
  fs.writeFileSync('dist/viewer/index.html', `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><title>Plumb — shared model</title><style>:root{color-scheme:light}body{margin:0;font:14px system-ui}[hidden]{display:none!important}</style><script>window.PLUMB_VIEWER_ONLY=true;${cfg}</script></head><body>${fs.readFileSync('src/index.html', 'utf8')}\n<script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>\n${map(`https://cdn.jsdelivr.net/npm/three@${V}`)}\n<script type="module">\n${js}\n</script></body></html>`);
  console.log('viewer page', (fs.statSync('dist/viewer/index.html').size / 1024).toFixed(0) + 'KB');
}
// Mac app page: everything inlined (three, jsPDF), so the app works offline
{
  const ra = await esbuild.build({ entryPoints: ['src/main.js'], bundle: true, format: 'esm', write: false, minify: true, target: 'es2022', legalComments: 'none', external: ['node:*'], loader: { '.md': 'text' } });
  let ja = ra.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
  const pdf = fs.readFileSync('node_modules/jspdf/dist/jspdf.umd.min.js', 'utf8').replace(/<\/script/g, '<\\/script');
  fs.mkdirSync('dist/app', { recursive: true });
  const head = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Plumb</title><style>:root{color-scheme:light}body{margin:0;font:14px system-ui}[hidden]{display:none!important}</style></head><body>`;
  fs.writeFileSync('dist/app/plumb.html', `${head}${tpl}\n<script>${pdf}</script>\n<script type="module">\n${ja}\n</script></body></html>`);
  console.log('app page', (fs.statSync('dist/app/plumb.html').size / 1024).toFixed(0) + 'KB');
}
