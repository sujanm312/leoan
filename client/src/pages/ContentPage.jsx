import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import SiteLayout, { useSite } from '../components/SiteLayout.jsx';
import { StyledTitle, Eyebrow } from '../components/StyledText.jsx';
import SocialIcon from '../components/SocialIcon.jsx';
import PhoneVerify from '../components/PhoneVerify.jsx';
import { IconArrow, IconPhone, IconPin } from '../components/Icons.jsx';
import { api } from '../lib/api.js';
import { sized, srcSet } from '../lib/img.js';
import { useReveal } from '../lib/useReveal.js';
import { useScrollFx } from '../lib/scrollFx.js';
import ComingSoon from './ComingSoon.jsx';

const paras = (t = '') => t.split('\n').filter((x) => x.trim()).map((x, i) => <p key={i}>{x}</p>);
const SmartLink = ({ to, className, children }) => (/^(https?:|mailto:|tel:)/.test(to || '')
  ? <a href={to} className={className} target={/^https?:/.test(to) ? '_blank' : undefined} rel="noreferrer">{children}</a>
  : <Link to={to || '/'} className={className}>{children}</Link>);

function Faq({ items }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="cp-faq">
      {items.map((it, i) => (
        <div key={i} className={`acc ${open === i ? 'is-open' : ''}`}>
          <button className="acc__head" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i}><span>{it.q}</span><span className="acc__icon" aria-hidden="true" /></button>
          <div className="acc__body"><div>{paras(it.a)}</div></div>
        </div>
      ))}
    </div>
  );
}

function Feature({ b, i }) {
  const box = useRef(null);
  const img = useRef(null);
  useScrollFx(box, (p) => { if (img.current) img.current.style.transform = `scale(${1.04 + p * 0.12})`; }, [b.image]);
  return (
    <section className={`cp-feature ${b.side === 'right' ? 'cp-feature--right' : ''}`} ref={box}>
      {b.image && <div className="cp-feature__img"><img ref={img} src={sized(b.image, 1080)} srcSet={srcSet(b.image, [720, 1080, 1440])} sizes="(max-width: 860px) 100vw, 50vw" alt="" loading={i ? 'lazy' : 'eager'} /></div>}
      <div className="cp-feature__text" data-reveal>
        {b.eyebrow && <p className="cp-eyebrow">{b.eyebrow}</p>}
        {b.title && <h2 className="cp-h2">{b.title}</h2>}
        {paras(b.text)}
        {b.ctaLabel && <SmartLink to={b.ctaLink} className="btn btn-outline-dark"><span className="btn__label">{b.ctaLabel}</span><IconArrow className="btn__arrow" /></SmartLink>}
      </div>
    </section>
  );
}

function Blocks({ blocks = [] }) {
  return blocks.map((b, i) => {
    switch (b.type) {
      case 'heading': return b.level === 3 ? <h3 key={i} className="cp-h3">{b.text}</h3> : <h2 key={i} className="cp-h2" id={`s${i}`}>{b.text}</h2>;
      case 'text': return <div key={i} className="cp-text">{paras(b.text)}</div>;
      case 'list': return <ul key={i} className="cp-list">{(b.items || []).map((t, k) => <li key={k}>{t}</li>)}</ul>;
      case 'faq': return <Faq key={i} items={b.items || []} />;
      case 'perks': return (
        <div key={i} className="cp-perks">
          {(b.items || []).map((p, k) => <div key={k} className="cp-perk" data-reveal><span className="cp-perk__dot" /><b>{p.title}</b><p>{p.text}</p></div>)}
        </div>
      );
      case 'feature': return <Feature key={i} b={b} i={i} />;
      case 'image': return <figure key={i} className="cp-image"><img src={sized(b.image, 1440)} srcSet={srcSet(b.image, [720, 1080, 1440])} sizes="100vw" alt={b.caption || ''} loading="lazy" />{b.caption && <figcaption>{b.caption}</figcaption>}</figure>;
      default: return null;
    }
  });
}

