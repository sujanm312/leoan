import { useEffect, useRef, useState } from 'react';
import AccountForm from './AccountForm.jsx';
import { IconClose } from './Icons.jsx';

const TEXT = {
  bag: { title: 'Log in to add to your bag', intro: 'Log in or sign up first — your item will be added to your bag right after.' },
  wishlist: { title: 'Log in to save to your wish list', intro: 'Log in or sign up first — this creation will be saved to your wish list right after.' },
};

// Opens whenever a visitor who is not signed in tries to add to the bag or wish list.
export default function LoginPrompt() {
  const [ask, setAsk] = useState(null);
  const then = useRef(null);
  useEffect(() => {
    const open = (e) => { then.current = e.detail?.then || null; setAsk(e.detail?.reason || 'bag'); };
    window.addEventListener('leon:need-login', open);
    return () => window.removeEventListener('leon:need-login', open);
  }, []);
  useEffect(() => {
    if (!ask) return undefined;
    const k = (e) => { if (e.key === 'Escape') setAsk(null); };
    window.addEventListener('keydown', k); window.__lenis?.stop(); document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); window.__lenis?.start(); document.body.style.overflow = ''; };
  }, [ask]);
  if (!ask) return null;
  const t = TEXT[ask] || TEXT.bag;
  const done = () => { const fn = then.current; then.current = null; setAsk(null); fn?.(); };
  return (
    <div className="modal loginask" role="dialog" aria-modal="true" aria-label={t.title} onClick={() => setAsk(null)}>
      <div className="modal__box" onClick={(e) => e.stopPropagation()}>
        <button className="modal__close" onClick={() => setAsk(null)} aria-label="Close"><IconClose /></button>
        <p className="eyebrow">LEON</p>
        <h2 className="modal__title">{t.title}</h2>
        <AccountForm initial="login" intro={t.intro} onDone={done} />
      </div>
    </div>
  );
}
