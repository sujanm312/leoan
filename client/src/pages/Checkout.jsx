import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSite, useSettings } from '../components/SiteLayout.jsx';
import { useQuote } from './Cart.jsx';
import { api } from '../lib/api.js';
import { bag, inr } from '../lib/store.js';
import { sized } from '../lib/img.js';
import { track } from '../lib/pixel.js';
import { IconLock, IconChevron } from '../components/Icons.jsx';
import AccountForm from '../components/AccountForm.jsx';
import PhoneVerify from '../components/PhoneVerify.jsx';
import { useAccount, signOut, refreshAccount } from '../lib/account.js';
import { INDIAN_STATES } from '../lib/orderStatus.js';

const FORM_KEY = 'leon_checkout_form';

const loadRazorpay = () => new Promise((resolve, reject) => {
  if (window.Razorpay) return resolve();
  const s = document.createElement('script');
  s.src = 'https://checkout.razorpay.com/v1/checkout.js';
  s.onload = resolve;
  s.onerror = () => reject(new Error('Could not load the payment window. Please check your connection.'));
  document.body.appendChild(s);
});

function Field({ label, name, value, onChange, error, type = 'text', autoComplete, children, half, ...rest }) {
  return (
    <label className={`cf ${half ? 'cf--half' : ''} ${error ? 'has-error' : ''} ${value ? 'has-value' : ''}`}>
      {children || <input type={type} name={name} value={value} onChange={(e) => onChange(name, e.target.value)} autoComplete={autoComplete} placeholder=" " {...rest} />}
      <span className="cf__label">{label}</span>
      {error && <span className="cf__err">{error}</span>}
    </label>
  );
}

