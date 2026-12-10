import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api.js';
import { inr } from '../lib/store.js';
import { sized } from '../lib/img.js';

import { ORDER_STATUS_META, statusLabel, statusTone } from '../lib/orderStatus.js';

export const STATUS = Object.fromEntries(Object.entries(ORDER_STATUS_META).map(([k, v]) => [k, [v.label, v.tone]]));
export const Pill = ({ s }) => <span className={`pill pill--${statusTone(s)}`}>{statusLabel(s)}</span>;
const QUICK_STATUSES = ['confirmed', 'in_progress', 'in_making', 'out_for_delivery', 'delivered'];
const when = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export default function OrdersAdmin({ onAuthError }) {
  const [orders, setOrders] = useState(null);
  const [filter, setFilter] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => api.adminOrders().then(setOrders).catch((e) => { if (e.status === 401) onAuthError(); });
  useEffect(() => { load(); }, []); // eslint-disable-line

  const shown = useMemo(() => (orders || []).filter((o) => (!filter || o.status === filter)
    && (!q || `${o.number} ${o.customer.name} ${o.customer.email} ${o.customer.phone}`.toLowerCase().includes(q.toLowerCase()))), [orders, filter, q]);

  const save = async (patch) => {
    setBusy(true);
    try { const o = await api.updateOrder(open.id, patch); setOpen(o); load(); } finally { setBusy(false); }
  };

  return (
    <div className="ad-orders">
      <div className="ad-toolbar">
        <input className="f-input" placeholder="Search order no., name, email, phone…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="f-input" value={filter} onChange={(e) => setFilter(e.target.value)} style={{ maxWidth: 220 }}>
          <option value="">All statuses</option>
          {Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      <div className="ad-card ad-table">
        <table>
          <thead><tr><th>Order</th><th>Date</th><th>Customer</th><th>Items</th><th>Payment</th><th>Status</th><th className="r">Total</th></tr></thead>
          <tbody>
            {shown.map((o) => (
              <tr key={o.id} onClick={() => setOpen(o)} className={open?.id === o.id ? 'on' : ''}>
                <td><b>{o.number}</b></td>
                <td>{when(o.createdAt)}</td>
                <td>{o.customer.name}<small>{o.customer.phone}</small></td>
                <td>{o.lines.reduce((n, l) => n + l.qty, 0)}</td>
                <td>{o.paymentMethod === 'cod' ? 'Cash on delivery' : o.payment?.status === 'paid' ? 'Paid online' : 'Online — ' + (o.payment?.status || 'pending')}</td>
                <td><Pill s={o.status} /></td>
                <td className="r">{inr(o.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {orders && !shown.length && <p className="ad-empty">{orders.length ? 'No orders match.' : 'No orders yet. They will appear here as soon as customers check out.'}</p>}
        {!orders && <p className="ad-empty">Loading…</p>}
      </div>

      {open && (
        <div className="ad-drawer" onClick={() => setOpen(null)}>
          <aside className="ad-drawer__panel" onClick={(e) => e.stopPropagation()}>
            <div className="ad-drawer__head">
              <div><h2>{open.number}</h2><small>{when(open.createdAt)}</small></div>
              <button className="a-icon-btn" onClick={() => setOpen(null)} aria-label="Close">✕</button>
            </div>
            <div className="ad-drawer__body">
              <div className="f">
                <label className="f-label">Order status</label>
                <select className="f-input" value={open.status} disabled={busy} onChange={(e) => save({ status: e.target.value })}>
                  {Object.entries(ORDER_STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
                <div className="ad-quick-status">
                  {QUICK_STATUSES.map((k) => (
                    <button key={k} type="button" disabled={busy || open.status === k} className={`a-btn a-btn--sm ${open.status === k ? 'is-on' : 'a-btn--ghost'}`} onClick={() => save({ status: k })}>
                      {statusLabel(k)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="f">
                <label className="f-label">Tracking number / link</label>
                <div className="f-row">
                  <input className="f-input" defaultValue={open.tracking || ''} id="trk" />
                  <button className="a-btn" disabled={busy} onClick={() => save({ tracking: document.getElementById('trk').value })}>Save</button>
                </div>
              </div>
              <h3>Customer</h3>
              <p>{open.customer.name}<br /><a href={`mailto:${open.customer.email}`}>{open.customer.email}</a><br /><a href={`tel:${open.customer.phone}`}>{open.customer.phone}</a>
                {' · '}<a href={`https://wa.me/${open.customer.phone.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}`} target="_blank" rel="noreferrer">WhatsApp</a></p>
              <h3>Deliver to</h3>
              <p>
                {open.address.recipientName && <><b>{open.address.recipientName}</b><br /></>}
                {open.address.phone && <>Mobile: {open.address.phone} {open.address.phoneVerified ? '✓' : ''}<br /></>}
                {open.address.line1}{open.address.line2 && <>, {open.address.line2}</>}<br />{open.address.city}, {open.address.state} {open.address.pincode}
              </p>
              {open.differentShipping && open.billingAddress && (
                <>
                  <h3>Billing address</h3>
                  <p>{open.billingAddress.line1}{open.billingAddress.line2 && <>, {open.billingAddress.line2}</>}<br />{open.billingAddress.city}, {open.billingAddress.state} {open.billingAddress.pincode}</p>
                </>
              )}
              {open.note && <><h3>Customer note</h3><p>{open.note}</p></>}
              <h3>Items</h3>
              {open.lines.map((l) => (
                <div className="ad-line" key={l.variantId}>
                  {l.image && <img src={sized(l.image, 480)} alt="" />}
                  <span><b>{l.name}</b><small>{Object.values(l.options).join(' · ')} · {l.sku}</small></span>
                  <span>{l.qty} × {inr(l.price)}</span>
                </div>
              ))}
              <dl className="ad-totals">
                <div><dt>Subtotal</dt><dd>{inr(open.subtotal)}</dd></div>
                <div><dt>Delivery</dt><dd>{open.shipping ? inr(open.shipping) : 'Free'}</dd></div>
                <div><dt><b>Total</b></dt><dd><b>{inr(open.total)}</b></dd></div>
              </dl>
              <h3>Payment</h3>
              <p>{open.paymentMethod === 'cod' ? 'Cash on delivery' : 'Razorpay'} — {open.payment?.status}
                {open.payment?.razorpayPaymentId && <><br /><small>Payment ID: {open.payment.razorpayPaymentId}</small></>}
                {open.payment?.razorpayOrderId && <><br /><small>Razorpay order: {open.payment.razorpayOrderId}</small></>}
                {open.payment?.error && <><br /><small className="danger">{open.payment.error}</small></>}</p>
              <div className="f">
                <label className="f-label">Private note (only admins see this)</label>
                <textarea className="f-input" rows={3} defaultValue={open.adminNote || ''} id="anote" />
                <button className="a-btn" disabled={busy} onClick={() => save({ adminNote: document.getElementById('anote').value })}>Save note</button>
              </div>
              <h3>History</h3>
              <ul className="ad-history">{(open.history || []).map((h, i) => <li key={i}><Pill s={h.status} /> {when(h.at)}</li>)}</ul>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
