import { useRef } from 'react';
import { StyledTitle, Eyebrow, Cta } from '../StyledText.jsx';
import { srcSet, sized } from '../../lib/img.js';
import { useScrollFx, IMAGE_FX } from '../../lib/scrollFx.js';

// Full-screen image (or video) banner with a scroll-driven image effect and floating text.
export default function Banner({ s }) {
  const sec = useRef(null);
  const media = useRef(null);
  const frame = useRef(null);
  const text = useRef(null);
  const fx = s.scrollEffect || 'zoomOut';

  useScrollFx(sec, (p) => {
    const m = media.current;
    if (fx === 'reveal') {
      // the picture opens like a curtain from a framed card to full bleed, then keeps settling
      const t = Math.min(1, p / 0.45);
      const inset = (1 - t) * 9;
      frame.current.style.clipPath = `inset(${inset}% ${inset * 1.4}% ${inset}% ${inset * 1.4}% round ${(1 - t) * 18}px)`;
      m.style.transform = `scale(${1.25 - 0.25 * t})`;
    } else {
      m.style.transform = (IMAGE_FX[fx] || IMAGE_FX.zoomOut)(p);
    }
    // text floats up a little faster than the page and fades as the banner leaves
    const out = Math.max(0, (p - 0.55) / 0.45);
    text.current.style.setProperty('--fx-y', `${(0.5 - p) * 60}px`);
    text.current.style.setProperty('--fx-o', String(1 - out * 1.2));
  }, [fx]);

  return (
    <section className={`banner banner--${fx}`} ref={sec}>
      <div className="banner__frame" ref={frame}>
        <div className="banner__media" ref={media}>
          {s.video ? (
            <video src={s.video} poster={s.image ? sized(s.image, 1920) : undefined} autoPlay muted loop playsInline preload="metadata" />
          ) : (
            <picture>
              {s.mobileImage && <source media="(max-width: 767px)" srcSet={srcSet(s.mobileImage, [480, 720, 1080]) || s.mobileImage} sizes="100vw" />}
              <img src={sized(s.image, 1920)} srcSet={srcSet(s.image)} sizes="100vw" width="1920" height="1080" alt={s.title || ''} loading="lazy" decoding="async" />
            </picture>
          )}
        </div>
        <div className="banner__shade" style={{ '--ovl': s.overlay ?? 0.25 }} />
      </div>
      <div className="fx-float" ref={text}>
        <div className={`ovl ovl--${s.textPosition || 'bottom-center'}`} style={{ color: s.textColor || '#fff' }} data-reveal>
          <Eyebrow>{s.eyebrow}</Eyebrow>
          <StyledTitle text={s.title} accent={s.titleAccent} />
          {s.text && <p className="ovl__text">{s.text}</p>}
          <div className="ovl__ctas"><Cta label={s.ctaLabel} link={s.ctaLink} variant="light" /></div>
        </div>
      </div>
    </section>
  );
}
