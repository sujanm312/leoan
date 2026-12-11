import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import SiteLayout, { useSite, useSettings } from '../components/SiteLayout.jsx';
import ProductCard from '../components/ProductCard.jsx';
import Spin360 from '../components/Spin360.jsx';
import SizeGuide, { guideFor } from '../components/SizeGuide.jsx';
import { IconClose, IconCube, IconChevron } from '../components/Icons.jsx';
import { sized, srcSet } from '../lib/img.js';
import { addToBag, toggleWish, wishlist, requireLogin } from '../lib/store.js';
import { useMoney } from '../lib/useMoney.js';
import { useReveal } from '../lib/useReveal.js';
import { track } from '../lib/pixel.js';
import { useSwipe } from '../lib/useSwipe.js';

const Viewer3D = lazy(() => import('../components/Viewer3D.jsx'));
const mustChoose = (o) => /size/i.test(o.name);
const RECENT = 'leon_recent';

const ic = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round' };
const Icon = {
  truck: () => <svg {...ic}><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7M7 18.5a1.5 1.5 0 1 0 0-.01M17 18.5a1.5 1.5 0 1 0 0-.01" /></svg>,
  bag: () => <svg {...ic}><path d="M5 8h14l-1 12H6L5 8z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>,
  returns: () => <svg {...ic}><path d="M4 9h11a5 5 0 0 1 0 10H8" /><path d="M8 5L4 9l4 4" /></svg>,
  gift: () => <svg {...ic}><path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7H8.5a2 2 0 1 1 0-4C11 3 12 7 12 7zM12 7h3.5a2 2 0 1 0 0-4C13 3 12 7 12 7z" /></svg>,
  diamond: () => <svg {...ic}><path d="M6 4h12l3 5-9 11L3 9zM3 9h18M9 4l3 16 3-16" /></svg>,
  clock: () => <svg {...ic}><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 2" /></svg>,
  book: () => <svg {...ic}><path d="M4 5h7a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4zM20 5h-7a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h7z" /></svg>,
  share: () => <svg {...ic}><circle cx="6" cy="12" r="2.2" /><circle cx="17" cy="6" r="2.2" /><circle cx="17" cy="18" r="2.2" /><path d="M8 11l7-4M8 13l7 4" /></svg>,
  heart: ({ on }) => <svg {...ic} fill={on ? 'currentColor' : 'none'}><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" /></svg>,
};
const perkIcon = (t) => (/ship|deliver/i.test(t) ? Icon.truck : /return|exchange|warrant/i.test(t) ? Icon.returns : /gift|box|pack/i.test(t) ? Icon.gift : Icon.diamond);

function initialSelection(p, params) {
  const sel = {};
  for (const o of p.options || []) {
    const fromUrl = params.get(o.name.toLowerCase());
    if (fromUrl && o.values.some((v) => v.value === fromUrl)) sel[o.name] = fromUrl;
    else if (!mustChoose(o) || o.values.length === 1) sel[o.name] = o.values[0]?.value;
  }
  return sel;
}

function Modal({ title, onClose, children }) {
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k); window.__lenis?.stop(); document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); window.__lenis?.start(); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <div className="modal" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal__box" onClick={(e) => e.stopPropagation()}>
        <button className="modal__close" onClick={onClose} aria-label="Close"><IconClose /></button>
        <p className="eyebrow">LEON</p>
        <h2 className="modal__title">{title}</h2>
        {children}
      </div>
    </div>
  );
}

