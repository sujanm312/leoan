import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import SiteLayout, { useSite } from '../components/SiteLayout.jsx';
import ProductCard from '../components/ProductCard.jsx';
import { IconClose, IconChevron } from '../components/Icons.jsx';
import { useReveal } from '../lib/useReveal.js';
import { useScrollFx } from '../lib/scrollFx.js';
import { sized, srcSet } from '../lib/img.js';
import { useMoney } from '../lib/useMoney.js';

const SORTS = [['recommended', 'Recommended'], ['newest', 'New arrivals'], ['price-asc', 'Price low to high'], ['price-desc', 'Price high to low']];
const GROUPS = [['badge', 'New & Must have', 'badges'], ['collection', 'Collection', 'collections'], ['colour', 'Finish', 'colours'], ['type', 'Type', 'types']];
const PAGE = 12;

const getList = (params, key) => (params.get(key) || '').split(',').filter(Boolean);

// one quick-filter dropdown in the toolbar (Cartier: COLLECTION ▾ / METAL ▾ …)
function QuickFilter({ label, group, values, selected, onApply }) {
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(selected);
  const box = useRef(null);
  useEffect(() => { setPick(selected); }, [selected.join(',')]); // eslint-disable-line
  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  if (!values?.length) return null;
  return (
    <div className={`qf ${open ? 'is-open' : ''} ${selected.length ? 'has-sel' : ''}`} ref={box}>
      <button className="qf__btn" onClick={() => setOpen(!open)} aria-expanded={open}>
        {label}{selected.length > 0 && <em>({selected.length})</em>}<IconChevron className="qf__chev" />
      </button>
      {open && (
        <div className="qf__menu">
          {values.map((v) => (
            <label key={v.value} className={`qf__opt ${v.count === 0 && !pick.includes(v.value) ? 'is-off' : ''}`}>
              <input type="checkbox" checked={pick.includes(v.value)} onChange={() => setPick(pick.includes(v.value) ? pick.filter((x) => x !== v.value) : [...pick, v.value])} />
              {group === 'colour' && <span className="dot" style={{ '--c': v.hex }} />}
              <span>{v.value}</span><small>{v.count}</small>
            </label>
          ))}
          <button className="btn btn-solid qf__apply" onClick={() => { onApply(pick); setOpen(false); }}><span className="btn__label">Apply</span></button>
        </div>
      )}
    </div>
  );
}

// desktop: filters always visible in a left column (open/close each group, ticks apply at once)
function SideFilters({ data, sel, cats, category, onToggle, onClear, money, active }) {
  const [shut, setShut] = useState({});
  const flip = (k) => setShut((x) => ({ ...x, [k]: !x[k] }));
  return (
    <aside className="cat-side" aria-label="Filter by">
      <div className="cat-side__head">
        <h2>Filter by</h2>
        {active > 0 && <button onClick={onClear}>Clear all ({active})</button>}
      </div>
      <div className={`sgroup ${shut.cat ? 'is-shut' : ''}`}>
        <button className="sgroup__t" onClick={() => flip('cat')} aria-expanded={!shut.cat}>Category<IconChevron className="sgroup__chev" /></button>
        <div className="sgroup__body">
          <Link to="/shop" className={`sgroup__link ${!category ? 'on' : ''}`}>All creations</Link>
          {cats.map((c) => <Link key={c.slug} to={`/category/${c.slug}`} className={`sgroup__link ${category === c.slug ? 'on' : ''}`}>{c.name}</Link>)}
        </div>
      </div>
      {data && GROUPS.map(([k, label, facet]) => data.facets[facet]?.length > 0 && (
        <div key={k} className={`sgroup ${shut[k] ? 'is-shut' : ''}`}>
          <button className="sgroup__t" onClick={() => flip(k)} aria-expanded={!shut[k]}>
            {label}{sel[k].length > 0 && <em>({sel[k].length})</em>}<IconChevron className="sgroup__chev" />
          </button>
          <div className="sgroup__body">
            {data.facets[facet].map((v) => (
              <label key={v.value} className={`qf__opt ${v.count === 0 && !sel[k].includes(v.value) ? 'is-off' : ''}`}>
                <input type="checkbox" checked={sel[k].includes(v.value)} onChange={() => onToggle(k, v.value)} />
                {k === 'colour' && <span className="dot" style={{ '--c': v.hex }} />}
                <span>{v.value}</span><small>{v.count}</small>
              </label>
            ))}
          </div>
        </div>
      ))}
      {data && data.facets.price && <p className="cat-side__range">Prices from {money(data.facets.price.min)} to {money(data.facets.price.max)}</p>}
    </aside>
  );
}

