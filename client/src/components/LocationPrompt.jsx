import { useEffect, useMemo, useState } from 'react';
import { useConsent } from '../lib/consent.js';
import { useSettings } from './SiteLayout.jsx';
import { useLocationState, setLocation, detectByGps, guessCountry, countryName, currencyFor } from '../lib/currency.js';
import { IconPin, IconClose } from './Icons.jsx';

/*
  First visit: a small LEON card asks to use the visitor's location (then the browser's own permission prompt).
  Allowed → country from GPS. Refused → a guess from the device time zone. Either way they can change it later.
  The same component is the country picker opened from the header.
*/
export default function LocationPrompt({ pickerOpen, onPickerClose }) {
  const settings = useSettings();
  const loc = useLocationState();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');

  const consent = useConsent();
  useEffect(() => {
    if (!settings || loc || !consent || /^\/(admin|checkout)/.test(location.pathname)) return;
    if (settings.location?.ask === false) { setLocation({ country: guessCountry(), source: 'guess' }); return; }
    const t = setTimeout(() => setAsk(true), 1500);
    return () => clearTimeout(t);
  }, [settings, loc, consent]);

  const allow = async () => {
    setBusy(true);
    try { setLocation(await detectByGps()); } catch { setLocation({ country: guessCountry(), source: 'guess' }); }
    setBusy(false); setAsk(false);
  };
  const later = () => { setLocation({ country: guessCountry(), source: 'guess' }); setAsk(false); };

  // countries we have a currency for, plus the visitor's own
  const countries = useMemo(() => {
    const codes = new Set();
    (settings?.currencies || []).forEach((c) => String(c.countries || '').split(',').forEach((x) => x.trim() && codes.add(x.trim().toUpperCase())));
    if (loc?.country) codes.add(loc.country);
    return [...codes].map((c) => ({ code: c, name: countryName(c) })).sort((a, b) => a.name.localeCompare(b.name));
  }, [settings, loc?.country]);

  return (
    <>
      {ask && !loc && (
        <div className="locask" role="dialog" aria-label="Use your location">
          <span className="locask__icon"><IconPin width={22} height={22} /></span>
          <div className="locask__body">
            <b>Shop in your currency</b>
            <p>Allow LEON to use your location so we can show prices in your local currency.</p>
            <div className="locask__btns">
              <button className="btn btn-solid" onClick={allow} disabled={busy}><span className="btn__label">{busy ? 'Locating…' : 'Allow location'}</span></button>
              <button className="locask__later" onClick={later}>Not now</button>
            </div>
          </div>
        </div>
      )}

      {pickerOpen && (
        <div className="modal" role="dialog" aria-modal="true" onClick={onPickerClose}>
          <div className="modal__box locpick" onClick={(e) => e.stopPropagation()}>
            <button className="modal__close" onClick={onPickerClose} aria-label="Close"><IconClose /></button>
            <p className="eyebrow">LEON</p>
            <h2 className="modal__title">Choose your location</h2>
            <button className="locpick__gps shine" onClick={async () => { setBusy(true); try { setLocation(await detectByGps()); onPickerClose(); } catch { alert('We could not read your location. Please allow location access in your browser, or choose your country below.'); } setBusy(false); }}>
              <IconPin width={16} height={16} /> {busy ? 'Locating…' : 'Use my current location'}
            </button>
            <input className="locpick__search" placeholder="Search country" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="locpick__list">
              {countries.filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase())).map((c) => {
                const cur = currencyFor(c.code, settings);
                return (
                  <button key={c.code} className={loc?.country === c.code ? 'on' : ''} onClick={() => { setLocation({ country: c.code, source: 'picked' }); onPickerClose(); }}>
                    <span>{c.name}</span><small>{cur.code}</small>
                  </button>
                );
              })}
            </div>
            <p className="locpick__note">We deliver within India. Prices in other currencies are shown for reference; orders are charged in Indian rupees.</p>
          </div>
        </div>
      )}
    </>
  );
}
