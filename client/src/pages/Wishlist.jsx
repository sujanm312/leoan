import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SiteLayout, { useSite } from '../components/SiteLayout.jsx';
import ProductCard from '../components/ProductCard.jsx';
import { api } from '../lib/api.js';
import { wishlist } from '../lib/store.js';
import { useReveal } from '../lib/useReveal.js';

export default function Wishlist() {
  const [site] = useSite();
  const slugs = wishlist.use();
  const [cards, setCards] = useState(null);
  useEffect(() => { document.title = 'Wish List — LEON'; }, []);
  useEffect(() => {
    if (!slugs.length) { setCards([]); return; }
    api.products({ slugs: slugs.join(',') }).then((d) => setCards(d.products)).catch(() => setCards([]));
  }, [slugs.join(',')]); // eslint-disable-line
  useReveal([cards]);

  return (
    <SiteLayout site={site}>
      <section className="cart">
        <header className="cart__head">
          <p className="eyebrow">LEON</p>
          <h1 className="cart__title">Wish List</h1>
        </header>
        {cards && !cards.length && (
          <div className="cart__empty">
            <p>Save the creations you love by tapping the heart.</p>
            <Link to="/shop" className="btn btn-solid"><span className="btn__label">Discover our creations</span></Link>
          </div>
        )}
        {cards?.length > 0 && <div className="shopgrid">{cards.map((p, i) => <ProductCard key={p.id} p={p} index={i} />)}</div>}
      </section>
    </SiteLayout>
  );
}
