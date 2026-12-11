import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import SiteLayout, { useSite, useSettings } from '../components/SiteLayout.jsx';
import { api } from '../lib/api.js';
import { bag, removeFromBag, setQty, inr } from '../lib/store.js';
import { useMoney } from '../lib/useMoney.js';
import { sized } from '../lib/img.js';
import { IconMinus, IconPlus, IconClose, IconLock, IconArrow } from '../components/Icons.jsx';

export function useQuote(items) {
  const [quote, setQuote] = useState(null);
  const key = JSON.stringify(items.map((i) => [i.variantId, i.qty]));
  useEffect(() => {
    if (!items.length) { setQuote({ lines: [], subtotal: 0, shipping: 0, total: 0, problems: [] }); return; }
    let live = true;
    api.quote(items.map(({ variantId, qty }) => ({ variantId, qty }))).then((q) => live && setQuote(q)).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return quote;
}


export default function Cart() {
  const [site] = useSite();
  const settings = useSettings();
  const items = bag.use();
  const quote = useQuote(items);
  const nav = useNavigate();
  const money = useMoney();
  const c = settings?.cart || {};
  useEffect(() => { document.title = 'Shopping Bag — LEON'; }, []);

  const problem = (variantId) => quote?.problems.find((p) => p.variantId === variantId)?.reason;
  const freeLeft = quote && quote.freeAbove > quote.subtotal ? quote.freeAbove - quote.subtotal : 0;

  return (
    <SiteLayout site={site}>
      <section className="cart">
        <header className="cart__head">
          <p className="eyebrow">LEON</p>
          <h1 className="cart__title">{c.title || 'Your Shopping Bag'}</h1>
          {items.length > 0 && <p className="cart__count">{items.reduce((n, x) => n + x.qty, 0)} {items.length === 1 && items[0].qty === 1 ? 'item' : 'items'}</p>}
        </header>

        {!items.length ? (
          <div className="cart__empty">
            <p>{c.emptyText || 'Your shopping bag is empty.'}</p>
            <Link to="/shop" className="btn btn-solid"><span className="btn__label">Discover our creations</span></Link>
          </div>
        ) : (
          <div className="cart__grid">
            <div className="cart__lines">
              {items.map((it) => {
                const line = quote?.lines.find((l) => l.variantId === it.variantId);
                const err = problem(it.variantId);
                return (
                  <article className="cline" key={it.key}>
                    <Link to={`/product/${it.slug}`} className="cline__img">{it.image && <img loading="lazy" decoding="async" src={sized(it.image, 480)} alt="" />}</Link>
                    <div className="cline__body">
                      <div className="cline__top">
                        <div>
                          <h3 className="cline__name"><Link to={`/product/${it.slug}`}>{it.name}</Link></h3>
                          <p className="cline__opts">{Object.entries(it.options || {}).map(([k, v]) => <span key={k}>{k}: {v}</span>)}</p>
                          {line?.sku && <p className="cline__ref">Ref. {line.sku}</p>}
                        </div>
                        <button className="cline__remove" onClick={() => removeFromBag(it.key)} aria-label={`Remove ${it.name}`}><IconClose width={16} height={16} /></button>
                      </div>
                      <div className="cline__bottom">
                        <div className="qty" aria-label="Quantity">
                          <button onClick={() => setQty(it.key, it.qty - 1)} disabled={it.qty <= 1} aria-label="Decrease"><IconMinus width={14} height={14} /></button>
                          <span>{it.qty}</span>
                          <button onClick={() => setQty(it.key, it.qty + 1)} disabled={it.qty >= 10} aria-label="Increase"><IconPlus width={14} height={14} /></button>
                        </div>
                        <p className="cline__price">{money(line ? line.total : it.price * it.qty, it.prices && Object.fromEntries(Object.entries(it.prices).map(([k, v]) => [k, v * it.qty])))}</p>
                      </div>
                      {err && <p className="cline__err">{err}</p>}
                    </div>
                  </article>
                );
              })}
              {c.note && <p className="cart__note">{c.note}</p>}
            </div>

            <aside className="summary">
              <h2 className="summary__title">Order summary</h2>
              <dl className="summary__rows">
                <div><dt>Subtotal</dt><dd>{quote ? money.lines(items) : '—'}</dd></div>
                <div><dt>Delivery</dt><dd>{!quote ? '—' : quote.shipping ? money(quote.shipping) : 'Complimentary'}</dd></div>
                <div className="summary__total"><dt>Total</dt><dd>{quote ? money.lines(items, quote.shipping) : '—'}</dd></div>
              </dl>
              {!money.isINR && quote && <p className="summary__hint">Your order is charged in Indian rupees: {inr(quote.total)}. We currently deliver within India.</p>}
              {freeLeft > 0 && money.isINR && <p className="summary__hint">Add {inr(freeLeft)} more for complimentary delivery.</p>}
              <p className="summary__tax">Inclusive of all taxes</p>
              <button className="btn btn-solid btn-block" disabled={!quote || quote.problems.length > 0} onClick={() => nav('/checkout')}>
                <IconLock width={15} height={15} /><span className="btn__label">Proceed to checkout</span>
              </button>
              {quote?.problems.length > 0 && <p className="cline__err">Please update the highlighted pieces to continue.</p>}
              <Link to="/shop" className="summary__continue">Continue shopping <IconArrow /></Link>
              <ul className="summary__perks">
                <li>Secure payment — UPI, cards, net banking</li>
                <li>7-day returns · Lifetime support</li>
                <li>Complimentary gift packaging</li>
              </ul>
            </aside>
          </div>
        )}
      </section>
    </SiteLayout>
  );
}
