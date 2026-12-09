import { useEffect, useRef, useState } from 'react';
import { prefetch } from '../lib/api.js';
import { Link } from 'react-router-dom';
import { sized, srcSet } from '../lib/img.js';
import { wishlist, toggleWish } from '../lib/store.js';
import { useMoney } from '../lib/useMoney.js';
import { IconHeart } from './Icons.jsx';

export default function ProductCard({ p, index = 0, large = false }) {
  const [hoverColour, setHoverColour] = useState(null);
  const wish = wishlist.use();
  const liked = wish.includes(p.slug);
  const ref = useRef(null);
  const image = hoverColour?.image || p.image;
  const money = useMoney();
  const price = money.range(p.priceBy, p.price);

  // Speed: once the card is on screen, quietly fetch its page data; on hover/touch also start the
  // big photo, so the product page opens instantly on click.
  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      (window.requestIdleCallback || setTimeout)(() => prefetch(`/api/products/${encodeURIComponent(p.slug)}`));
    }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [p.slug]);
  const warm = () => {
    prefetch(`/api/products/${encodeURIComponent(p.slug)}`);
    if (warm.done || !p.image) return;
    warm.done = true;
    const img = new Image();
    img.sizes = '(max-width: 1024px) 100vw, 50vw';
    img.srcset = srcSet(p.image, [720, 1080, 1440, 1920]) || '';
    img.src = sized(p.image, 1440);
  };

  return (
    <article className="pcard" ref={ref} data-reveal style={{ transitionDelay: `${(index % 4) * 50}ms` }}>
      <Link to={`/product/${p.slug}`} className="pcard__media" aria-label={p.name} onPointerEnter={warm} onTouchStart={warm} onFocus={warm}>
        <img className="pcard__img" src={sized(image, 720)} srcSet={srcSet(image, [480, 720, 1080])}
          sizes={large ? '(max-width: 767px) 100vw, 50vw' : '(max-width: 767px) 50vw, 25vw'} alt={p.name} loading={index < 4 ? 'eager' : 'lazy'} fetchpriority={index < 4 ? 'high' : undefined} decoding="async" />
        {p.hoverImage && !hoverColour && (
          <img className="pcard__img pcard__img--hover" src={sized(p.hoverImage, 720)} srcSet={srcSet(p.hoverImage, [480, 720, 1080])}
            sizes="(max-width: 767px) 50vw, 25vw" alt="" loading="lazy" decoding="async" />
        )}
        <span className="pcard__tags">
          {p.badge && <span className="pcard__tag pcard__tag--badge">{p.badge}</span>}
          {(p.has3d || p.has360) && <span className="pcard__tag">360°</span>}
          {!p.inStock && <span className="pcard__tag pcard__tag--muted">Made to order</span>}
        </span>
      </Link>
      <button className={`pcard__wish ${liked ? 'is-on' : ''}`} onClick={() => toggleWish(p.slug)} aria-label={liked ? 'Remove from wish list' : 'Add to wish list'} aria-pressed={liked}>
        <IconHeart fill={liked ? 'currentColor' : 'none'} />
      </button>
      <div className="pcard__body">
        {p.collection && <p className="pcard__coll">{p.collection}</p>}
        <h3 className="pcard__name"><Link to={`/product/${p.slug}`}>{p.name}</Link></h3>
        {(p.material || p.subtitle) && <p className="pcard__sub">{p.material || p.subtitle}</p>}
        <p className="pcard__price">{price}</p>
        {p.colours.length > 1 && (
          <div className="pcard__dots" onMouseLeave={() => setHoverColour(null)}>
            {p.colours.map((c) => (
              <span key={c.value} className={`dot ${hoverColour?.value === c.value ? 'is-on' : ''}`} style={{ '--c': c.hex }}
                title={c.value} onMouseEnter={() => setHoverColour(c)} />
            ))}
          </div>
        )}
        <Link to={`/product/${p.slug}`} className="pcard__discover">Discover</Link>
      </div>
    </article>
  );
}
