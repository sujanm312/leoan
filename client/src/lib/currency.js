import { useSyncExternalStore } from 'react';

/*
  Visitor location → currency.
  Prices are always stored in rupees; other currencies use the price set for that currency on the variant,
  otherwise rupees ÷ the rate set in Admin → Currencies, rounded (the same rule the server uses).
*/
const KEY = 'leon_location';
let state = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } })();
const subs = new Set();

export const getLocation = () => state;
export function setLocation(loc) {
  state = { ...loc, at: Date.now() };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
  subs.forEach((f) => f());
}
export const useLocationState = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);

let regionNames = null;
export function countryName(code) {
  try { regionNames ||= new Intl.DisplayNames(['en'], { type: 'region' }); return regionNames.of(code) || code; } catch { return code; }
}

export function currencyFor(country, settings) {
  const list = settings?.currencies || [];
  const hit = list.find((c) => String(c.countries || '').split(',').map((x) => x.trim().toUpperCase()).includes(String(country).toUpperCase()));
  return hit || list.find((c) => c.code === settings?.location?.fallbackCurrency) || list.find((c) => c.code === 'INR') || { code: 'INR', rate: 1, roundTo: 1 };
}

// A rough guess from the time zone, used when location permission is refused.
const TZ = { Kolkata: 'IN', Calcutta: 'IN', London: 'GB', Dubai: 'AE', Riyadh: 'SA', Qatar: 'QA', Singapore: 'SG', Toronto: 'CA', Vancouver: 'CA',
  Sydney: 'AU', Melbourne: 'AU', Perth: 'AU', New_York: 'US', Chicago: 'US', Denver: 'US', Los_Angeles: 'US', Paris: 'FR', Berlin: 'DE',
  Madrid: 'ES', Rome: 'IT', Amsterdam: 'NL', Brussels: 'BE', Vienna: 'AT', Dublin: 'IE', Lisbon: 'PT', Helsinki: 'FI', Athens: 'GR', Dhaka: 'BD', Kathmandu: 'NP' };
export function guessCountry() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const city = tz.split('/').pop();
    if (TZ[city]) return TZ[city];
  } catch {}
  const lang = (navigator.language || '').split('-')[1];
  return lang && lang.length === 2 ? lang.toUpperCase() : 'IN';
}

// Ask the browser for the visitor's position and turn it into a country code.
export function detectByGps() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Location is not available on this device'));
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try {
        const { latitude, longitude } = pos.coords;
        // free reverse-geocoding service, called from the visitor's own browser (no key, only rough coordinates are sent)
        const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude.toFixed(2)}&longitude=${longitude.toFixed(2)}&localityLanguage=en`);
        const d = await r.json();
        if (!d.countryCode) throw new Error('Unknown country');
        resolve({ country: d.countryCode, city: d.city || d.locality || '', source: 'gps' });
      } catch (e) { reject(e); }
    }, (err) => reject(err), { enableHighAccuracy: false, timeout: 12000, maximumAge: 6 * 3600e3 });
  });
}

export function makeFormatter(cur) {
  const code = cur?.code || 'INR';
  let nf;
  try { nf = new Intl.NumberFormat(code === 'INR' ? 'en-IN' : 'en', { style: 'currency', currency: code, maximumFractionDigits: 0 }); } catch { nf = null; }
  return (n) => (nf ? nf.format(n) : `${code} ${Math.round(n)}`);
}

// rupees (+ optional per-currency prices) → number in the visitor's currency
export function convert(inr, cur, prices) {
  if (!cur || cur.code === 'INR') return Number(inr) || 0;
  const set = Number(prices?.[cur.code]);
  if (set > 0) return set;
  const step = Number(cur.roundTo) || 1;
  return Math.max(step, Math.round((Number(inr) || 0) / Number(cur.rate || 1) / step) * step);
}
