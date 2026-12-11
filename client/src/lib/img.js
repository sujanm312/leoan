// Responsive image helpers. Every /uploads photo is also shipped in fixed widths as static files:
//   /uploads/x.png at 1080px → /uploads/_w/1080/x.png.webp
// Cloudflare serves those straight from its edge (no Worker), so photos load fast and stay cached.
const RESIZABLE = /^\/uploads\/[^?]+\.(jpe?g|png|webp|avif)$/i;
const WIDTHS = [480, 720, 1080, 1440, 1920, 2560];

export const canResize = (url = '') => RESIZABLE.test(url) && !url.startsWith('/uploads/_w/');

const snap = (w) => WIDTHS.find((x) => x >= w) || WIDTHS[WIDTHS.length - 1];
export const sized = (url, w) => (canResize(url) ? `/uploads/_w/${snap(w)}/${url.slice('/uploads/'.length)}.webp` : url);

export function srcSet(url, widths = WIDTHS) {
  if (!canResize(url)) return undefined;
  return [...new Set(widths.map(snap))].map((w) => `${sized(url, w)} ${w}w`).join(', ');
}
