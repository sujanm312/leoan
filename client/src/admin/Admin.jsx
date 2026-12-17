import { sized } from '../lib/img.js';
import { useEffect, useRef, useState } from 'react';
import { api, getToken, setToken } from '../lib/api.js';
import Fields from './Fields.jsx';
import MediaPicker from './MediaPicker.jsx';
import ProductsAdmin from './ProductsAdmin.jsx';
import OrdersAdmin from './OrdersAdmin.jsx';
import Dashboard from './Dashboard.jsx';
import CustomersAdmin, { SecurityPage } from './CustomersAdmin.jsx';
import ShoppersAdmin from './ShoppersAdmin.jsx';
import AnalyticsAdmin from './AnalyticsAdmin.jsx';
import PagesAdmin, { MessagesAdmin } from './PagesAdmin.jsx';
import {
  SECTION_TYPES, HEADER_FIELDS, ANNOUNCEMENT_FIELDS, FOOTER_FIELDS, THEME_FIELDS, SOCIAL_FIELDS, MENU_FIELDS, SETTINGS_PAGES, CATEGORY_FIELDS,
} from './schemas.js';
import './admin.css';

/* ---------- sidebar ---------- */
const I = {
  dashboard: 'M4 13h6V4H4zm0 7h6v-5H4zm10 0h6v-9h-6zm0-16v5h6V4z',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  menu: 'M4 6h16M4 12h16M4 18h10',
  header: 'M4 5h16v5H4zM4 14h7M4 18h11',
  footer: 'M4 6h11M4 10h7M4 14h16v5H4z',
  social: 'M8 12a2.5 2.5 0 1 1 0-.01M16 7a2.5 2.5 0 1 1 0-.01M16 17a2.5 2.5 0 1 1 0-.01M10.2 10.8l3.6-2.4M10.2 13.2l3.6 2.4',
  appearance: 'M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.2-1.6-.5-1.2.3-2.4 1.6-2.4H17a4 4 0 0 0 4-4c0-5.5-4-10-9-10zM7.5 12h.01M10 7.5h.01M15 7.5h.01',
  products: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5',
  categories: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  productPage: 'M5 3h14v18H5zM8 7h8M8 11h8M8 15h5',
  orders: 'M6 7h12l-1 13H7zM9 7V5a3 3 0 0 1 6 0v2',
  checkout: 'M3 6h18v12H3zM3 10h18M7 15h4',
  payments: 'M12 3v18M16.5 7.5c0-1.7-2-3-4.5-3s-4.5 1.3-4.5 3 2 2.6 4.5 3 4.5 1.3 4.5 3-2 3-4.5 3-4.5-1.3-4.5-3',
  shipping: 'M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-.01M17 19a2 2 0 1 0 0-.01',
  marketing: 'M8 9l-4 3 4 3M16 9l4 3-4 3M14 5l-4 14',
  instagram: 'M7 3.5h10A3.5 3.5 0 0 1 20.5 7v10a3.5 3.5 0 0 1-3.5 3.5H7A3.5 3.5 0 0 1 3.5 17V7A3.5 3.5 0 0 1 7 3.5zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  store: 'M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6',
  media: 'M4 5h16v14H4zM4 15l5-5 4 4 2-2 5 5M15 9h.01',
  analytics: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  shoppers: 'M5 8h14l-1 12H6L5 8zM9 8V6a3 3 0 0 1 6 0v2M12 17s-3-1.8-3-4a1.6 1.6 0 0 1 3-.8 1.6 1.6 0 0 1 3 .8c0 2.2-3 4-3 4z',
  customers: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 1 0 0-6M22 21c0-3-2-5-5-5.5',
  offer: 'M20 12v9H4v-9M2 7h20v5H2zM12 21V7M12 7H8a2.5 2.5 0 1 1 0-5c3 0 4 5 4 5zM12 7h4a2.5 2.5 0 1 0 0-5c-3 0-4 5-4 5z',
  accounts: 'M7 3h10v18H7zM11 18h2',
  security: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
  pages: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5',
  messages: 'M4 5h16v11H8l-4 4zM8 9h8M8 12h5',
  chat: 'M12 3a9 9 0 0 0-7.7 13.6L3 21l4.5-1.2A9 9 0 1 0 12 3z',
  currencies: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18',
};
const Icon = ({ k }) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={I[k]} /></svg>;

