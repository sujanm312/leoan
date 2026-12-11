import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { useScrollFx } from '../../lib/scrollFx.js';
import { StyledTitle, Eyebrow } from '../StyledText.jsx';
import { IconArrow } from '../Icons.jsx';
import { srcSet, sized } from '../../lib/img.js';

// card photo drifts inside its frame while scrolling
function SvcImage({ c }) {
  const box = useRef(null);
  const img = useRef(null);
  const art = /\.svg($|\?)/i.test(c.image || ''); // drawn illustrations (leonrare's) stay whole — no crop, no drift
  useScrollFx(box, (p) => { if (!art) img.current.style.transform = `translate3d(0, ${(0.5 - p) * 12}%, 0) scale(1.18)`; });
  return (
    <Link to={c.link || '#'} className={`svc__img ${art ? 'svc__img--art' : ''}`} ref={box}>
      <img ref={img} src={sized(c.image, 720)} srcSet={srcSet(c.image, [480, 720, 1080])} sizes="(max-width: 767px) 100vw, 33vw" width="720" height="720" alt={c.title} loading="lazy" decoding="async" />
    </Link>
  );
}

export default function Services({ s }) {
  return (
    <section className="services">
      <div className="services__head" data-reveal>
        <Eyebrow>{s.eyebrow}</Eyebrow>
        <StyledTitle text={s.title} accent={s.titleAccent} />
        {s.intro && <p className="services__intro">{s.intro}</p>}
      </div>
      <div className="services__grid">
        {(s.cards || []).map((c, i) => (
          <article className="svc" key={i} data-reveal style={{ transitionDelay: `${i * 60}ms` }}>
            {c.image && <SvcImage c={c} />}
            <h3 className="svc__title">{c.title}</h3>
            <p className="svc__text">{c.text}</p>
            {c.linkLabel && (
              <Link to={c.link || '#'} className="svc__link">{c.linkLabel}<IconArrow /></Link>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
