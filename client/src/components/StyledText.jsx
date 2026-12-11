import { Link } from 'react-router-dom';
import { IconArrow } from './Icons.jsx';

// Big luxury title: each word rises from a mask, the accent word is set in gold italic serif.
export function StyledTitle({ text = '', accent = '', as: Tag = 'h2', className = '' }) {
  const accentWords = accent.toLowerCase().split(/\s+/).filter(Boolean);
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <Tag className={`stitle ${className}`} aria-label={text}>
      {words.map((w, i) => {
        const isAccent = accentWords.includes(w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''));
        return (
          <span className="stitle__mask" key={i} aria-hidden="true">
            <span className={`stitle__word ${isAccent ? 'stitle__word--accent' : ''}`} style={{ transitionDelay: `${60 + i * 55}ms` }}>
              {w}
            </span>
          </span>
        );
      }).flatMap((el, i) => (i ? [' ', el] : [el]))}
    </Tag>
  );
}

export function Eyebrow({ children }) {
  if (!children) return null;
  return (
    <p className="eyebrow eyebrow--lines">
      <span className="eyebrow__line" />
      <span>{children}</span>
      <span className="eyebrow__line" />
    </p>
  );
}

export function Cta({ label, link, variant = 'light' }) {
  if (!label || (!link && variant === 'ghost')) return null;
  const inner = (
    <>
      <span className="btn__label">{label}</span>
      <IconArrow className="btn__arrow" />
    </>
  );
  const cls = `btn btn-${variant}`;
  if (!link) return <span className={cls}>{inner}</span>;
  return /^https?:/.test(link) ? (
    <a className={cls} href={link} target="_blank" rel="noreferrer">{inner}</a>
  ) : (
    <Link className={cls} to={link}>{inner}</Link>
  );
}

export function Overlay({ text, position = 'bottom-center', color = '#fff', children }) {
  return (
    <div className={`ovl ovl--${position}`} style={{ color }} data-reveal>
      {children}
    </div>
  );
}
