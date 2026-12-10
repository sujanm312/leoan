import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../lib/api.js';
import SocialIcon from './SocialIcon.jsx';
import PhoneVerify from './PhoneVerify.jsx';
import { IconClose, IconChevron, IconArrow } from './Icons.jsx';

/*
  Floating "Contact us" button (the Cartier pattern): opens a panel with three ways to reach LEON —
  WhatsApp, an email form, and an appointment booking form. Both forms arrive in Admin → Messages.
  Everything (texts, number, email, times) is set in Admin → Chat button.
*/
const ic = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' };
const ChatIcon = () => <svg {...ic}><path d="M4 5h16v11H9l-5 4z" /><path d="M8 9.5h8M8 12.5h5" /></svg>;
const CalIcon = () => <svg {...ic}><rect x="3.5" y="5" width="17" height="15" rx="1.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>;

const todayISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function Field({ label, error, children }) {
  return (
    <label className={`cw-f ${error ? 'has-error' : ''}`}>
      <span>{label}</span>
      {children}
      {error && <em>{error}</em>}
    </label>
  );
}

export default function ChatWidget({ chat }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState('menu'); // menu | email | appointment | done
  const [f, setF] = useState({ name: '', email: '', phone: '', message: '', preferredDate: '', preferredTime: '', mode: '' });
  const [phoneToken, setPhoneToken] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [doneText, setDoneText] = useState('');

  useEffect(() => { if (!open) { const t = setTimeout(() => { setView('menu'); setErrors({}); setPhoneToken(''); }, 350); return () => clearTimeout(t); } }, [open]);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener('leon:open-chat', show);
    return () => window.removeEventListener('leon:open-chat', show);
  }, []);
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  if (!chat?.enabled || /^\/(checkout|admin)/.test(pathname)) return null;
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); if (k === 'phone') setPhoneToken(''); };
  const closed = String(chat.closedDays || '').toLowerCase();

  const send = async (topic) => {
    const e = {};
    if (f.name.trim().length < 2) e.name = 'Please enter your name';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) e.email = 'Please enter a valid email';
    if (topic === 'Appointment') {
      if (!/^[6-9]\d{9}$/.test(f.phone.replace(/\D/g, '').slice(-10))) e.phone = 'Please enter a valid 10-digit mobile number';
      else if (!phoneToken) e.phone = 'Please verify your mobile number with OTP';
      if (!f.preferredDate) e.preferredDate = 'Please choose a date';
      else if (closed && closed.includes(DAYS[new Date(f.preferredDate).getDay()].toLowerCase())) e.preferredDate = `We are closed on ${chat.closedDays} — please choose another day`;
      if (!f.preferredTime) e.preferredTime = 'Please choose a time';
    } else if (f.message.trim().length < 5) e.message = 'Please write a short message';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await api.contact(topic === 'Appointment'
        ? { ...f, mode: f.mode || chat.appointmentModes?.[0] || '', topic, source: 'chat' }
        : { name: f.name, email: f.email, message: f.message, topic, source: 'chat' });
      setDoneText(topic === 'Appointment'
        ? `Thank you, ${f.name.split(' ')[0]}. We have received your request for ${new Date(f.preferredDate).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}, ${f.preferredTime}. An advisor will call you to confirm.`
        : `Thank you, ${f.name.split(' ')[0]}. Your message has reached our client advisors — we reply within one working day.`);
      setView('done');
      setF((x) => ({ ...x, message: '', preferredDate: '', preferredTime: '' }));
    } catch (e2) { setErrors(e2.fields || { form: e2.message }); }
    setBusy(false);
  };

  const wa = `https://wa.me/${String(chat.whatsapp || '').replace(/\D/g, '')}?text=${encodeURIComponent(chat.whatsappMessage || '')}`;

  return (
    <>
      <button className={`cw-fab ${open ? 'is-open' : ''}`} onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? 'Close contact options' : chat.buttonLabel || 'Contact us'}>
        <span className="cw-fab__icon">{open ? <IconClose width={20} height={20} /> : <ChatIcon />}</span>
        {!open && <span className="cw-fab__label">{chat.buttonLabel || 'Contact us'}</span>}
      </button>

      <aside className={`cw ${open ? 'is-open' : ''}`} role="dialog" aria-label={chat.title} aria-hidden={!open}>
        <header className="cw__head">
          {view !== 'menu' && view !== 'done' && <button className="cw__back" onClick={() => setView('menu')} aria-label="Back"><IconChevron /></button>}
          <div>
            <p className="cw__kicker">LEON</p>
            <h2>{view === 'email' ? 'Send us an email' : view === 'appointment' ? 'Book an appointment' : chat.title}</h2>
          </div>
          <button className="cw__x" onClick={() => setOpen(false)} aria-label="Close"><IconClose width={18} height={18} /></button>
        </header>

        <div className="cw__body">
          {view === 'menu' && (
            <>
              <p className="cw__greet">{chat.greeting}</p>
              <nav className="cw__opts">
                {chat.whatsapp && (
                  <a className="cw-opt" href={wa} target="_blank" rel="noreferrer">
                    <span className="cw-opt__ic cw-opt__ic--wa"><SocialIcon platform="whatsapp" size={22} /></span>
                    <span className="cw-opt__t"><b>Chat on WhatsApp</b><small>Instant replies from an advisor</small></span>
                    <IconArrow className="cw-opt__go" />
                  </a>
                )}
                <button className="cw-opt" onClick={() => setView('email')}>
                  <span className="cw-opt__ic"><SocialIcon platform="email" size={22} /></span>
                  <span className="cw-opt__t"><b>Send an email</b><small>We reply within one working day</small></span>
                  <IconArrow className="cw-opt__go" />
                </button>
                <button className="cw-opt" onClick={() => setView('appointment')}>
                  <span className="cw-opt__ic"><CalIcon /></span>
                  <span className="cw-opt__t"><b>Book an appointment</b><small>In person, video or phone call</small></span>
                  <IconArrow className="cw-opt__go" />
                </button>
              </nav>
            </>
          )}

          {view === 'email' && (
            <form className="cw__form" onSubmit={(e) => { e.preventDefault(); send('Chat email'); }} noValidate>
              <Field label="Your name" error={errors.name}><input value={f.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" /></Field>
              <Field label="Email" error={errors.email}><input type="email" value={f.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" /></Field>
              <Field label="Message" error={errors.message}><textarea rows={4} value={f.message} onChange={(e) => set('message', e.target.value)} /></Field>
              {errors.form && <p className="cw__err">{errors.form}</p>}
              <button className="btn btn-solid cw__send" disabled={busy}><span className="btn__label">{busy ? 'Sending…' : 'Send email'}</span></button>
              {chat.email && <a className="cw__alt" href={`mailto:${chat.email}`}>or write to {chat.email}</a>}
            </form>
          )}

          {view === 'appointment' && (
            <form className="cw__form" onSubmit={(e) => { e.preventDefault(); send('Appointment'); }} noValidate>
              {chat.appointmentIntro && <p className="cw__greet">{chat.appointmentIntro}</p>}
              <Field label="Your name" error={errors.name}><input value={f.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" /></Field>
              <Field label="Your name" error={errors.name}><input value={f.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" /></Field>
              <PhoneVerify
                compact
                label="Mobile"
                name="cwPhone"
                value={f.phone}
                onChange={(v) => set('phone', v)}
                verifiedToken={phoneToken}
                onVerified={(tok) => { setPhoneToken(tok); setErrors((er) => ({ ...er, phone: undefined })); }}
                purpose="verify"
                error={errors.phone}
              />
              <Field label="Email" error={errors.email}><input type="email" value={f.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" /></Field>
              {chat.appointmentModes?.length > 0 && (
                <div className="cw-f"><span>Type of appointment</span>
                  <div className="cw__modes">
                    {chat.appointmentModes.map((m) => (
                      <button type="button" key={m} className={(f.mode || chat.appointmentModes[0]) === m ? 'on' : ''} onClick={() => set('mode', m)}>{m}</button>
                    ))}
                  </div>
                </div>
              )}
              <div className="cw__two">
                <Field label="Date" error={errors.preferredDate}><input type="date" min={todayISO()} value={f.preferredDate} onChange={(e) => set('preferredDate', e.target.value)} /></Field>
                <Field label="Time" error={errors.preferredTime}>
                  <select value={f.preferredTime} onChange={(e) => set('preferredTime', e.target.value)}>
                    <option value="">Choose…</option>
                    {(chat.appointmentTimes || []).map((t) => <option key={t}>{t}</option>)}
                  </select>
                </Field>
              </div>
              <Field label="Anything we should know? (optional)"><textarea rows={3} value={f.message} onChange={(e) => set('message', e.target.value)} /></Field>
              {chat.closedDays && <p className="cw__note">Closed on {chat.closedDays}.</p>}
              {errors.form && <p className="cw__err">{errors.form}</p>}
              <button className="btn btn-solid cw__send" disabled={busy}><span className="btn__label">{busy ? 'Sending…' : 'Request appointment'}</span></button>
            </form>
          )}

          {view === 'done' && (
            <div className="cw__done">
              <span className="done__check" />
              <p>{doneText}</p>
              <button className="btn btn-outline-dark" onClick={() => setView('menu')}><span className="btn__label">Back</span></button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
