import { useEffect, useState } from 'react';
import { useConsent } from '../lib/consent.js';
import { Link, useLocation } from 'react-router-dom';
import { sized, srcSet } from '../lib/img.js';
import { IconClose } from './Icons.jsx';

const KEY = 'leon_offer_seen';

// Offer / announcement popup, fully controlled from Admin → Offer popup.
export default function OfferPopup({ offer }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const consent = useConsent();
  useEffect(() => {
    if (!offer?.enabled || !consent || /^\/(checkout|cart|order|admin)/.test(pathname)) return;
    if (offer.pages === 'home' && pathname !== '/') return;
    // admin preview can force it open with ?offer=1
    const forced = new URLSearchParams(window.location.search).get('offer') === '1';
    if (!forced) {
      let seen = 0;
      try { seen = Number(localStorage.getItem(KEY) || 0); } catch {}
      const gap = { always: 0, session: -1, day: 864e5, week: 7 * 864e5 }[offer.frequency || 'day'];
      if (gap === -1) { try { if (sessionStorage.getItem(KEY)) return; } catch {} }
      else if (gap && Date.now() - seen < gap) return;
    }
    const t = setTimeout(() => setOpen(true), forced ? 300 : Math.max(0, Number(offer.delaySeconds) || 0) * 1000);
    return () => clearTimeout(t);
  }, [offer, pathname, consent]);

  useEffect(() => {
    if (!open) return;
    window.__lenis?.stop();
    const k = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', k);
    return () => { window.__lenis?.start(); window.removeEventListener('keydown', k); };
  }, [open]); // eslint-disable-line

  const close = () => {
    setOpen(false);
    try { localStorage.setItem(KEY, String(Date.now())); sessionStorage.setItem(KEY, '1'); } catch {}
  };

  if (!open || !offer) return null;
  const external = /^https?:/.test(offer.ctaLink || '');
  return (
    <div className="offer" role="dialog" aria-modal="true" aria-label={offer.title} onClick={close}>
      <div className={`offer__box ${offer.image ? '' : 'offer__box--text'}`} onClick={(e) => e.stopPropagation()}>
        {offer.image && (
          <div className="offer__img">
            <img loading="lazy" decoding="async" src={sized(offer.image, 1080)} srcSet={srcSet(offer.image, [480, 720, 1080])} sizes="(max-width: 767px) 100vw, 420px" alt="" />
          </div>
        )}
        <div className="offer__body">
          <button className="offer__close" onClick={close} aria-label="Close"><IconClose /></button>
          {offer.eyebrow && <p className="offer__eyebrow">{offer.eyebrow}</p>}
          <h2 className="offer__title">{offer.title}</h2>
          {offer.text && <p className="offer__text">{offer.text}</p>}
          {offer.code && (
            <button className="offer__code shine" onClick={() => { navigator.clipboard?.writeText(offer.code); setCopied(true); }}>
              <span>{offer.code}</span><small>{copied ? 'Copied ✓' : 'Tap to copy'}</small>
            </button>
          )}
          {offer.ctaLabel && (external
            ? <a className="btn btn-solid" href={offer.ctaLink} onClick={close}><span className="btn__label">{offer.ctaLabel}</span></a>
            : <Link className="btn btn-solid" to={offer.ctaLink || '/shop'} onClick={close}><span className="btn__label">{offer.ctaLabel}</span></Link>)}
          <button className="offer__later" onClick={close}>No, thank you</button>
        </div>
      </div>
    </div>
  );
}
