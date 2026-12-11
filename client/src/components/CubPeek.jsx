import { useEffect, useRef } from 'react';

/*
  The LEON lion cub that rises over the "E" of the header logo and kicks up a little snow.
  Same timing as on leonrare.com: one animated WebP loop (95 frames × 83 ms + 3.5 s pause),
  restarted every cycle so the canvas snow spray stays in step with the cub.
*/
const SRC = '/uploads/effects/leon-cub-peek-snow.webp';
const RATIO = 250 / 201; // animation width / height
const CYCLE = 11385;
const DEFAULT_ANCHOR = 0.319; // centre of the "E" as a share of the logo width (LÉON logo, trimmed)
const BODY_MID = 0.52; // centre of the cub's body as a share of the animation width
const BURSTS = [[900, 34, 1], [1080, 22, 0.85], [1300, 14, 0.65], [1600, 8, 0.45], [6150, 10, 0.4], [6600, 8, 0.35]];

export default function CubPeek({ logoRef, barRef, anchor = DEFAULT_ANCHOR }) {
  const box = useRef(null);
  const img = useRef(null);
  const cv = useRef(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const logo = logoRef.current, bar = barRef.current, b = box.current, c = cv.current, im = img.current;
    if (!logo || !bar) return;
    const ctx = c.getContext('2d');
    const DPR = Math.min(window.devicePixelRatio || 1, 2);
    let W = 0, H = 0, cw = 0, ch = 0, alive = true;

    const layout = () => {
      const s = bar.getBoundingClientRect(), g = logo.getBoundingClientRect();
      if (!g.width) return;
      // the cub rises out of the "E": its box sits on the letters' baseline and is the size of the letters
      H = Math.round(Math.min(g.height * 1.4, g.bottom - s.top - 4)); // never taller than the space above the baseline
      W = Math.round(H * RATIO);
      const bx = Math.round(g.left - s.left + g.width * anchor - W * BODY_MID);
      const base = Math.round(s.bottom - g.bottom);
      b.style.width = W + 'px'; b.style.left = bx + 'px'; b.style.bottom = base + 'px';
      c.style.bottom = base + 'px';
      cw = Math.round(W * 2.6); ch = Math.round(H * 1.25);
      c.style.width = cw + 'px'; c.style.height = ch + 'px'; c.style.left = Math.round(bx + W / 2 - cw / 2) + 'px';
      c.width = Math.round(cw * DPR); c.height = Math.round(ch * DPR); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    };

    // snow spray
    const P = [];
    let raf = 0, last = 0;
    const tick = (t) => {
      const dt = last ? Math.min(3, (t - last) / 16.67) : 1; last = t;
      ctx.clearRect(0, 0, cw, ch);
      const grav = 0.085 * H / 60;
      for (let i = P.length - 1; i >= 0; i--) {
        const p = P[i]; p.life += dt;
        p.vy += grav * dt; p.vx *= Math.pow(0.985, dt);
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.y > ch + 2 || p.life > 140) { P.splice(i, 1); continue; }
        ctx.globalAlpha = p.a * Math.min(1, (140 - p.life) / 30);
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fillStyle = '#d5dde7'; ctx.fill();
        ctx.beginPath(); ctx.arc(p.x - p.r * 0.25, p.y - p.r * 0.25, p.r * 0.55, 0, 6.283); ctx.fillStyle = '#fff'; ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (P.length) raf = requestAnimationFrame(tick); else { raf = 0; last = 0; }
    };
    const burst = (n, k) => {
      const mid = cw / 2, half = W * 0.34;
      for (let i = 0; i < n; i++) {
        const off = (Math.random() * 2 - 1) * half, side = off < 0 ? -1 : 1;
        P.push({ x: mid + off, y: ch - 1, vx: side * (0.25 + Math.random() * 1.1) * H / 60 * k + (Math.random() - 0.5) * 0.4,
          vy: -(0.9 + Math.random() * 2.1) * H / 60 * k, r: 0.6 + Math.random() * (H > 55 ? 1.9 : 1.4), a: 0.75 + Math.random() * 0.25, life: 0 });
      }
      if (!raf) raf = requestAnimationFrame(tick);
    };

    let blob = null, url = '', timers = [];
    const cycle = () => {
      timers.forEach(clearTimeout); timers = [];
      if (blob) { if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(blob); im.src = url; }
      BURSTS.forEach(([at, n, k]) => timers.push(setTimeout(() => { if (!document.hidden) burst(n, k); }, at)));
      timers.push(setTimeout(cycle, CYCLE));
    };
    const begin = () => { layout(); requestAnimationFrame(() => b.classList.add('is-on')); };

    const ro = new ResizeObserver(layout);
    ro.observe(bar); ro.observe(logo);
    const startTimer = setTimeout(() => {
      fetch(SRC).then((r) => { if (!r.ok) throw new Error(); return r.blob(); }).then((bl) => {
        if (!alive) return;
        blob = bl; im.onload = () => { im.onload = null; begin(); }; cycle();
      }).catch(() => { im.onload = () => { im.onload = null; begin(); cycle(); }; im.src = SRC; });
    }, 1200);

    return () => {
      alive = false; clearTimeout(startTimer); timers.forEach(clearTimeout); cancelAnimationFrame(raf); ro.disconnect();
      if (url) URL.revokeObjectURL(url);
    };
  }, [logoRef, barRef, anchor]);

  return (
    <>
      <div className="cub" ref={box} aria-hidden="true"><img ref={img} alt="LEON lion cub" width="120" height="120" decoding="async" /></div>
      <canvas className="cub-snow" ref={cv} aria-hidden="true" />
    </>
  );
}