export default function Checkout() {
  const [site] = useSite();
  const settings = useSettings();
  const items = bag.use();
  const quote = useQuote(items);
  const nav = useNavigate();
  const [form, setForm] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(FORM_KEY)) || {}; } catch { return {}; }
  });
  const [errors, setErrors] = useState({});
  const [method, setMethod] = useState('razorpay');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [showItems, setShowItems] = useState(false);
  const [differentShipping, setDifferentShipping] = useState(false);
  const [shipPhoneToken, setShipPhoneToken] = useState('');
  const [accountPhoneToken, setAccountPhoneToken] = useState('');
  const { customer, loaded } = useAccount();

  // prefill default saved address once for logged-in customer
  useEffect(() => {
    if (!customer) return;
    setForm((x) => {
      if (x.line1) return x.name ? x : { ...x, name: customer.name };
      const def = (customer.addresses || []).find((a) => a.isDefault) || (customer.addresses || [])[0];
      if (!def) return x.name ? x : { ...x, name: customer.name };
      return { ...x, name: x.name || def.name || customer.name, line1: def.line1, line2: def.line2 || '', city: def.city, state: def.state, pincode: def.pincode };
    });
  }, [customer]); // eslint-disable-line

  const pay = settings?.payments || {};
  const co = settings?.checkout || {};
  useEffect(() => { document.title = 'Secure Checkout — LEON'; }, []);
  useEffect(() => { try { sessionStorage.setItem(FORM_KEY, JSON.stringify(form)); } catch {} }, [form]);
  useEffect(() => { if (settings && !pay.razorpay?.enabled && pay.cod?.enabled) setMethod('cod'); }, [settings]); // eslint-disable-line
  useEffect(() => { if (quote?.total) track('InitiateCheckout', { value: quote.total, currency: 'INR', num_items: items.length }); }, [!!quote]); // eslint-disable-line

  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
    if (k === 'shipPhone') setShipPhoneToken('');
  };
  const f = (k) => form[k] || '';

  if (!items.length && !busy) {
    return (
      <div className="co co--empty">
        <Link to="/" className="co__logo">{site?.header.logo ? <img src={sized(site.header.logo, 480)} alt="LEON" /> : 'LEON'}</Link>
        <p>Your bag is empty.</p>
        <Link to="/shop" className="btn btn-solid"><span className="btn__label">Discover our creations</span></Link>
      </div>
    );
  }

  const savedAddrs = customer?.addresses || [];
  const shipSavedVerified = !!f('shipPhone') && (
    (f('shipPhone') === customer?.phone && customer?.phoneVerified)
    || savedAddrs.some((a) => a.phone === f('shipPhone') && a.phoneVerified)
  );
  const shipHasVerify = shipSavedVerified || !!shipPhoneToken;

  const applySavedBilling = (a) => {
    setForm((x) => ({ ...x, name: a.name || customer?.name || '', line1: a.line1, line2: a.line2 || '', city: a.city, state: a.state, pincode: a.pincode }));
    setErrors((er) => ({ ...er, name: undefined, line1: undefined, city: undefined, state: undefined, pincode: undefined }));
  };

  const applySavedShipping = (a) => {
    setForm((x) => ({ ...x, shipName: a.name || '', shipPhone: a.phone || '', shipLine1: a.line1, shipLine2: a.line2 || '', shipCity: a.city, shipState: a.state, shipPincode: a.pincode }));
    setShipPhoneToken('');
    setErrors((er) => ({ ...er, shipName: undefined, shipPhone: undefined, shipLine1: undefined, shipCity: undefined, shipState: undefined, shipPincode: undefined }));
  };

  const validate = () => {
    const e = {};
    if (customer && !customer.phoneVerified && !accountPhoneToken) {
      e.accountPhone = 'Please verify your mobile number with OTP first';
    }
    if (!f('name').trim() || f('name').trim().length < 2) e.name = 'Please enter your full name';
    if (f('line1').trim().length < 4) e.line1 = 'Please enter your address';
    if (!f('city').trim()) e.city = 'Please enter your city';
    if (!f('state')) e.state = 'Please choose your state';
    if (!/^[1-9]\d{5}$/.test(f('pincode'))) e.pincode = 'Enter a valid 6-digit PIN code';

    if (differentShipping) {
      if (!f('shipName').trim() || f('shipName').trim().length < 2) e.shipName = 'Please enter recipient full name';
      if (!/^[6-9]\d{9}$/.test(f('shipPhone'))) e.shipPhone = 'Please enter a valid 10-digit mobile number';
      else if (!shipHasVerify) e.shipPhone = 'Please verify the shipping mobile number with OTP';
      if (f('shipLine1').trim().length < 4) e.shipLine1 = 'Please enter the shipping address';
      if (!f('shipCity').trim()) e.shipCity = 'Please enter the city';
      if (!f('shipState')) e.shipState = 'Please choose the state';
      if (!/^[1-9]\d{5}$/.test(f('shipPincode'))) e.shipPincode = 'Enter a valid 6-digit PIN code';
    }

    setErrors(e);
    if (Object.keys(e).length) document.querySelector('.cf.has-error, .pv__err, [name="' + Object.keys(e)[0] + '"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return !Object.keys(e).length;
  };

  const finish = (orderId, token) => {
    bag.set([]);
    try { sessionStorage.removeItem(FORM_KEY); } catch {}
    nav(`/order/${orderId}?token=${token}`);
  };

  const placeOrder = async () => {
    setMsg('');
    if (!validate()) return;
    setBusy(true);
    try {
      const billingAddress = { line1: f('line1'), line2: f('line2'), city: f('city'), state: f('state'), pincode: f('pincode') };
      const res = await api.checkout({
        items: items.map(({ variantId, qty }) => ({ variantId, qty })),
        customer: { name: f('name') },
        address: billingAddress,
        billingAddress,
        differentShipping,
        ...(differentShipping ? {
          shippingAddress: {
            name: f('shipName'),
            phone: f('shipPhone'),
            line1: f('shipLine1'),
            line2: f('shipLine2'),
            city: f('shipCity'),
            state: f('shipState'),
            pincode: f('shipPincode'),
          },
          shippingPhoneToken: shipPhoneToken,
        } : {}),
        ...(accountPhoneToken ? { accountPhoneToken } : {}),
        paymentMethod: method, note: f('note'),
      });
      if (res.method === 'cod') return finish(res.orderId, res.token);
      await loadRazorpay();
      const rz = new window.Razorpay({
        key: res.razorpay.key,
        order_id: res.razorpay.orderId,
        amount: res.razorpay.amount,
        currency: res.razorpay.currency,
        name: res.razorpay.name,
        description: `Order ${res.number}`,
        prefill: res.razorpay.prefill,
        theme: { color: res.razorpay.color || '#143F1B' },
        handler: async (r) => {
          try {
            await api.verifyPayment({ orderId: res.orderId, token: res.token, ...r });
            finish(res.orderId, res.token);
          } catch (e) { setMsg(e.message); setBusy(false); }
        },
        modal: { ondismiss: () => { setBusy(false); setMsg('Payment was not completed. You can try again — your bag is saved.'); } },
      });
      rz.on('payment.failed', (r) => setMsg(r.error?.description || 'The payment failed. Please try again.'));
      rz.open();
    } catch (e) {
      if (e.status === 401) { signOut(); setMsg('Please log in again to place your order.'); }
      else if (e.status === 400 && e.message === 'Please check your details') setMsg('Please check the highlighted fields.');
      else setMsg(e.message);
      setBusy(false);
    }
  };

  const noMethods = settings && !pay.razorpay?.enabled && !pay.cod?.enabled;

  return (
    <div className="co">
      <header className="co__bar">
        <Link to="/cart" className="co__back"><IconChevron className="co__backchev" /> Back to bag</Link>
        <Link to="/" className="co__logo">{site?.header.logo ? <img src={sized(site.header.logo, 480)} alt="LEON" /> : 'LEON'}</Link>
        <span className="co__secure"><IconLock width={14} height={14} /> {co.title || 'Secure Checkout'}</span>
      </header>

      <div className="co__grid">
        <main className="co__form">
          <section className="co__step">
            <h2><span>1</span> Your account</h2>
            {!loaded ? null : !customer ? (
              <AccountForm intro="An account is needed to place your order — it takes a few seconds and lets you follow your delivery." />
            ) : (
              <>
                <div className="co__acct">
                  <span className="co__avatar">{customer.name.slice(0, 1).toUpperCase()}</span>
                  <span>
                    <b>{customer.name}</b>
                    <small>{customer.email} · +91 {customer.phone} {customer.phoneVerified && <span className="acct__ok">✓ verified</span>}</small>
                  </span>
                  <button className="acct__link" onClick={signOut}>Not you?</button>
                </div>
                {!customer.phoneVerified && (
                  <div className="co__verify">
                    <PhoneVerify
                      label="Verify your mobile number"
                      name="accountPhone"
                      value={customer.phone}
                      readOnlyPhone
                      verifiedToken={accountPhoneToken}
                      onVerified={async (tok) => {
                        setAccountPhoneToken(tok);
                        setErrors((er) => ({ ...er, accountPhone: undefined }));
                        if (tok) {
                          try { await api.verifyAccountPhone({ phone: customer.phone, phoneToken: tok }); await refreshAccount(); } catch {}
                        }
                      }}
                      purpose="verify"
                      error={errors.accountPhone}
                    />
                  </div>
                )}
              </>
            )}
          </section>

          <fieldset className="co__rest" disabled={!customer} aria-disabled={!customer}>
          <section className="co__step">
            <h2><span>2</span> Order / Billing address</h2>
            {savedAddrs.length > 0 && (
              <div className="co__saved">
                <span>Saved addresses:</span>
                {savedAddrs.map((a) => (
                  <button key={a.id} type="button" onClick={() => applySavedBilling(a)}>{a.label} · {a.city}</button>
                ))}
              </div>
            )}
            <Field label="Full name" name="name" autoComplete="name" value={f('name')} onChange={set} error={errors.name} />
            <Field label="House / flat, street" name="line1" autoComplete="address-line1" value={f('line1')} onChange={set} error={errors.line1} />
            <Field label="Landmark, area (optional)" name="line2" autoComplete="address-line2" value={f('line2')} onChange={set} />
            <div className="cf-row">
              <Field label="City" name="city" autoComplete="address-level2" value={f('city')} onChange={set} error={errors.city} half />
              <Field label="PIN code" name="pincode" autoComplete="postal-code" inputMode="numeric" maxLength={6} value={f('pincode')} onChange={(k, v) => set(k, v.replace(/\D/g, ''))} error={errors.pincode} half />
            </div>
            <Field label="State" name="state" value={f('state')} error={errors.state}>
              <select name="state" value={f('state')} onChange={(e) => set('state', e.target.value)} autoComplete="address-level1">
                <option value="" />
                {INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>

            <label className="co__diff">
              <input type="checkbox" checked={differentShipping} onChange={(e) => setDifferentShipping(e.target.checked)} />
              <span>Ship to a different address?</span>
            </label>

            {differentShipping && (
              <div className="co__shipbox">
                <h3>Shipping address</h3>
                {savedAddrs.length > 0 && (
                  <div className="co__saved">
                    <span>Use saved address:</span>
                    {savedAddrs.map((a) => (
                      <button key={a.id} type="button" onClick={() => applySavedShipping(a)}>{a.label} · +91 {a.phone}</button>
                    ))}
                  </div>
                )}
                <Field label="Recipient full name" name="shipName" autoComplete="shipping name" value={f('shipName')} onChange={set} error={errors.shipName} />
                {shipSavedVerified ? (
                  <div className="pv__row" style={{ marginBottom: 14 }}>
                    <label className="cf pv__input has-value" style={{ marginBottom: 0 }}>
                      <input name="shipPhone" type="tel" inputMode="numeric" value={f('shipPhone')} onChange={(e) => set('shipPhone', e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder=" " />
                      <span className="cf__label">Shipping mobile number</span>
                    </label>
                    <span className="pv__badge">Verified ✓</span>
                  </div>
                ) : (
                  <PhoneVerify
                    label="Shipping mobile number"
                    name="shipPhone"
                    value={f('shipPhone')}
                    onChange={(v) => set('shipPhone', v)}
                    verifiedToken={shipPhoneToken}
                    onVerified={(tok) => { setShipPhoneToken(tok); setErrors((er) => ({ ...er, shipPhone: undefined })); }}
                    purpose="shipping"
                    error={errors.shipPhone}
                    onClearError={() => setErrors((er) => ({ ...er, shipPhone: undefined }))}
                  />
                )}
                <Field label="House / flat, street" name="shipLine1" autoComplete="shipping address-line1" value={f('shipLine1')} onChange={set} error={errors.shipLine1} />
                <Field label="Landmark, area (optional)" name="shipLine2" autoComplete="shipping address-line2" value={f('shipLine2')} onChange={set} />
                <div className="cf-row">
                  <Field label="City" name="shipCity" autoComplete="shipping address-level2" value={f('shipCity')} onChange={set} error={errors.shipCity} half />
                  <Field label="PIN code" name="shipPincode" autoComplete="shipping postal-code" inputMode="numeric" maxLength={6} value={f('shipPincode')} onChange={(k, v) => set(k, v.replace(/\D/g, ''))} error={errors.shipPincode} half />
                </div>
                <Field label="State" name="shipState" value={f('shipState')} error={errors.shipState}>
                  <select name="shipState" value={f('shipState')} onChange={(e) => set('shipState', e.target.value)} autoComplete="shipping address-level1">
                    <option value="" />
                    {INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </Field>
              </div>
            )}

            <p className="co__country">Delivering within India</p>
          </section>

          <section className="co__step">
            <h2><span>3</span> Payment</h2>
            {noMethods && <p className="co__msg">Online payment is being set up. Please contact us to place your order.</p>}
            <div className="paym">
              {pay.razorpay?.enabled && (
                <label className={`paym__opt ${method === 'razorpay' ? 'is-on' : ''}`}>
                  <input type="radio" name="pay" checked={method === 'razorpay'} onChange={() => setMethod('razorpay')} />
                  <span className="paym__dot" />
                  <span className="paym__text"><b>Pay online</b><small>UPI, credit & debit cards, net banking, wallets — secured by Razorpay</small></span>
                </label>
              )}
              {pay.cod?.enabled && (
                <label className={`paym__opt ${method === 'cod' ? 'is-on' : ''}`}>
                  <input type="radio" name="pay" checked={method === 'cod'} onChange={() => setMethod('cod')} />
                  <span className="paym__dot" />
                  <span className="paym__text"><b>{pay.cod.label || 'Cash on delivery'}</b><small>{pay.cod.note}</small></span>
                </label>
              )}
            </div>
            <Field label="Gift message or note (optional)" name="note" value={f('note')} onChange={set} />
          </section>

          {msg && <p className="co__msg" role="alert">{msg}</p>}
          <button className="btn btn-solid btn-block co__place" onClick={placeOrder} disabled={!customer || busy || noMethods || !quote || quote.problems?.length > 0}>
            <IconLock width={15} height={15} />
            <span className="btn__label">{busy ? 'Please wait…' : `Place order · ${quote ? inr(quote.total) : ''}`}</span>
          </button>
          {co.termsText && <p className="co__terms">{co.termsText} {co.termsLink && <Link to={co.termsLink}>Read terms</Link>}</p>}
          </fieldset>
        </main>

        <aside className="co__summary">
          <button className="co__toggle" onClick={() => setShowItems(!showItems)}>
            <span>Order summary ({items.reduce((n, x) => n + x.qty, 0)})</span>
            <b>{quote ? inr(quote.total) : ''}</b>
          </button>
          <div className={`co__items ${showItems ? 'is-open' : ''}`}>
            {(quote?.lines || []).map((l) => (
              <div className="co__item" key={l.variantId}>
                <span className="co__thumb">{l.image && <img loading="lazy" decoding="async" src={sized(l.image, 480)} alt="" />}<i>{l.qty}</i></span>
                <span className="co__iname"><b>{l.name}</b><small>{Object.values(l.options).join(' · ')}</small></span>
                <span>{inr(l.total)}</span>
              </div>
            ))}
          </div>
          <dl className="summary__rows">
            <div><dt>Subtotal</dt><dd>{quote ? inr(quote.subtotal) : '—'}</dd></div>
            <div><dt>Delivery</dt><dd>{!quote ? '—' : quote.shipping ? inr(quote.shipping) : 'Complimentary'}</dd></div>
            <div className="summary__total"><dt>Total</dt><dd>{quote ? inr(quote.total) : '—'}</dd></div>
          </dl>
          <p className="summary__tax">Inclusive of all taxes</p>
          {settings?.shipping?.note && <p className="co__ship">{settings.shipping.note}</p>}
          <p className="co__ship">Orders are charged in Indian rupees (₹) and delivered within India.</p>
        </aside>
      </div>
    </div>
  );
}