export default function Shop() {
  const [site] = useSite();
  const { category } = useParams();
  const [params, setParams] = useSearchParams();
  const sort = params.get('sort') || 'recommended';
  const view = params.get('view') || 'grid';
  const q = params.get('q') || '';
  const sel = Object.fromEntries(GROUPS.map(([k]) => [k, getList(params, k)]));
  const [cats, setCats] = useState([]);
  const [data, setData] = useState(null);
  const [items, setItems] = useState([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [draft, setDraft] = useState(sel);
  const [err, setErr] = useState('');
  const money = useMoney();

  const query = { category, sort, q, ...Object.fromEntries(Object.entries(sel).map(([k, v]) => [k, v.join(',')])) };
  const qKey = JSON.stringify(query);

  useEffect(() => { api.categories().then(setCats).catch(() => {}); }, []);
  useEffect(() => {
    setData(null); setItems([]);
    api.products({ ...query, limit: PAGE, offset: 0 }).then((d) => { setData(d); setItems(d.products); }).catch((e) => setErr(e.message));
  }, [qKey]); // eslint-disable-line
  useReveal([items]);

  const loadMore = async () => {
    setLoadingMore(true);
    try { const d = await api.products({ ...query, limit: PAGE, offset: items.length }); setItems((x) => [...x, ...d.products]); } finally { setLoadingMore(false); }
  };

  const cat = useMemo(() => cats.find((c) => c.slug === category), [cats, category]);
  const heroImage = cat?.image || '/uploads/leon-banner-crafted-to-shine-v3.webp';
  const title = q ? `Results for “${q}”` : cat?.name || (sel.collection.length === 1 ? `${sel.collection[0]} Collection` : 'All Creations');
  const intro = cat?.intro || 'Every LEON creation is guided by timeless design, exceptional craftsmanship and the enduring beauty of simplicity.';
  useEffect(() => { document.title = `${title} — LEON`; }, [title]);

  const setParam = (k, v) => { const next = new URLSearchParams(params); v ? next.set(k, v) : next.delete(k); setParams(next, { replace: true }); };
  const applyAll = (obj) => {
    const next = new URLSearchParams(params);
    GROUPS.forEach(([k]) => { const v = (obj[k] || []).join(','); v ? next.set(k, v) : next.delete(k); });
    setParams(next, { replace: true });
  };
  const active = GROUPS.flatMap(([k]) => sel[k].map((v) => [k, v]));

  // header photo eases in as you scroll, like Cartier's category banners
  const heroRef = useRef(null);
  const heroImg = useRef(null);
  useScrollFx(heroRef, (_p, r) => {
    const t = Math.min(1, Math.max(0, -r.top / r.height));
    if (heroImg.current) heroImg.current.style.transform = `scale(${1.04 + t * 0.08}) translate3d(0, ${t * 8}%, 0)`;
  }, [heroImage]);

  return (
    <SiteLayout site={site}>
      <section className="cat-hero" ref={heroRef}>
        <div className="cat-hero__media">
          <img ref={heroImg} src={sized(heroImage, 1920)} srcSet={srcSet(heroImage)} sizes="100vw" alt="" fetchpriority="high" />
        </div>
        <div className="cat-hero__text">
          <h1>{title}</h1>
          <p>{intro}</p>
        </div>
      </section>

      <nav className="crumbs cat-crumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link><span>/</span><Link to="/shop">Jewellery</Link>{cat && <><span>/</span><span>{cat.name}</span></>}
      </nav>

      <div className="cat-tabs">
        <Link to={{ pathname: '/shop', search: '' }} className={!category ? 'on' : ''}>All</Link>
        {cats.map((c) => <Link key={c.slug} to={`/category/${c.slug}`} className={category === c.slug ? 'on' : ''}>{c.name}</Link>)}
      </div>

      <div className="cat-bar">
        <div className="cat-bar__left">
          {data && GROUPS.slice(1).map(([k, label, facet]) => (
            <QuickFilter key={k} label={label} group={k} values={data.facets[facet]} selected={sel[k]} onApply={(v) => applyAll({ ...sel, [k]: v })} />
          ))}
          <button className="qf__btn qf__btn--all" onClick={() => { setDraft(sel); setDrawer(true); }}>Filter by{active.length > 0 && <em>({active.length})</em>}</button>
        </div>
        <div className="cat-bar__right">
          <span className="cat-count">{data ? `${data.total} ${data.total === 1 ? 'Model' : 'Models'}` : ''}</span>
          <label className="cat-sort">
            <span>Sort by</span>
            <select value={sort} onChange={(e) => setParam('sort', e.target.value === 'recommended' ? '' : e.target.value)}>
              {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <div className="cat-view" role="group" aria-label="View">
            <button className={view === 'grid' ? 'on' : ''} onClick={() => setParam('view', '')}>Grid</button>
            <button className={view === 'feed' ? 'on' : ''} onClick={() => setParam('view', 'feed')}>Feed</button>
          </div>
        </div>
      </div>

      {active.length > 0 && (
        <div className="cat-active">
          {active.map(([k, v]) => (
            <button key={k + v} onClick={() => applyAll({ ...sel, [k]: sel[k].filter((x) => x !== v) })}>{v}<IconClose width={12} height={12} /></button>
          ))}
          <button className="cat-active__clear" onClick={() => applyAll({})}>Clear all</button>
        </div>
      )}

      <div className="cat-body">
      <SideFilters data={data} sel={sel} cats={cats} category={category} money={money} active={active.length}
        onClear={() => applyAll({})}
        onToggle={(k, v) => applyAll({ ...sel, [k]: sel[k].includes(v) ? sel[k].filter((x) => x !== v) : [...sel[k], v] })} />
      <section className={`cat-grid-wrap cat-grid-wrap--${view}`}>
        {err && <p className="page-msg">{err}</p>}
        {data && !items.length && (
          <div className="shopempty"><p>No creations match this selection.</p><button className="btn btn-outline-dark" onClick={() => applyAll({})}><span className="btn__label">Clear filters</span></button></div>
        )}
        <div className={`cat-grid cat-grid--${view}`}>
          {items.map((p, i) => <ProductCard key={p.id} p={p} index={i} large={view === 'feed'} />)}
          {!data && Array.from({ length: 4 }, (_, i) => <div key={i} className="pcard pcard--skeleton"><div className="pcard__media" /><span /><span /></div>)}
        </div>
        {data && data.total > 0 && (
          <div className="cat-more">
            <p>Showing {items.length} of {data.total} {data.total === 1 ? 'item' : 'items'}</p>
            <div className="cat-more__bar"><span style={{ width: `${(items.length / data.total) * 100}%` }} /></div>
            {items.length < data.total && <button className="btn btn-outline-dark" onClick={loadMore} disabled={loadingMore}><span className="btn__label">{loadingMore ? 'Loading…' : 'Load more'}</span></button>}
          </div>
        )}
      </section>
      </div>

      {/* Filter-by drawer (all groups at once) */}
      <div className={`fdrawer ${drawer ? 'is-open' : ''}`} aria-hidden={!drawer}>
        <div className="fdrawer__scrim" onClick={() => setDrawer(false)} />
        <aside className="fdrawer__panel" role="dialog" aria-label="Filter by">
          <div className="fdrawer__head"><h2>Filter by</h2><button onClick={() => setDrawer(false)} aria-label="Close"><IconClose /></button></div>
          <div className="fdrawer__body">
            {data && GROUPS.map(([k, label, facet]) => data.facets[facet]?.length > 0 && (
              <fieldset key={k} className="fgroup">
                <legend>{label}</legend>
                <div className="fgroup__opts">
                  {data.facets[facet].map((v) => {
                    const on = (draft[k] || []).includes(v.value);
                    return (
                      <button key={v.value} className={`fchip ${on ? 'on' : ''}`} onClick={() => setDraft({ ...draft, [k]: on ? draft[k].filter((x) => x !== v.value) : [...(draft[k] || []), v.value] })}>
                        {k === 'colour' && <span className="dot" style={{ '--c': v.hex }} />}{v.value}<small>{v.count}</small>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}
            {data && <p className="fdrawer__range">Prices from {money(data.facets.price.min)} to {money(data.facets.price.max)}</p>}
          </div>
          <div className="fdrawer__foot">
            <button className="btn btn-outline-dark" onClick={() => setDraft({})}><span className="btn__label">Clear</span></button>
            <button className="btn btn-solid" onClick={() => { applyAll(draft); setDrawer(false); }}><span className="btn__label">Apply</span></button>
          </div>
        </aside>
      </div>
    </SiteLayout>
  );
}
