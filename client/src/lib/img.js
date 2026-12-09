// Responsive image helpers. The server resizes /uploads images on demand: /uploads/x.png?w=1080 → WebP.
const RESIZABLE = /^\/uploads\/[^?]+\.(jpe?g|png|webp|avif)$/i;
const WIDTHS = [480, 720, 1080, 1440, 1920, 2560];

export const canResize = (url = '') => RESIZABLE.test(url);

export const sized = (url, w) => (canResize(url) ? `${url}?w=${w}` : url);

export function srcSet(url, widths = WIDTHS) {
  if (!canResize(url)) return undefined;
  return widths.map((w) => `${url}?w=${w} ${w}w`).join(', ');
}
