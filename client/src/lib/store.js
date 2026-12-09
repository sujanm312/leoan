import { useSyncExternalStore } from 'react';
import { api, getCustomerToken } from './api.js';

/*
  Bag and wish list.
  Adding needs an account: a visitor who is not signed in is asked to log in / create an account first,
  and what they tried to add is added right after.
  For signed-in customers every change is saved on the server (MySQL), so the bag and wish list follow
  them to any device and the shop can see them in Admin → Shoppers. A local copy keeps the page fast.
*/
function createStore(key, initial) {
  let state = initial;
  try { const raw = localStorage.getItem(key); if (raw) state = JSON.parse(raw); } catch {}
  const subs = new Set();
  const changes = new Set();
  const set = (next, { silent = false } = {}) => {
    state = typeof next === 'function' ? next(state) : next;
    try { localStorage.setItem(key, JSON.stringify(state)); } catch {}
    subs.forEach((f) => f());
    if (!silent) changes.forEach((f) => f());
  };
  const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
  const use = () => useSyncExternalStore(subscribe, () => state, () => state);
  // keep tabs in sync
  window.addEventListener('storage', (e) => { if (e.key === key && e.newValue) { state = JSON.parse(e.newValue); subs.forEach((f) => f()); } });
  return { get: () => state, set, use, onChange: (f) => changes.add(f) };
}

export const bag = createStore('leon_bag', []);
export const wishlist = createStore('leon_wishlist', []);

const signedIn = () => !!getCustomerToken();

// ask for login, then run what the visitor wanted to do
export function requireLogin(reason, then) {
  if (signedIn()) return true;
  window.dispatchEvent(new CustomEvent('leon:need-login', { detail: { reason, then } }));
  return false;
}

/* ---------- saving to the account (debounced) ---------- */
const debounce = (fn, ms) => { let t; return () => { clearTimeout(t); t = setTimeout(fn, ms); }; };
const onAuthLost = (e) => { if (e?.status === 401) window.dispatchEvent(new CustomEvent('leon:signed-out')); };
const pushBag = debounce(() => {
  if (!signedIn()) return;
  api.saveCart(bag.get().map(({ variantId, qty }) => ({ variantId, qty }))).catch(onAuthLost);
}, 350);
const pushWish = debounce(() => {
  if (!signedIn()) return;
  api.saveWishlist(wishlist.get()).catch(onAuthLost);
}, 350);
bag.onChange(pushBag);
wishlist.onChange(pushWish);

// after logging in (or on page load): bring the account's bag + wish list in, merged with anything added on this device
export async function loadFromAccount() {
  if (!signedIn()) return;
  try {
    const d = await api.getCart();
    const local = bag.get();
    const merged = [...d.items];
    for (const l of local) if (!merged.some((x) => x.variantId === l.variantId)) merged.push(l);
    bag.set(merged, { silent: merged.length === d.items.length });
    const wish = [...new Set([...d.wishlist, ...wishlist.get()])];
    wishlist.set(wish, { silent: wish.length === d.wishlist.length });
  } catch (e) { onAuthLost(e); }
}
// logging out: this device forgets the bag and wish list (they stay saved in the account)
export function clearLocal() {
  bag.set([], { silent: true });
  wishlist.set([], { silent: true });
}

/* ---------- actions ---------- */
// bag line: { key, productId, slug, name, variantId, options, price, image, qty }
export function addToBag(line) {
  if (!requireLogin('bag', () => addToBag(line))) return false;
  bag.set((items) => {
    const i = items.findIndex((x) => x.variantId === line.variantId);
    if (i >= 0) return items.map((x, j) => (j === i ? { ...x, qty: Math.min(10, x.qty + (line.qty || 1)) } : x));
    return [...items, { ...line, key: line.variantId, qty: line.qty || 1 }];
  });
  window.dispatchEvent(new CustomEvent('leon:bag-added', { detail: line }));
  return true;
}
export const removeFromBag = (key) => bag.set((items) => items.filter((x) => x.key !== key));
export const setQty = (key, qty) => bag.set((items) => items.map((x) => (x.key === key ? { ...x, qty: Math.max(1, Math.min(10, qty)) } : x)));

export function toggleWish(slug) {
  if (!requireLogin('wishlist', () => { if (!wishlist.get().includes(slug)) toggleWish(slug); })) return false;
  wishlist.set((w) => (w.includes(slug) ? w.filter((x) => x !== slug) : [...w, slug]));
  return true;
}

export const bagCount = (items) => items.reduce((n, x) => n + x.qty, 0);

export const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
