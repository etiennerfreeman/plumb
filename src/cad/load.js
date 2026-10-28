// Reading DWG and DXF files. The DWG reader (libredwg, WebAssembly) ships gzipped inside the page
// and is only unpacked the first time someone imports a DWG.
let dwgLib = null;

async function wasmBytes() {
  const el = document.getElementById('plumb-dwg-wasm');
  if (!el) throw new Error('The DWG reader isn’t included in this copy of Plumb.');
  const bin = atob(el.textContent.trim()); const gz = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) gz[i] = bin.charCodeAt(i);
  const ds = new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(ds).arrayBuffer());
}

async function loadDwg() {
  if (dwgLib) return dwgLib;
  const mod = await import('@mlightcad/libredwg-web');
  const inst = await mod.createModule({ wasmBinary: await wasmBytes(), print: () => {}, printErr: () => {} });
  dwgLib = { lib: mod.LibreDwg.createByWasmInstance(inst), mod };
  return dwgLib;
}

export const isDwg = (name, bytes) => /\.dwg$/i.test(name) || (bytes && bytes[0] === 0x41 && bytes[1] === 0x43 && bytes[2] === 0x31);

// -> { raw, kind } where raw is the parser's database
export async function readCAD(name, buffer) {
  const bytes = new Uint8Array(buffer);
  if (isDwg(name, bytes)) {
    const ver = String.fromCharCode(...bytes.slice(0, 6));
    const { lib, mod } = await loadDwg();
    const warn = console.warn; console.warn = () => {};
    let dwg; try { dwg = lib.dwg_read_data(buffer, mod.Dwg_File_Type.DWG); } finally { console.warn = warn; }
    if (!dwg) throw new Error(`Couldn’t read this DWG (${ver}).`);
    const raw = lib.convert(dwg); try { lib.dwg_free(dwg); } catch {}
    return { raw, kind: 'dwg', version: ver };
  }
  // DXF (ASCII)
  const text = new TextDecoder('utf-8').decode(bytes);
  if (text.startsWith('AutoCAD Binary DXF')) throw new Error('Binary DXF isn’t supported. Save it as an ASCII DXF, or as a DWG.');
  const { DxfParser } = await import('@mlightcad/dxf-json');
  const raw = new DxfParser().parseSync(text);
  return { raw, kind: 'dxf', version: raw.header?.$ACADVER || '' };
}
