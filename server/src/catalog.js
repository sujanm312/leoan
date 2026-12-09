import { getSettings } from './settings.js';

import { db, saveHistory } from './db.js';

export const slugify = (s = '') => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const getProducts = () => db.products.all();
// keeps the previous version of every product that changed, so an edit can be undone
export async function saveProducts(list) {
  const before = new Map(db.products.all().map((p) => [p.id, p]));
  for (const p of list) { const old = before.get(p.id); if (old && JSON.stringify(old) !== JSON.stringify(p)) await saveHistory('product', p.id, old); }
  for (const [id, old] of before) if (!list.some((p) => p.id === id)) await saveHistory('product', id, old);
  await db.products.replaceAll(list);
}
export const saveProduct = (p) => db.products.upsert(p);
export const getCategories = () => db.categories.all();
export const saveCategories = (list) => db.categories.replaceAll(list);

// Lowest/highest variant price, so the listing can say "From ₹24,500".
export function priceRange(p) {
  const prices = (p.variants || []).map((v) => Number(v.price ?? p.price)).filter((n) => n > 0);
  if (!prices.length) return { min: p.price, max: p.price };
  return { min: Math.min(...prices), max: Math.max(...prices) };
}

// Price of a variant in another currency: the price you typed for that currency, otherwise rupees ÷ rate, rounded.
export function priceIn(v, p, cur) {
  const inr = Number(v.price ?? p.price);
  if (cur.code === 'INR') return inr;
  const set = Number(v.prices?.[cur.code]);
  if (set > 0) return set;
  const step = Number(cur.roundTo) || 1;
  return Math.max(step, Math.round(inr / Number(cur.rate || 1) / step) * step);
}
export function priceByCurrency(p) {
  const out = {};
  for (const cur of getSettings().currencies.filter((c) => c.enabled !== false)) {
    const list = (p.variants?.length ? p.variants : [{}]).map((v) => priceIn(v, p, cur));
    out[cur.code] = { min: Math.min(...list), max: Math.max(...list) };
  }
  return out;
}

// The small card version used on listings.
export function toCard(p) {
  const colourOpt = (p.options || []).find((o) => o.type === 'colour');
  const first = p.media?.[0];
  const second = p.media?.find((m, i) => i > 0 && (!first?.tags?.Colour || m.tags?.Colour === first.tags.Colour));
  return {
    id: p.id, slug: p.slug, name: p.name, subtitle: p.subtitle, collection: p.collection, category: p.category,
    badge: p.badge || '', type: p.type || '', material: p.material || '', has360: (p.spin360?.frames?.length || 0) >= 8,
    price: priceRange(p), priceBy: priceByCurrency(p), compareAt: p.compareAt, featured: !!p.featured, createdAt: p.createdAt,
    image: first?.url || '', hoverImage: second?.url || '',
    colours: colourOpt ? colourOpt.values.map((v) => ({ ...v, image: p.media.find((m) => m.tags?.Colour === v.value)?.url || '' })) : [],
    has3d: !!p.model3d?.url,
    inStock: (p.variants || []).some((v) => Number(v.stock) > 0),
  };
}

export function validateProduct(p) {
  if (!p || typeof p !== 'object') return 'Invalid product';
  if (!p.name?.trim()) return 'Name is required';
  if (!p.slug?.trim()) return 'URL slug is required';
  if (!(Number(p.price) >= 0)) return 'Price must be a number';
  if (!Array.isArray(p.options) || !Array.isArray(p.variants) || !Array.isArray(p.media)) return 'Options, variants and media must be lists';
  return null;
}
