import { useEffect, useRef, useState } from 'react';
import { StyledTitle, Eyebrow } from '../StyledText.jsx';
import SocialIcon from '../SocialIcon.jsx';
import { api } from '../../lib/api.js';
import { sized, srcSet } from '../../lib/img.js';
import { useScrollFx, IMAGE_FX } from '../../lib/scrollFx.js';

function Tile({ post, i, fx }) {
  const box = useRef(null);
  const img = useRef(null);
  useScrollFx(box, (p) => { if (img.current) img.current.style.transform = (IMAGE_FX[fx] || IMAGE_FX.zoomIn)(p); }, [fx]);
  const src = post.image || '';
  return (
    <a ref={box} className="ig__tile" href={post.link || '#'} target="_blank" rel="noreferrer" data-reveal style={{ transitionDelay: `${(i % 6) * 40}ms` }}>
      <img ref={img} src={sized(src, 720)} srcSet={srcSet(src, [480, 720])} sizes="(max-width: 767px) 50vw, 17vw" alt={post.caption || 'Instagram post'} loading="lazy" decoding="async" />
      <span className="ig__over">
        <SocialIcon platform="instagram" size={26} />
        {post.caption && <span className="ig__cap">{post.caption.slice(0, 90)}{post.caption.length > 90 ? '…' : ''}</span>}
      </span>
    </a>
  );
}

// Live Instagram feed (when a token is connected in Admin → Instagram), otherwise the hand-picked posts.
export default function Instagram({ s }) {
  const [live, setLive] = useState(null);
  useEffect(() => { api.instagram().then(setLive).catch(() => setLive({ connected: false, posts: [] })); }, []);
  const posts = (live?.connected && live.posts.length ? live.posts : s.posts || []).slice(0, s.count || 6);

  return (
    <section className={`ig ig--${s.layout || 'grid'}`} style={s.background ? { '--ig-bg': s.background } : undefined}>
      <div className="ig__head" data-reveal>
        <Eyebrow>{s.eyebrow}</Eyebrow>
        <StyledTitle text={s.title} accent={s.titleAccent} />
        {s.text && <p className="ig__text">{s.text}</p>}
      </div>
      <div className="ig__grid">
        {posts.map((p, i) => <Tile key={p.id || p.image + i} post={p} i={i} fx={s.scrollEffect} />)}
      </div>
      {s.profileUrl && (
        <a className="btn btn-outline-dark ig__follow" href={s.profileUrl} target="_blank" rel="noreferrer">
          <SocialIcon platform="instagram" size={16} /><span className="btn__label">Follow {s.handle || 'us'}</span>
        </a>
      )}
    </section>
  );
}
