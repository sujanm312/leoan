import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { sized } from '../lib/img.js';
import { bag, wishlist, bagCount } from '../lib/store.js';
import { IconUser, IconHeart, IconBag, IconChevron, IconMenu, IconClose, IconPin, IconPhone, IconBell, IconArrow } from './Icons.jsx';
import { api } from '../lib/api.js';
import CubPeek from './CubPeek.jsx';
import MiniCart from './MiniCart.jsx';
import LocationPrompt from './LocationPrompt.jsx';
import { useLocationState, countryName } from '../lib/currency.js';
import { useAccount } from '../lib/account.js';

// categories ticked "show in menu" are added as tabs to menu items that have "add categories automatically" on
let catCache = null;
let catPromise = null;
if (typeof window !== 'undefined') {
  window.addEventListener('leon:catalog-updated', () => { catCache = null; catPromise = null; });
}
function useMenu(menu) {
  const [cats, setCats] = useState(catCache);
  useEffect(() => {
    const load = () => {
      if (!menu.some((m) => m.autoCategories)) return;
      if (catCache) { setCats(catCache); return; }
      catPromise ||= api.menuCategories().then((c) => (catCache = c));
      catPromise.then(setCats).catch(() => { catPromise = null; });
    };
    load();
    window.addEventListener('leon:catalog-updated', load);
    return () => window.removeEventListener('leon:catalog-updated', load);
  }, [menu]);
  return menu.map((m) => (m.autoCategories && cats ? { ...m, panels: [...(m.panels || []), ...cats.filter((c) => !(m.panels || []).some((p) => p.link === c.link))] } : m));
}

const UTIL_ICONS = { pin: IconPin, phone: IconPhone, bell: IconBell };
const isExternal = (l = '') => /^https?:/.test(l);
const SmartLink = ({ to, children, ...rest }) =>
  isExternal(to) ? <a href={to} target="_blank" rel="noreferrer" {...rest}>{children}</a> : <Link to={to || '#'} {...rest}>{children}</Link>;