const NAV = [
  ['Overview', [['dashboard', 'Dashboard'], ['analytics', 'Visitors']]],
  ['Storefront', [['home', 'Home page'], ['menu', 'Mega menu'], ['header', 'Header'], ['footer', 'Footer'], ['social', 'Social media'], ['pages', 'Pages'], ['appearance', 'Colours & effects']]],
  ['Catalogue', [['products', 'Products'], ['categories', 'Categories'], ['productPage', 'Product page']]],
  ['Sales', [['orders', 'Orders'], ['messages', 'Messages'], ['customers', 'Customers'], ['shoppers', 'Bags & wish lists'], ['checkout', 'Bag & checkout'], ['payments', 'Payments'], ['currencies', 'Currencies & location'], ['shipping', 'Delivery']]],
  ['Marketing', [['chat', 'Chat button'], ['offer', 'Offer popup'], ['marketing', 'Pixel & custom code'], ['instagram', 'Instagram']]],
  ['Settings', [['accounts', 'Customer accounts'], ['store', 'Store details'], ['security', 'Admin login'], ['media', 'Media library']]],
];
// which menu items carry a count badge, and what it means
const BADGE_OF = { orders: 'orders', messages: 'messages', customers: 'customers', shoppers: 'shoppers' };
const BADGE_TITLE = { orders: 'New orders since you last opened Orders', messages: 'Unread messages', customers: 'Customers in total', shoppers: 'New bag & wish-list adds since you last looked' };
const TITLES = Object.fromEntries(NAV.flatMap(([, items]) => items));
const DESCR = {
  dashboard: 'Sales, open orders and what is left to set up.',
  home: 'Add, reorder, hide and edit every home page section. Changes show live on the right.',
  menu: 'The Cartier-style mega menu on desktop and the slide-in menu on mobile.',
  header: 'Logo, header icons and the announcement bar.',
  footer: 'Footer link columns and legal lines.',
  social: 'Add, remove or hide social media icons. They appear in the footer.',
  appearance: 'Brand colours and the winter snow effect.',
  products: 'Products, variants, prices, stock, photos and 3D models.',
  categories: 'Category pages: name, header image and intro.',
  productPage: 'Texts shared by every product page: promises, extra sections, size guide.',
  orders: 'Every order, its payment and its delivery status.',
  checkout: 'Texts on the shopping bag, checkout and thank-you pages.',
  payments: 'Connect Razorpay and choose which payment methods customers see.',
  shipping: 'Delivery charges and the delivery note.',
  marketing: 'Meta Pixel, Google Analytics and code injected into every page header and footer.',
  instagram: 'Connect your Instagram account to show your live feed on the home page.',
  store: 'Store name and contact details.',
  media: 'Every uploaded image, video and 3D model.',
  pages: 'About, Contact, FAQs, LEON Care, policies and any new page — every word and image is editable.',
  messages: 'Messages from the Contact page and the chat button — emails and appointment requests.',
  chat: 'The floating “Contact us” button: WhatsApp, an email form and appointment booking.',
  customers: 'Everyone who created an account, and your newsletter sign-ups.',
  analytics: 'How many people visit LEON — right now and day by day — which pages they open and where they come from.',
  shoppers: 'Who has what in their bag and wish list right now — name, mobile and email — plus the full history of every add, remove and order.',
  offer: 'A popup banner that greets visitors with your current offer.',
  accounts: 'Customers must create an account (name, email, mobile) before ordering. Switch on SMS verification here when your provider is ready.',
  security: 'Change the admin ID and password, and the sign-in page background.',
  currencies: 'Visitors see prices in their own currency. Set the rates and countries here, or exact prices on each product.',
};
const HOME_PAGES = { home: null, menu: ['header', MENU_FIELDS], header: ['header', HEADER_FIELDS], footer: ['footer', FOOTER_FIELDS], social: ['footer', SOCIAL_FIELDS], appearance: ['theme', THEME_FIELDS] };
const uid = () => Math.random().toString(36).slice(2, 9);

