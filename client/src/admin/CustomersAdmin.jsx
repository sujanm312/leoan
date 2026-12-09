import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api.js';
import { inr } from '../lib/store.js';

const csv = (rows) => rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
const download = (name, text) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

export default function CustomersAdmin({ onAuthError }) {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('customers');
  const [q, setQ] = useState('');
  useEffect(() => { api.adminCustomers().then(setData).catch((e) => { if (e.status === 401) onAuthError(); }); }, []); // eslint-disable-line

  const rows = useMemo(() => (data?.customers || []).filter((c) => !q || `${c.name} ${c.email} ${c.phone}`.toLowerCase().includes(q.toLowerCase())), [data, q]);
  const subs = useMemo(() => (data?.subscribers || []).filter((s) => !q || `${s.email} ${s.name} ${s.phone}`.toLowerCase().includes(q.toLowerCase())), [data, q]);
  const date = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <div>
      <div className="ad-toolbar">
        <div className="a-seg">
          <button className={tab === 'customers' ? 'on' : ''} onClick={() => setTab('customers')}>Customers ({data?.customers.length ?? '…'})</button>
          <button className={tab === 'subs' ? 'on' : ''} onClick={() => setTab('subs')}>Newsletter ({data?.subscribers.length ?? '…'})</button>
        </div>
        <input className="f-input" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="a-btn" disabled={!data} onClick={() => (tab === 'customers'
          ? download('leon-customers.csv', csv([['Name', 'Email', 'Phone', 'Phone verified', 'Joined', 'Last login', 'Orders', 'Spent', 'Pieces in bag', 'Bag value', 'Wish list', 'Newsletter'], ...rows.map((c) => [c.name, c.email, c.phone, c.phoneVerified ? 'yes' : 'no', c.createdAt, c.lastLoginAt || '', c.orders, c.spent, c.inCart, c.cartValue, c.inWishlist, c.subscribed ? 'yes' : 'no'])]))
          : download('leon-newsletter.csv', csv([['Email', 'Name', 'Mobile', 'Signed up from', 'Date', 'Status'], ...subs.map((s) => [s.email, s.name, s.phone, s.source, s.at, s.status || 'subscribed'])])))}>Export CSV</button>
      </div>
      <div className="ad-card ad-table">
        {tab === 'customers' ? (
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Mobile</th><th>Joined</th><th>Orders</th><th className="r">Spent</th><th>Bag</th><th>Wish list</th><th>Newsletter</th></tr></thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td><b>{c.name}</b></td>
                  <td><a href={`mailto:${c.email}`}>{c.email}</a></td>
                  <td>+91 {c.phone} {c.phoneVerified && <span className="pill pill--green">verified</span>}</td>
                  <td>{date(c.createdAt)}</td>
                  <td>{c.orders}</td>
                  <td className="r">{inr(c.spent)}</td>
                  <td>{c.inCart ? <>{c.inCart} · {inr(c.cartValue)}</> : '—'}</td>
                  <td>{c.inWishlist || '—'}</td>
                  <td>{c.subscribed ? <span className="pill pill--green">yes</span> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table>
            <thead><tr><th>Email</th><th>Name</th><th>Mobile</th><th>Signed up from</th><th>Date</th></tr></thead>
            <tbody>{subs.map((s) => <tr key={s.email}><td><a href={`mailto:${s.email}`}>{s.email}</a></td><td>{s.name || <small>no account</small>}</td><td>{s.phone ? `+91 ${s.phone}` : '—'}</td><td>{s.source}</td><td>{date(s.at)}</td></tr>)}</tbody>
          </table>
        )}
        {data && !(tab === 'customers' ? rows : subs).length && <p className="ad-empty">Nothing here yet.</p>}
      </div>
    </div>
  );
}

export function SecurityPage({ onStatus }) {
  const [username, setUsername] = useState('');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.adminAccount().then((a) => setUsername(a.username)).catch(() => {}); }, []);

  const save = async (e) => {
    e.preventDefault(); setErr('');
    if (next && next !== again) return setErr('The two new passwords do not match');
    setBusy(true);
    try {
      const r = await api.saveAdminAccount({ currentPassword: current, username, newPassword: next || undefined });
      setUsername(r.username); setCurrent(''); setNext(''); setAgain('');
      onStatus('Login details updated ✓');
    } catch (e2) { setErr(e2.message); }
    setBusy(false);
  };

  return (
    <form className="ad-card ad-form" onSubmit={save} autoComplete="off">
      <div className="fields">
        <label className="f"><span className="f-label">Admin ID</span><input className="f-input" value={username} onChange={(e) => setUsername(e.target.value)} /></label>
        <label className="f"><span className="f-label">New password (leave empty to keep the current one)</span><input className="f-input" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></label>
        <label className="f"><span className="f-label">Repeat new password</span><input className="f-input" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} /></label>
        <label className="f"><span className="f-label">Current password (required to save)</span><input className="f-input" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} /></label>
        {err && <p className="a-err">{err}</p>}
      </div>
      <div className="ad-form__foot"><button className="a-btn a-btn--primary" disabled={busy || !current}>Update login details</button></div>
    </form>
  );
}
