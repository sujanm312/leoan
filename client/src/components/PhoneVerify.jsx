import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { widgetSendOtp, widgetVerifyOtp } from '../lib/msg91Widget.js';

/*
  Reusable mobile number + 6-digit OTP verification field.
  Calls onVerified(phoneToken, cleanPhone) once the server validates the OTP.
  If the mobile number changes later, verification resets automatically.
*/
export default function PhoneVerify({
  label = 'Mobile number',
  name = 'phone',
  value = '',
  onChange,
  verifiedToken = '',
  onVerified,
  purpose = 'verify',
  error = '',
  otpError = '',
  readOnlyPhone = false,
  compact = false,
  onClearError,
}) {
  const [otp, setOtp] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [msg, setMsg] = useState('');
  const [localErr, setLocalErr] = useState('');
  const [testCode, setTestCode] = useState('');
  const [widgetState, setWidgetState] = useState(null); // { widgetId, tokenAuth, reqId }

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const clean = String(value || '').replace(/\D/g, '').slice(0, 10);
  const validPhone = /^[6-9]\d{9}$/.test(clean);
  const isVerified = !!verifiedToken && validPhone;

  const handlePhoneChange = (raw) => {
    const digits = raw.replace(/\D/g, '').slice(0, 10);
    setLocalErr('');
    setMsg('');
    setTestCode('');
    if (digits !== clean) {
      setSent(false);
      setOtp('');
      setWidgetState(null);
      onVerified?.('', digits);
    }
    onClearError?.();
    onChange?.(digits);
  };

  const send = async () => {
    if (!validPhone) { setLocalErr('Please enter a valid 10-digit mobile number'); return; }
    setBusy(true); setLocalErr(''); setMsg('');
    try {
      const r = await api.sendOtp(clean, purpose);
      if (r.mode === 'msg91_widget' && r.widgetId && r.tokenAuth) {
        const w = { widgetId: r.widgetId, tokenAuth: r.tokenAuth };
        const wr = await widgetSendOtp(clean, w);
        setWidgetState({ ...w, reqId: wr.reqId });
      } else {
        setWidgetState(null);
      }
      setSent(true);
      setCooldown(30);
      setTestCode(r.testOtp || '');
      setMsg('OTP sent to +91 ' + clean);
    } catch (e) {
      setLocalErr(e.message);
    }
    setBusy(false);
  };

  const verify = async () => {
    if (otp.length < 4 || otp.length > 8) { setLocalErr('Enter the OTP sent to your mobile'); return; }
    setBusy(true); setLocalErr('');
    try {
      let r;
      if (widgetState) {
        const { accessToken } = await widgetVerifyOtp(otp, widgetState.reqId, widgetState);
        r = await api.verifyOtp(clean, { accessToken });
      } else {
        r = await api.verifyOtp(clean, otp);
      }
      setSent(false);
      setMsg('');
      setTestCode('');
      setWidgetState(null);
      onVerified?.(r.phoneToken, r.phone);
    } catch (e) {
      setLocalErr(e.message);
    }
    setBusy(false);
  };

  const shownErr = localErr || otpError || error;

  return (
    <div className={`pv ${compact ? 'pv--compact' : ''}`}>
      <div className="pv__row">
        <label className={`cf pv__input ${shownErr && !sent ? 'has-error' : ''} ${clean ? 'has-value' : ''}`}>
          <input
            name={name}
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            value={clean}
            readOnly={readOnlyPhone}
            onChange={(e) => !readOnlyPhone && handlePhoneChange(e.target.value)}
            placeholder=" "
          />
          <span className="cf__label">{label}</span>
        </label>
        {isVerified ? (
          <span className="pv__badge" role="status">Verified ✓</span>
        ) : (
          <button
            type="button"
            className="pv__btn"
            disabled={busy || !validPhone || cooldown > 0}
            onClick={send}
          >
            {busy && !sent ? 'Sending…' : cooldown > 0 ? `Resend (${cooldown}s)` : sent ? 'Resend OTP' : 'Send OTP'}
          </button>
        )}
      </div>

      {sent && !isVerified && (
        <div className="pv__otp">
          <label className={`cf pv__input ${otpError || localErr ? 'has-error' : ''} ${otp ? 'has-value' : ''}`}>
            <input
              name={`${name}_otp`}
              inputMode="numeric"
              autoComplete="one-time-code"
              value={otp}
              onChange={(e) => { setOtp(e.target.value.replace(/\D/g, '').slice(0, 8)); setLocalErr(''); onClearError?.(); }}
              placeholder=" "
            />
            <span className="cf__label">OTP code</span>
          </label>
          <button type="button" className="pv__btn pv__btn--verify" disabled={busy || otp.length < 4} onClick={verify}>
            {busy ? 'Checking…' : 'Verify'}
          </button>
        </div>
      )}

      {testCode && !isVerified && (
        <p className="pv__test">Test mode OTP: <b>{testCode}</b></p>
      )}
      {msg && !testCode && !isVerified && <p className="pv__note">{msg}</p>}
      {shownErr && <span className="cf__err pv__err">{shownErr}</span>}
    </div>
  );
}
