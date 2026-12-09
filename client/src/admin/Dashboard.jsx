import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { inr } from '../lib/store.js';
import { Pill } from './OrdersAdmin.jsx';

export default function Dashboard({ go, settings, home }) {
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  useEffect(() => {
    api.adminOrders().then(setOrders).catch(() => {});
    api.adminProducts().then(setProducts).catch(() => {});
  }, []);

  const counted = orders.filter((o) => ['confirmed', 'processing', 'shipped', 'delivered'].includes(o.status));
  const revenue = counted.reduce((s, o) => s + o.total, 0);
  const today = new Date().toDateString();
  const todays = counted.filter((o) => new Date(o.createdAt).toDateString() === today);
  const toShip = orders.filter((o) => ['confirmed', 'processing'].includes(o.status));
  const low = products.flatMap((p) => p.variants.filter((v) => Number(v.stock) <= 1).map((v) => ({ p, v })));

  const rz = settings?.payments?.razorpay;
  const checklist = [
    ['Online payments connected', !!(rz?.enabled && rz?.keyId), 'payments'],
    ['Meta Pixel added', !!settings?.integrations?.metaPixelId, 'marketing'],
    ['Instagram feed connected', !!settings?.instagram?.accessToken, 'instagram'],
    ['Social links set to your own pages', (home?.footer?.social || []).some((s) => s.enabled && s.platform !== 'whatsapp' && /^https?:\/\/[^/]+\/[^/?#]+/.test(s.url)), 'social'],
    ['Hero video replaced with LEON’s own film', !/eoy-film/.test(home?.sections?.[0]?.videoDesktop || ''), 'home'],
  ];

  return (
    <div className="ad-dash">
      <div className="ad-stats">
        <div className="ad-stat"><span>Revenue</span><b>{inr(revenue)}</b><small>{counted.length} confirmed orders</small></div>
        <div className="ad-stat"><span>Today</span><b>{inr(todays.reduce((s, o) => s + o.total, 0))}</b><small>{todays.length} orders</small></div>
        <div className="ad-stat ad-stat--action" onClick={() => go('orders')}><span>To prepare & ship</span><b>{toShip.length}</b><small>Open orders →</small></div>
        <div className="ad-stat ad-stat--action" onClick={() => go('products')}><span>Products</span><b>{products.filter((p) => p.status === 'active').length}</b><small>{low.length} variants low on stock</small></div>
      </div>

      <div className="ad-dash__grid">
        <div className="ad-card">
          <div className="ad-card__head"><h3>Recent orders</h3><button className="a-link" onClick={() => go('orders')}>View all</button></div>
          {orders.slice(0, 6).map((o) => (
            <div className="ad-row" key={o.id}><b>{o.number}</b><span>{o.customer.name}</span><Pill s={o.status} /><span className="r">{inr(o.total)}</span></div>
          ))}
          {!orders.length && <p className="ad-empty">No orders yet.</p>}
        </div>
        <div className="ad-card">
          <div className="ad-card__head"><h3>Store setup</h3></div>
          {checklist.map(([label, done, page]) => (
            <button key={label} className={`ad-check ${done ? 'is-done' : ''}`} onClick={() => go(page)}>
              <span className="ad-check__box">{done ? '✓' : ''}</span>{label}<span className="r">{done ? '' : 'Set up →'}</span>
            </button>
          ))}
        </div>
        {low.length > 0 && (
          <div className="ad-card">
            <div className="ad-card__head"><h3>Low stock</h3></div>
            {low.slice(0, 8).map(({ p, v }) => (
              <div className="ad-row" key={v.id}><b>{p.name}</b><span>{Object.values(v.options).join(' · ')}</span><span className="r">{v.stock} left</span></div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
