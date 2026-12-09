import { useEffect, useRef, useState } from 'react';
import { sized, srcSet } from '../lib/img.js';

/*
  Interactive 360° showcase for a product's lead photo when no 3D GLB model or multi-frame turntable exists.
  Auto-rotates smoothly until dragged; drag horizontally to spin 360°, vertically to tilt, double-click to zoom.
*/
export default function Photo360({ src, alt = '' }) {
  const [rot, setRot] = useState({ y: 0, x: 0 });
  const [zoom, setZoom] = useState(1);
  const [hint, setHint] = useState(true);
  const [dragging, setDragging] = useState(false);

  const auto = useRef(true);
  const drag = useRef(null);
  const vel = useRef({ y: 0, x: 0 });
  const rotRef = useRef({ y: 0, x: 0 });

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (drag.current) return;
      if (auto.current) {
        rotRef.current.y += dt * 18;
        setRot({ ...rotRef.current });
      } else if (Math.abs(vel.current.y) > 0.02 || Math.abs(vel.current.x) > 0.02) {
        rotRef.current.y += vel.current.y;
        rotRef.current.x = Math.max(-14, Math.min(14, rotRef.current.x + vel.current.x));
        vel.current.y *= 0.92;
        vel.current.x *= 0.9;
        setRot({ ...rotRef.current });
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const down = (e) => {
    auto.current = false;
    setHint(false);
    setDragging(true);
    vel.current = { y: 0, x: 0 };
    drag.current = { px: e.clientX, py: e.clientY };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const move = (e) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.px;
    const dy = e.clientY - drag.current.py;
    drag.current.px = e.clientX;
    drag.current.py = e.clientY;
    const dyDeg = dx * 0.65;
    const dxDeg = -dy * 0.22;
    rotRef.current.y += dyDeg;
    rotRef.current.x = Math.max(-14, Math.min(14, rotRef.current.x + dxDeg));
    vel.current = { y: dyDeg * 0.65, x: dxDeg * 0.5 };
    setRot({ ...rotRef.current });
  };

  const up = () => {
    drag.current = null;
    setDragging(false);
  };

  const toggleZoom = () => {
    auto.current = false;
    setHint(false);
    setZoom((z) => (z > 1 ? 1 : 1.55));
  };

  const sheen = 50 + Math.sin((rot.y * Math.PI) / 180) * 35;

  return (
    <div
      className={`p360 ${dragging ? 'is-dragging' : ''}`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onDoubleClick={toggleZoom}
      role="img"
      aria-label={`${alt || 'Product'} — 360° view, drag to rotate`}
    >
      <div
        className="p360__stage"
        style={{
          transform: `scale(${zoom}) rotateX(${rot.x.toFixed(2)}deg) rotateY(${rot.y.toFixed(2)}deg)`,
        }}
      >
        <div className="p360__face p360__face--front">
          <img
            src={sized(src, 1440)}
            srcSet={srcSet(src, [720, 1080, 1440])}
            sizes="(max-width: 1024px) 100vw, 50vw"
            alt={alt}
            draggable={false}
          />
          <span
            className="p360__sheen"
            style={{ background: `linear-gradient(115deg, transparent ${sheen - 18}%, rgba(255,255,255,.26) ${sheen}%, transparent ${sheen + 18}%)` }}
            aria-hidden="true"
          />
        </div>
        <div className="p360__face p360__face--back" aria-hidden="true">
          <img
            src={sized(src, 1440)}
            srcSet={srcSet(src, [720, 1080, 1440])}
            sizes="(max-width: 1024px) 100vw, 50vw"
            alt=""
            draggable={false}
          />
          <span
            className="p360__sheen"
            style={{ background: `linear-gradient(115deg, transparent ${sheen - 18}%, rgba(255,255,255,.26) ${sheen}%, transparent ${sheen + 18}%)` }}
          />
        </div>
      </div>
      <div className="p360__controls" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={toggleZoom} aria-label={zoom > 1 ? 'Zoom out' : 'Zoom in'}>
          {zoom > 1 ? '1×' : '1.5×'}
        </button>
      </div>
      <p className={`v3d__hint ${hint ? '' : 'is-hidden'}`}>Drag to rotate 360° · Double-click to zoom</p>
    </div>
  );
}
