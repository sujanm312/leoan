// Puts together what Cloudflare serves as static files:
//   public/            ← the built React site (client/dist)
//   public/uploads/    ← every photo, video and 3D model that came with the site
//   public/uploads/_w/<width>/<file>.webp  ← the ready-made smaller sizes (made by the Node server earlier)
// and writes src/builtin-media.json (the list shown in Admin → Media library).
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const REPO = path.resolve(ROOT, '..');
const CLIENT = path.join(REPO, 'client');
const DIST = path.join(CLIENT, 'dist');
const UPLOADS = path.resolve(ROOT, '..', 'server', 'uploads');
const OUT = path.join(ROOT, 'public');
const LIMIT = 25 * 1024 * 1024;

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  if (!fs.existsSync(path.join(CLIENT, 'node_modules', '.bin', 'vite'))) {
    execSync('npm ci --include=dev --no-audit --no-fund', { cwd: CLIENT, stdio: 'inherit' });
  }
  execSync('npm run build', { cwd: CLIENT, stdio: 'inherit' });
}
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(DIST, OUT, { recursive: true });

const media = [];
const copy = (from, to) => {
  const size = fs.statSync(from).size;
  if (size > LIMIT) { console.warn(`skipped (over 25 MB): ${from}`); return false; }
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  return true;
};
const walk = (dir, prefix = '') => {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    if (f.name.startsWith('.')) continue;
    const full = path.join(dir, f.name);
    if (f.isDirectory()) { walk(full, `${prefix}${f.name}/`); continue; }
    if (copy(full, path.join(OUT, 'uploads', prefix + f.name))) {
      const st = fs.statSync(full);
      media.push({ name: prefix + f.name, size: st.size, mtime: Math.round(st.mtimeMs) });
    }
  }
};
walk(UPLOADS);

let sizes = 0;
const cache = path.join(UPLOADS, '.cache');
if (fs.existsSync(cache)) {
  for (const f of fs.readdirSync(cache)) {
    const m = f.match(/^(.+)\.(\d+)\.webp$/);
    if (!m) continue;
    const rel = m[1].replace(/__/g, '/');
    if (copy(path.join(cache, f), path.join(OUT, 'uploads', '_w', m[2], `${rel}.webp`))) sizes++;
  }
}
fs.writeFileSync(path.join(ROOT, 'src', 'builtin-media.json'), JSON.stringify(media));
// a new id on every build: the Worker uses it in its photo cache keys, so each deploy starts with a fresh cache
fs.writeFileSync(path.join(ROOT, 'src', 'build-info.json'), JSON.stringify({ id: Date.now().toString(36), at: new Date().toISOString() }));
console.log(`public/ ready: site + ${media.length} media files + ${sizes} ready-made sizes`);
