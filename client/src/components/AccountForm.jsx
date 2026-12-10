import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { signedIn } from '../lib/account.js';
import { widgetSendOtp, widgetVerifyOtp } from '../lib/msg91Widget.js';
import PhoneVerify from './PhoneVerify.jsx';

/*
  Customer account access:
  - Log in: either Mobile + Password, or Mobile + OTP (user chooses).
  - Sign up: collects Full name, Email, Mobile number (mandatory OTP verification), and Password.
*/
export default function AccountForm({ initial = 'signup', onDone, intro }) {
  const [mode, setMode] = useState(initial);
  const [loginBy, setLoginBy] = useState('password'); // 'password' | 'otp'
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '', otp: '' });
  const [phoneToken, setPhoneToken] = useState('');
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');
  const [testCode, setTestCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [widgetState, setWidgetState] = useState(null); // { widgetId, tokenAuth, reqId }

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const set = (k, v) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
    setMsg('');
    if (k === 'phone') {
      setCodeSent(false);
      setTestCode('');
      setPhoneToken('');
      setWidgetState(null);
    }
  };

  const switchMode = (next) => {
    setMode(next);
    setErrors({});
    setMsg('');
    setCodeSent(false);
    setTestCode('');
    setPhoneToken('');
    setWidgetState(null);
  };

  const switchLoginBy = (next) => {
    setLoginBy(next);
    setErrors({});
    setMsg('');
    setCodeSent(false);
    setTestCode('');
    setWidgetState(null);
    setF((x) => ({ ...x, otp: '' }));
  };

  const sendLoginOtp = async () => {
    if (!/^[6-9]\d{9}$/.test(f.phone)) {
      setErrors({ phone: 'Please enter a valid 10-digit mobile number' });
      return;
    }
    setBusy(true); setMsg(''); setErrors({});
    try {
      const r = await api.sendOtp(f.phone, 'login');
      if (r.mode === 'msg91_widget' && r.widgetId && r.tokenAuth) {
        const w = { widgetId: r.widgetId, tokenAuth: r.tokenAuth };
        const wr = await widgetSendOtp(f.phone, w);
        setWidgetState({ ...w, reqId: wr.reqId });
      } else {
        setWidgetState(null);
      }
      setCodeSent(true);
      setCooldown(30);
      setTestCode(r.testOtp || '');
      setMsg('We have sent an OTP to +91 ' + f.phone);
    } catch (e) {
      setErrors(e.fields || { phone: e.message });
    }
    setBusy(false);
  };

  const submit = async (e) => {
    e.preventDefault();
    setErrors({});
    setMsg('');

    if (mode === 'login') {
      if (loginBy === 'otp') {
        if (!codeSent) return sendLoginOtp();
        if (f.otp.length < 4 || f.otp.length > 8) {
          setErrors({ otp: 'Please enter the OTP sent to your mobile' });
          return;
        }
      } else {
        if (!/^[6-9]\d{9}$/.test(f.phone)) {
          setErrors({ phone: 'Please enter a valid 10-digit mobile number' });
          return;
        }
        if (!f.password) {
          setErrors({ password: 'Please enter your password' });
          return;
        }
      }
      setBusy(true);
      try {
        let body;
        if (loginBy === 'otp') {
          if (widgetState) {
            const { accessToken } = await widgetVerifyOtp(f.otp, widgetState.reqId, widgetState);
            const v = await api.verifyOtp(f.phone, { accessToken });
            body = { phone: f.phone, mode: 'otp', phoneToken: v.phoneToken };
          } else {
            body = { phone: f.phone, mode: 'otp', otp: f.otp };
          }
        } else {
          body = { phone: f.phone, mode: 'password', password: f.password };
        }
        const r = await api.login(body);
        await signedIn(r);
        onDone?.(r.customer);
      } catch (e2) {
        setErrors(e2.fields || { ...(loginBy === 'otp' ? { otp: e2.message } : {}) });
        if (!e2.fields && loginBy !== 'otp') setMsg(e2.message);
      }
      setBusy(false);
      return;
    }

    // Sign up: full details + mandatory verified mobile
    const localErr = {};
    if (f.name.trim().length < 2) localErr.name = 'Please enter your full name';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) localErr.email = 'Please enter a valid email';
    if (!/^[6-9]\d{9}$/.test(f.phone)) localErr.phone = 'Please enter a valid 10-digit mobile number';
    if (!phoneToken) localErr.phone = localErr.phone || 'Please verify your mobile number with OTP';
    if (f.password.length < 6) localErr.password = 'Password must be at least 6 characters';
    if (Object.keys(localErr).length) {
      setErrors(localErr);
      return;
    }

    setBusy(true);
    try {
      const r = await api.signup({ name: f.name, email: f.email, phone: f.phone, password: f.password, phoneToken });
      await signedIn(r);
      onDone?.(r.customer);
    } catch (e2) {
      setErrors(e2.fields || {});
      setMsg(e2.fields ? '' : e2.message);
    }
    setBusy(false);
  };

  const field = (k, label, props = {}) => (
    <label className={`cf ${errors[k] ? 'has-error' : ''} ${f[k] ? 'has-value' : ''}`}>
      <input
        name={k}
        value={f[k]}
        onChange={(e) => set(k, props.digits ? e.target.value.replace(/\D/g, '').slice(0, props.digits) : e.target.value)}
        placeholder=" "
        {...props}
      />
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

      {mode === 'login' ? (
        <>
          <div className="acct__methods" role="radiogroup" aria-label="Log in method">
            <button type="button" role="radio" aria-checked={loginBy === 'password'} className={loginBy === 'password' ? 'on' : ''} onClick={() => switchLoginBy('password')}>Mobile & Password</button>
            <button type="button" role="radio" aria-checked={loginBy === 'otp'} className={loginBy === 'otp' ? 'on' : ''} onClick={() => switchLoginBy('otp')}>Mobile & OTP</button>
          </div>

          {loginBy === 'password' ? (
            <>
              {field('phone', 'Mobile number', { type: 'tel', inputMode: 'numeric', autoComplete: 'tel', digits: 10 })}
              {field('password', 'Password', { type: 'password', autoComplete: 'current-password' })}
              <p className="acct__switch"><button type="button" className="acct__link" onClick={() => switchLoginBy('otp')}>Forgot password? Log in with OTP</button></p>
            </>
          ) : (
            <>
              <div className="pv__row">
                <label className={`cf pv__input ${errors.phone ? 'has-error' : ''} ${f.phone ? 'has-value' : ''}`}>
                  <input name="phone" type="tel" inputMode="numeric" autoComplete="tel" value={f.phone} onChange={(e) => set('phone', e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder=" " />
                  <span className="cf__label">Mobile number</span>
                </label>
                <button type="button" className="pv__btn" disabled={busy || !/^[6-9]\d{9}$/.test(f.phone) || cooldown > 0} onClick={sendLoginOtp}>
                  {busy && !codeSent ? 'Sending…' : cooldown > 0 ? `Resend (${cooldown}s)` : codeSent ? 'Resend OTP' : 'Generate OTP'}
                </button>
              </div>
              {errors.phone && <span className="cf__err pv__err">{errors.phone}</span>}
              {codeSent && field('otp', 'OTP code', { inputMode: 'numeric', autoComplete: 'one-time-code', digits: 8 })}
              {testCode && <p className="pv__test">Test mode OTP: <b>{testCode}</b></p>}
            </>
          )}

          {msg && <p className="acct__msg">{msg}</p>}
          <button className="btn btn-solid btn-block" disabled={busy}>
            <span className="btn__label">{busy ? 'Please wait…' : loginBy === 'otp' && !codeSent ? 'Generate OTP' : 'Log in'}</span>
          </button>
        </>
      ) : (
        <>
          {field('name', 'Full name', { autoComplete: 'name' })}
          {field('email', 'Email', { type: 'email', autoComplete: 'email' })}
          <PhoneVerify
            label="Mobile number"
            name="phone"
            value={f.phone}
            onChange={(v) => set('phone', v)}
            verifiedToken={phoneToken}
            onVerified={(tok) => { setPhoneToken(tok); setErrors((er) => ({ ...er, phone: undefined })); }}
            purpose="signup"
            error={errors.phone}
            onClearError={() => setErrors((er) => ({ ...er, phone: undefined }))}
          />
          {field('password', 'Password (min 6 characters)', { type: 'password', autoComplete: 'new-password' })}
          {msg && <p className="acct__msg">{msg}</p>}
          <button className="btn btn-solid btn-block" disabled={busy}>
            <span className="btn__label">{busy ? 'Please wait…' : 'Sign up'}</span>
          </button>
          <p className="acct__hint">Mobile OTP verification is required to create your account.</p>
        </>
      )}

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