function Contact({ page, site }) {
  const c = page.contact || {};
  const [f, setF] = useState({ name: '', email: '', phone: '', topic: 'Order', orderNumber: '', message: '' });
  const [phoneToken, setPhoneToken] = useState('');
  const [errors, setErrors] = useState({});
  const [state, setState] = useState('');
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); if (k === 'phone') setPhoneToken(''); };
  const submit = async (e) => {
    e.preventDefault();
    if (f.phone.trim() && !phoneToken) {
      setErrors((er) => ({ ...er, phone: 'Please verify your mobile number with OTP (or leave mobile blank)' }));
      return;
    }
    setState('busy');
    try { await api.contact({ ...f, ...(phoneToken ? { phoneToken } : {}) }); setState('done'); } catch (e2) { setErrors(e2.fields || {}); setState(e2.fields ? '' : e2.message); }
  };
  const field = (k, label, props = {}) => (
    <label className={`cf ${errors[k] ? 'has-error' : ''} ${f[k] ? 'has-value' : ''}`}>
      {props.textarea
        ? <textarea name={k} rows={5} value={f[k]} onChange={(e) => set(k, e.target.value)} placeholder=" " />
        : <input name={k} value={f[k]} onChange={(e) => set(k, e.target.value)} placeholder=" " {...props} />}
      <span className="cf__label">{label}</span>
      {errors[k] && <span className="cf__err">{errors[k]}</span>}
    </label>
  );
  const social = (site?.footer?.social || []).filter((s) => s.enabled !== false && s.url);
  return (
    <div className="cp-contact">
      <div className="cp-cards">
        {c.phone && (
          <div className="cp-card" data-reveal>
            <IconPhone width={22} height={22} />
            <h3>Call us</h3>
            <p>{c.hours}</p>
            <a href={`tel:${c.phone.replace(/\s/g, '')}`} className="cp-card__link">{c.phone}</a>
          </div>
        )}
        {c.whatsapp && (
          <div className="cp-card" data-reveal>
            <SocialIcon platform="whatsapp" size={22} />
            <h3>Message us</h3>
            <p>Our team will assist you on WhatsApp.</p>
            <a href={`https://wa.me/${c.whatsapp}`} target="_blank" rel="noreferrer" className="cp-card__link">Send a message</a>
          </div>
        )}
        {c.email && (
          <div className="cp-card" data-reveal>
            <SocialIcon platform="email" size={22} />
            <h3>Write to us</h3>
            <p>We reply within one working day.</p>
            <a href={`mailto:${c.email}`} className="cp-card__link">{c.email}</a>
          </div>
        )}
        {c.address && (
          <div className="cp-card" data-reveal>
            <IconPin width={22} height={22} />
            <h3>Visit us</h3>
            {paras(c.address)}
            {c.mapLink && <a href={c.mapLink} target="_blank" rel="noreferrer" className="cp-card__link">Open in Maps</a>}
          </div>
        )}
      </div>

      <div className="cp-form-wrap">
        <div className="cp-form-intro">
          <h2 className="cp-h2">{c.formTitle || 'Send us a message'}</h2>
          {c.formText && <p>{c.formText}</p>}
          {social.length > 0 && (
            <div className="cp-social">{social.map((s, i) => <a key={i} href={s.url} target="_blank" rel="noreferrer" aria-label={s.label}><SocialIcon platform={s.platform} size={18} /></a>)}</div>
          )}
        </div>
        {state === 'done' ? (
          <div className="cp-thanks"><span className="done__check" /><h3>Thank you, {f.name.split(' ')[0]}</h3><p>Your message has reached our client advisors. We will be in touch very soon.</p></div>
        ) : (
          <form className="cp-form" onSubmit={submit} noValidate>
            {field('name', 'Full name', { autoComplete: 'name' })}
            {field('email', 'Email', { type: 'email', autoComplete: 'email' })}
            <PhoneVerify
              label="Mobile (optional)"
              name="phone"
              value={f.phone}
              onChange={(v) => set('phone', v)}
              verifiedToken={phoneToken}
              onVerified={(tok) => { setPhoneToken(tok); setErrors((er) => ({ ...er, phone: undefined })); }}
              purpose="verify"
              error={errors.phone}
            />
            <label className="cf has-value">
              <select value={f.topic} onChange={(e) => set('topic', e.target.value)}>
                {['Order', 'Product advice', 'Sizing', 'Appointment', 'Returns & warranty', 'Other'].map((t) => <option key={t}>{t}</option>)}
              </select>
              <span className="cf__label">Subject</span>
            </label>
            {['Order', 'Returns & warranty'].includes(f.topic) && field('orderNumber', 'Order number (e.g. LEON-1001)')}
            {field('message', 'Your message', { textarea: true })}
            {state && state !== 'busy' && <p className="co__msg">{state}</p>}
            <button className="btn btn-solid btn-block" disabled={state === 'busy'}><span className="btn__label">{state === 'busy' ? 'Sending…' : 'Send message'}</span></button>
          </form>
        )}
      </div>
    </div>
  );
}

