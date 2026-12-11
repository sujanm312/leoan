import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import SiteLayout, { useSite, useSettings } from '../components/SiteLayout.jsx';
import { api } from '../lib/api.js';
import { inr } from '../lib/store.js';
import { sized } from '../lib/img.js';
import { track } from '../lib/pixel.js';
import { statusLabel } from '../lib/orderStatus.js';
import OrderTracker from '../components/OrderTracker.jsx';

export default function OrderDone() {
  const [site] = useSite();
  const settings = useSettings();
  const { id } = useParams();
  const [params] = useSearchParams();
  const [order, setOrder] = useState(null);
  const [err, setErr] = useState('');
  const co = settings?.checkout || {};

  useEffect(() => {
    api.order(id, params.get('token') || '').then((o) => {
      setOrder(o);
      document.title = `Order ${o.number} — LEON`;
      const key = `leon_tracked_${o.number}`;
      if (o.status !== 'pending_payment' && !sessionStorage.getItem(key)) {
        track('Purchase', { value: o.total, currency: 'INR', content_ids: o.lines.map((l) => l.variantId), content_type: 'product' });
        sessionStorage.setItem(key, '1');
      }
    }).catch((e) => setErr(e.message));
  }, [id]); // eslint-disable-line

  return (
    <SiteLayout site={site}>
      <section className="done">
        {err && <p className="page-msg">{err}</p>}
        {order && (
          <>
            <div className="done__head is-in">
              <span className="done__check" aria-hidden="true" />
              <p className="eyebrow">Order {order.number}</p>
              <h1 className="done__title">{co.thankYouTitle || 'Thank you for your order'}{order.customer.name ? `, ${order.customer.name.split(' ')[0]}` : ''}</h1>
              <p className="done__text">{co.thankYouText}</p>
              <p className="done__status">Status: <b>{statusLabel(order.status)}</b>{order.paymentMethod === 'cod' ? ' · Pay on delivery' : order.paymentStatus === 'paid' ? ' · Paid' : ''}</p>
            </div>
            <div style={{ maxWidth: 820, margin: '0 auto 30px' }}>
              <OrderTracker order={order} />
            </div>
            <div className="done__grid">
              <div className="done__box">
                <h2>Your pieces</h2>
                {order.lines.map((l) => (
                  <div className="co__item" key={l.variantId}>
                    <span className="co__thumb">{l.image && <img loading="lazy" decoding="async" src={sized(l.image, 480)} alt="" />}<i>{l.qty}</i></span>
                    <span className="co__iname"><b>{l.name}</b><small>{Object.values(l.options).join(' · ')}</small></span>
                    <span>{inr(l.total)}</span>
                  </div>
                ))}
                <dl className="summary__rows">
                  <div><dt>Subtotal</dt><dd>{inr(order.subtotal)}</dd></div>
                  <div><dt>Delivery</dt><dd>{order.shipping ? inr(order.shipping) : 'Complimentary'}</dd></div>
                  <div className="summary__total"><dt>Total</dt><dd>{inr(order.total)}</dd></div>
                </dl>
              </div>
              <div className="done__box">
                <h2>Delivering to</h2>
                <p>
                  {order.address.recipientName || order.customer.name}
                  {order.address.phone && <> · +91 {order.address.phone}{order.address.phoneVerified && ' ✓'}</>}
                  <br />{order.address.line1}{order.address.line2 && <>, {order.address.line2}</>}
                  <br />{order.address.city}, {order.address.state} {order.address.pincode}<br />India
                </p>
                {order.differentShipping && order.billingAddress && (
                  <>
                    <h2>Billing address</h2>
                    <p>{order.customer.name}<br />{order.billingAddress.line1}{order.billingAddress.line2 && <>, {order.billingAddress.line2}</>}<br />{order.billingAddress.city}, {order.billingAddress.state} {order.billingAddress.pincode}<br />India</p>
                  </>
                )}
                <h2>Confirmation sent to</h2>
                <p>{order.customer.email}</p>
                <Link to="/shop" className="btn btn-outline-dark"><span className="btn__label">Continue shopping</span></Link>
              </div>
            </div>
          </>
        )}
      </section>
    </SiteLayout>
  );
}