function Lightbox({ images, index, onClose, onStep }) {
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') onStep(1); if (e.key === 'ArrowLeft') onStep(-1); };
    window.addEventListener('keydown', k); window.__lenis?.stop(); document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); window.__lenis?.start(); document.body.style.overflow = ''; };
  }, [onClose, onStep]);
  const m = images[index];
  const swipe = useSwipe(onStep, { threshold: 0.12 });
  return (
    <div className="lightbox" role="dialog" aria-modal="true" onClick={onClose} {...(images.length > 1 ? swipe.handlers : {})}>
      <img loading="lazy" decoding="async" src={sized(m.url, 2560)} alt={m.alt || ''} draggable={false} onClick={(e) => e.stopPropagation()}
        style={{ transform: swipe.dx ? `translate3d(${swipe.dx}px,0,0)` : undefined, transition: swipe.dragging ? 'none' : 'transform .3s' }} />
      <button className="lightbox__close" onClick={onClose} aria-label="Close"><IconClose /></button>
      {images.length > 1 && (
        <>
          <button className="lightbox__nav lightbox__nav--prev" onClick={(e) => { e.stopPropagation(); onStep(-1); }} aria-label="Previous">‹</button>
          <button className="lightbox__nav lightbox__nav--next" onClick={(e) => { e.stopPropagation(); onStep(1); }} aria-label="Next">›</button>
          <span className="lightbox__count">{index + 1} / {images.length}</span>
        </>
      )}
    </div>
  );
}

