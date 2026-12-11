import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import SocialIcon from './SocialIcon.jsx';
import { IconChevron, IconClose } from './Icons.jsx';

const L = ({ to, children, ...rest }) =>
  /^(https?:|mailto:|tel:)/.test(to || '') ? <a href={to} target="_blank" rel="noreferrer" {...rest}>{children}</a> : <Link to={to || '#'} {...rest}>{children}</Link>;

const DEFAULT_TIMELINE_TEXT = 'Every LEON creation is crafted to order. Production requires 30 days, followed by an additional 5 days for delivery.\nThank you for choosing LEON.';
const DEFAULT_RETURNS_TEXT = 'Each piece is prepared for you within 30 days and delivered across India in about 5 days. Shipping is free on orders above ₹10,000. You may return an unworn piece within 7 days of delivery.';

export default function Footer({ data, settings }) {
  const [open, setOpen] = useState(-1); // phones: one column open at a time
  const [modal, setModal] = useState(''); // '' | 'timeline' | 'returns' | 'story'
  const [stories, setStories] = useState(null);

  useEffect(() => {
    if (!modal) return undefined;
    if (modal === 'story' && !stories) {
      api.productStories().then((r) => setStories(r.stories || [])).catch(() => setStories([]));
    }
    const onKey = (e) => { if (e.key === 'Escape') setModal(''); };
    window.addEventListener('keydown', onKey);
    window.__lenis?.stop();
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      window.__lenis?.start();
      document.body.style.overflow = '';
    };
  }, [modal]);

  if (!data) return null;
  const social = (data.social || []).filter((s) => s.enabled !== false && s.url);
  const pp = settings?.productPage || {};
  const timelineAcc = (pp.accordions || []).find((a) => /timeline/i.test(a.title));
  const timelineTitle = timelineAcc?.title || 'Delivery & Timeline';
  const timelineText = timelineAcc?.text || settings?.shipping?.note || DEFAULT_TIMELINE_TEXT;
  const returnsAcc = (pp.accordions || []).find((a) => /delivery.*return|return.*delivery/i.test(a.title));
  const returnsTitle = returnsAcc?.title || 'Delivery & Returns';
  const returnsText = returnsAcc?.text || DEFAULT_RETURNS_TEXT;

  const columns = (data.columns || []).map((col) => {
    if (!/important\s*links/i.test(col.title || '')) return col;
    const links = [...(col.links || [])];
    if (!links.some((l) => l.link === '#delivery-timeline' || /delivery\s*&\s*timeline/i.test(l.label || ''))) {
      links.push({ label: 'Delivery & Timeline', link: '#delivery-timeline' });
    }
    if (!links.some((l) => l.link === '#delivery-returns' || /delivery.*return/i.test(l.label || ''))) {
      links.push({ label: 'Delivery & Returns', link: '#delivery-returns' });
    }
    if (!links.some((l) => l.link === '#product-story' || /product\s*story/i.test(l.label || ''))) {
      links.push({ label: 'Product Story', link: '#product-story' });
    }
    return { ...col, links };
  });

  const modalKind = (l) => {
    if (l.link === '#delivery-timeline' || /delivery\s*&\s*timeline/i.test(l.label || '')) return 'timeline';
    if (l.link === '#delivery-returns' || /delivery.*return/i.test(l.label || '')) return 'returns';
    if (l.link === '#product-story' || /product\s*story/i.test(l.label || '')) return 'story';
    return '';
  };

  return (
    <>
      <footer className="ftr">
        <div className="ftr__cols">
          {columns.map((col, i) => (
            <div className={`ftr__col ${open === i ? 'is-open' : ''}`} key={i}>
              <h3>
                <button type="button" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i}>
                  {col.title}<IconChevron className="ftr__chev" />
                </button>
              </h3>
              <div className="ftr__links">
                <div>
                  {(col.links || []).map((l, j) => {
                    const kind = modalKind(l);
                    return kind ? (
                      <button key={j} type="button" onClick={() => setModal(kind)}>{l.label}</button>
                    ) : (
                      <L key={j} to={l.link}>{l.label}</L>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
          {social.length > 0 && (
            <div className="ftr__col ftr__col--social">
              <h3><span>Follow Us</span></h3>
              <div className="ftr__social">
                {social.map((s, i) => (
                  <L key={i} to={s.url} aria-label={s.label || s.platform} title={s.label || s.platform} className="ftr__soc">
                    <SocialIcon platform={s.platform} />
                  </L>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="ftr__bottom">
          <p>{data.copyright}</p>
          {settings?.store?.phone && (
            <p className="ftr__contact">
              Client care: <a href={`tel:${settings.store.phone.replace(/\s+/g, '')}`}>{settings.store.phone}</a> · 10 am – 7.30 pm, Monday to Saturday · Shipping across India
            </p>
          )}
          {data.legal && <p className="ftr__legal">{data.legal}</p>}
        </div>
      </footer>

      {modal && (
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-label={modal === 'timeline' ? timelineTitle : modal === 'returns' ? returnsTitle : 'Product Stories'}
          onClick={() => setModal('')}
        >
          <div className={`modal__box ${modal === 'story' ? 'modal__box--wide' : ''}`} onClick={(e) => e.stopPropagation()}>
            <button className="modal__close" onClick={() => setModal('')} aria-label="Close"><IconClose /></button>
            <p className="eyebrow">LEON</p>
            {modal === 'timeline' && (
              <>
                <h2 className="modal__title">{timelineTitle}</h2>
                {pp.deliveryTag && <span className="ftr__timeline-tag">{pp.deliveryTag}</span>}
                {timelineText.split('\n').filter((x) => x.trim()).map((t, k) => <p key={k}>{t}</p>)}
              </>
            )}
            {modal === 'returns' && (
              <>
                <h2 className="modal__title">{returnsTitle}</h2>
                {returnsText.split('\n').filter((x) => x.trim()).map((t, k) => <p key={k}>{t}</p>)}
              </>
            )}
            {modal === 'story' && (
              <>
                <h2 className="modal__title">Product Story</h2>
                {!stories ? (
                  <p>Loading stories…</p>
                ) : !stories.length ? (
                  <p>Each LEON creation carries its own story crafted in our atelier.</p>
                ) : (
                  <div className="ftr-stories">
                    {stories.map((s) => (
                      <article key={s.id} className="ftr-story">
                        <div className="ftr-story__head">
                          {s.collection && <span className="ftr-story__col">{s.collection}</span>}
                          <h3>{s.name}</h3>
                        </div>
                        {s.story.split('\n').filter((x) => x.trim()).map((p, idx) => <p key={idx}>{p}</p>)}
                        <Link className="ftr-story__link" to={`/product/${s.slug}`} onClick={() => setModal('')}>View creation</Link>
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
