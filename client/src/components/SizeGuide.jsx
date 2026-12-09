import { useEffect, useState } from 'react';
import { IconClose } from './Icons.jsx';

/*
  "Find your size" side panel (the Cartier pattern):
  two tabs — the recommended-size table (rows are clickable and pick that size) and how to measure —
  a cm/inch switch, a contact-an-advisor link, and the price with Add to bag at the bottom.
  Every word, row and guide comes from Admin → Product page → Size guides.
*/
const TO_INCH = { cm: 1 / 2.54, mm: 1 / 25.4 };
const fmt = (n) => String(Math.round(n * 10) / 10);

export function guideFor(guides, product) {
  const cat = String(product?.category || '').toLowerCase();
  return (guides || []).find((g) => String(g.categories || '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean).includes(cat)) || null;
}

const HeadsetIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"><path d="M4 14v-2a8 8 0 0 1 16 0v2" /><rect x="3" y="13" width="4" height="6" rx="1.5" /><rect x="17" y="13" width="4" height="6" rx="1.5" /><path d="M19 19c0 1.5-2 2.5-5 2.5" /></svg>
);

export default function SizeGuide({ open, onClose, guide, labels = {}, sizeOption, selected, onPick, price, onAdd }) {
  const [tab, setTab] = useState(0);
  const [inch, setInch] = useState(false);
  useEffect(() => { if (open) setTab(0); }, [open]);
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
  const contact = (e) => {
    if (labels.contactLink) return;
    e.preventDefault();
    onClose();
    setTimeout(() => window.dispatchEvent(new Event('leon:open-chat')), 300);
  };
  const hasPrint = guide.printFile && guide.printLabel;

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
              {guide.recIntro && <p className="sg__intro">{guide.recIntro}</p>}
              <div className="sg__selrow">
                <h3>{labels.selectLabel || 'Select your size'}</h3>
                {canToggle && (
                  <button className={`sg__unit ${inch ? 'is-inch' : ''}`} onClick={() => setInch(!inch)} aria-label="Switch units">
                    <span>{showUnit.toUpperCase()}</span><i />
                  </button>
                )}
              </div>
              <div className="sg__table" role="table">
                <div className="sg__tr sg__th" role="row"><span role="columnheader">{guide.measureTitle}</span><span role="columnheader">{guide.sizeTitle}</span></div>
                <div className="sg__rows">
                  {(guide.rows || []).map((r, i) => {
                    const can = offered.has(r.size);
                    const on = can && selected === r.size;
                    return (
                      <button key={i} role="row" className={`sg__tr ${on ? 'on' : ''} ${can ? '' : 'is-na'}`} disabled={!can} onClick={() => onPick(r.size)}>
                        <span role="cell">{measure(r)}</span><span role="cell">{r.size}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <a className="sg__contact" href={labels.contactLink || '#'} onClick={contact} target={labels.contactLink ? '_blank' : undefined} rel="noreferrer"><HeadsetIcon />{labels.contactLabel || 'Contact an advisor'}</a>
            </div>
          ) : (
            <div className="sg__pane" key="yours">
              {guide.yourIntro && <p className="sg__intro">{guide.yourIntro}</p>}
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
              <a className="sg__contact" href={labels.contactLink || '#'} onClick={contact} target={labels.contactLink ? '_blank' : undefined} rel="noreferrer"><HeadsetIcon />{labels.contactLabel || 'Contact an advisor'}</a>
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
