// Company data for the Studio (crew threads, members, spend), kept in <Plumb folder>/Studio/.
// The page can only read and write files inside that folder, by plain relative names. Every write first
// keeps a copy of what it replaces in Studio/.backups/ (the newest 10 per file).
const NAME = /^(?:[A-Za-z0-9_-][A-Za-z0-9._-]{0,80}\/){0,2}[A-Za-z0-9_-][A-Za-z0-9._-]{0,80}\.(json|md)$/;
const KEEP = 10;

function makeStudioStore({ fs, path, dir, now = () => new Date() }) {
  const resolve = (name) => {
    const n = String(name || '');
    if (!NAME.test(n) || n.split('/').some((s) => s === '..' || s.startsWith('.'))) throw new Error(`Not a Studio file name: ${n}`);
    return path.join(dir, n);
  };
  const stamp = () => now().toISOString().replace(/[:.]/g, '-');
  return {
    read(name) { try { return fs.readFileSync(resolve(name), 'utf8'); } catch (e) { if (e.message.startsWith('Not a Studio')) throw e; return null; } },
    write(name, text) {
      const f = resolve(name); fs.mkdirSync(path.dirname(f), { recursive: true });
      try {
        if (fs.existsSync(f)) {
          const old = fs.readFileSync(f, 'utf8');
          if (old === text) return true;
          const bdir = path.join(dir, '.backups', name.replace(/\//g, '__')); fs.mkdirSync(bdir, { recursive: true });
          fs.writeFileSync(path.join(bdir, `${stamp()}${path.extname(f)}`), old);
          const all = fs.readdirSync(bdir).sort(); for (const x of all.slice(0, Math.max(0, all.length - KEEP))) { try { fs.unlinkSync(path.join(bdir, x)); } catch (e) { /* leave it */ } }
        }
      } catch (e) { /* a failed backup never blocks the save */ }
      const tmp = f + '.tmp'; fs.writeFileSync(tmp, text); fs.renameSync(tmp, f); return true;
    },
  };
}

// the menu bar icon (a small plumb bob), black on transparent, used as a macOS template image
const TRAY_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACQAAAAkCAYAAADhAJiYAAAAr0lEQVR4Xu2WQQ6AIAwEq///s0YPhqjQ7m6JHjpnoMMWCGbFmCUpoK1ZR1pzTRJKo4Q8KiGPSsiDeTPaNycCVKNa5gHF2eGthfS6ast65wk9ZxeKEF10BCsUkYmMecAIIYWQsSeoEFzADJuDCk0HFWKuMzQHFZoOI4TsGBlLHerpMAkdwDuPwgpFoKQVIaqghyI0gpZVhejCPVShdDKE7ilJqWUI/RbmJ5DyHyo+ZQdzCw091m9WNwAAAABJRU5ErkJggg==';

module.exports = { makeStudioStore, TRAY_PNG };