/* ---------- desktop mega panel: tabs → image tiles → view all → "be inspired" links ---------- */
function MegaPanel({ item, onClose }) {
  const [tab, setTab] = useState(0);
  const row = useRef(null);
  const [canScroll, setCanScroll] = useState({ l: false, r: false });
  const panel = item.panels[tab] || item.panels[0];

  const measure = () => {
    const el = row.current;
    if (!el) return;
    setCanScroll({ l: el.scrollLeft > 4, r: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  };
  useEffect(() => {
    const el = row.current;
    if (el) el.scrollLeft = 0;
    const id = requestAnimationFrame(measure);
    const ro = typeof ResizeObserver !== 'undefined' && el ? new ResizeObserver(measure) : null;
    if (ro && el) ro.observe(el);
    window.addEventListener('resize', measure);
    return () => { cancelAnimationFrame(id); ro?.disconnect(); window.removeEventListener('resize', measure); };
  }, [tab, item, panel?.tiles?.length]);
  const scrollBy = (d) => row.current?.scrollBy({ left: d * row.current.clientWidth * 0.8, behavior: 'smooth' });

  return (
    <div className="mega__inner">
      {item.panels.length > 1 && (
        <div className="mega__tabs" role="tablist">
          {item.panels.map((p, i) => (
            p.link ? (
              <SmartLink key={i} to={p.link} role="tab" aria-selected={i === tab} className={i === tab ? 'on' : ''} onMouseEnter={() => setTab(i)} onFocus={() => setTab(i)} onClick={() => setTimeout(onClose, 0)}>
                {p.label}
              </SmartLink>
            ) : (
              <button key={i} role="tab" aria-selected={i === tab} className={i === tab ? 'on' : ''} onMouseEnter={() => setTab(i)} onClick={() => setTab(i)}>
                {p.label}
              </button>
            )
          ))}
        </div>
      )}
      <div className="mega__rowwrap">
        {canScroll.l && <button className="mega__arrow mega__arrow--l" onClick={() => scrollBy(-1)} aria-label="Scroll left">‹</button>}
        <div className="mega__tiles" ref={row} onScroll={measure} key={tab}>
          {(panel?.tiles || []).map((t, i) => (
            <SmartLink key={i} to={t.link} className="mega__tile" onClick={onClose} style={{ animationDelay: `${i * 55}ms` }}>
              <span className={`mega__img ${!t.image ? 'mega__img--empty' : ''}`}>
                {t.image ? <img src={sized(t.image, 480)} alt={t.label} loading="lazy" /> : <span>LEON</span>}
              </span>
              <span className="mega__cap">{t.label}</span>
            </SmartLink>
          ))}
        </div>
        {canScroll.r && <button className="mega__arrow mega__arrow--r" onClick={() => scrollBy(1)} aria-label="Scroll right">›</button>}
      </div>
      {panel?.link && <SmartLink to={panel.link} className="mega__all" onClick={onClose}>View all</SmartLink>}
      {item.inspire?.links?.length > 0 && (
        <div className="mega__inspire">
          <p className="mega__inspire-title">{item.inspire.title}</p>
          <div className="mega__inspire-links">
            {item.inspire.links.map((l, i) => <SmartLink key={i} to={l.link} onClick={onClose}>{l.label}</SmartLink>)}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- mobile: full-screen drill-down (list → sub-list → 2-column image grid) ---------- */
function MobileMenu({ data, open, onClose, place, onPickLocation }) {
  const [stack, setStack] = useState([]); // [{ i }, { p }]
  useEffect(() => { if (!open) { const t = setTimeout(() => setStack([]), 400); return () => clearTimeout(t); } }, [open]);
  const item = stack[0] ? data.menu[stack[0].i] : null;
  const panel = stack[1] && item ? item.panels[stack[1].p] : null;
  const level = stack.length;
  const back = () => setStack(stack.slice(0, -1));

  return (
    <div className={`mnav ${open ? 'is-open' : ''}`} aria-hidden={!open}>
      <div className="mnav__top">
        <button onClick={onClose} aria-label="Close menu"><IconClose /></button>
        {data.logo && <img src={sized(data.logo, 480)} alt={data.logoAlt || ''} className="mnav__logo" />}
        <span style={{ width: 24 }} />
      </div>
      <div className="mnav__viewport">
        <div className="mnav__track" style={{ transform: `translateX(${-level * 100}%)` }}>
          <div className="mnav__level">
            <nav className="mnav__list">
              {data.menu.map((m, i) => (m.panels?.length ? (
                <button key={i} className="mnav__link" onClick={() => setStack([{ i }])}>{m.label}<IconChevron className="mnav__chev" /></button>
              ) : (
                <SmartLink key={i} to={m.link} className="mnav__link" onClick={onClose}>{m.label}</SmartLink>
              )))}
            </nav>
            <div className="mnav__util">
              <button onClick={onPickLocation}><IconPin /> <span>{place}</span></button>
              {(data.utilityLinks || []).map((u, i) => {
                const I = UTIL_ICONS[u.icon] || IconArrow;
                const inner = <><I /> <span>{u.label}</span></>;
                return u.link ? <SmartLink key={i} to={u.link} onClick={onClose}>{inner}</SmartLink> : <span key={i}>{inner}</span>;
              })}
              <Link to="/wishlist" onClick={onClose}><IconHeart /> <span>Wish List</span></Link>
              <Link to="/account" onClick={onClose}><IconUser /> <span>My Account / Dashboard</span></Link>
              <Link to="/account?tab=track" onClick={onClose}><IconPin /> <span>Track Your Order</span></Link>
            </div>
          </div>
          <div className="mnav__level">
            {item && (
              <>
                <button className="mnav__back" onClick={back}><IconChevron className="mnav__chev mnav__chev--back" />{item.label}</button>
                <nav className="mnav__list mnav__list--sub">
                  {item.panels.map((p, k) => (
                    <button key={k} className="mnav__link mnav__link--sub" onClick={() => setStack([stack[0], { p: k }])}>{p.label}<IconChevron className="mnav__chev" /></button>
                  ))}
                  {item.link && <SmartLink to={item.link} className="mnav__link mnav__link--sub" onClick={onClose}>View all</SmartLink>}
                </nav>
                {item.inspire?.links?.length > 0 && (
                  <div className="mnav__inspire">
                    <p>{item.inspire.title}</p>
                    {item.inspire.links.map((l, k) => <SmartLink key={k} to={l.link} onClick={onClose}>{l.label}</SmartLink>)}
                  </div>
                )}
              </>
            )}
          </div>
          <div className="mnav__level">
            {panel && (
              <>
                <button className="mnav__back" onClick={back}><IconChevron className="mnav__chev mnav__chev--back" />{panel.label}</button>
                <div className="mnav__grid">
                  {panel.tiles.map((t, k) => (
                    <SmartLink key={k} to={t.link} className="mnav__tile" onClick={onClose}>
                      <span className="mnav__img">{t.image && <img src={sized(t.image, 480)} alt="" loading="lazy" />}</span>
                      <span>{t.label}</span>
                    </SmartLink>
                  ))}
                </div>
                {panel.link && <SmartLink to={panel.link} className="mnav__viewall" onClick={onClose}>View all</SmartLink>}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Header({ data: raw, overHero, freeAbove }) {
  const data = { ...raw, menu: useMenu(raw.menu || []) };
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [mega, setMega] = useState(-1);
  const [cartOpen, setCartOpen] = useState(false);
  const [picker, setPicker] = useState(false);
  const loc = useLocationState();
  const place = loc?.country ? (loc.city && loc.source === 'gps' ? `${loc.city}, ${countryName(loc.country)}` : countryName(loc.country)) : 'Select location';
  const [justAdded, setJustAdded] = useState(null);
  const closeTimer = useRef(0);
  const logoRef = useRef(null);
  const barRef = useRef(null);
  const { pathname, search } = useLocation();
  const { customer } = useAccount();
  const bagItems = bag.use();
  const wish = wishlist.use();

  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setScrolled(y > 10);
      // ignore the iPhone "bounce" at the very top/bottom and tiny finger wobbles — they made the header flicker
      if (y < 0 || y > max - 2 || Math.abs(y - last) < 6) return;
      setHidden(y > 300 && y > last && mega < 0 && !cartOpen);
      last = y;
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [mega, cartOpen]);

  // open the mini bag right after "Add to bag"
  useEffect(() => {
    const on = (e) => { setJustAdded(e.detail); setCartOpen(true); setHidden(false); };
    window.addEventListener('leon:bag-added', on);
    return () => window.removeEventListener('leon:bag-added', on);
  }, []);

  // close menus on navigation / Escape
  useEffect(() => { setMega(-1); setDrawer(false); setCartOpen(false); }, [pathname, search]);
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') { setMega(-1); setDrawer(false); setCartOpen(false); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  useEffect(() => {
    document.body.style.overflow = drawer ? 'hidden' : '';
    if (drawer) window.__lenis?.stop(); else window.__lenis?.start();
    return () => { document.body.style.overflow = ''; window.__lenis?.start(); };
  }, [drawer]);

  const openMega = (i) => { clearTimeout(closeTimer.current); setCartOpen(false); setMega(i); };
  const leaveMega = () => { clearTimeout(closeTimer.current); closeTimer.current = setTimeout(() => setMega(-1), 220); };

  const transparent = overHero && !scrolled && !drawer && mega < 0;
  const ann = data.announcement;
  const count = bagCount(bagItems);
  const megaItem = data.menu[mega];
  const showCub = data.cubPeek !== false && !/^\/(cart|checkout)/.test(pathname);

  return (
    <>
      {ann?.enabled && ann.text && (
        <div className="announce">{ann.link ? <SmartLink to={ann.link}>{ann.text}</SmartLink> : ann.text}</div>
      )}
      <header className={`hdr ${transparent ? 'hdr--clear' : ''} ${scrolled ? 'hdr--scrolled' : ''} ${hidden ? 'hdr--hidden' : ''} ${mega >= 0 ? 'hdr--mega' : ''}`}
        onMouseLeave={leaveMega} onMouseEnter={() => clearTimeout(closeTimer.current)}>
        {/* row 1: utility links · logo · icons (Cartier layout) */}
        <div className="hdr__top" ref={barRef}>
          <div className="hdr__left">
            <button className="hdr__burger" aria-label="Open menu" onClick={() => setDrawer(true)}><IconMenu /></button>
            <div className="hdr__util">
              <button className="hdr__loc" onClick={() => setPicker(true)} title="Change location & currency">
                <IconPin width={15} height={15} /><span>{place}</span>
              </button>
              {(data.utilityLinks || []).map((u, i) => {
                const I = UTIL_ICONS[u.icon] || IconArrow;
                const inner = <><I width={15} height={15} /><span>{u.label}</span></>;
                return u.link ? <SmartLink key={i} to={u.link}>{inner}</SmartLink> : <span key={i}>{inner}</span>;
              })}
            </div>
          </div>

          <Link to="/" className="hdr__logo" aria-label={data.logoAlt || 'Home'}>
            {data.logo ? <img ref={logoRef} src={sized(data.logo, 480)} alt={data.logoAlt || 'Logo'} height="40" fetchpriority="high" /> : <span>{data.logoAlt}</span>}
          </Link>

          <div className="hdr__right">
            {data.showWishlist && (
              <Link to="/wishlist" className="hdr__icon hdr__icon--wish" aria-label="Wish list">
                <IconHeart />{wish.length > 0 && <span className="badge">{wish.length}</span>}
              </Link>
            )}
            {data.showAccount && (
              <Link to="/account" className={`hdr__icon ${customer ? 'hdr__icon--acct' : ''}`} aria-label={customer ? 'My Dashboard' : 'My account'} title={customer ? `Dashboard — ${customer.name}` : 'My account'}>
                <IconUser />{customer && <span className="hdr__dot" aria-hidden="true" />}
              </Link>
            )}
            {data.showCart && (
              <button className={`hdr__icon ${cartOpen ? 'on' : ''}`} aria-label="Shopping bag" aria-expanded={cartOpen} data-bag-toggle
                onClick={() => { setMega(-1); setJustAdded(null); setCartOpen(!cartOpen); }}>
                <IconBag />{count > 0 && <span className="badge">{count}</span>}
              </button>
            )}
          </div>
          {showCub && data.logo && <CubPeek logoRef={logoRef} barRef={barRef} anchor={Number(data.cubAnchor) || undefined} />}
        </div>

        {/* row 2: the menu, centred under the logo */}
        <nav className="hdr__nav" aria-label="Main">
          {data.menu.map((item, i) => (
            item.panels?.length ? (
              <button key={i} className={`hdr__link ${mega === i ? 'on' : ''}`} aria-expanded={mega === i}
                onMouseEnter={() => openMega(i)} onClick={() => (mega === i ? setMega(-1) : openMega(i))}>
                {item.label}
              </button>
            ) : (
              <SmartLink key={i} to={item.link} className="hdr__link" onMouseEnter={() => setMega(-1)}>{item.label}</SmartLink>
            )
          ))}
        </nav>

        <div className={`mega ${mega >= 0 ? 'is-open' : ''}`} aria-hidden={mega < 0}>
          {megaItem?.panels?.length > 0 && <MegaPanel key={mega} item={megaItem} onClose={() => setMega(-1)} />}
        </div>
        <MiniCart open={cartOpen} onClose={() => setCartOpen(false)} justAdded={justAdded} freeAbove={freeAbove} />
      </header>
      <div className={`mega-scrim ${mega >= 0 ? 'is-on' : ''}`} onMouseEnter={leaveMega} onClick={() => setMega(-1)} />

      <MobileMenu data={data} open={drawer} onClose={() => setDrawer(false)} place={place} onPickLocation={() => { setDrawer(false); setPicker(true); }} />
      <LocationPrompt pickerOpen={picker} onPickerClose={() => setPicker(false)} />
    </>
  );
}
