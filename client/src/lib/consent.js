import { useSyncExternalStore } from 'react';

/*
  Cookie consent: 'all' (Allow cookies) or 'essential' (only what the shop needs to work — bag, login).
  Analytics and the Meta Pixel start only after 'all'. Until the visitor chooses, the other popups
  (location, offer) wait so the first screen stays calm.
*/
const KEY = 'leon_consent';
const read = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
let state = read();
const subs = new Set();

export const getConsent = () => state;
export function setConsent(choice) {
  state = choice;
  try { localStorage.setItem(KEY, choice); } catch {}
  subs.forEach((f) => f());
  window.dispatchEvent(new CustomEvent('leon:consent', { detail: choice }));
}
export const useConsent = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
