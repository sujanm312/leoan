import { useRef, useState } from 'react';
import { api } from '../../lib/api.js';
import { sized, srcSet } from '../../lib/img.js';
import { useScrollFx } from '../../lib/scrollFx.js';

// Newsletter sign-up. With an image it shows as a split panel (photo + form); emails are saved in Admin → Customers.
export default function Newsletter({ s }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState('');
  const [err, setErr] = useState('');
  const box = useRef(null);
  const img = useRef(null);
  useScrollFx(box, (p) => { if (img.current) img.current.style.transform = `scale(${1.04 + p * 0.14})`; }, [s.image]);

  const submit = async (e) => {
    e.preventDefault();
    setState('busy'); setErr('');
    try { await api.newsletter(email, 'home'); setState('done'); } catch (e2) { setErr(e2.message); setState(''); }
  };

  const form = state === 'done' ? (
    <p className="news__done">Thank you — you are on the list.</p>
  ) : (
    <>
      <form className="news__form" onSubmit={submit}>
        <input type="email" required placeholder="Your email address" aria-label="Email address" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button type="submit" disabled={state === 'busy'}>{s.buttonLabel || 'Subscribe'}</button>
      </form>
      {err && <p className="news__err">{err}</p>}
    </>
  );

  if (!s.image) {
    return (
      <section className={`news news--slim ${s.accentImage ? 'news--accent' : ''} ${s.accentSide === 'right' ? 'news--accent-right' : ''}`} data-reveal>
        <div className="news__inner">
          {s.accentImage && <img className="news__accent" src={s.accentImage} alt="LEON lion cub" width="300" height="300" loading="lazy" decoding="async" />}
          <div className="news__body">
            {s.eyebrow && <p className="news__eyebrow">{s.eyebrow}</p>}
            <h2 className="news__title">{s.title}</h2>
            {s.text && <p className="news__text">{s.text}</p>}
            {form}
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className={`news news--split ${s.imageSide === 'right' ? 'news--right' : ''}`} ref={box}>
      <div className="news__media">
        <picture>
          {s.mobileImage && <source media="(max-width: 860px)" srcSet={srcSet(s.mobileImage, [480, 720, 1080])} sizes="100vw" />}
          <img ref={img} src={sized(s.image, 1440)} srcSet={srcSet(s.image, [720, 1080, 1440, 1920])} sizes="(max-width: 860px) 100vw, 50vw" alt="" loading="lazy" decoding="async" />
        </picture>
      </div>
      <div className="news__panel" data-reveal>
        {s.eyebrow && <p className="news__eyebrow">{s.eyebrow}</p>}
        <h2 className="news__title">{s.title}</h2>
        {s.text && <p className="news__text">{s.text}</p>}
        {form}
      </div>
    </section>
  );
}
