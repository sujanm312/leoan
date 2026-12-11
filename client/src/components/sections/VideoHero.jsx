import { useEffect, useRef, useState } from 'react';
import { StyledTitle, Eyebrow, Cta } from '../StyledText.jsx';
import { IconPause, IconPlay, IconSound } from '../Icons.jsx';
import { useScrollFx } from '../../lib/scrollFx.js';
import { sized, srcSet } from '../../lib/img.js';

const useIsMobile = () => {
  const q = '(max-width: 767px)';
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return m;
};

export default function VideoHero({ s }) {
  const ref = useRef(null);
  const sec = useRef(null);
  const zoom = useRef(null);
  const textFx = useRef(null);
  useScrollFx(sec, (_p, r) => {
    const t = Math.min(1, Math.max(0, -r.top / r.height)); // 0 at top of page → 1 when hero has scrolled away
    zoom.current.style.transform = `scale(${1 + t * 0.12}) translate3d(0, ${t * 12}%, 0)`;
    zoom.current.style.filter = `brightness(${1 - t * 0.45})`;
    textFx.current.style.setProperty('--fx-y', `${t * -90}px`);
    textFx.current.style.setProperty('--fx-o', String(1 - t * 1.6));
  });
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(true);
  const [ready, setReady] = useState(false);
  const [shown, setShown] = useState(false);
  useEffect(() => { const t = setTimeout(() => setShown(true), 500); return () => clearTimeout(t); }, []);
  const isMobile = useIsMobile();
  // phones, small screens and slow/data-saver connections get the lighter file
  const conn = navigator.connection || {};
  const light = isMobile || window.innerWidth * (window.devicePixelRatio || 1) < 1280 || conn.saveData || /(^|-)2g|3g/.test(conn.effectiveType || '');
  // phones: their own video if set, otherwise their own still image if set, otherwise the desktop film
  const phoneImage = isMobile && !s.videoMobile && s.mobileImage;
  const src = phoneImage ? '' : (isMobile && s.videoMobile) || (light && s.videoSmall) || s.videoDesktop;
  const poster = (isMobile && (s.mobileImage || s.mobilePoster)) || s.poster;

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    setReady(false);
    v.load();
    v.play().catch(() => {});
  }, [src]);

  const toggle = () => {
    const v = ref.current;
    if (v.paused) v.play(); else v.pause();
  };
  const toggleMute = () => {
    const v = ref.current;
    v.muted = !v.muted;
    setMuted(v.muted);
  };

  return (
    <section className={`hero ${ready ? 'is-ready' : ''}`} ref={sec}>
      <div className="hero__media"><div className="hero__zoom" ref={zoom}>
        {poster && <img className="hero__poster" src={sized(poster, isMobile ? 1080 : 1920)} srcSet={srcSet(poster, isMobile ? [480, 720, 1080] : [1080, 1440, 1920, 2560])} sizes="100vw" width="1920" height="1080" alt={`${s.title || 'LEON'} — LEON fine jewellery, LE LIEN collection`} fetchpriority="high" decoding="async" />}
        {src && (
          <video
            ref={ref}
            className="hero__video"
            src={src}
            poster={poster || undefined}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            onCanPlay={() => setReady(true)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
          />
        )}
        </div>
        <div className="hero__shade" style={{ '--ovl': s.overlay ?? 0.35 }} />
      </div>
      <div className="fx-float" ref={textFx}>

      <div className={`ovl ovl--${s.textPosition || 'bottom-center'} hero__content ${shown ? 'is-in' : ''}`} style={{ color: s.textColor || '#fff' }}>
        <Eyebrow>{s.eyebrow}</Eyebrow>
        <StyledTitle as="h1" text={s.title} accent={s.titleAccent} className="stitle--hero" />
        {s.subtitle && <p className="ovl__text">{s.subtitle}</p>}
        <div className="ovl__ctas">
          <Cta label={s.ctaLabel} link={s.ctaLink} variant="light" />
          <Cta label={s.ctaSecondaryLabel} link={s.ctaSecondaryLink} variant="ghost" />
        </div>
      </div>
      </div>

      {src && (
        <div className="hero__controls">
          <button onClick={toggle} aria-label={playing ? 'Pause video' : 'Play video'}>
            {playing ? <IconPause /> : <IconPlay />}
          </button>
          <button onClick={toggleMute} aria-label={muted ? 'Unmute' : 'Mute'}>
            <IconSound muted={muted} />
          </button>
        </div>
      )}
      <div className="hero__scroll" aria-hidden="true"><span /></div>
    </section>
  );
}
