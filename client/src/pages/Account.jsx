import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SiteLayout, { useSite } from '../components/SiteLayout.jsx';
import AccountForm from '../components/AccountForm.jsx';
import PhoneVerify from '../components/PhoneVerify.jsx';
import { useAccount, signOut, refreshAccount } from '../lib/account.js';
import { api } from '../lib/api.js';
import { inr } from '../lib/store.js';
import { sized } from '../lib/img.js';

const STATUS = { pending_payment: 'Awaiting payment', confirmed: 'Confirmed', processing: 'Being prepared', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled', refunded: 'Refunded', payment_failed: 'Payment failed' };

export default function Account() {
  const [site] = useSite();
  const { customer, loaded } = useAccount();
  const [orders, setOrders] = useState(null);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [changePhone, setChangePhone] = useState(false);
  const [newPhone, setNewPhone] = useState('');
  const [phoneToken, setPhoneToken] = useState('');
  const [saved, setSaved] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => { document.title = 'My Account — LEON'; }, []);
  useEffect(() => {
    if (!customer) return;
    setName(customer.name);
    setNewPhone(customer.phone);
    setPhoneToken('');
    setChangePhone(false);
    api.me().then((d) => setOrders(d.orders)).catch(() => setOrders([]));
  }, [customer?.id]); // eslint-disable-line

  const saveProfile = async () => {
    setErr(''); setSaved('');
    try {
      const body = { name };
      if (password) body.password = password;
      if (changePhone && phoneToken && newPhone) {
        body.phone = newPhone;
        body.phoneToken = phoneToken;
      }
      await api.updateMe(body);
      await refreshAccount();
      setPassword('');
      setChangePhone(false);
      setPhoneToken('');
      setSaved('Saved ✓');
    } catch (e) { setErr(e.message); }
  };

  const canSave = customer && (
    (name.trim() !== customer.name && name.trim().length >= 2)
    || password.length >= 6
    || (changePhone && !!phoneToken)
  );

  return (
    <SiteLayout site={site}>
      <section className="cart acctpage">
        <header className="cart__head">
          <p className="eyebrow">LEON</p>
          <h1 className="cart__title">{customer ? `Welcome, ${customer.name.split(' ')[0]}` : 'My Account'}</h1>
        </header>
        {!loaded ? null : !customer ? (
          <div className="acctpage__form"><AccountForm intro="Create your LEON account to order, follow your deliveries and save your wish list." /></div>
        ) : (
          <div className="acctpage__grid">
            <div className="done__box">
              <h2>My orders</h2>
              {!orders ? <p>Loading…</p> : !orders.length ? <p>You have not placed an order yet. <Link to="/shop" className="u">Discover our creations</Link></p> : orders.map((o) => (
                <Link key={o.id} to={`/order/${o.id}?token=${o.token}`} className="acctorder">
                  <span className="co__thumb">{o.lines[0]?.image && <img src={sized(o.lines[0].image, 480)} alt="" />}</span>
                  <span className="acctorder__meta"><b>{o.number}</b><small>{new Date(o.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} · {STATUS[o.status] || o.status}</small></span>
                  <span>{inr(o.total)}</span>
                </Link>
              ))}
            </div>
            <div className="done__box">
              <h2>My details</h2>
              <label className="cf has-value"><input value={name} onChange={(e) => { setName(e.target.value); setSaved(''); }} placeholder=" " /><span className="cf__label">Full name</span></label>
              <p>{customer.email}<br />+91 {customer.phone} {customer.phoneVerified ? <span className="acct__ok">✓ verified</span> : <span className="acct__warn">Not verified</span>}</p>

              {(!customer.phoneVerified || changePhone) ? (
                <div className="co__verify">
                  <PhoneVerify
                    label={changePhone ? 'New mobile number' : 'Verify mobile number'}
                    name="acctPhone"
                    value={changePhone ? newPhone : customer.phone}
                    readOnlyPhone={!changePhone}
                    onChange={setNewPhone}
                    verifiedToken={phoneToken}
                    onVerified={async (tok, p) => {
                      setPhoneToken(tok);
                      if (!changePhone && tok) {
                        try { await api.verifyAccountPhone({ phone: customer.phone, phoneToken: tok }); await refreshAccount(); setSaved('Mobile verified ✓'); } catch (e) { setErr(e.message); }
                      } else if (changePhone && p) setNewPhone(p);
                    }}
                    purpose="verify"
                  />
                </div>
              ) : (
                <button type="button" className="acct__link acct__link--left" onClick={() => { setChangePhone(true); setNewPhone(''); setPhoneToken(''); }}>Change mobile number</button>
              )}

              <label className={`cf ${password ? 'has-value' : ''}`} style={{ marginTop: 14 }}>
                <input type="password" value={password} onChange={(e) => { setPassword(e.target.value); setSaved(''); }} placeholder=" " autoComplete="new-password" />
                <span className="cf__label">{customer.hasPassword ? 'New password (optional)' : 'Set a password (min 6 chars)'}</span>
              </label>

              {err && <p className="co__msg">{err}</p>}
              <button className="btn btn-outline-dark" disabled={!canSave} onClick={saveProfile}>
                <span className="btn__label">{saved || 'Save'}</span>
              </button>
              <button className="acct__link" onClick={signOut}>Log out</button>
            </div>
          </div>
        )}
      </section>
    </SiteLayout>
  );
}
