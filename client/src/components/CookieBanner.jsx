import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { setConsent, useConsent } from '../lib/consent.js';

// Small cookie card shown on a visitor's first visit; remembers the choice on this device.
export default function CookieBanner() {
  const consent = useConsent();
  const { pathname } = useLocation();
  const [show, setShow] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (consent || /^\/admin/.test(pathname)) { setShow(false); return undefined; }
    const t = setTimeout(() => setShow(true), 900); // just after the page loader fades
    return () => clearTimeout(t);
  }, [consent, pathname]);

  if (!show) return null;
  const choose = (c) => { setLeaving(true); setTimeout(() => setConsent(c), 320); };

  return (
    <div className={`ckb ${leaving ? 'is-leaving' : ''}`} role="dialog" aria-live="polite" aria-label="Cookies">
      <img className="ckb__cub" src="/uploads/effects/leon-cub-sitting.webp" alt="LEON lion cub" width="44" height="44" />
      <div className="ckb__body">
        <p className="ckb__title">Cookies at LEON</p>
        <p className="ckb__text">We use cookies to remember your preferences and make LEON open faster for you.</p>
        <div className="ckb__btns">
          <button className="ckb__allow" onClick={() => choose('all')}>Allow cookies</button>
          <button className="ckb__min" onClick={() => choose('essential')}>Only essential</button>
        </div>
      </div>
    </div>
  );
}
