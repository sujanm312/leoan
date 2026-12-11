import { useSyncExternalStore } from 'react';

/*
  Cookie consent.
  - 'all'       the visitor clicked "Allow cookies" on this device: analytics and the Meta Pixel may run.
                Remembered on the device and, on the server, for the visitor's IP address — so the card
                is shown once and never again, however often the page is reloaded.
  - 'ip'        someone on this IP address already clicked "Allow cookies": the card stays hidden, but
                analytics still waits for a click on this device (consent is per person, not per network).
  - 'essential' "Only essential" for this visit only — not saved, so the card comes back on the next load.
  - ''          not chosen yet: the card shows; the other popups (location, offer) wait.
*/
const KEY = 'leon_consent';
const read = () => {
  try {
    if (localStorage.getItem(KEY) === 'all') return 'all';
    localStorage.removeItem(KEY); // an old saved "Only essential" no longer hides the card
  } catch {}
  return typeof window !== 'undefined' && window.__CONSENT_IP__ ? 'ip' : '';
};
let state = read();
const subs = new Set();

export const getConsent = () => state;
export function setConsent(choice) {
  state = choice;
  if (choice === 'all') {
    try { localStorage.setItem(KEY, 'all'); } catch {}
    fetch('/api/consent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ choice: 'all' }), keepalive: true }).catch(() => {});
  }
  subs.forEach((f) => f());
  window.dispatchEvent(new CustomEvent('leon:consent', { detail: choice }));
}
export const useConsent = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
