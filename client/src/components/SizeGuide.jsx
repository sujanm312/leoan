import { Fragment, useEffect, useState } from 'react';
import { IconClose } from './Icons.jsx';

/*
  "Size guide" side panel (the Cartier pattern): slides in from the right with two tabs.
  1. Recommended size — a table whose rows are clickable and pick that size. Rings also get a third column
     that switches between size standards (EU / USA / UK / Japan).
  2. Your size — how to find your size, in short titled sections.
  The price and Add to bag stay at the bottom. Every word, row and guide comes from Admin → Product page → Size guides.
*/
const TO_INCH = { cm: 1 / 2.54, mm: 1 / 25.4 };
const fmt = (n) => String(Math.round(n * 10) / 10);

export function guideFor(guides, product) {
  const cat = String(product?.category || '').toLowerCase();
  return (guides || []).find((g) => String(g.categories || '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean).includes(cat)) || null;
}

// **bold** inside guide texts
const rich = (t = '') => String(t).split(/(\*\*[^*]+\*\*)/g).map((s, i) => (s.startsWith('**') ? <b key={i}>{s.slice(2, -2)}</b> : <Fragment key={i}>{s}</Fragment>));
const paras = (t = '') => String(t).split(/\n\s*\n|\n/).map((x) => x.trim()).filter(Boolean);

export default function SizeGuide({ open, onClose, guide, labels = {}, sizeOption, selected, onPick, price, onAdd }) {
  const [tab, setTab] = useState(0);
  const [inch, setInch] = useState(false);
  const standards = (guide?.standards || []).filter((s) => s.key);
  const [std, setStd] = useState('');
  useEffect(() => { if (open) setTab(0); }, [open]);
  useEffect(() => { if (standards.length && !standards.some((s) => s.key === std)) setStd(standards[0].key); }, [guide]); // eslint-disable-line
  useEffect(() => {
    if (!open) return;
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    window.__lenis?.stop(); document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); window.__lenis?.start(); document.body.style.overflow = ''; };
  }, [open]); // eslint-disable-line
  if (!guide) return null;

  const unit = guide.unit || 'cm';
  const canToggle = guide.allowToggle && (unit === 'cm' || unit === 'mm' || unit === 'inch');
  const showUnit = inch ? (unit === 'inch' ? 'cm' : 'inch') : unit;
  const conv = (n) => {
    if (showUnit === unit) return n;
    if (unit === 'inch') return n * 2.54;
    return n * TO_INCH[unit];
  };
  const measure = (r) => {
    if (r.text) return r.text;
    if (!r.from && !r.to) return '';
    const a = fmt(conv(Number(r.from)));
    const b = Number(r.to) > 0 ? fmt(conv(Number(r.to))) : '';
    return `${a}${b ? `–${b}` : ''} ${showUnit.toUpperCase()}`;
  };
  const offered = new Set((sizeOption?.values || []).map((v) => v.value));
  const hasPrint = guide.printFile && guide.printLabel;
  const cols = standards.length ? 'sg__tr--3' : '';

  return (
    <div className={`sg ${open ? 'is-open' : ''}`} aria-hidden={!open}>
      <div className="sg__scrim" onClick={onClose} />
      <aside className="sg__panel" role="dialog" aria-modal="true" aria-label={labels.title || 'Size guide'}>
        <header className="sg__head">
          <h2>{labels.title || 'Size guide'}</h2>
          <button onClick={onClose} aria-label="Close"><IconClose width={18} height={18} /></button>
        </header>

        <div className="sg__body">
          <div className="sg__tabs" role="tablist">
            <button role="tab" aria-selected={tab === 0} className={tab === 0 ? 'on' : ''} onClick={() => setTab(0)}>{labels.tabRecommended || 'Recommended size'}</button>
            <button role="tab" aria-selected={tab === 1} className={tab === 1 ? 'on' : ''} onClick={() => setTab(1)}>{labels.tabYours || 'Your size'}</button>
          </div>

          {tab === 0 ? (
            <div className="sg__pane" key="rec">
              {guide.recIntro && <p className="sg__intro">{rich(guide.recIntro)}</p>}
              <div className="sg__selrow">
                <h3>{labels.selectLabel || 'Select your size'}</h3>
                {canToggle && (
                  <button className={`sg__unit ${inch ? 'is-inch' : ''}`} onClick={() => setInch(!inch)} aria-label="Switch units">
                    <span>{showUnit.toUpperCase()}</span><i />
                  </button>
                )}
              </div>
              <div className="sg__table" role="table">
                <div className={`sg__tr sg__th ${cols}`} role="row">
                  <span role="columnheader">{guide.measureTitle}</span>
                  <span role="columnheader">{guide.sizeTitle}</span>
                  {standards.length > 0 && (
                    <span role="columnheader" className="sg__std">
                      <select value={std} onChange={(e) => setStd(e.target.value)} aria-label={guide.standardTitle || 'Size standard'}>
                        {standards.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                      </select>
                    </span>
                  )}
                </div>
                <div className="sg__rows">
                  {(guide.rows || []).map((r, i) => {
                    const can = offered.has(String(r.size));
                    const on = can && selected === String(r.size);
                    return (
                      <button key={i} role="row" className={`sg__tr ${cols} ${on ? 'on' : ''} ${can ? '' : 'is-na'}`} disabled={!can} onClick={() => onPick(String(r.size))}>
                        <span role="cell">{measure(r)}</span><span role="cell">{r.size}</span>
                        {standards.length > 0 && <span role="cell">{r[std] || '—'}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="sg__pane sg__pane--yours" key="yours">
              {guide.yourIntro && <p className="sg__intro">{rich(guide.yourIntro)}</p>}
              {(guide.sections || []).map((s, i) => (
                <section key={i} className="sg__sec">
                  {s.title && <h3>{s.title}</h3>}
                  {paras(s.text).map((t, k) => <p key={k}>{rich(t)}</p>)}
                  {s.list?.length > 0 && <ul className="sg__list sg__list--dots">{s.list.map((t, k) => <li key={k}>{rich(t)}</li>)}</ul>}
                  {paras(s.after).map((t, k) => <p key={`a${k}`}>{rich(t)}</p>)}
                </section>
              ))}
              {guide.steps?.length > 0 && (
                <>
                  <h3>{guide.stepsTitle}</h3>
                  <ol className="sg__list">{guide.steps.map((t, i) => <li key={i}>{t}</li>)}</ol>
                </>
              )}
              {hasPrint && (
                <p className="sg__print">{guide.printText} <a href={guide.printFile} target="_blank" rel="noreferrer" download>{guide.printLabel}</a></p>
              )}
              {guide.tips?.length > 0 && (
                <>
                  <h3>{guide.tipsTitle}</h3>
                  <ul className="sg__list sg__list--dots">{guide.tips.map((t, i) => <li key={i}>{t}</li>)}</ul>
                </>
              )}
              <button className="btn btn-outline-dark sg__back" onClick={() => setTab(0)}><span className="btn__label">{labels.tabRecommended || 'Recommended size'}</span></button>
            </div>
          )}
        </div>

        {tab === 0 && (
          <footer className="sg__foot">
            <p className="sg__price">{price}</p>
            <button className="btn btn-solid sg__cta" disabled={!selected} onClick={() => { onAdd(); onClose(); }}>
              <span className="btn__label">{selected ? `${labels.ctaLabel || 'Add to bag'} · ${selected}` : labels.chooseLabel || 'Select a size'}</span>
            </button>
          </footer>
        )}
      </aside>
    </div>
  );
}
