import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import sharp from 'sharp';

const RASTER = /\.(jpe?g|png|webp|avif)$/i;
export const WIDTHS = [480, 720, 1080, 1440, 1920, 2560];

/*
  On-demand responsive images: /uploads/photo.png?w=1080 → resized WebP, made once and cached on disk.
  The browser picks the right width from srcset, so phones never download the 2000px desktop file.
*/
const inflight = new Map();
const cacheFile = (UPLOADS, rel, width) => path.join(UPLOADS, '.cache', `${rel.replace(/[/\\]/g, '__')}.${width}.webp`);
// make (or reuse) one resized copy; several requests for the same file share one job
function makeSize(src, out, width) {
  if (fs.existsSync(out) && fs.statSync(out).mtimeMs >= fs.statSync(src).mtimeMs) return Promise.resolve();
  if (!inflight.has(out)) {
    inflight.set(out, sharp(src).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 74, effort: 5 }).toFile(out + '.tmp')
      .then(() => fs.renameSync(out + '.tmp', out))
      .finally(() => inflight.delete(out)));
  }
  return inflight.get(out);
}

// every photo in uploads/ (and one level of sub-folders), as paths relative to uploads/
export function listImages(UPLOADS) {
  const out = [];
  for (const f of fs.readdirSync(UPLOADS, { withFileTypes: true })) {
    if (f.name.startsWith('.')) continue;
    if (f.isDirectory()) {
      for (const g of fs.readdirSync(path.join(UPLOADS, f.name))) if (RASTER.test(g) && !g.startsWith('.')) out.push(`${f.name}/${g}`);
    } else if (RASTER.test(f.name)) out.push(f.name);
  }
  return out;
}

/*
  Speed: make every size of every photo ahead of time, so no visitor ever waits for a resize,
  then (live site only) ask Cloudflare for each one so its edge servers hold a copy before the first visitor.
*/
export async function warmImages(UPLOADS, publicBase, only) {
  fs.mkdirSync(path.join(UPLOADS, '.cache'), { recursive: true });
  const files = only || listImages(UPLOADS);
  let made = 0;
  for (const rel of files) {
    const src = path.join(UPLOADS, rel);
    if (!fs.existsSync(src)) continue;
    for (const w of WIDTHS) { try { await makeSize(src, cacheFile(UPLOADS, rel, w), w); made++; } catch {} }
  }
  if (!publicBase) return { files: files.length, made };
  const urls = files.flatMap((rel) => [`/uploads/${rel}`, ...WIDTHS.map((w) => `/uploads/${rel}?w=${w}`)]);
  let i = 0, hit = 0;
  const worker = async () => {
    while (i < urls.length) {
      const u = urls[i++];
      try { const r = await fetch(publicBase + encodeURI(u)); await r.arrayBuffer(); if (r.headers.get('cf-cache-status') === 'HIT') hit++; } catch {}
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return { files: files.length, made, warmed: urls.length, alreadyCached: hit };
}

export function imageResizer(UPLOADS) {
  const CACHE = path.join(UPLOADS, '.cache');
  fs.mkdirSync(CACHE, { recursive: true });

  return async (req, res, next) => {
    const w = Number(req.query.w);
    if (!w || !RASTER.test(req.path)) return next();
    const width = WIDTHS.find((x) => x >= w) || WIDTHS[WIDTHS.length - 1];
    // allow sub-folders (e.g. /uploads/products/x.webp) but never escape the uploads folder
    const rel = path.normalize(decodeURIComponent(req.path)).replace(/^([/\\])+/, '');
    const src = path.join(UPLOADS, rel);
    if (!src.startsWith(UPLOADS + path.sep) || rel.startsWith('.cache') || !fs.existsSync(src)) return next();
    const out = cacheFile(UPLOADS, rel, width);
    try {
      await makeSize(src, out, width);
      res.set('Cache-Control', 'public, max-age=31536000, immutable');
      res.type('image/webp').sendFile(out);
    } catch (e) {
      next();
    }
  };
}

// Uploaded photos: fix rotation, cap at 2560px, re-encode as WebP (often 5–10× smaller than PNG/JPG).
export async function optimiseImage(file) {
  if (!RASTER.test(file) || /\.gif$/i.test(file)) return file;
  const out = file.replace(/\.[^.]+$/, '.webp');
  const tmp = out + '.tmp';
  await sharp(file).rotate().resize({ width: 2560, withoutEnlargement: true }).webp({ quality: 80, effort: 5 }).toFile(tmp);
  if (file !== out) fs.unlinkSync(file);
  fs.renameSync(tmp, out);
  return out;
}

const run = (args) => new Promise((resolve, reject) =>
  execFile('ffmpeg', ['-y', '-loglevel', 'error', ...args], { timeout: 10 * 60 * 1000 }, (err) => (err ? reject(err) : resolve())));

let hasFfmpeg = null;
const ffmpegReady = () => {
  if (hasFfmpeg !== null) return Promise.resolve(hasFfmpeg);
  return new Promise((r) => execFile('ffmpeg', ['-version'], (err) => r((hasFfmpeg = !err))));
};

/*
  Uploaded videos: web-ready H.264 MP4 with "faststart" (plays before it has fully downloaded),
  plus a lighter 720p copy for phones and slow internet, plus a WebP poster frame.
*/
export async function optimiseVideo(file) {
  if (!(await ffmpegReady())) return { file };
  const base = file.replace(/\.[^.]+$/, '');
  const main = `${base}.mp4`;
  const tmp = `${base}.tmp.mp4`;
  await run(['-i', file, '-vf', "scale='min(1920,iw)':-2", '-c:v', 'libx264', '-preset', 'medium', '-crf', '24', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '96k', tmp]);
  // keep the original if re-encoding made it bigger (already well compressed)
  const keepOriginal = /\.mp4$/i.test(file) && fs.statSync(tmp).size > fs.statSync(file).size;
  if (keepOriginal) {
    await run(['-i', file, '-c', 'copy', '-movflags', '+faststart', tmp]);
  }
  if (file !== main) fs.unlinkSync(file);
  fs.renameSync(tmp, main);

  const small = `${base}-720.mp4`;
  await run(['-i', main, '-vf', 'scale=-2:720', '-c:v', 'libx264', '-preset', 'medium', '-crf', '27', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '64k', small]);

  const posterJpg = `${base}-poster.jpg`;
  await run(['-ss', '0.4', '-i', main, '-frames:v', '1', '-q:v', '2', posterJpg]);
  const poster = await optimiseImage(posterJpg);
  return { file: main, small, poster };
}
