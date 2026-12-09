import { useEffect } from 'react';
import Lenis from 'lenis';

// Buttery wheel/trackpad scrolling. Touch devices keep native scrolling (it already feels right there).
export function useSmoothScroll(enabled = true) {
  useEffect(() => {
    // phones & tablets keep the native (iOS/Android) scrolling — smoother there, and it never blocks reaching the footer
    if (!enabled || window.matchMedia('(prefers-reduced-motion: reduce), (pointer: coarse), (hover: none)').matches) return;
    const lenis = new Lenis({ lerp: 0.13, wheelMultiplier: 1.05, smoothWheel: true, syncTouch: false });
    window.__lenis = lenis;
    let raf = requestAnimationFrame(function loop(time) {
      lenis.raf(time);
      raf = requestAnimationFrame(loop);
    });
    return () => { cancelAnimationFrame(raf); lenis.destroy(); window.__lenis = undefined; };
  }, [enabled]);
}
