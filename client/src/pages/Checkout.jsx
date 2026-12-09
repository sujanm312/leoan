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
import { useAccount, signOut } from '../lib/account.js';

const STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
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
  const { customer, loaded } = useAccount();

  // fill the name from the account the first time
  useEffect(() => { if (customer && !form.name) setForm((x) => ({ ...x, name: customer.name })); }, [customer]); // eslint-disable-line

  const pay = settings?.payments || {};
  const co = settings?.checkout || {};
  useEffect(() => { document.title = 'Secure Checkout — LEON'; }, []);
  useEffect(() => { try { sessionStorage.setItem(FORM_KEY, JSON.stringify(form)); } catch {} }, [form]);
  useEffect(() => { if (settings && !pay.razorpay?.enabled && pay.cod?.enabled) setMethod('cod'); }, [settings]); // eslint-disable-line
  useEffect(() => { if (quote?.total) track('InitiateCheckout', { value: quote.total, currency: 'INR', num_items: items.length }); }, [!!quote]); // eslint-disable-line

  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };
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

  const validate = () => {
    const e = {};
    if (!f('name').trim() || f('name').trim().length < 2) e.name = 'Please enter your full name';
    if (f('line1').trim().length < 4) e.line1 = 'Please enter your address';
    if (!f('city').trim()) e.city = 'Please enter your city';
    if (!f('state')) e.state = 'Please choose your state';
    if (!/^[1-9]\d{5}$/.test(f('pincode'))) e.pincode = 'Enter a valid 6-digit PIN code';
    setErrors(e);
    if (Object.keys(e).length) document.querySelector('.cf.has-error, [name="' + Object.keys(e)[0] + '"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
      const res = await api.checkout({
        items: items.map(({ variantId, qty }) => ({ variantId, qty })),
        customer: { name: f('name') },
        address: { line1: f('line1'), line2: f('line2'), city: f('city'), state: f('state'), pincode: f('pincode') },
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
              <div className="co__acct">
                <span className="co__avatar">{customer.name.slice(0, 1).toUpperCase()}</span>
                <span><b>{customer.name}</b><small>{customer.email} · +91 {customer.phone}</small></span>
                <button className="acct__link" onClick={signOut}>Not you?</button>
              </div>
            )}
          </section>

          <fieldset className="co__rest" disabled={!customer} aria-disabled={!customer}>
          <section className="co__step">
            <h2><span>2</span> Delivery address</h2>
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
                {STATES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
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
                <span className="co__thumb">{l.image && <img src={sized(l.image, 480)} alt="" />}<i>{l.qty}</i></span>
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
