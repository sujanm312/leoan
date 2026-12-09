import { useEffect, useRef, useState } from 'react';
import { sized } from '../lib/img.js';

/*
  360° view made from ordinary photos: a set of shots taken all around the piece (e.g. 24–36 photos on a turntable).
  Drag (or swipe) to turn it; it turns slowly by itself until touched.
*/
export default function Spin360({ frames = [] }) {
  const [i, setI] = useState(0);
  const [loaded, setLoaded] = useState(0);
  const [hint, setHint] = useState(true);
  const drag = useRef(null);
  const auto = useRef(true);
  const n = frames.length;

  // preload every frame so turning is smooth
  useEffect(() => {
    let done = 0;
    frames.forEach((f) => { const im = new Image(); im.onload = im.onerror = () => setLoaded(++done); im.src = sized(f, 1080); });
  }, [frames.join('|')]); // eslint-disable-line

  useEffect(() => {
    if (!n) return;
    const t = setInterval(() => { if (auto.current) setI((x) => (x + 1) % n); }, 90);
    return () => clearInterval(t);
  }, [n]);

  const down = (e) => { auto.current = false; setHint(false); drag.current = { x: e.clientX, i }; e.currentTarget.setPointerCapture?.(e.pointerId); };
  const move = (e) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x;
    const step = Math.max(4, (e.currentTarget.clientWidth || 600) / (n * 1.2));
    setI(((drag.current.i - Math.round(dx / step)) % n + n) % n);
  };
  const up = () => { drag.current = null; };

  if (!n) return null;
  return (
    <div className="spin" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} role="img" aria-label="360° view — drag to turn">
      {frames.map((f, k) => (
        <img key={f} src={sized(f, 1080)} alt="" draggable={false} className={k === i ? 'on' : ''} />
      ))}
      {loaded < n && <div className="spin__load"><span style={{ width: `${(loaded / n) * 100}%` }} /></div>}
      <p className={`v3d__hint ${hint ? '' : 'is-hidden'}`}>Drag to turn</p>
    </div>
  );
}
