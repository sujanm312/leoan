import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { bag, bagCount, inr } from '../lib/store.js';
import { sized } from '../lib/img.js';
import { IconClose } from './Icons.jsx';

// Slide-in confirmation after "Add to bag".
export default function BagToast() {
  const [line, setLine] = useState(null);
  const items = bag.use();
  useEffect(() => {
    let t;
    const on = (e) => { setLine(e.detail); clearTimeout(t); t = setTimeout(() => setLine(null), 6000); };
    window.addEventListener('leon:bag-added', on);
    return () => { window.removeEventListener('leon:bag-added', on); clearTimeout(t); };
  }, []);
  return (
    <aside className={`bagtoast ${line ? 'is-open' : ''}`} aria-live="polite">
      {line && (
        <>
          <div className="bagtoast__head">
            <span>Added to your bag</span>
            <button onClick={() => setLine(null)} aria-label="Close"><IconClose width={18} height={18} /></button>
          </div>
          <div className="bagtoast__item">
            {line.image && <img loading="lazy" decoding="async" src={sized(line.image, 480)} alt="" />}
            <div>
              <p className="bagtoast__name">{line.name}</p>
              <p className="bagtoast__opts">{Object.entries(line.options || {}).map(([k, v]) => `${k}: ${v}`).join(' · ')}</p>
              <p className="bagtoast__price">{inr(line.price)}</p>
            </div>
          </div>
          <Link to="/cart" className="btn btn-solid" onClick={() => setLine(null)}>View bag ({bagCount(items)})</Link>
          <button className="bagtoast__continue" onClick={() => setLine(null)}>Continue shopping</button>
        </>
      )}
    </aside>
  );
}
