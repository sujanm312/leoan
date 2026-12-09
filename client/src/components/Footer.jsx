import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SocialIcon from './SocialIcon.jsx';
import { IconChevron, IconClose } from './Icons.jsx';

const L = ({ to, children, ...rest }) =>
  /^(https?:|mailto:|tel:)/.test(to || '') ? <a href={to} target="_blank" rel="noreferrer" {...rest}>{children}</a> : <Link to={to || '#'} {...rest}>{children}</Link>;

const DEFAULT_TIMELINE_TEXT = 'Every LEON creation is crafted to order. Production requires 30 days, followed by an additional 5 days for delivery.\nThank you for choosing LEON.';

export default function Footer({ data, settings }) {
  const [open, setOpen] = useState(-1); // phones: one column open at a time
  const [timelineOpen, setTimelineOpen] = useState(false);

  useEffect(() => {
    if (!timelineOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setTimelineOpen(false); };
    window.addEventListener('keydown', onKey);
    window.__lenis?.stop();
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      window.__lenis?.start();
      document.body.style.overflow = '';
    };
  }, [timelineOpen]);

  if (!data) return null;
  const social = (data.social || []).filter((s) => s.enabled !== false && s.url);
  const pp = settings?.productPage || {};
  const timelineAcc = (pp.accordions || []).find((a) => /timeline/i.test(a.title));
  const timelineTitle = timelineAcc?.title || 'Delivery & Timeline';
  const timelineText = timelineAcc?.text || settings?.shipping?.note || DEFAULT_TIMELINE_TEXT;
  const columns = (data.columns || []).map((col) => {
    const hasTimeline = (col.links || []).some((l) => l.link === '#delivery-timeline' || /delivery\s*&\s*timeline/i.test(l.label || ''));
    if (/important\s*links/i.test(col.title || '') && !hasTimeline) {
      return { ...col, links: [...(col.links || []), { label: 'Delivery & Timeline', link: '#delivery-timeline' }] };
    }
    return col;
  });

  return (
    <>
      <footer className="ftr">
        <div className="ftr__cols">
          {columns.map((col, i) => (
            <div className={`ftr__col ${open === i ? 'is-open' : ''}`} key={i}>
              <h4>
                <button type="button" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i}>
                  {col.title}<IconChevron className="ftr__chev" />
                </button>
              </h4>
              <div className="ftr__links">
                <div>
                  {(col.links || []).map((l, j) => (
                    l.link === '#delivery-timeline' || /delivery\s*&\s*timeline/i.test(l.label || '') ? (
                      <button key={j} type="button" onClick={() => setTimelineOpen(true)}>{l.label}</button>
                    ) : (
                      <L key={j} to={l.link}>{l.label}</L>
                    )
                  ))}
                </div>
              </div>
            </div>
          ))}
          {social.length > 0 && (
            <div className="ftr__col ftr__col--social">
              <h4><span>Follow Us</span></h4>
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
          {data.legal && <p className="ftr__legal">{data.legal}</p>}
        </div>
      </footer>

      {timelineOpen && (
        <div className="modal" role="dialog" aria-modal="true" aria-label={timelineTitle} onClick={() => setTimelineOpen(false)}>
          <div className="modal__box" onClick={(e) => e.stopPropagation()}>
            <button className="modal__close" onClick={() => setTimelineOpen(false)} aria-label="Close"><IconClose /></button>
            <p className="eyebrow">LEON</p>
            <h2 className="modal__title">{timelineTitle}</h2>
            {pp.deliveryTag && <span className="ftr__timeline-tag">{pp.deliveryTag}</span>}
            {timelineText.split('\n').filter((x) => x.trim()).map((t, k) => <p key={k}>{t}</p>)}
          </div>
        </div>
      )}
    </>
  );
}
