import { useEffect, useRef } from 'react';

/*
  Depth-of-field snowfall on one fixed canvas.
  - 3 depth layers: tiny sharp far flakes, mid flakes, big soft "bokeh" flakes close to the camera
  - gusting wind, gentle sway, scroll parallax
  - the pointer stirs the snow: flakes near it are pushed along with the mouse and swirl around it
  - starts after the page has loaded, pauses when the tab is hidden, off for reduced-motion users
*/

const DENSITY = { light: 0.7, normal: 1.35, heavy: 2.2 };

function makeSprite(size, blur) {
  const c = document.createElement('canvas');
  const r = size / 2;
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  if (blur) {
    grad.addColorStop(0, 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.28)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
  } else {
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.75)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

export function snowActive(theme = {}) {
  const forced = new URLSearchParams(window.location.search).get('snow');
  if (forced === 'on') return true;
  if (forced === 'off') return false;
  const mode = theme.snow || 'auto';
  if (mode === 'off') return false;
  if (mode === 'on') return true;
  const m = new Date().getMonth(); // auto: December – February
  return m === 11 || m === 0 || m === 1;
}

export default function Snow({ density = 'normal' }) {
  const ref = useRef(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    const mobile = window.matchMedia('(max-width: 767px)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75);
    const sprites = { far: makeSprite(16, false), mid: makeSprite(32, false), near: makeSprite(96, true) };

    let W = 0, H = 0, flakes = [], raf = 0, running = false, started = false;
    let t = 0, wind = 0, windTarget = 0, nextGust = 0;
    const pointer = { x: -9999, y: -9999, vx: 0, vy: 0, active: false, last: 0 };
    let lastScroll = window.scrollY, scrollV = 0;

    const spawn = (f, anywhere) => {
      const r = Math.random();
      // depth 0 (far) … 1 (near). Most flakes are far, a few big bokeh ones are near.
      // mostly small, distant flakes; ~5% big soft ones close to the camera
      const depth = r < 0.62 ? Math.random() * 0.35 : r < 0.95 ? 0.35 + Math.random() * 0.4 : 0.8 + Math.random() * 0.2;
      f.depth = depth;
      f.size = depth < 0.35 ? 1.2 + depth * 5.2 : depth < 0.75 ? 2.8 + depth * 4.4 : 10 + Math.random() * 13;
      f.sprite = depth < 0.35 ? sprites.far : depth < 0.75 ? sprites.mid : sprites.near;
      f.alpha = depth < 0.35 ? 0.45 + depth : depth < 0.75 ? 0.78 : 0.22 + Math.random() * 0.2;
      f.x = Math.random() * W;
      f.y = anywhere ? Math.random() * H : -f.size * 2 - Math.random() * 40;
      f.vy = 0.35 + depth * 1.5 + Math.random() * 0.3; // near flakes fall faster
      f.sway = Math.random() * Math.PI * 2;
      f.swaySpeed = 0.006 + Math.random() * 0.014;
      f.swayAmp = 0.2 + Math.random() * 0.6;
      f.px = 0; f.py = 0; // velocity from the pointer
      return f;
    };

    const resize = () => {
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const target = Math.round(Math.min(mobile ? 170 : 480, (W * H) / (mobile ? 2400 : 3600)) * (DENSITY[density] || 1.35));
      while (flakes.length < target) flakes.push(spawn({}, true));
      flakes.length = target;
    };

    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      t += 1;
      // gusts: every few seconds the wind picks a new direction/strength
      if (now > nextGust) { windTarget = (Math.random() - 0.4) * 1.8; nextGust = now + 3000 + Math.random() * 5000; }
      wind += (windTarget - wind) * 0.004;

      const sc = window.scrollY; scrollV = sc - lastScroll; lastScroll = sc;
      if (now - pointer.last > 80) { pointer.vx *= 0.88; pointer.vy *= 0.88; }

      ctx.clearRect(0, 0, W, H);
      const R = mobile ? 150 : 240;
      for (const f of flakes) {
        f.sway += f.swaySpeed;
        // pointer interaction: carry flakes along with the cursor, part them, and swirl them around it
        if (pointer.active) {
          const dx = f.x - pointer.x, dy = f.y - pointer.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < R * R) {
            const d = Math.sqrt(d2) || 1;
            const fall = 1 - d / R; // 1 at the cursor, 0 at the edge
            const k = Math.pow(fall, 1.3) * (0.65 + f.depth * 0.85);
            const nx = dx / d, ny = dy / d;
            f.px += pointer.vx * 0.24 * k + nx * 2.1 * k - ny * 1.5 * k;
            f.py += pointer.vy * 0.24 * k + ny * 2.1 * k + nx * 1.5 * k;
          }
        }
        f.px *= 0.96; f.py *= 0.96;
        f.x += wind * (0.4 + f.depth) + Math.sin(f.sway) * f.swayAmp + f.px;
        f.y += f.vy + f.py - scrollV * f.depth * 0.35;

        if (f.y > H + f.size * 2) spawn(f, false);
        else if (f.y < -f.size * 3 - 60) { f.y = H + f.size; }
        if (f.x > W + f.size * 2) f.x = -f.size * 2;
        else if (f.x < -f.size * 2) f.x = W + f.size * 2;

        ctx.globalAlpha = f.alpha;
        const s = f.size * 2;
        ctx.drawImage(f.sprite, f.x - f.size, f.y - f.size, s, s);
      }
      ctx.globalAlpha = 1;
    };

    const start = () => { if (!running && started) { running = true; raf = requestAnimationFrame(frame); } };
    const stop = () => { running = false; cancelAnimationFrame(raf); };
    const onVis = () => (document.hidden ? stop() : start());
    const onMove = (e) => {
      const now = performance.now();
      const dt = Math.max(8, now - pointer.last);
      if (pointer.active && dt < 200) {
        const vx = Math.max(-45, Math.min(45, ((e.clientX - pointer.x) / dt) * 16));
        const vy = Math.max(-45, Math.min(45, ((e.clientY - pointer.y) / dt) * 16));
        pointer.vx = pointer.vx * 0.4 + vx * 0.6;
        pointer.vy = pointer.vy * 0.4 + vy * 0.6;
      } else {
        pointer.vx = 0; pointer.vy = 0;
      }
      pointer.x = e.clientX; pointer.y = e.clientY; pointer.last = now; pointer.active = true;
    };
    const onLeave = () => { pointer.active = false; };

    const boot = () => {
      started = true;
      resize();
      canvas.classList.add('is-on');
      start();
    };
    // wait until the page is idle so the snow never slows down the first paint
    const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 600));
    const kick = () => idle(boot, { timeout: 1500 });
    if (document.readyState === 'complete') kick(); else window.addEventListener('load', kick, { once: true });

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    window.addEventListener('blur', onLeave);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      stop();
      window.removeEventListener('load', kick);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onMove);
      document.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('blur', onLeave);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [density]);

  return <canvas ref={ref} className="snow" aria-hidden="true" />;
}
