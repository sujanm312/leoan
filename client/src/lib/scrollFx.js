import { useEffect } from 'react';

/*
  One shared scroll loop for every scroll-driven effect on the page.
  Each subscriber gets p = 0 when its element's top enters the bottom of the screen,
  0.5 when it is centred, 1 when its bottom leaves the top. Only on-screen elements are updated.
*/
const items = new Set();
let raf = 0;
let reduce = false;

function tick() {
  raf = 0;
  const vh = window.innerHeight;
  for (const it of items) {
    const el = it.el;
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.bottom < -50 || r.top > vh + 50) continue;
    const p = Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height)));
    it.fn(p, r, vh);
  }
}
const request = () => { if (!raf) raf = requestAnimationFrame(tick); };

export function useScrollFx(ref, fn, deps = []) {
  useEffect(() => {
    reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !ref.current) return;
    const it = { el: ref.current, fn };
    items.add(it);
    if (items.size === 1) {
      window.addEventListener('scroll', request, { passive: true });
      window.addEventListener('resize', request);
    }
    request();
    return () => {
      items.delete(it);
      if (!items.size) {
        window.removeEventListener('scroll', request);
        window.removeEventListener('resize', request);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

const ease = (t) => 1 - Math.pow(1 - t, 3);
const clamp = (v) => Math.min(1, Math.max(0, v));

// Image effects selectable per banner in the admin.
export const IMAGE_FX = {
  zoomOut: (p) => `scale(${1.22 - 0.22 * ease(clamp(p * 1.25))})`, // starts close, settles as it arrives
  zoomIn: (p) => `scale(${1.02 + 0.24 * ease(clamp(p * 1.1))})`, // full width from the start, the piece slowly comes closer
  parallax: (p) => `translate3d(0, ${(p - 0.5) * -18}%, 0) scale(1.22)`, // image moves slower than the page
  drift: (p) => `scale(${1.15 - 0.08 * p}) translate3d(${(p - 0.5) * -4}%, ${(p - 0.5) * -6}%, 0)`, // slow cinematic pan
  none: () => 'none',
};

export const IMAGE_FX_OPTIONS = [
  ['zoomOut', 'Zoom out (image settles as you scroll in)'],
  ['zoomIn', 'Zoom in — product slowly comes closer (full width)'],
  ['parallax', 'Parallax (image moves slower than page)'],
  ['drift', 'Cinematic drift (slow zoom + pan)'],
  ['none', 'No effect'],
];