export default function Product() {
  const [site] = useSite();
  const settings = useSettings();
  const pp = settings?.productPage || {};
  const money = useMoney();
  const nav = useNavigate();
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [sel, setSel] = useState({});
  const [active, setActive] = useState(0); // -1 = 3D / 360°, else photo index
  const [lightbox, setLightbox] = useState(-1);
  const [warn, setWarn] = useState('');
  const [modal, setModal] = useState('');
  const [more, setMore] = useState(false);
  const [details, setDetails] = useState(false);
  const [openAcc, setOpenAcc] = useState(-1);
  const [shared, setShared] = useState('');
  const [recent, setRecent] = useState([]);
  const wish = wishlist.use();
  const thumbs = useRef(null);

  useEffect(() => {
    setData(null); setErr(''); setMore(false); setDetails(false);
    api.product(slug, params.get('preview')).then((d) => {
      const p = d.product;
      setData(d);
      setSel(initialSelection(p, params));
      const has360 = (p.spin360?.frames?.length || 0) >= 8;
      const hasModel = !!(p.model3d?.url || has360);
      setActive(hasModel ? -1 : 0);
      document.title = `${p.name} — LEON`;
      track('ViewContent', { content_ids: [p.id], content_name: p.name, content_type: 'product', value: p.price, currency: 'INR' });
      // recently viewed (Cartier feature)
      let list = [];
      try { list = JSON.parse(localStorage.getItem(RECENT) || '[]'); } catch {}
      const others = list.filter((x) => x !== p.slug).slice(0, 4);
      try { localStorage.setItem(RECENT, JSON.stringify([p.slug, ...others].slice(0, 12))); } catch {}
      if (others.length) api.products({ slugs: others.join(',') }).then((r) => setRecent(r.products)).catch(() => {});
      else setRecent([]);
    }).catch((e) => setErr(e.status === 404 ? 'notfound' : e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);
  useReveal([data, recent]);

  const p = data?.product;
  const images = useMemo(() => {
    if (!p) return [];
    const match = p.media.filter((m) => Object.entries(m.tags || {}).every(([k, v]) => !sel[k] || sel[k] === v));
    return match.length ? match : p.media;
  }, [p, sel]);
  const variant = useMemo(() => p?.variants.find((v) => Object.entries(v.options).every(([k, val]) => sel[k] === val)) || null, [p, sel]);
  const shownVariant = variant || p?.variants.find((v) => Object.entries(sel).every(([k, val]) => !val || v.options[k] === val));
  const price = variant?.price ?? p?.price;
  const shownPrice = shownVariant?.price ?? price;
  const missing = p?.options.filter((o) => !sel[o.name]) || [];
  const inStock = variant ? Number(variant.stock) > 0 : true;
  const has3d = !!p?.model3d?.url;
  const frames = p?.spin360?.frames || [];
  const has360 = frames.length >= 8;
  const hasStage = has3d || has360;
  const colourOpt = p?.options.find((o) => o.type === 'colour');
  const chipOpts = p?.options.filter((o) => o.type !== 'colour') || [];
  const liked = p && wish.includes(p.slug);
  const otherAccs = (pp.accordions || []).filter((a) => !/timeline/i.test(a.title) && !/delivery.*return|return.*delivery/i.test(a.title));
  const sizeOpt = p?.options.find(mustChoose);
  const sizeGuide = sizeOpt ? guideFor(pp.sizeGuides, p) : null;
  const ref = shownVariant?.sku || p?.specs?.find((s) => /code/i.test(s.label))?.value;

  const colourThumb = (val) => {
    if (!p || !colourOpt) return '';
    const m = p.media.find((x) => x.tags?.[colourOpt.name] === val && Object.entries(sel).every(([k, sVal]) => k === colourOpt.name || !sVal || !x.tags?.[k] || x.tags[k] === sVal))
      || p.media.find((x) => x.tags?.[colourOpt.name] === val)
      || p.media[0];
    return m?.url || '';
  };

  // texts written for one colour ("…with a Yellow Gold finish") follow the colour the customer picks
  const colourNames = colourOpt ? colourOpt.values.map((v) => v.value).sort((a, b) => b.length - a.length) : [];
  const chosenColour = colourOpt ? sel[colourOpt.name] : '';
  const finishText = (t) => {
    if (!t || !chosenColour || !colourNames.length) return t;
    const names = colourNames.map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    const hyph = colourNames.map((c) => c.toLowerCase().replace(/\s+/g, '-').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    return t
      .replace(new RegExp(`(${names})(\\s+finish)`, 'gi'), (_m, _c, rest) => `${chosenColour}${rest}`)
      .replace(new RegExp(`\\b(${hyph})(\\s+tone)`, 'g'), (_m, _c, rest) => `${chosenColour.toLowerCase().replace(/\s+/g, '-')}${rest}`);
  };

  const choose = (name, value, showPhoto = false) => {
    setSel({ ...sel, [name]: value }); setWarn('');
    setActive((a) => (showPhoto ? 0 : a === -1 ? -1 : 0));
    const q = new URLSearchParams(params); q.set(name.toLowerCase(), value); setParams(q, { replace: true });
  };
  const step = (d) => {
    const order = [...(hasStage ? [-1] : []), ...images.map((_, i) => i)];
    const at = Math.max(0, order.indexOf(active));
    setActive(order[(at + d + order.length) % order.length]);
    thumbs.current?.children[(at + d + order.length) % order.length]?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  };
  const swipe = useSwipe(step);
  const add = (thenCheckout) => {
    if (missing.length && sizeGuide && missing.every(mustChoose)) { setModal('findsize'); return; }
    if (missing.length) { setWarn(`Please select your ${missing.map((o) => o.name.toLowerCase()).join(' and ')}`); document.querySelector('.pd-opts')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (!variant) { setWarn('This combination is not available'); return; }
    const line = { productId: p.id, slug: p.slug, name: p.name, variantId: variant.id, options: variant.options, price, prices: variant.prices || null, image: images[0]?.url };
    // not signed in → the login box opens first, then the piece is added (and "Buy now" goes on to checkout)
    const finish = () => {
      addToBag(line);
      track('AddToCart', { content_ids: [variant.id], content_name: p.name, content_type: 'product', value: price, currency: 'INR' });
      if (thenCheckout) nav('/checkout');
    };
    if (requireLogin('bag', finish)) finish();
  };
  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) { await navigator.share({ title: p.name, text: `${p.name} — LEON`, url }); return; }
      await navigator.clipboard.writeText(url); setShared('Link copied'); setTimeout(() => setShared(''), 2000);
    } catch {}
  };

  if (err === 'notfound') {
    return (
      <SiteLayout site={site}>
        <div className="coming-soon"><p className="eyebrow">LEON</p><h1 className="display">This creation could not be found</h1><Link className="btn btn-outline-dark" to="/shop">View all creations</Link></div>
      </SiteLayout>
    );
  }

  const chips = chipOpts.map((o) => (
    <div className="pd-row pd-opts" key={o.name}>
      <div className="pd-row__label">
        <span>{o.name}</span>
        {mustChoose(o) && <button className="pd-link" onClick={() => setModal(sizeGuide ? 'findsize' : 'size')}>{sizeGuide ? pp.findSize?.linkLabel || 'Find your size' : 'Size Guide'}</button>}
      </div>
      {mustChoose(o) && sizeGuide && o.values.length > 8 ? (
        // many sizes (rings): one "Select size" field that opens the size guide, like Cartier
        <button className={`pd-sizesel ${sel[o.name] ? 'is-set' : ''}`} onClick={() => setModal('findsize')} aria-haspopup="dialog">
          <span>{sel[o.name] ? `${o.name} ${sel[o.name]}` : pp.findSize?.chooseLabel || 'Select size'}</span>
          <svg width="12" height="8" viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>
        </button>
      ) : (
        <div className="pd-chips" role="radiogroup" aria-label={o.name}>
          {o.values.map((v) => (
            <button key={v.value} role="radio" aria-checked={sel[o.name] === v.value} className={`pd-chip ${sel[o.name] === v.value ? 'on' : ''}`} onClick={() => choose(o.name, v.value)}>{v.value}</button>
          ))}
        </div>
      )}
    </div>
  ));

  return (
    <SiteLayout site={site}>
      {!p ? (
        <div className="pd pd--loading"><div className="pd-gallery"><div className="pd-stage sk" /></div><div className="pd-info"><span className="sk sk--title" /><span className="sk sk--line" /></div></div>
      ) : (
        <>
          <nav className="crumbs pd-crumbs" aria-label="Breadcrumb">
            <Link to="/">Home</Link><span>»</span>
            {data.category && <><Link to={`/category/${data.category.slug}`}>{data.category.name}</Link><span>»</span></>}
            <span>{p.name}</span>
          </nav>

          <div className="pd">
            {/* ---------- gallery ---------- */}
            <div className="pd-gallery">
              <div className="pd-stage">
                {hasStage && active === -1 ? (
                  has3d ? (
                    <Suspense fallback={<div className="v3d"><div className="v3d__loading"><span /></div></div>}>
                      <Viewer3D model={p.model3d} options={sel} />
                    </Suspense>
                  ) : <Spin360 frames={frames} />
                ) : images.length ? (
                  <div className={`pd-track ${swipe.dragging ? 'is-dragging' : ''}`} {...swipe.handlers}
                    style={{ transform: `translate3d(calc(${-Math.max(0, active) * 100}% + ${swipe.dx}px),0,0)` }}>
                    {images.map((m, i) => (
                      <button key={m.url} className="pd-stage__img" onClick={() => setLightbox(i)} aria-label="Zoom image" tabIndex={i === Math.max(0, active) ? 0 : -1} aria-hidden={i !== Math.max(0, active)}>
                        <img src={sized(m.url, 1440)} srcSet={srcSet(m.url, [720, 1080, 1440, 1920])} draggable={false}
                          sizes="(max-width: 1024px) 100vw, 50vw" alt={m.alt || p.name}
                          loading={Math.abs(i - Math.max(0, active)) <= 1 ? 'eager' : 'lazy'} fetchpriority={i === Math.max(0, active) ? 'high' : 'auto'} />
                      </button>
                    ))}
                  </div>
                ) : null}
                {images.length + (hasStage ? 1 : 0) > 1 && (
                  <div className="pd-dots-pager" aria-hidden="true">
                    {[...(hasStage ? [-1] : []), ...images.map((_, i) => i)].map((k) => <i key={k} className={k === active ? 'on' : ''} />)}
                  </div>
                )}
                {hasStage && active === -1 && <span className="stage__badge"><IconCube width={14} height={14} /> 360°</span>}
                <button className={`pd-wish ${liked ? 'on' : ''}`} onClick={() => toggleWish(p.slug)} aria-label={liked ? 'Remove from wish list' : 'Add to wish list'}><Icon.heart on={liked} /></button>
              </div>
              <div className="pd-thumbs">
                <button className="pd-thumbs__arrow" onClick={() => step(-1)} aria-label="Previous"><IconChevron style={{ transform: 'rotate(90deg)' }} /></button>
                <div className="pd-thumbs__row" ref={thumbs}>
                  {hasStage && (
                    <button className={`pd-thumb pd-thumb--360 ${active === -1 ? 'on' : ''}`} onClick={() => setActive(-1)} aria-label="360° view">
                      {images[0] && <img loading="lazy" decoding="async" src={sized(images[0].url, 480)} alt="" />}<span><IconCube width={18} height={18} />360°</span>
                    </button>
                  )}
                  {images.map((m, i) => (
                    <button key={m.url} className={`pd-thumb ${active === i ? 'on' : ''}`} onClick={() => setActive(i)} aria-label={`Photo ${i + 1}`}>
                      <img src={sized(m.url, 480)} alt="" loading="lazy" />
                    </button>
                  ))}
                </div>
                <button className="pd-thumbs__arrow" onClick={() => step(1)} aria-label="Next"><IconChevron style={{ transform: 'rotate(-90deg)' }} /></button>
              </div>
            </div>

            {/* ---------- details (leonrare order on desktop; CSS reorders on phones) ---------- */}
            <div className="pd-info">
              <h1 className="pd-title">{p.name}</h1>

              <div className="pd-desc">
                <p className="pd-desc__label">Product description:</p>
                <p className={`pd-desc__text ${more ? 'is-open' : ''}`}>{p.shortDescription}</p>
                {p.shortDescription?.length > 160 && <button className="pd-link" onClick={() => setMore(!more)}>{more ? 'Read less' : '… Read More'}</button>}
              </div>

              <div className={`pd-details ${details ? 'is-open' : ''}`}>
                <div className="pd-details__head">
                  <button className="pd-details__toggle" onClick={() => setDetails(!details)} aria-expanded={details}><span className="pd-plus" />Product details</button>
                  {colourOpt && (
                    <div className="pd-dots" role="radiogroup" aria-label={colourOpt.name}>
                      {colourOpt.values.map((v) => {
                        const thumb = colourThumb(v.value);
                        const on = sel[colourOpt.name] === v.value;
                        return thumb ? (
                          <button key={v.value} type="button" role="radio" aria-checked={on} title={v.value} aria-label={v.value}
                            className={`pd-swatch ${on ? 'on' : ''}`} onClick={() => choose(colourOpt.name, v.value, true)}>
                            <img loading="lazy" decoding="async" src={sized(thumb, 480)} alt={v.value} />
                          </button>
                        ) : (
                          <button key={v.value} type="button" role="radio" aria-checked={on} title={v.value} aria-label={v.value}
                            className={`pd-dot ${on ? 'on' : ''}`} style={{ '--c': v.hex }} onClick={() => choose(colourOpt.name, v.value, true)} />
                        );
                      })}
                    </div>
                  )}
                </div>
                <div className="pd-details__body"><div>
                  {colourOpt && <p className="pd-details__finish">Finish: <b>{sel[colourOpt.name]}</b></p>}
                  {p.description && <p>{finishText(p.description)}</p>}
                  {p.specs?.length > 0 && <dl className="specs">{p.specs.map((s) => <div key={s.label}><dt>{s.label}</dt><dd>{chosenColour && /finish/i.test(s.label) ? `${chosenColour} Finish` : chosenColour && /^colou?r$/i.test(s.label) ? chosenColour : s.value}</dd></div>)}</dl>}
                  {otherAccs.map((a, i) => (
                    <div key={i} className={`acc ${openAcc === i ? 'is-open' : ''}`}>
                      <button className="acc__head" onClick={() => setOpenAcc(openAcc === i ? -1 : i)}><span>{a.title}</span><span className="acc__icon" /></button>
                      <div className="acc__body"><div>{a.text.split('\n').map((t, k) => <p key={k}>{t}</p>)}</div></div>
                    </div>
                  ))}
                </div></div>
              </div>

              {pp.perks?.length > 0 && (
                <ul className="pd-perks">
                  {pp.perks.slice(0, 2).map((t, i) => { const I = perkIcon(t); return <li key={i}><I /><span>{t}</span></li>; })}
                </ul>
              )}

              <p className="pd-price">{money(shownPrice, shownVariant?.prices)}{p.compareAt > price && <s>{money(p.compareAt)}</s>}</p>

              {chips}

              {warn && <p className="pdp__warn" role="alert">{warn}</p>}
              <div className="pd-buy">
                <button className="btn pd-btn pd-btn--bag" onClick={() => add(false)} disabled={variant && !inStock}><span className="btn__label">{variant && !inStock ? 'Sold out' : 'Add to bag'}</span></button>
                <button className="btn btn-solid pd-btn" onClick={() => add(true)} disabled={variant && !inStock}><span className="btn__label">Buy now</span></button>
              </div>

              <div className="pd-contact">
                {pp.contactLine && <p className="pd-contact__line">{pp.contactPhone ? <a href={`tel:${pp.contactPhone}`}>{pp.contactLine}</a> : pp.contactLine}</p>}
                {pp.appointmentLabel && <a className="pd-contact__appt" href={pp.appointmentLink} target="_blank" rel="noreferrer">{pp.appointmentLabel}</a>}
                <div className="pd-contact__row">
                  <button className="pd-share" onClick={share}><Icon.share /> {shared || 'Share'}</button>
                  {ref && <span className="pd-ref">Ref. {ref}</span>}
                </div>
              </div>
            </div>
          </div>

          {pp.features?.length > 0 && (
            <section className="pd-features">
              {pp.features.map((f, i) => { const I = Icon[f.icon] || Icon.diamond; return (
                <div key={i} className="pd-feature" data-reveal><I /><h3>{f.title}</h3><p>{f.text}</p></div>
              ); })}
            </section>
          )}

          {data.related.length > 0 && (
            <section className="related">
              <h2 className="related__title" data-reveal>{pp.relatedTitle || 'Related Creations'}</h2>
              {pp.relatedText && <p className="related__text">{pp.relatedText}</p>}
              <div className="cat-grid">{data.related.map((r, i) => <ProductCard key={r.id} p={r} index={i} />)}</div>
            </section>
          )}

          {recent.length > 0 && (
            <section className="related related--recent">
              <h2 className="related__title" data-reveal>Recently viewed</h2>
              <div className="cat-grid">{recent.map((r, i) => <ProductCard key={r.id} p={r} index={i} />)}</div>
            </section>
          )}

          {/* phones: Add to bag / Buy now always at the bottom, like leonrare */}
          <div className="pd-sticky">
            <button className="btn pd-btn pd-btn--bag" onClick={() => add(false)}><span className="btn__label">Add to bag</span></button>
            <button className="btn btn-solid pd-btn" onClick={() => add(true)}><span className="btn__label">Buy now</span></button>
          </div>

          {modal === 'size' && (
            <Modal title="Find your perfect fit" onClose={() => setModal('')}>
              {(pp.sizeGuide || '').split('\n').map((t, i) => <p key={i}>{t}</p>)}
              {pp.appointmentLink && <a className="btn btn-solid" href={pp.appointmentLink} target="_blank" rel="noreferrer"><span className="btn__label">Ask an advisor</span></a>}
            </Modal>
          )}
          <SizeGuide open={modal === 'findsize'} onClose={() => setModal('')} guide={sizeGuide} labels={pp.findSize}
            sizeOption={sizeOpt} selected={sizeOpt ? sel[sizeOpt.name] : ''} onPick={(v) => choose(sizeOpt.name, v)}
            price={money(shownPrice, shownVariant?.prices)} onAdd={() => add(false)} />
          {lightbox >= 0 && (
            <Lightbox images={images} index={lightbox} onClose={() => setLightbox(-1)} onStep={(d) => setLightbox((i) => (i + d + images.length) % images.length)} />
          )}
        </>
      )}
    </SiteLayout>
  );
}