const STATUS = { pending_payment: 'Awaiting payment', confirmed: 'Confirmed', processing: 'Being prepared', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled', refunded: 'Refunded', payment_failed: 'Payment failed' };
const STEPS = ['confirmed', 'processing', 'shipped', 'delivered'];

function Tracking() {
  const [f, setF] = useState({ number: '', email: '' });
  const [res, setRes] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr(''); setRes(null);
    try { setRes(await api.track(f)); } catch (e2) { setErr(e2.message); }
    setBusy(false);
  };
  const at = res ? STEPS.indexOf(res.status) : -1;
  return (
    <div className="cp-track">
      <form className="cp-form" onSubmit={submit}>
        <div className="cf-row">
          <label className={`cf ${f.number ? 'has-value' : ''}`}><input value={f.number} onChange={(e) => setF({ ...f, number: e.target.value })} placeholder=" " /><span className="cf__label">Order number (LEON-1001)</span></label>
          <label className={`cf ${f.email ? 'has-value' : ''}`}><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder=" " /><span className="cf__label">Email used at checkout</span></label>
        </div>
        {err && <p className="co__msg">{err}</p>}
        <button className="btn btn-solid btn-block" disabled={busy || !f.number || !f.email}><span className="btn__label">{busy ? 'Searching…' : 'Track order'}</span></button>
      </form>
      {res && (
        <div className="cp-trackres">
          <p className="cp-eyebrow">Order {res.number}</p>
          <h2 className="cp-h2">{STATUS[res.status] || res.status}</h2>
          {at >= 0 && (
            <ol className="cp-steps">{STEPS.map((s, i) => <li key={s} className={i <= at ? 'on' : ''}><span />{STATUS[s]}</li>)}</ol>
          )}
          {res.tracking && <p>Courier tracking: {/^https?:/.test(res.tracking) ? <a className="u" href={res.tracking} target="_blank" rel="noreferrer">Open tracking</a> : <b>{res.tracking}</b>}</p>}
          {res.lines.map((l, i) => (
            <div className="co__item" key={i}>
              <span className="co__thumb">{l.image && <img loading="lazy" decoding="async" src={sized(l.image, 480)} alt="" />}<i>{l.qty}</i></span>
              <span className="co__iname"><b>{l.name}</b><small>{Object.values(l.options || {}).join(' · ')}</small></span>
              <span />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ContentPage() {
  const [site] = useSite();
  const { pathname } = useLocation();
  const slug = pathname.replace(/^\/+|\/+$/g, '');
  const [page, setPage] = useState(undefined);
  const hero = useRef(null);
  const heroImg = useRef(null);

  useEffect(() => {
    setPage(undefined);
    api.page(slug).then((p) => { setPage(p); document.title = `${p.title} — LEON`; }).catch(() => setPage(null));
  }, [slug]);
  useReveal([page]);
  useScrollFx(hero, (_p, r) => {
    const t = Math.min(1, Math.max(0, -r.top / r.height));
    if (heroImg.current) heroImg.current.style.transform = `scale(${1.06 + t * 0.1}) translate3d(0, ${t * 10}%, 0)`;
  }, [page?.heroImage]);

  if (page === null) return <ComingSoon />;
  const headings = (page?.blocks || []).map((b, i) => ({ b, i })).filter(({ b }) => b.type === 'heading' && b.level !== 3);

  return (
    <SiteLayout site={site}>
      {!page ? <div className="cp-loading"><span /></div> : (
        <article className={`cp cp--${page.layout}`}>
          <header className={`cp-hero ${page.heroImage ? 'cp-hero--img' : ''}`} ref={hero}>
            {page.heroImage && (
              <div className="cp-hero__media">
                <picture>
                  {page.heroMobileImage && <source media="(max-width: 767px)" srcSet={srcSet(page.heroMobileImage, [480, 720, 1080])} sizes="100vw" />}
                  <img ref={heroImg} src={sized(page.heroImage, 1920)} srcSet={srcSet(page.heroImage)} sizes="100vw" alt="" fetchpriority="high" />
                </picture>
              </div>
            )}
            <div className="cp-hero__text is-in">
              <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><span>/</span><span>{page.title}</span></nav>
              <Eyebrow>{page.eyebrow}</Eyebrow>
              <StyledTitle as="h1" key={page.slug} text={page.title} accent={page.titleAccent} />
              {page.intro && <p className="cp-hero__intro">{page.intro}</p>}
              {page.note && <p className="cp-hero__note">{page.note}</p>}
            </div>
          </header>

          {page.layout === 'contact' ? <Contact page={page} site={site} />
            : page.layout === 'tracking' ? <Tracking />
            : page.layout === 'policy' ? (
              <div className={`cp-body ${headings.length > 3 ? 'cp-body--toc' : ''}`}>
                {headings.length > 3 && (
                  <aside className="cp-toc"><p>On this page</p>{headings.map(({ b, i }) => <a key={i} href={`#s${i}`} onClick={(e) => { e.preventDefault(); document.getElementById(`s${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>{b.text}</a>)}</aside>
                )}
                <div className="cp-content"><Blocks blocks={page.blocks} /></div>
              </div>
            ) : (
              <div className="cp-story"><Blocks blocks={page.blocks} /></div>
            )}

          <section className="cp-help">
            <p>Still have a question?</p>
            <Link to="/contact" className="btn btn-outline-dark"><span className="btn__label">Contact client care</span><IconArrow className="btn__arrow" /></Link>
          </section>
        </article>
      )}
    </SiteLayout>
  );
}
