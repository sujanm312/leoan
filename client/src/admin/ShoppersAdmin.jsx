import { Fragment, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api.js';
import { inr } from '../lib/store.js';
import { sized } from '../lib/img.js';

const csv = (rows) => rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
const download = (name, text) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const when = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');
const ago = (d) => {
  if (!d) return '';
  const m = Math.round((Date.now() - new Date(d)) / 60000);
  if (m < 60) return `${Math.max(1, m)} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} days ago`;
};
const opts = (o) => Object.values(o || {}).join(' · ');
const ACTION = {
  cart_add: ['Added to bag', 'pill--green'], cart_qty: ['Changed quantity', ''], cart_remove: ['Removed from bag', 'pill--red'],
  wish_add: ['Added to wish list', 'pill--gold'], wish_remove: ['Removed from wish list', ''],
  order: ['Placed an order', 'pill--green'], paid: ['Paid', 'pill--green'], signup: ['Created account', ''], login: ['Logged in', ''], newsletter: ['Joined newsletter', 'pill--gold'],
};
const wa = (phone, name, items) => `https://wa.me/91${phone}?text=${encodeURIComponent(`Hello ${name.split(' ')[0]}, this is LEON. We noticed ${items} waiting in your bag — may we help you complete your order?`)}`;

/*
  Who has what in their bag and wish list right now (with name, mobile and email), the most wanted pieces,
  and the full history of every add / remove / order — kept in MySQL for good.
*/
export default function ShoppersAdmin({ onAuthError }) {
  const [tab, setTab] = useState('bags');
  const [data, setData] = useState(null);
  const [log, setLog] = useState(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState('');
  const [personLog, setPersonLog] = useState({});
  const fail = (e) => { if (e.status === 401) onAuthError(); };

  const load = () => { api.adminShoppers().then(setData).catch(fail); api.adminActivity().then(setLog).catch(fail); };
  useEffect(load, []); // eslint-disable-line

  const match = (x) => !q || `${x.name} ${x.email} ${x.phone}`.toLowerCase().includes(q.toLowerCase());
  const bags = useMemo(() => (data?.shoppers || []).filter((s) => s.cart.length && match(s)), [data, q]); // eslint-disable-line
  const wishes = useMemo(() => (data?.shoppers || []).filter((s) => s.wishlist.length && match(s)), [data, q]); // eslint-disable-line
  const events = useMemo(() => (log || []).filter((e) => !q || `${e.customer?.name} ${e.customer?.email} ${e.customer?.phone} ${e.name} ${e.detail}`.toLowerCase().includes(q.toLowerCase())), [log, q]);
  const bagTotal = bags.reduce((s, x) => s + x.cartValue, 0);

  const toggle = (id) => {
    setOpen(open === id ? '' : id);
    if (open !== id && !personLog[id]) api.adminActivity(id).then((r) => setPersonLog((m) => ({ ...m, [id]: r }))).catch(fail);
  };

  const exportNow = () => {
    if (tab === 'bags') download('leon-bags.csv', csv([['Name', 'Mobile', 'Email', 'Product', 'Options', 'Qty', 'Price', 'Added', 'Last change'], ...bags.flatMap((s) => s.cart.map((c) => [s.name, s.phone, s.email, c.name, opts(c.options), c.qty, c.price, c.addedAt, c.updatedAt]))]));
    else if (tab === 'wish') download('leon-wishlists.csv', csv([['Name', 'Mobile', 'Email', 'Product', 'Price', 'Added'], ...wishes.flatMap((s) => s.wishlist.map((w) => [s.name, s.phone, s.email, w.name, w.price, w.addedAt]))]));
    else if (tab === 'popular') download('leon-most-wanted.csv', csv([['Product', 'In bags', 'In wish lists'], ...(data?.popular || []).map((p) => [p.name, p.inCarts, p.inWishlists])]));
    else download('leon-activity.csv', csv([['When', 'Name', 'Mobile', 'Email', 'Action', 'Product', 'Qty', 'Detail'], ...events.map((e) => [e.at, e.customer?.name, e.customer?.phone, e.customer?.email, ACTION[e.action]?.[0] || e.action, e.name, e.qty || '', e.detail])]));
  };

  const person = (s) => (
    <div className="shp-who">
      <b>{s.name}</b>
      <span><a href={`tel:+91${s.phone}`}>+91 {s.phone}</a> · <a href={`mailto:${s.email}`}>{s.email}</a></span>
    </div>
  );
  const history = (id) => (
    <tr className="shp-hist"><td colSpan={6}>
      {!personLog[id] ? 'Loading history…' : !personLog[id].length ? 'No history yet.' : (
        <ul>{personLog[id].map((e) => <li key={e.id}><time>{when(e.at)}</time><span className={`pill ${ACTION[e.action]?.[1] || ''}`}>{ACTION[e.action]?.[0] || e.action}</span>{e.name} {e.qty ? `× ${e.qty}` : ''} <small>{e.detail}</small></li>)}</ul>
      )}
    </td></tr>
  );

  return (
    <div>
      <div className="shp-stats">
        <div className="ad-card"><small>Customers with a bag</small><b>{data ? data.shoppers.filter((s) => s.cart.length).length : '…'}</b></div>
        <div className="ad-card"><small>Value waiting in bags</small><b>{data ? inr(data.shoppers.reduce((s, x) => s + x.cartValue, 0)) : '…'}</b></div>
        <div className="ad-card"><small>Customers with a wish list</small><b>{data ? data.shoppers.filter((s) => s.wishlist.length).length : '…'}</b></div>
        <div className="ad-card"><small>Most wanted</small><b className="shp-top">{data?.popular?.[0]?.name || '—'}</b></div>
      </div>

      <div className="ad-toolbar">
        <div className="a-seg">
          <button className={tab === 'bags' ? 'on' : ''} onClick={() => setTab('bags')}>In bags ({data ? data.shoppers.filter((s) => s.cart.length).length : '…'})</button>
          <button className={tab === 'wish' ? 'on' : ''} onClick={() => setTab('wish')}>Wish lists ({data ? data.shoppers.filter((s) => s.wishlist.length).length : '…'})</button>
          <button className={tab === 'popular' ? 'on' : ''} onClick={() => setTab('popular')}>Most wanted</button>
          <button className={tab === 'log' ? 'on' : ''} onClick={() => setTab('log')}>Activity history</button>
        </div>
        <input className="f-input" placeholder="Search name, mobile, email…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="a-btn" onClick={load}>Refresh</button>
        <button className="a-btn" disabled={!data} onClick={exportNow}>Export CSV</button>
      </div>

      <div className="ad-card ad-table">
        {tab === 'bags' && (
          <table>
            <thead><tr><th>Customer</th><th>In the bag</th><th className="r">Value</th><th>Last change</th><th /><th /></tr></thead>
            <tbody>
              {bags.map((s) => (
                <Fragment key={s.customerId}>
                  <tr>
                    <td>{person(s)}</td>
                    <td><div className="shp-items">{s.cart.map((c) => (
                      <span key={c.slug + opts(c.options)} className="shp-item" title={`Added ${when(c.addedAt)}`}>
                        {c.image && <img src={sized(c.image, 120)} alt="" />}<span><b>{c.name}</b><small>{opts(c.options)} · × {c.qty}</small></span>
                      </span>))}</div></td>
                    <td className="r"><b>{inr(s.cartValue)}</b></td>
                    <td>{ago(s.lastActivity)}<br /><small>{when(s.lastActivity)}</small></td>
                    <td>{s.phone && <a className="a-btn a-btn--sm" href={wa(s.phone, s.name, s.cart.map((c) => c.name).join(', '))} target="_blank" rel="noreferrer">WhatsApp</a>}</td>
                    <td><button className="a-btn a-btn--sm" onClick={() => toggle(s.customerId)}>{open === s.customerId ? 'Hide' : 'History'}</button></td>
                  </tr>
                  {open === s.customerId && history(s.customerId)}
                </Fragment>
              ))}
            </tbody>
            {bags.length > 0 && <tfoot><tr><td colSpan={2}>{bags.length} customers</td><td className="r"><b>{inr(bagTotal)}</b></td><td colSpan={3} /></tr></tfoot>}
          </table>
        )}

        {tab === 'wish' && (
          <table>
            <thead><tr><th>Customer</th><th>Wish list</th><th>Last added</th><th /></tr></thead>
            <tbody>
              {wishes.map((s) => (
                <Fragment key={s.customerId}>
                  <tr>
                    <td>{person(s)}</td>
                    <td><div className="shp-items">{s.wishlist.map((w) => (
                      <span key={w.slug} className="shp-item" title={`Added ${when(w.addedAt)}`}>
                        {w.image && <img src={sized(w.image, 120)} alt="" />}<span><b>{w.name}</b><small>{inr(w.price)}</small></span>
                      </span>))}</div></td>
                    <td>{ago(s.wishlist.reduce((m, w) => (String(w.addedAt) > String(m) ? w.addedAt : m), ''))}</td>
                    <td><button className="a-btn a-btn--sm" onClick={() => toggle(s.customerId)}>{open === s.customerId ? 'Hide' : 'History'}</button></td>
                  </tr>
                  {open === s.customerId && history(s.customerId)}
                </Fragment>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'popular' && (
          <table>
            <thead><tr><th>Product</th><th className="r">In bags</th><th className="r">In wish lists</th></tr></thead>
            <tbody>{(data?.popular || []).map((p) => (
              <tr key={p.slug}><td><span className="shp-item">{p.image && <img src={sized(p.image, 120)} alt="" />}<b>{p.name}</b></span></td><td className="r">{p.inCarts}</td><td className="r">{p.inWishlists}</td></tr>
            ))}</tbody>
          </table>
        )}

        {tab === 'log' && (
          <table>
            <thead><tr><th>When</th><th>Customer</th><th>What happened</th><th>Product</th></tr></thead>
            <tbody>{events.map((e) => (
              <tr key={e.id}>
                <td><small>{when(e.at)}</small></td>
                <td>{e.customer ? <div className="shp-who"><b>{e.customer.name}</b><span>+91 {e.customer.phone} · {e.customer.email}</span></div> : <small>{e.detail || 'Visitor'}</small>}</td>
                <td><span className={`pill ${ACTION[e.action]?.[1] || ''}`}>{ACTION[e.action]?.[0] || e.action}</span></td>
                <td>{e.name} {e.qty ? `× ${e.qty}` : ''} {e.customer && e.detail && <small> · {e.detail}</small>}</td>
              </tr>
            ))}</tbody>
          </table>
        )}

        {data && ((tab === 'bags' && !bags.length) || (tab === 'wish' && !wishes.length) || (tab === 'popular' && !data.popular.length) || (tab === 'log' && !events.length)) && <p className="ad-empty">Nothing here yet.</p>}
      </div>
    </div>
  );
}
