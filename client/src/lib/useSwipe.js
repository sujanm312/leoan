import { useRef, useState } from 'react';

/*
  Horizontal swipe / drag for galleries — works with a finger on phones and the mouse on desktop.
  Vertical movement is left to the page (touch-action: pan-y), so scrolling the page still works.
  Returns pointer handlers, the live drag offset (px) and `wasDrag()` so a drag never counts as a click.
*/
export function useSwipe(onStep, { threshold = 0.16 } = {}) {
  const [dx, setDx] = useState(0);
  const s = useRef(null);
  const dragged = useRef(false);

  const onPointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    s.current = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, mode: null, w: e.currentTarget.offsetWidth || 1 };
    dragged.current = false;
  };
  const onPointerMove = (e) => {
    const st = s.current;
    if (!st || st.id !== e.pointerId) return;
    const x = e.clientX - st.x, y = e.clientY - st.y;
    if (!st.mode) {
      if (Math.abs(x) < 7 && Math.abs(y) < 7) return;
      st.mode = Math.abs(x) > Math.abs(y) ? 'h' : 'v';
      if (st.mode === 'h') { try { e.currentTarget.setPointerCapture(e.pointerId); } catch {} }
    }
    if (st.mode !== 'h') return;
    e.preventDefault();
    dragged.current = true;
    setDx(x);
  };
  const end = (e) => {
    const st = s.current;
    s.current = null;
    if (!st || st.mode !== 'h') { setDx(0); return; }
    const x = e.clientX - st.x;
    const speed = Math.abs(x) / Math.max(1, performance.now() - st.t);
    if (Math.abs(x) > st.w * threshold || (speed > 0.45 && Math.abs(x) > 24)) onStep(x < 0 ? 1 : -1);
    setDx(0);
  };
  // a drag must not also open the zoom view
  const onClickCapture = (e) => { if (dragged.current) { e.preventDefault(); e.stopPropagation(); dragged.current = false; } };

  return {
    dx,
    dragging: dx !== 0,
    handlers: { onPointerDown, onPointerMove, onPointerUp: end, onPointerCancel: end, onClickCapture, onDragStart: (e) => e.preventDefault() },
  };
}
