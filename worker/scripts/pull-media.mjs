// Copies every photo uploaded from the admin (kept in the MEDIA KV store) into worker/.media-cache/,
// so build-public.mjs can ship them as static files that Cloudflare serves straight from its edge.
// Only new keys are downloaded; keys deleted from KV are removed here too.
//   .media-cache/files/<name>          ← the original upload
//   .media-cache/sizes/<width>/<name>  ← the smaller WebP sizes made at upload time
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, '.media-cache');
const WRANGLER = path.join(ROOT, 'node_modules', '.bin', 'wrangler');

if (process.env.SKIP_MEDIA_PULL) { console.log('media pull skipped (SKIP_MEDIA_PULL)'); process.exit(0); }

const list = JSON.parse(execFileSync(WRANGLER, ['kv', 'key', 'list', '--binding', 'MEDIA', '--remote'], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 }).toString());
const keys = list.map((k) => k.name).filter((k) => /^(files|sizes\/\d+)\//.test(k) && !k.includes('..'));
const want = new Set(keys);

// drop local copies of keys that were deleted in the admin
const walk = (dir, rel = '') => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(path.join(dir, f.name), `${rel}${f.name}/`) : [`${rel}${f.name}`])) : []);
let removed = 0;
for (const k of [...walk(path.join(CACHE, 'files'), 'files/'), ...walk(path.join(CACHE, 'sizes'), 'sizes/')]) if (!want.has(k)) { fs.rmSync(path.join(CACHE, k)); removed++; }

const missing = keys.filter((k) => !fs.existsSync(path.join(CACHE, k)));
const get = (key) => new Promise((resolve, reject) => {
  const p = spawn(WRANGLER, ['kv', 'key', 'get', key, '--binding', 'MEDIA', '--remote'], { cwd: ROOT });
  const chunks = [];
  p.stdout.on('data', (d) => chunks.push(d));
  p.on('close', (code) => {
    if (code !== 0) return reject(new Error(`could not download ${key}`));
    const to = path.join(CACHE, key);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, Buffer.concat(chunks));
    resolve();
  });
});
let done = 0;
const queue = [...missing];
await Promise.all(Array.from({ length: 8 }, async () => {
  while (queue.length) { await get(queue.shift()); if (++done % 50 === 0) console.log(`  media: ${done}/${missing.length}`); }
}));
console.log(`media cache: ${keys.length} files in KV, ${missing.length} downloaded, ${removed} removed`);