function Login({ onDone }) {
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [look, setLook] = useState(null);
  useEffect(() => { api.adminLook().then(setLook).catch(() => setLook({})); }, []);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { const { token } = await api.adminLogin(id, pw); setToken(token); onDone(); } catch (e2) { setErr(e2.message); setBusy(false); }
  };
  const bg = look?.background;
  return (
    <div className="ad-login" style={{ '--dark': look?.darkness ?? 0.45 }}>
      <div className="ad-login__bg" aria-hidden="true">
        {bg && (/\.(mp4|webm)$/i.test(bg)
          ? <video src={bg} autoPlay muted loop playsInline />
          : <img src={sized(bg, 1920)} alt="" />)}
      </div>
      <form onSubmit={submit} className="ad-login__card">
        <img src={sized(look?.logo || '/uploads/leon-logo-main.png', 480)} alt="LEON" className="ad-login__logo" />
        <p className="ad-login__kicker">Maison administration</p>
        <h1>Welcome back</h1>
        <label className="ad-login__field">
          <span>Admin ID</span>
          <input autoFocus autoComplete="username" value={id} onChange={(e) => setId(e.target.value)} placeholder="admin" />
        </label>
        <label className="ad-login__field">
          <span>Password</span>
          <div className="ad-login__pw">
            <input type={show ? 'text' : 'password'} autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="••••••••" />
            <button type="button" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
          </div>
        </label>
        {err && <p className="ad-login__err">{err}</p>}
        <button className="ad-login__btn" disabled={busy || !id || !pw}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <p className="ad-login__foot">© LEON · Secure area</p>
      </form>
    </div>
  );
}

function CategoriesPage({ onStatus }) {
  const [list, setList] = useState(null);
  const [saved, setSaved] = useState(null);
  useEffect(() => { api.categories().then((c) => { setList(c); setSaved(c); }); }, []);
  if (!list) return <p className="ad-empty">Loading…</p>;
  const dirty = JSON.stringify(list) !== JSON.stringify(saved);
  return (
    <div className="ad-card ad-form">
      <Fields fields={CATEGORY_FIELDS} value={{ list }} onChange={(v) => setList(v.list)} />
      <div className="ad-form__foot">
        <button className="a-btn a-btn--primary" disabled={!dirty} onClick={async () => { await api.saveCategories(list); setSaved(list); onStatus('Categories saved ✓'); }}>Save categories</button>
      </div>
    </div>
  );
}

