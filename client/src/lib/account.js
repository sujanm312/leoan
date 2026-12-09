import { useEffect, useSyncExternalStore } from 'react';
import { api, getCustomerToken, setCustomerToken } from './api.js';
import { loadFromAccount, clearLocal } from './store.js';

// The signed-in customer, shared by the header, checkout and account page.
let state = { customer: null, loaded: false };
const subs = new Set();
const set = (next) => { state = { ...state, ...next }; subs.forEach((f) => f()); };
let loading = null;

export function refreshAccount() {
  if (!getCustomerToken()) { set({ customer: null, loaded: true }); return Promise.resolve(null); }
  loading ||= api.me().then((d) => { set({ customer: d.customer, loaded: true }); loadFromAccount(); return d; })
    .catch(() => { setCustomerToken(''); set({ customer: null, loaded: true }); return null; })
    .finally(() => { loading = null; });
  return loading;
}

export function signedIn({ token, customer }) { setCustomerToken(token); set({ customer, loaded: true }); return loadFromAccount(); }
export function signOut() { setCustomerToken(''); clearLocal(); set({ customer: null, loaded: true }); }
// the server said the login has expired
window.addEventListener('leon:signed-out', () => signOut());

export function useAccount() {
  const s = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
  useEffect(() => { if (!state.loaded) refreshAccount(); }, []);
  return s;
}
