import { db, logActivity } from './db.js';
import { getProducts } from './catalog.js';

/*
  Bags and wish lists of signed-in customers, kept in MySQL (cart_items, wishlist_items).
  The browser sends the whole list; the server fills in names/prices from the catalogue itself
  (never trusts the browser for those), writes only what changed and logs every change in `activity`.
*/

const variantImage = (p, v) => p.media.find((m) => Object.entries(m.tags || {}).every(([k, val]) => v.options[k] === val))?.url || p.media[0]?.url || '';

// what the shop shows in the bag
const toLine = (c) => ({ key: c.variantId, productId: c.productId, slug: c.slug, name: c.name, variantId: c.variantId, options: c.options, price: c.price, prices: c.prices || null, image: c.image, qty: c.qty });

export const getCart = (customerId) => db.cart.filter((c) => c.customerId === customerId).sort((a, b) => String(a.addedAt).localeCompare(String(b.addedAt))).map(toLine);
export const getWishlist = (customerId) => db.wishlist.filter((w) => w.customerId === customerId).sort((a, b) => String(a.addedAt).localeCompare(String(b.addedAt))).map((w) => w.slug);

export async function setCart(customerId, items = []) {
  const products = getProducts();
  const now = new Date().toISOString();
  const want = new Map();
  for (const it of (Array.isArray(items) ? items : []).slice(0, 50)) {
    const p = products.find((x) => x.variants?.some((v) => v.id === it.variantId));
    const v = p?.variants.find((x) => x.id === it.variantId);
    if (!p || !v) continue;
    const qty = Math.max(1, Math.min(10, Math.floor(Number(it.qty) || 1)));
    want.set(v.id, { p, v, qty });
  }
  const have = new Map(db.cart.filter((c) => c.customerId === customerId).map((c) => [c.variantId, c]));

  for (const [vid, { p, v, qty }] of want) {
    const old = have.get(vid);
    if (old && old.qty === qty) continue;
    const row = {
      customerId, variantId: vid, productId: p.id, slug: p.slug, name: p.name, options: v.options, sku: v.sku || '',
      price: Number(v.price ?? p.price), prices: v.prices || null, image: variantImage(p, v), qty,
      addedAt: old?.addedAt || now, updatedAt: now,
    };
    await db.cart.upsert(row);
    await logActivity(customerId, old ? 'cart_qty' : 'cart_add', { slug: p.slug, variantId: vid, name: p.name, qty, detail: Object.values(v.options || {}).join(' · ') });
  }
  for (const [vid, old] of have) {
    if (want.has(vid)) continue;
    await db.cart.remove(`${customerId}:${vid}`);
    await logActivity(customerId, 'cart_remove', { slug: old.slug, variantId: vid, name: old.name, qty: old.qty, detail: Object.values(old.options || {}).join(' · ') });
  }
  return getCart(customerId);
}

export async function setWishlist(customerId, slugs = []) {
  const products = getProducts();
  const now = new Date().toISOString();
  const want = [...new Set((Array.isArray(slugs) ? slugs : []).map(String))].slice(0, 100).filter((s) => products.some((p) => p.slug === s));
  const have = new Set(db.wishlist.filter((w) => w.customerId === customerId).map((w) => w.slug));
  for (const slug of want) {
    if (have.has(slug)) continue;
    const p = products.find((x) => x.slug === slug);
    await db.wishlist.upsert({ customerId, slug, productId: p.id, name: p.name, price: Number(p.price), image: p.media?.[0]?.url || '', addedAt: now });
    await logActivity(customerId, 'wish_add', { slug, name: p.name });
  }
  for (const slug of have) {
    if (want.includes(slug)) continue;
    const old = db.wishlist.find((w) => w.customerId === customerId && w.slug === slug);
    await db.wishlist.remove(`${customerId}:${slug}`);
    await logActivity(customerId, 'wish_remove', { slug, name: old?.name || slug });
  }
  return getWishlist(customerId);
}

// after an order, the pieces bought leave the bag (the order itself is logged separately)
export async function clearOrdered(customerId, variantIds = []) {
  for (const vid of variantIds) if (db.cart.find((c) => c.customerId === customerId && c.variantId === vid)) await db.cart.remove(`${customerId}:${vid}`);
}

// Admin: every customer with something in their bag or wish list, with their contact details
export function shoppersOverview() {
  const customers = new Map(db.customers.all().map((c) => [c.id, c]));
  const people = new Map();
  const person = (id) => {
    if (!people.has(id)) {
      const c = customers.get(id) || {};
      people.set(id, { customerId: id, name: c.name || '(deleted account)', email: c.email || '', phone: c.phone || '', joined: c.createdAt || null, cart: [], wishlist: [], cartValue: 0, lastActivity: null });
    }
    return people.get(id);
  };
  const later = (a, b) => (!a || String(b) > String(a) ? b : a);
  for (const c of db.cart.all()) {
    const x = person(c.customerId);
    x.cart.push({ slug: c.slug, name: c.name, options: c.options, qty: c.qty, price: c.price, image: c.image, addedAt: c.addedAt, updatedAt: c.updatedAt });
    x.cartValue += c.price * c.qty;
    x.lastActivity = later(x.lastActivity, c.updatedAt);
  }
  for (const w of db.wishlist.all()) {
    const x = person(w.customerId);
    x.wishlist.push({ slug: w.slug, name: w.name, price: w.price, image: w.image, addedAt: w.addedAt });
    x.lastActivity = later(x.lastActivity, w.addedAt);
  }
  // which products are wanted the most
  const popular = new Map();
  for (const x of people.values()) {
    for (const c of x.cart) { const p = popular.get(c.slug) || { slug: c.slug, name: c.name, image: c.image, inCarts: 0, inWishlists: 0 }; p.inCarts += 1; popular.set(c.slug, p); }
    for (const w of x.wishlist) { const p = popular.get(w.slug) || { slug: w.slug, name: w.name, image: w.image, inCarts: 0, inWishlists: 0 }; p.inWishlists += 1; popular.set(w.slug, p); }
  }
  return {
    shoppers: [...people.values()].sort((a, b) => String(b.lastActivity).localeCompare(String(a.lastActivity))),
    popular: [...popular.values()].sort((a, b) => b.inCarts + b.inWishlists - (a.inCarts + a.inWishlists)),
  };
}
