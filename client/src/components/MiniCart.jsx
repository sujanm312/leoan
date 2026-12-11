import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { bag, removeFromBag, setQty, bagCount } from '../lib/store.js';
import { useMoney } from '../lib/useMoney.js';
import { sized } from '../lib/img.js';
import { IconClose, IconMinus, IconPlus, IconLock } from './Icons.jsx';

// per-currency totals when every line has its own price in that currency
export const sumPrices = (items) => {
  const out = {};
  const codes = new Set(items.flatMap((it) => Object.keys(it.prices || {})));
  for (const c of codes) if (items.every((it) => it.prices?.[c] > 0)) out[c] = items.reduce((s, it) => s + it.prices[c] * it.qty, 0);
  return out;
};

// Dropdown under the bag icon (a side drawer on phones). Opens on click and right after "Add to bag".
export default function MiniCart({ open, onClose, justAdded, freeAbove = 10000 }) {
  const items = bag.use();
  const money = useMoney();
  const panel = useRef(null);
  const subtotal = items.reduce((s, x) => s + x.price * x.qty, 0);
  const left = Math.max(0, freeAbove - subtotal);

  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (panel.current && !panel.current.contains(e.target) && !e.target.closest('[data-bag-toggle]')) onClose(); };
    const t = setTimeout(() => document.addEventListener('pointerdown', away), 0);
    return () => { clearTimeout(t); document.removeEventListener('pointerdown', away); };
  }, [open, onClose]);

  return (
    <>
      <div className={`mcart-scrim ${open ? 'is-on' : ''}`} onClick={onClose} />
      <aside ref={panel} className={`mcart ${open ? 'is-open' : ''}`} aria-hidden={!open} aria-label="Shopping bag">
        <div className="mcart__head">
          <span>{justAdded ? 'Added to your bag' : 'Your shopping bag'} <em>({bagCount(items)})</em></span>
          <button onClick={onClose} aria-label="Close"><IconClose width={18} height={18} /></button>
        </div>
        {!items.length ? (
          <div className="mcart__empty">
            <p>Your shopping bag is empty.</p>
            <Link to="/shop" className="btn btn-outline-dark" onClick={onClose}><span className="btn__label">Discover creations</span></Link>
          </div>
        ) : (
          <>
            <div className="mcart__lines">
              {items.map((it) => (
                <div className={`mcart__line ${justAdded?.variantId === it.variantId ? 'is-new' : ''}`} key={it.key}>
                  <Link to={`/product/${it.slug}`} onClick={onClose} className="mcart__img">{it.image && <img loading="lazy" decoding="async" src={sized(it.image, 480)} alt="" />}</Link>
                  <div className="mcart__info">
                    <Link to={`/product/${it.slug}`} onClick={onClose} className="mcart__name">{it.name}</Link>
                    <p className="mcart__opts">{Object.values(it.options || {}).join(' · ')}</p>
                    <div className="mcart__row">
                      <div className="qty qty--sm">
                        <button onClick={() => setQty(it.key, it.qty - 1)} disabled={it.qty <= 1} aria-label="Decrease"><IconMinus width={12} height={12} /></button>
                        <span>{it.qty}</span>
                        <button onClick={() => setQty(it.key, it.qty + 1)} disabled={it.qty >= 10} aria-label="Increase"><IconPlus width={12} height={12} /></button>
                      </div>
                      <b>{money(it.price * it.qty, it.prices && Object.fromEntries(Object.entries(it.prices).map(([k, v]) => [k, v * it.qty])))}</b>
                    </div>
                  </div>
                  <button className="mcart__remove" onClick={() => removeFromBag(it.key)} aria-label={`Remove ${it.name}`}><IconClose width={14} height={14} /></button>
                </div>
              ))}
            </div>
            <div className="mcart__foot">
              {money.isINR && (left > 0 ? <p className="mcart__hint">Add {money(left)} more for complimentary delivery</p> : <p className="mcart__hint">Complimentary delivery included</p>)}
              <div className="mcart__sub"><span>Subtotal</span><b>{money.lines(items)}</b></div>
              {!money.isINR && <p className="mcart__note">Charged in Indian rupees at checkout · ₹{subtotal.toLocaleString('en-IN')}</p>}
              <Link to="/checkout" className="btn btn-solid btn-block" onClick={onClose}><IconLock width={14} height={14} /><span className="btn__label">Checkout</span></Link>
              <Link to="/cart" className="mcart__view" onClick={onClose}>View shopping bag</Link>
            </div>
          </>
        )}
      </aside>
    </>
  );
}
