import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SiteLayout, { useSite } from '../components/SiteLayout.jsx';
import AccountForm from '../components/AccountForm.jsx';
import PhoneVerify from '../components/PhoneVerify.jsx';
import OrderTracker from '../components/OrderTracker.jsx';
import { useAccount, signOut, refreshAccount } from '../lib/account.js';
import { api } from '../lib/api.js';
import { inr } from '../lib/store.js';
import { sized } from '../lib/img.js';
import { INDIAN_STATES, isActiveOrder, statusLabel, statusTone } from '../lib/orderStatus.js';

const fmtDate = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const emptyAddr = (customer) => ({
  id: '', label: 'Home', name: customer?.name || '', phone: customer?.phone || '',
  phoneToken: '', line1: '', line2: '', city: '', state: '', pincode: '', isDefault: !(customer?.addresses?.length),
});

export default function Account() {
  const [site] = useSite();
  const { customer, loaded } = useAccount();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState(() => params.get('tab') || 'overview');
  const [orders, setOrders] = useState(null);

  // Order history filter & Track order state
  const [histFilter, setHistFilter] = useState('all');
  const [trackQuery, setTrackQuery] = useState('');
  const [trackPhone, setTrackPhone] = useState('');
  const [tracked, setTracked] = useState(null);
  const [trackBusy, setTrackBusy] = useState(false);
  const [trackErr, setTrackErr] = useState('');

  // Address book form state
  const [addrForm, setAddrForm] = useState(null);
  const [addrBusy, setAddrBusy] = useState(false);
  const [addrErr, setAddrErr] = useState('');

  // Profile form state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [changePhone, setChangePhone] = useState(false);
  const [newPhone, setNewPhone] = useState('');
  const [phoneToken, setPhoneToken] = useState('');
  const [saved, setSaved] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => { document.title = customer ? 'My Dashboard — LEON' : 'My Account — LEON'; }, [customer?.id]);
  useEffect(() => {
    if (!customer) { setOrders(null); return; }
    setName(customer.name);
    setEmail(customer.email);
    setNewPhone(customer.phone);
    setPhoneToken('');
    setChangePhone(false);
    api.me().then((d) => {
      const list = d.orders || [];
      setOrders(list);
      if (list.length && !tracked) setTracked(list[0]);
    }).catch(() => setOrders([]));
  }, [customer?.id]); // eslint-disable-line

  const openTab = (next) => {
    setTab(next);
    setParams(next === 'overview' ? {} : { tab: next }, { replace: true });
  };

  const activeOrders = useMemo(() => (orders || []).filter((o) => isActiveOrder(o.status)), [orders]);
  const totalPieces = useMemo(() => (orders || []).reduce((n, o) => n + o.lines.reduce((m, l) => m + l.qty, 0), 0), [orders]);
  const orderedProducts = useMemo(() => {
    const map = new Map();
    for (const o of (orders || [])) {
      for (const l of (o.lines || [])) {
        const key = `${l.slug}:${l.variantId}`;
        const prev = map.get(key);
        if (prev) {
          prev.qty += l.qty;
          prev.orderCount += 1;
        } else {
          map.set(key, {
            key, slug: l.slug, name: l.name, image: l.image,
            options: Object.values(l.options || {}).join(' · '),
            price: l.price, qty: l.qty, orderCount: 1, lastDate: o.createdAt,
          });
        }
      }
    }
    return [...map.values()];
  }, [orders]);

  const filteredHistory = useMemo(() => {
    const list = orders || [];
    if (histFilter === 'active') return list.filter((o) => isActiveOrder(o.status));
    if (histFilter === 'delivered') return list.filter((o) => o.status === 'delivered');
    if (histFilter === 'cancelled') return list.filter((o) => ['cancelled', 'refunded', 'payment_failed'].includes(o.status));
    return list;
  }, [orders, histFilter]);

  const handleTrackSearch = async (e) => {
    e.preventDefault();
    setTrackErr('');
    const num = trackQuery.trim();
    if (!num) { setTrackErr('Please enter an order number (e.g. LEON-1001)'); return; }
    setTrackBusy(true);
    try {
      const o = await api.trackOrder(num, trackPhone.trim());
      setTracked(o);
    } catch (er) {
      setTrackErr(er.message);
    }
    setTrackBusy(false);
  };

  const jumpToTrack = (o) => {
    setTracked(o);
    setTrackQuery(o.number);
    setTrackErr('');
    openTab('track');
  };

  const addrNeedsOtp = addrForm && !(
    (addrForm.phone === customer?.phone && customer?.phoneVerified)
    || (addrForm.id && customer?.addresses?.find((x) => x.id === addrForm.id)?.phone === addrForm.phone && customer?.addresses?.find((x) => x.id === addrForm.id)?.phoneVerified)
  );

  const saveAddress = async (e) => {
    e.preventDefault();
    if (!addrForm) return;
    setAddrErr('');
    if (addrNeedsOtp && !addrForm.phoneToken) {
      setAddrErr('Please verify this mobile number with OTP first');
      return;
    }
    setAddrBusy(true);
    try {
      const payload = {
        label: addrForm.label, name: addrForm.name, phone: addrForm.phone,
        line1: addrForm.line1, line2: addrForm.line2, city: addrForm.city,
        state: addrForm.state, pincode: addrForm.pincode, isDefault: !!addrForm.isDefault,
        ...(addrForm.phoneToken ? { phoneToken: addrForm.phoneToken } : {}),
      };
      if (addrForm.id) await api.updateAddress(addrForm.id, payload);
      else await api.addAddress(payload);
      await refreshAccount();
      setAddrForm(null);
    } catch (er) {
      setAddrErr(er.message);
    }
    setAddrBusy(false);
  };

  const setDefaultAddress = async (a) => {
    setAddrErr('');
    try { await api.updateAddress(a.id, { ...a, isDefault: true }); await refreshAccount(); }
    catch (er) { setAddrErr(er.message); }
  };

  const removeAddress = async (a) => {
    if (!window.confirm(`Delete "${a.label}" address?`)) return;
    setAddrErr('');
    try { await api.deleteAddress(a.id); await refreshAccount(); }
    catch (er) { setAddrErr(er.message); }
  };

  const saveProfile = async () => {
    setErr(''); setSaved('');
    try {
      const body = { name, email };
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
    || (email.trim().toLowerCase() !== customer.email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()))
    || password.length >= 6
    || (changePhone && !!phoneToken)
  );

  const addresses = customer?.addresses || [];

  return (
    <SiteLayout site={site}>
      <section className="cart acctpage">
        <header className="cart__head">
          <p className="eyebrow">LEON</p>
          <h1 className="cart__title">{customer ? `Welcome, ${customer.name.split(' ')[0]}` : 'My Account'}</h1>
        </header>

        {!loaded ? null : !customer ? (
          <div className="acctpage__form"><AccountForm intro="Create your LEON account to order, track deliveries and save your addresses." /></div>
        ) : (
          <div className="dash">
            {/* Summary KPIs */}
            <div className="dash__stats">
              <div className="dash__stat"><span>Total orders</span><b>{orders ? orders.length : '—'}</b></div>
              <div className="dash__stat"><span>Active orders</span><b>{orders ? activeOrders.length : '—'}</b></div>
              <div className="dash__stat"><span>Pieces ordered</span><b>{orders ? totalPieces : '—'}</b></div>
              <div className="dash__stat"><span>Saved addresses</span><b>{addresses.length}</b></div>
            </div>

            {/* Navigation tabs */}
            <nav className="dash__tabs" aria-label="Dashboard sections">
              <button type="button" className={tab === 'overview' ? 'on' : ''} onClick={() => openTab('overview')}>
                Active Orders {activeOrders.length > 0 && <em>{activeOrders.length}</em>}
              </button>
              <button type="button" className={tab === 'history' ? 'on' : ''} onClick={() => openTab('history')}>Order History</button>
              <button type="button" className={tab === 'track' ? 'on' : ''} onClick={() => openTab('track')}>Track Your Order</button>
              <button type="button" className={tab === 'addresses' ? 'on' : ''} onClick={() => openTab('addresses')}>Saved Addresses</button>
              <button type="button" className={tab === 'profile' ? 'on' : ''} onClick={() => openTab('profile')}>Profile & Mobile</button>
            </nav>

            {/* ---------- Tab 1: Active Orders + Previously Ordered Pieces ---------- */}
            {tab === 'overview' && (
              <div className="dash__pane">
                <div className="done__box">
                  <div className="dash__headrow">
                    <h2>Active orders</h2>
                    {orders && orders.length > 0 && <button type="button" className="acct__link" onClick={() => openTab('history')}>View all history</button>}
                  </div>
                  {!orders ? <p>Loading…</p> : !activeOrders.length ? (
                    <p>No active orders right now. {orders.length > 0 ? <button type="button" className="acct__link" onClick={() => openTab('history')}>See your past orders</button> : <Link to="/shop" className="u">Discover our creations</Link>}</p>
                  ) : (
                    <div className="dash__orders">
                      {activeOrders.map((o) => (
                        <article key={o.id} className="dash-order">
                          <div className="dash-order__top">
                            <div>
                              <b>{o.number}</b>
                              <small>Placed on {fmtDate(o.createdAt)} · {inr(o.total)}</small>
                            </div>
                            <div className="dash-order__actions">
                              <button type="button" className="pv__btn" onClick={() => jumpToTrack(o)}>Track order</button>
                              <Link className="acct__link" to={`/order/${o.id}?token=${o.token}`}>Receipt</Link>
                            </div>
                          </div>
                          <OrderTracker order={o} />
                          <div className="dash-order__items">
                            {o.lines.map((l) => (
                              <div className="co__item" key={l.variantId}>
                                <span className="co__thumb">{l.image && <img loading="lazy" decoding="async" src={sized(l.image, 480)} alt="" />}<i>{l.qty}</i></span>
                                <span className="co__iname"><b>{l.name}</b><small>{Object.values(l.options || {}).join(' · ')}</small></span>
                                <span>{inr(l.total)}</span>
                              </div>
                            ))}
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>

                {orderedProducts.length > 0 && (
                  <div className="done__box">
                    <h2>Products you have ordered</h2>
                    <div className="dash-prods">
                      {orderedProducts.map((it) => (
                        <Link key={it.key} to={`/product/${it.slug}`} className="dash-prod">
                          {it.image && <img loading="lazy" decoding="async" src={sized(it.image, 480)} alt={it.name} />}
                          <div>
                            <b>{it.name}</b>
                            {it.options && <small>{it.options}</small>}
                            <small>Ordered {it.qty}× · Last on {fmtDate(it.lastDate)}</small>
                          </div>
                          <span>{inr(it.price)}</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ---------- Tab 2: Full Order History ---------- */}
            {tab === 'history' && (
              <div className="done__box">
                <div className="dash__headrow">
                  <h2>Order history</h2>
                  <div className="dash__filters">
                    {[['all', 'All'], ['active', 'Active'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled']].map(([k, l]) => (
                      <button key={k} type="button" className={histFilter === k ? 'on' : ''} onClick={() => setHistFilter(k)}>{l}</button>
                    ))}
                  </div>
                </div>
                {!orders ? <p>Loading…</p> : !filteredHistory.length ? (
                  <p>No orders in this filter. <Link to="/shop" className="u">Explore creations</Link></p>
                ) : (
                  <div className="dash__orders">
                    {filteredHistory.map((o) => (
                      <article key={o.id} className="dash-order">
                        <div className="dash-order__top">
                          <div>
                            <b>{o.number}</b>
                            <small>{fmtDate(o.createdAt)} · <span className={`ot__pill ot__pill--${statusTone(o.status)}`}>{statusLabel(o.status)}</span></small>
                          </div>
                          <div className="dash-order__actions">
                            <span className="dash-order__total">{inr(o.total)}</span>
                            <button type="button" className="pv__btn" onClick={() => jumpToTrack(o)}>Track</button>
                            <Link className="acct__link" to={`/order/${o.id}?token=${o.token}`}>Details</Link>
                          </div>
                        </div>
                        <div className="dash-order__items">
                          {o.lines.map((l) => (
                            <div className="co__item" key={l.variantId}>
                              <span className="co__thumb">{l.image && <img loading="lazy" decoding="async" src={sized(l.image, 480)} alt="" />}<i>{l.qty}</i></span>
                              <span className="co__iname"><b>{l.name}</b><small>{Object.values(l.options || {}).join(' · ')}</small></span>
                              <span>{inr(l.total)}</span>
                            </div>
                          ))}
                        </div>
                        <p className="dash-order__addr">
                          Deliver to: {o.address?.recipientName || o.customer.name}
                          {o.address?.phone && ` (+91 ${o.address.phone})`} — {o.address?.line1}, {o.address?.city}, {o.address?.state} {o.address?.pincode}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ---------- Tab 3: Track Your Order ---------- */}
            {tab === 'track' && (
              <div className="done__box">
                <h2>Track your order</h2>
                <form className="dash-track__form" onSubmit={handleTrackSearch}>
                  <label className={`cf ${trackQuery ? 'has-value' : ''}`}>
                    <input value={trackQuery} onChange={(e) => setTrackQuery(e.target.value)} placeholder=" " />
                    <span className="cf__label">Order number (e.g. LEON-1001)</span>
                  </label>
                  <label className={`cf ${trackPhone ? 'has-value' : ''}`}>
                    <input value={trackPhone} onChange={(e) => setTrackPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} inputMode="numeric" placeholder=" " />
                    <span className="cf__label">Mobile number (for other orders)</span>
                  </label>
                  <button type="submit" className="btn btn-solid" disabled={trackBusy}><span className="btn__label">{trackBusy ? 'Checking…' : 'Track'}</span></button>
                </form>
                {trackErr && <p className="co__msg">{trackErr}</p>}

                {orders && orders.length > 0 && (
                  <div className="dash-track__picks">
                    <span>Your orders:</span>
                    {orders.map((o) => (
                      <button key={o.id} type="button" className={tracked?.number === o.number ? 'on' : ''} onClick={() => { setTracked(o); setTrackQuery(o.number); setTrackErr(''); }}>
                        {o.number} · {statusLabel(o.status)}
                      </button>
                    ))}
                  </div>
                )}

                {tracked ? (
                  <div className="dash-order" style={{ marginTop: 18 }}>
                    <div className="dash-order__top">
                      <div>
                        <b>Order {tracked.number}</b>
                        <small>Placed on {fmtDate(tracked.createdAt)} · {inr(tracked.total)}</small>
                      </div>
                      {tracked.id && tracked.token && <Link className="acct__link" to={`/order/${tracked.id}?token=${tracked.token}`}>Full receipt</Link>}
                    </div>
                    <OrderTracker order={tracked} />
                    {tracked.lines && (
                      <div className="dash-order__items">
                        {tracked.lines.map((l) => (
                          <div className="co__item" key={l.variantId}>
                            <span className="co__thumb">{l.image && <img loading="lazy" decoding="async" src={sized(l.image, 480)} alt="" />}<i>{l.qty}</i></span>
                            <span className="co__iname"><b>{l.name}</b><small>{Object.values(l.options || {}).join(' · ')}</small></span>
                            <span>{inr(l.total)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {tracked.address && (
                      <p className="dash-order__addr">
                        Delivery address: {tracked.address.recipientName || tracked.customer?.name}
                        {tracked.address.phone && ` (+91 ${tracked.address.phone})`} — {tracked.address.line1}, {tracked.address.city}, {tracked.address.state} {tracked.address.pincode}
                      </p>
                    )}
                  </div>
                ) : (
                  !orders?.length && <p style={{ marginTop: 16 }}>Enter your order number above to check live progress.</p>
                )}
              </div>
            )}

            {/* ---------- Tab 4: Saved Addresses (Add / Edit / Delete 2-3+ addresses) ---------- */}
            {tab === 'addresses' && (
              <div className="done__box">
                <div className="dash__headrow">
                  <h2>Saved addresses</h2>
                  {!addrForm && (
                    <button type="button" className="btn btn-outline-dark" onClick={() => { setAddrErr(''); setAddrForm(emptyAddr(customer)); }}>
                      <span className="btn__label">+ Add new address</span>
                    </button>
                  )}
                </div>
                {addrErr && <p className="co__msg">{addrErr}</p>}

                {addrForm && (
                  <form className="dash-addrform" onSubmit={saveAddress}>
                    <div className="dash-addrform__labels">
                      {['Home', 'Work', 'Other'].map((l) => (
                        <button key={l} type="button" className={addrForm.label === l ? 'on' : ''} onClick={() => setAddrForm({ ...addrForm, label: l })}>{l}</button>
                      ))}
                    </div>
                    <div className="cf-row">
                      <label className={`cf cf--half ${addrForm.name ? 'has-value' : ''}`}>
                        <input value={addrForm.name} onChange={(e) => setAddrForm({ ...addrForm, name: e.target.value })} placeholder=" " required />
                        <span className="cf__label">Recipient full name</span>
                      </label>
                      <div className="cf cf--half" style={{ marginBottom: 0 }}>
                        {addrNeedsOtp ? (
                          <PhoneVerify
                            label="Delivery mobile number"
                            name="savedAddrPhone"
                            value={addrForm.phone}
                            onChange={(v) => setAddrForm((x) => ({ ...x, phone: v, phoneToken: '' }))}
                            verifiedToken={addrForm.phoneToken}
                            onVerified={(tok, p) => setAddrForm((x) => ({ ...x, phone: p || x.phone, phoneToken: tok }))}
                            purpose="address"
                            compact
                          />
                        ) : (
                          <div className="pv__row">
                            <label className={`cf pv__input ${addrForm.phone ? 'has-value' : ''}`}>
                              <input value={addrForm.phone} inputMode="numeric" onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value.replace(/\D/g, '').slice(0, 10), phoneToken: '' })} placeholder=" " />
                              <span className="cf__label">Delivery mobile number</span>
                            </label>
                            <span className="pv__badge">Verified ✓</span>
                          </div>
                        )}
                      </div>
                    </div>
                    <label className={`cf ${addrForm.line1 ? 'has-value' : ''}`}>
                      <input value={addrForm.line1} onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })} placeholder=" " required />
                      <span className="cf__label">House / flat, street</span>
                    </label>
                    <label className={`cf ${addrForm.line2 ? 'has-value' : ''}`}>
                      <input value={addrForm.line2} onChange={(e) => setAddrForm({ ...addrForm, line2: e.target.value })} placeholder=" " />
                      <span className="cf__label">Landmark, area (optional)</span>
                    </label>
                    <div className="cf-row">
                      <label className={`cf cf--half ${addrForm.city ? 'has-value' : ''}`}>
                        <input value={addrForm.city} onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })} placeholder=" " required />
                        <span className="cf__label">City</span>
                      </label>
                      <label className={`cf cf--half ${addrForm.pincode ? 'has-value' : ''}`}>
                        <input value={addrForm.pincode} inputMode="numeric" maxLength={6} onChange={(e) => setAddrForm({ ...addrForm, pincode: e.target.value.replace(/\D/g, '') })} placeholder=" " required />
                        <span className="cf__label">PIN code</span>
                      </label>
                    </div>
                    <label className={`cf ${addrForm.state ? 'has-value' : ''}`}>
                      <select value={addrForm.state} onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })} required>
                        <option value="" />
                        {INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}
                      </select>
                      <span className="cf__label">State</span>
                    </label>
                    <label className="co__diff" style={{ marginBottom: 14 }}>
                      <input type="checkbox" checked={!!addrForm.isDefault} onChange={(e) => setAddrForm({ ...addrForm, isDefault: e.target.checked })} />
                      <span>Set as my default delivery address</span>
                    </label>
                    <div className="dash-addrform__btns">
                      <button type="submit" className="btn btn-solid" disabled={addrBusy}><span className="btn__label">{addrBusy ? 'Saving…' : addrForm.id ? 'Update address' : 'Save address'}</span></button>
                      <button type="button" className="btn btn-outline-dark" onClick={() => setAddrForm(null)}><span className="btn__label">Cancel</span></button>
                    </div>
                  </form>
                )}

                {!addresses.length && !addrForm ? (
                  <p>No saved addresses yet. Add your Home, Work, or gift delivery addresses for faster checkout.</p>
                ) : (
                  <div className="dash-addrs">
                    {addresses.map((a) => (
                      <article key={a.id} className={`dash-addr ${a.isDefault ? 'is-default' : ''}`}>
                        <div className="dash-addr__top">
                          <span><b>{a.label}</b> {a.isDefault && <em>Default</em>}</span>
                          <div className="dash-addr__actions">
                            {!a.isDefault && <button type="button" className="acct__link" onClick={() => setDefaultAddress(a)}>Make default</button>}
                            <button type="button" className="acct__link" onClick={() => { setAddrErr(''); setAddrForm({ ...a, phoneToken: '' }); }}>Edit</button>
                            <button type="button" className="acct__link" onClick={() => removeAddress(a)}>Delete</button>
                          </div>
                        </div>
                        <p>
                          <strong>{a.name}</strong> · +91 {a.phone} {a.phoneVerified && <span className="acct__ok">✓</span>}<br />
                          {a.line1}{a.line2 && <>, {a.line2}</>}<br />
                          {a.city}, {a.state} {a.pincode}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ---------- Tab 5: Profile & Mobile Change ---------- */}
            {tab === 'profile' && (
              <div className="done__box" style={{ maxWidth: 560 }}>
                <h2>My profile & mobile</h2>
                <label className={`cf ${name ? 'has-value' : ''}`}><input value={name} onChange={(e) => { setName(e.target.value); setSaved(''); }} placeholder=" " /><span className="cf__label">Full name</span></label>
                <label className={`cf ${email ? 'has-value' : ''}`}><input type="email" value={email} onChange={(e) => { setEmail(e.target.value); setSaved(''); }} placeholder=" " /><span className="cf__label">Email</span></label>
                <p style={{ marginBottom: 12 }}>Registered mobile: <b>+91 {customer.phone}</b> {customer.phoneVerified ? <span className="acct__ok">✓ verified</span> : <span className="acct__warn">Not verified</span>}</p>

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
                  <button type="button" className="acct__link acct__link--left" onClick={() => { setChangePhone(true); setNewPhone(''); setPhoneToken(''); setSaved(''); }}>Change mobile number</button>
                )}

                <label className={`cf ${password ? 'has-value' : ''}`} style={{ marginTop: 14 }}>
                  <input type="password" value={password} onChange={(e) => { setPassword(e.target.value); setSaved(''); }} placeholder=" " autoComplete="new-password" />
                  <span className="cf__label">{customer.hasPassword ? 'New password (optional)' : 'Set a password (min 6 chars)'}</span>
                </label>

                {err && <p className="co__msg">{err}</p>}
                <div className="dash-addrform__btns">
                  <button className="btn btn-outline-dark" disabled={!canSave} onClick={saveProfile}>
                    <span className="btn__label">{saved || 'Save changes'}</span>
                  </button>
                  <button className="acct__link" onClick={signOut}>Log out</button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </SiteLayout>
  );
}
