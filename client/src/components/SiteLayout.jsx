import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import Header from './Header.jsx';
import Footer from './Footer.jsx';
import OfferPopup from './OfferPopup.jsx';
import ChatWidget from './ChatWidget.jsx';
import LoginPrompt from './LoginPrompt.jsx';
import CookieBanner from './CookieBanner.jsx';
import { useConsent } from '../lib/consent.js';
import { trackVisit, startLivePing } from '../lib/visits.js';
import Snow, { snowActive } from './Snow.jsx';
import { useSmoothScroll } from '../lib/useSmoothScroll.js';
import { initTracking, pageView } from '../lib/pixel.js';
import { useAccount } from '../lib/account.js';

// Header/footer/theme come from the home page settings, loaded once and shared by every page.
let siteCache = window.__HOME__ || null;
let sitePromise = null;
export function useSite() {
  const [site, setSite] = useState(siteCache);
  useEffect(() => {
    if (siteCache) return;
    sitePromise ||= api.getHome().then((d) => (siteCache = d));
    sitePromise.then(setSite).catch(() => {});
  }, []);
  return [site, (d) => { siteCache = d; setSite(d); }];
}

// Public store settings (product page texts, checkout, payments on/off, pixel id…)
let settingsCache = window.__SETTINGS__ || null;
let settingsPromise = null;
export function useSettings() {
  const [s, setS] = useState(settingsCache);
  useEffect(() => {
    if (settingsCache) return;
    settingsPromise ||= api.settings().then((d) => (settingsCache = d));
    settingsPromise.then(setS).catch(() => {});
  }, []);
  return s;
}

export default function SiteLayout({ site, overHero = false, children }) {
  const { pathname } = useLocation();
  useSmoothScroll(true);
  useAccount();
  const settings = useSettings();

  // home-only preview: other pages are switched off — redirect home and stop internal links
  const navigate = useNavigate();
  const homeOnly = !!settings?.preview?.homeOnly;
  const [note, setNote] = useState('');
  const openShop = !!settings?.preview?.openShop;
  const allowed = (path) => path === '/' || path.startsWith('/admin') || (openShop && /^\/(shop|category|product)(\/|$)/.test(path));
  useEffect(() => { if (homeOnly && !allowed(pathname)) navigate('/', { replace: true }); }, [homeOnly, openShop, pathname]); // eslint-disable-line
  useEffect(() => {
    if (!homeOnly) return;
    let t;
    const onClick = (e) => {
      const a = e.target.closest('a[href]');
      if (!a) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || allowed(url.pathname)) return;
      e.preventDefault(); e.stopPropagation();
      setNote(settings.preview.message || 'This page is coming soon.');
      clearTimeout(t); t = setTimeout(() => setNote(''), 2600);
    };
    document.addEventListener('click', onClick, true);
    return () => { document.removeEventListener('click', onClick, true); clearTimeout(t); };
  }, [homeOnly, openShop, settings]); // eslint-disable-line

  // pixel / analytics: start once settings are known, then one PageView per route
  // LEON's own visitor counter (no cookies, so it runs for everyone)
  useEffect(() => { trackVisit(pathname); startLivePing(); }, [pathname]);

  // only after the visitor allows cookies
  const consent = useConsent();
  useEffect(() => { if (settings && consent === 'all') { initTracking(settings); pageView(pathname); } }, [settings, pathname, consent]);

  // new page → start at the top
  useEffect(() => {
    if (window.__lenis) window.__lenis.scrollTo(0, { immediate: true });
    else window.scrollTo(0, 0);
  }, [pathname]);

  if (!site) return <div className="page-loader"><span /></div>;
  const theme = site.theme || {};
  const style = {
    '--primary': theme.primary || '#143F1B',
    '--accent': theme.accent || '#B08D57',
    '--header-bg': theme.headerBg || '#F7F7F7',
  };
  return (
    <div className="site" style={style}>
      <Header data={site.header} overHero={overHero} freeAbove={settings?.shipping?.freeAbove} />
      <main>{children}</main>
      <Footer data={site.footer} settings={settings} />
      <OfferPopup offer={settings?.offerPopup} />
      <ChatWidget chat={settings?.chat} />
      <LoginPrompt />
      <CookieBanner />
      <div className={`soon-note ${note ? 'is-on' : ''}`} role="status" aria-live="polite">{note}</div>
      {snowActive(theme) && <Snow density={theme.snowDensity || 'normal'} />}
    </div>
  );
}
