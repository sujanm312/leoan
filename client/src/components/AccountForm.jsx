import { useState } from 'react';
import { api } from '../lib/api.js';
import { signedIn } from '../lib/account.js';
import { useSettings } from './SiteLayout.jsx';

/*
  Create account (name, email, mobile) or log in.
  When phone OTP is switched on in the admin, both flows ask for a 6-digit code sent to the mobile.
  Until then, returning customers log in with their mobile number + the email they signed up with.
*/
export default function AccountForm({ initial = 'signup', onDone, intro }) {
  const settings = useSettings();
  const otpOn = !!settings?.accounts?.otp;
  const [mode, setMode] = useState(initial);
  const [f, setF] = useState({ name: '', email: '', phone: '', otp: '' });
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [codeSent, setCodeSent] = useState(false);

  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); setMsg(''); };
  const switchMode = (next) => { setMode(next); setErrors({}); setMsg(''); setCodeSent(false); };

  const sendCode = async () => {
    setBusy(true); setMsg('');
    try { await api.sendOtp(f.phone); setCodeSent(true); setMsg('We have sent a 6-digit code to your mobile.'); }
    catch (e) { setErrors({ phone: e.message }); }
    setBusy(false);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (otpOn && !codeSent) return sendCode();
    setBusy(true); setMsg('');
    try {
      const body = mode === 'signup' ? { name: f.name, email: f.email, phone: f.phone, otp: f.otp } : { phone: f.phone, email: f.email, otp: f.otp };
      const r = mode === 'signup' ? await api.signup(body) : await api.login(body);
      await signedIn(r);
      onDone?.(r.customer);
    } catch (e2) {
      setErrors(e2.fields || {});
      setMsg(e2.fields ? '' : e2.message);
      if (!e2.fields && mode === 'login') setMsg(e2.message);
    }
    setBusy(false);
  };

  const field = (k, label, props = {}) => (
    <label className={`cf ${errors[k] ? 'has-error' : ''} ${f[k] ? 'has-value' : ''}`}>
      <input name={k} value={f[k]} onChange={(e) => set(k, props.digits ? e.target.value.replace(/\D/g, '').slice(0, props.digits) : e.target.value)} placeholder=" " {...props} />
      <span className="cf__label">{label}</span>
      {errors[k] && <span className="cf__err">{errors[k]}</span>}
    </label>
  );

  return (
    <form className="acct" onSubmit={submit} noValidate>
      <div className="acct__tabs" role="tablist">
        <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'on' : ''} onClick={() => switchMode('login')}>Log in</button>
        <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'on' : ''} onClick={() => switchMode('signup')}>Sign up</button>
      </div>
      {intro && <p className="acct__intro">{intro}</p>}
      {mode === 'signup' && field('name', 'Full name', { autoComplete: 'name' })}
      {(mode === 'signup' || !otpOn) && field('email', 'Email', { type: 'email', autoComplete: 'email' })}
      {field('phone', 'Mobile number', { type: 'tel', inputMode: 'numeric', autoComplete: 'tel', digits: 10 })}
      {otpOn && codeSent && field('otp', '6-digit code', { inputMode: 'numeric', autoComplete: 'one-time-code', digits: 6 })}
      {msg && <p className="acct__msg">{msg}</p>}
      <button className="btn btn-solid btn-block" disabled={busy}>
        <span className="btn__label">{busy ? 'Please wait…' : otpOn && !codeSent ? 'Send verification code' : mode === 'signup' ? 'Sign up' : 'Log in'}</span>
      </button>
      {otpOn && codeSent && <button type="button" className="acct__link" onClick={sendCode} disabled={busy}>Send a new code</button>}
      {!otpOn && mode === 'login' && <p className="acct__hint">Use the mobile number and email you signed up with.</p>}
      {mode === 'signup' && <p className="acct__hint">We only use your details for your orders and to keep you updated.</p>}
      <p className="acct__switch">
        {mode === 'login' ? (
          <>Don’t have an account? <button type="button" className="acct__link" onClick={() => switchMode('signup')}>Sign up</button></>
        ) : (
          <>Already have an account? <button type="button" className="acct__link" onClick={() => switchMode('login')}>Log in</button></>
        )}
      </p>
    </form>
  );
}
