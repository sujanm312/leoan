import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api.js';
import { Eyebrow } from '../StyledText.jsx';

// The maison in a few plain sentences, plus the most asked questions (from the FAQ page).
// Gives people, Google and AI assistants a clear picture of who LEON is and how buying works.
export default function HomeStory() {
  const [faq, setFaq] = useState([]);
  useEffect(() => {
    api.page('faqs').then((p) => {
      const items = (p.blocks || []).filter((b) => b.type === 'faq').flatMap((b) => b.items || []).filter((x) => x.q && x.a);
      setFaq(items.slice(0, 6));
    }).catch(() => {});
  }, []);

  return (
    <section className="hstory" aria-labelledby="hstory-title">
      <div className="hstory__intro">
        <Eyebrow>The Maison</Eyebrow>
        <h2 id="hstory-title" className="hstory__title">LEON Fine Jewellery, Crafted to Order in India</h2>
        <p>
          LEON is an Indian fine jewellery house built on timeless design, careful craftsmanship and the quiet beauty of simplicity.
          Our signature LE LIEN collection brings together bracelets, rings, earrings and necklaces in 925 sterling silver,
          each available in a yellow gold, rose gold or white gold finish. Selected pieces are set with Korean diamonds for a soft, lasting sparkle.
        </p>
        <p>
          Every creation is made for you after you order: about 30 days in the making, followed by around 5 days for delivery anywhere in India.
          Shipping is free, payments are made securely online through Razorpay, and you may return an unworn piece within 7 days of delivery.
          Our designs are unisex, so many clients choose LE LIEN as a matching pair or a meaningful gift.
        </p>
        <ul className="hstory__facts">
          <li><b>925</b><span>Sterling silver</span></li>
          <li><b>3</b><span>Gold finishes</span></li>
          <li><b>30 + 5</b><span>Days to craft and deliver</span></li>
          <li><b>7</b><span>Day returns</span></li>
        </ul>
        <p className="hstory__links">
          <Link to="/shop">Explore all LEON jewellery</Link>
          <Link to="/about">Discover the story of LEON</Link>
          <Link to="/contact">Contact our client care team</Link>
        </p>
      </div>

      {faq.length > 0 && (
        <div className="hstory__faq">
          <h2 className="hstory__title hstory__title--sm">Frequently Asked Questions</h2>
          <div className="hstory__qa">
            {faq.map((f, i) => (
              <article key={i}>
                <h3>{f.q}</h3>
                <p>{f.a}</p>
              </article>
            ))}
          </div>
          <Link to="/faqs" className="hstory__more">Read all frequently asked questions</Link>
        </div>
      )}
    </section>
  );
}
