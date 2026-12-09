import { useState } from 'react';
import { Link } from 'react-router-dom';
import SocialIcon from './SocialIcon.jsx';
import { IconChevron } from './Icons.jsx';

const L = ({ to, children, ...rest }) =>
  /^(https?:|mailto:|tel:)/.test(to || '') ? <a href={to} target="_blank" rel="noreferrer" {...rest}>{children}</a> : <Link to={to || '#'} {...rest}>{children}</Link>;

export default function Footer({ data }) {
  const [open, setOpen] = useState(-1); // phones: one column open at a time
  if (!data) return null;
  const social = (data.social || []).filter((s) => s.enabled !== false && s.url);
  return (
    <footer className="ftr">
      <div className="ftr__cols">
        {data.columns.map((col, i) => (
          <div className={`ftr__col ${open === i ? 'is-open' : ''}`} key={i}>
            <h4>
              <button type="button" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i}>
                {col.title}<IconChevron className="ftr__chev" />
              </button>
            </h4>
            <div className="ftr__links"><div>{col.links.map((l, j) => <L key={j} to={l.link}>{l.label}</L>)}</div></div>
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
  );
}