export default function Admin() {
  const [authed, setAuthed] = useState(!!getToken());
  const [page, setPage] = useState(() => (location.hash.slice(1) in TITLES ? location.hash.slice(1) : 'dashboard'));
  const [home, setHome] = useState(null);
  const [homeSaved, setHomeSaved] = useState(null);
  const [settings, setSettings] = useState(null);
  const [settingsSaved, setSettingsSaved] = useState(null);
  const [sel, setSel] = useState(0);
  const [adding, setAdding] = useState(false);
  const [device, setDevice] = useState('desktop');
  const [status, setStatus] = useState('');
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [navOpen, setNavOpen] = useState(false);
  const frame = useRef(null);
  // menu badges: new orders, unread messages, all customers, new bag / wish-list adds
  const [badges, setBadges] = useState({});
  useEffect(() => {
    if (!authed) return undefined;
    let stop = false;
    const load = () => { if (document.hidden) return Promise.resolve(); return api.adminBadges().then((b) => { if (!stop) setBadges(b); }).catch(() => {}); };
    // opening Orders or Bags & wish lists counts as having seen what is new there
    if (page === 'orders' || page === 'shoppers') api.badgesSeen(page).then(load).catch(load); else load();
    const t = setInterval(load, 60000);
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => { stop = true; clearInterval(t); window.removeEventListener('focus', onFocus); };
  }, [authed, page]);

  const logout = () => { setToken(''); setAuthed(false); };
  const flash = (m) => { setStatus(m); setTimeout(() => setStatus(''), 2500); };

  useEffect(() => {
    if (!authed) return;
    setLoadError('');
    // never wait forever: any failure shows a message with "Try again" / "Sign out"
    const fail = (what) => (e) => {
      if (e?.status === 401) { logout(); return; }
      setLoadError(`${what}: ${e?.message || 'network error'}`);
    };
    const timer = setTimeout(() => setLoadError('The server is taking too long to answer. Check your internet and try again.'), 15000);
    Promise.all([
      api.getHome().then((d) => { setHomeSaved(d); setHome(structuredClone(d)); }).catch(fail('Could not load the home page content')),
      api.adminSettings().then((s) => { setSettingsSaved(s); setSettings(structuredClone(s)); }).catch(fail('Could not load the store settings')),
    ]).finally(() => clearTimeout(timer));
    return () => clearTimeout(timer);
  }, [authed, attempt]);
  useEffect(() => { history.replaceState(null, '', `#${page}`); setNavOpen(false); setAdding(false); }, [page]);

  // live preview of unsaved home changes
  useEffect(() => {
    if (!home) return;
    const t = setTimeout(() => frame.current?.contentWindow?.postMessage({ type: 'leon:draft', data: home }, window.location.origin), 120);
    return () => clearTimeout(t);
  }, [home]);

  const homeDirty = home && homeSaved && JSON.stringify(home) !== JSON.stringify(homeSaved);
  const settingsDirty = settings && settingsSaved && JSON.stringify(settings) !== JSON.stringify(settingsSaved);
  useEffect(() => {
    const warn = (e) => { if (homeDirty || settingsDirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [homeDirty, settingsDirty]);

  if (!authed) return <Login onDone={() => setAuthed(true)} />;
  if (!home || !settings) {
    return (
      <div className="ad-loading">
        {loadError ? (
          <div className="ad-loaderr">
            <b>The admin panel could not load</b>
            <p>{loadError}</p>
            <div className="f-row">
              <button className="a-btn a-btn--primary" onClick={() => { setLoadError(''); setAttempt((n) => n + 1); }}>Try again</button>
              <button className="a-btn" onClick={logout}>Sign out</button>
            </div>
          </div>
        ) : <span />}
      </div>
    );
  }

  const kind = page in HOME_PAGES ? 'home' : page in SETTINGS_PAGES ? 'settings' : null;
  const dirty = kind === 'home' ? homeDirty : kind === 'settings' ? settingsDirty : false;

  const save = async () => {
    setStatus('Saving…');
    try {
      if (kind === 'home') {
        const r = await api.saveHome(home);
        const next = { ...home, _version: r._version };
        setHome(next); setHomeSaved(structuredClone(next));
      } else { const s = await api.saveSettings(settings); setSettingsSaved(s); setSettings(structuredClone(s)); }
      flash('Saved & published ✓');
    } catch (e) {
      if (e.status === 401) logout();
      else if (e.status === 409) { setStatus(''); if (confirm(`${e.message}\n\nReload now? (Your unsaved edits on this page will be lost.)`)) location.reload(); }
      else setStatus(e.message);
    }
  };
  const discard = () => {
    if (!confirm('Discard unsaved changes?')) return;
    if (kind === 'home') setHome(structuredClone(homeSaved)); else setSettings(structuredClone(settingsSaved));
  };

  /* home sections helpers */
  const sections = home.sections;
  const setSections = (next) => setHome({ ...home, sections: next });
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= sections.length) return;
    const next = [...sections];
    [next[i], next[j]] = [next[j], next[i]];
    setSections(next); setSel(j);
  };
  const addSection = (type) => {
    const s = { id: uid(), type, visible: true, ...structuredClone(SECTION_TYPES[type].defaults) };
    const at = Math.min(sel + 1, sections.length);
    const next = [...sections];
    next.splice(at, 0, s);
    setSections(next); setSel(at); setAdding(false);
  };
  const scrollPreviewTo = (i) => {
    const doc = frame.current?.contentDocument;
    const el = doc?.querySelectorAll('main > section')[sections.slice(0, i).filter((s) => s.visible !== false).length];
    if (el && sections[i].visible !== false) el.scrollIntoView({ behavior: 'smooth' });
  };
  const current = sections[sel];
  const withPreview = kind === 'home';

  const preview = (
    <section className="ad-preview">
      <div className="ad-preview__bar">
        <span><i className="ad-live" /> Live preview {homeDirty && '— unsaved changes'}</span>
        <div className="a-seg">
          <button className={device === 'desktop' ? 'on' : ''} onClick={() => setDevice('desktop')}>Desktop</button>
          <button className={device === 'mobile' ? 'on' : ''} onClick={() => setDevice('mobile')}>Mobile</button>
        </div>
      </div>
      <div className={`ad-preview__stage ad-preview__stage--${device}`}>
        <iframe ref={frame} src="/" title="Preview" onLoad={() => frame.current?.contentWindow?.postMessage({ type: 'leon:draft', data: home }, window.location.origin)} />
      </div>
    </section>
  );

  let body;
  if (page === 'dashboard') body = <Dashboard go={setPage} settings={settings} home={home} />;
  else if (page === 'products') body = <ProductsAdmin onAuthError={logout} />;
  else if (page === 'orders') body = <OrdersAdmin onAuthError={logout} />;
  else if (page === 'pages') body = <PagesAdmin onStatus={flash} onAuthError={logout} />;
  else if (page === 'messages') body = <MessagesAdmin onAuthError={logout} />;
  else if (page === 'customers') body = <CustomersAdmin onAuthError={logout} />;
  else if (page === 'shoppers') body = <ShoppersAdmin onAuthError={logout} />;
  else if (page === 'analytics') body = <AnalyticsAdmin onAuthError={logout} />;
  else if (page === 'security') {
    body = (
      <div className="ad-security">
        <SecurityPage onStatus={flash} />
        <div className="ad-card ad-form">
          <h3 className="ad-form__title">Sign-in page background</h3>
          <Fields fields={SETTINGS_PAGES.adminLook} value={settings} onChange={setSettings} />
          <div className="ad-form__foot">
            <a className="a-btn a-btn--ghost" href="/admin" target="_blank" rel="noreferrer">Open sign-in page ↗</a>
            <button className="a-btn a-btn--primary" disabled={!settingsDirty} onClick={async () => { try { const s2 = await api.saveSettings(settings); setSettingsSaved(s2); setSettings(structuredClone(s2)); flash('Background saved ✓'); } catch (e) { if (e.status === 409 && confirm(`${e.message}\n\nReload now?`)) location.reload(); else flash(e.message); } }}>Save background</button>
          </div>
        </div>
      </div>
    );
  }
  else if (page === 'categories') body = <CategoriesPage onStatus={flash} />;
  else if (page === 'media') body = <div className="ad-card ad-form"><MediaPicker manage /></div>;
  else if (page === 'home') {
    body = (
      <div className="ad-editor">
        <div className="ad-sections">
          {sections.map((s, i) => (
            <div key={s.id} className={`ad-sec ${i === sel ? 'on' : ''} ${s.visible === false ? 'off' : ''}`} onClick={() => { setSel(i); scrollPreviewTo(i); }}>
              <span className="ad-sec__num">{i + 1}</span>
              <div className="ad-sec__meta"><small>{SECTION_TYPES[s.type]?.name || s.type}</small><b>{s.title || '(no title)'}</b></div>
              <div className="ad-sec__btns" onClick={(e) => e.stopPropagation()}>
                <button title="Move up" onClick={() => move(i, -1)}>↑</button>
                <button title="Move down" onClick={() => move(i, 1)}>↓</button>
                <button title={s.visible === false ? 'Show' : 'Hide'} onClick={() => setSections(sections.map((x, j) => (j === i ? { ...x, visible: x.visible === false } : x)))}>{s.visible === false ? '◌' : '●'}</button>
                <button title="Duplicate" onClick={() => { const n = [...sections]; n.splice(i + 1, 0, { ...structuredClone(s), id: uid() }); setSections(n); setSel(i + 1); }}>⧉</button>
                <button title="Delete" className="danger" onClick={() => { if (confirm(`Delete section "${s.title || s.type}"?`)) { setSections(sections.filter((_, j) => j !== i)); setSel(Math.max(0, i - 1)); } }}>✕</button>
              </div>
            </div>
          ))}
          {adding ? (
            <div className="ad-addgrid">
              {Object.entries(SECTION_TYPES).map(([k, t]) => <button key={k} onClick={() => addSection(k)}>{t.name}</button>)}
              <button className="ghost" onClick={() => setAdding(false)}>Cancel</button>
            </div>
          ) : <button className="a-btn a-btn--add" onClick={() => setAdding(true)}>+ Add section after #{sel + 1}</button>}
        </div>
        {current && (
          <div className="ad-card ad-form">
            <h3 className="ad-form__title">{SECTION_TYPES[current.type]?.name}</h3>
            <Fields key={current.id} fields={SECTION_TYPES[current.type]?.fields || []} value={current}
              onChange={(v) => setSections(sections.map((x, j) => (j === sel ? v : x)))} />
          </div>
        )}
      </div>
    );
  } else if (kind === 'home') {
    const [key, fields] = HOME_PAGES[page];
    body = (
      <div className="ad-card ad-form">
        <Fields fields={fields} value={home[key] || {}} onChange={(v) => setHome({ ...home, [key]: v })} />
        {page === 'header' && (
          <>
            <h3 className="ad-form__title">Announcement bar</h3>
            <Fields fields={ANNOUNCEMENT_FIELDS} value={home.header.announcement || {}} onChange={(v) => setHome({ ...home, header: { ...home.header, announcement: v } })} />
          </>
        )}
      </div>
    );
  } else if (kind === 'settings') {
    body = (
      <div className="ad-card ad-form ad-form--wide">
        {page === 'payments' && (
          <div className={`ad-banner ${settings.payments.razorpay.enabled && settings.payments.razorpay.keyId ? 'ok' : ''}`}>
            {settings.payments.razorpay.enabled && settings.payments.razorpay.keyId
              ? `Razorpay is ${/rzp_live_/.test(settings.payments.razorpay.keyId) ? 'LIVE — real payments' : 'in TEST mode'}.`
              : 'Online payment is off. Paste your Razorpay Key ID and Key Secret (Razorpay Dashboard → Account & Settings → API Keys), switch it on and save.'}
          </div>
        )}
        {page === 'offer' && (
          <div className="ad-banner ok">Save, then <a href="/?offer=1" target="_blank" rel="noreferrer"><b>preview the popup on the site ↗</b></a> (the preview link always opens it).</div>
        )}
        {page === 'marketing' && <div className="ad-banner">Code you paste here runs on every page of the live site. Only paste code from services you trust.</div>}
        <Fields fields={SETTINGS_PAGES[page]} value={settings} onChange={setSettings} />
      </div>
    );
  }

  return (
    <div className={`ad ${navOpen ? 'nav-open' : ''}`}>
      <aside className="ad-side">
        <div className="ad-side__brand"><img src={home.header.logo ? sized(home.header.logo, 480) : ''} alt="" /><span>Admin</span></div>
        <nav className="ad-side__nav">
          {NAV.map(([group, items]) => (
            <div key={group} className="ad-side__group">
              <p>{group}</p>
              {items.map(([k, label]) => (
                <button key={k} className={page === k ? 'on' : ''} onClick={() => setPage(k)}>
                  <Icon k={k} /><span>{label}</span>
                  {BADGE_OF[k] && badges[BADGE_OF[k]] > 0 && (
                    <b className={`ad-badge ${k === 'customers' ? 'ad-badge--total' : ''}`} title={BADGE_TITLE[k]}>{badges[BADGE_OF[k]] > 99 ? '99+' : badges[BADGE_OF[k]]}</b>
                  )}
                  {((k in HOME_PAGES && homeDirty) || (k in SETTINGS_PAGES && settingsDirty)) && <i className="ad-dot" title="Unsaved changes" />}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="ad-side__foot">
          <a href="/" target="_blank" rel="noreferrer">View store ↗</a>
          <button onClick={logout}>Sign out</button>
        </div>
      </aside>
      <div className="ad-scrim" onClick={() => setNavOpen(false)} />

      <div className="ad-main">
        <header className="ad-top">
          <button className="ad-burger" onClick={() => setNavOpen(true)} aria-label="Menu">☰</button>
          <div className="ad-top__title"><h1>{TITLES[page]}</h1><p>{DESCR[page]}</p></div>
          <div className="ad-top__actions">
            {status && <span className="ad-status">{status}</span>}
            {kind && (
              <>
                {!status && <span className="ad-status">{dirty ? 'Unsaved changes' : 'All changes saved'}</span>}
                <button className="a-btn a-btn--ghost" disabled={!dirty} onClick={discard}>Discard</button>
                <button className="a-btn a-btn--primary" disabled={!dirty} onClick={save}>Save & publish</button>
              </>
            )}
          </div>
        </header>
        <div className={`ad-content ${withPreview ? 'ad-content--split' : ''} ${page === 'products' ? 'ad-content--flush' : ''}`}>
          <div className="ad-content__main">{body}</div>
          {withPreview && preview}
        </div>
      </div>
    </div>
  );
}
