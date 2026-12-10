// Shop rules that need no database: prices, product cards, listings with filters, checkout checks.
// Copied from the Node server (server/src) so the shop behaves exactly the same.

export const slugify = (s = '') => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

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
export function priceByCurrency(p, settings) {
  const out = {};
  for (const cur of settings.currencies.filter((c) => c.enabled !== false)) {
    const list = (p.variants?.length ? p.variants : [{}]).map((v) => priceIn(v, p, cur));
    out[cur.code] = { min: Math.min(...list), max: Math.max(...list) };
  }
  return out;
}

// The small card version used on listings.
export function toCard(p, settings) {
  const colourOpt = (p.options || []).find((o) => o.type === 'colour');
  const first = p.media?.[0];
  const second = p.media?.find((m, i) => i > 0 && (!first?.tags?.Colour || m.tags?.Colour === first.tags.Colour));
  return {
    id: p.id, slug: p.slug, name: p.name, subtitle: p.subtitle, collection: p.collection, category: p.category,
    badge: p.badge || '', type: p.type || '', material: p.material || '', has360: (p.spin360?.frames?.length || 0) >= 8,
    price: priceRange(p), priceBy: priceByCurrency(p, settings), compareAt: p.compareAt, featured: !!p.featured, createdAt: p.createdAt,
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

// shop / category listing with Cartier-style filters and counts
export function listProducts(all, query, settings) {
  const list = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean);
  const { category, q, sort = 'recommended', slugs } = query;
  const want = { collection: list(query.collection), colour: list(query.colour), type: list(query.type), badge: list(query.badge) };
  const priceMin = Number(query.min) || 0, priceMax = Number(query.max) || Infinity;
  const offset = Math.max(0, Number(query.offset) || 0), limit = Math.min(60, Number(query.limit) || 24);

  let base = all;
  if (slugs) { const s = list(slugs); base = base.filter((p) => s.includes(p.slug)); }
  if (category) base = base.filter((p) => p.category === category);
  if (q) {
    const needle = String(q).toLowerCase();
    base = base.filter((p) => `${p.name} ${p.subtitle} ${p.collection} ${p.shortDescription} ${p.material} ${p.type}`.toLowerCase().includes(needle));
  }
  const cards = base.map((p) => toCard(p, settings));
  const coloursOf = (c) => c.colours.map((x) => x.value);
  // each filter group ignores itself when counting
  const pass = (c, skip) => (skip === 'collection' || !want.collection.length || want.collection.includes(c.collection))
    && (skip === 'colour' || !want.colour.length || coloursOf(c).some((x) => want.colour.includes(x)))
    && (skip === 'type' || !want.type.length || want.type.includes(c.type))
    && (skip === 'badge' || !want.badge.length || want.badge.includes(c.badge))
    && c.price.min >= priceMin && c.price.min <= priceMax;
  const count = (key, values) => values.map((v) => ({ ...v, count: cards.filter((c) => pass(c, key) && (key === 'colour' ? coloursOf(c).includes(v.value) : c[key] === v.value)).length }));
  const uniq = (arr) => [...new Set(arr.filter(Boolean))];
  const facets = {
    collections: count('collection', uniq(cards.map((c) => c.collection)).map((value) => ({ value }))),
    colours: count('colour', [...new Map(cards.flatMap((c) => c.colours).map((x) => [x.value, { value: x.value, hex: x.hex }])).values()]),
    types: count('type', uniq(cards.map((c) => c.type)).map((value) => ({ value }))),
    badges: count('badge', uniq(cards.map((c) => c.badge)).map((value) => ({ value }))),
    price: { min: Math.min(...cards.map((c) => c.price.min)), max: Math.max(...cards.map((c) => c.price.max)) },
  };
  const out = cards.filter((c) => pass(c));
  const sorters = {
    recommended: (a, b) => Number(!!b.badge) - Number(!!a.badge) || Number(b.featured) - Number(a.featured),
    featured: (a, b) => Number(b.featured) - Number(a.featured),
    newest: (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)),
    'price-asc': (a, b) => a.price.min - b.price.min,
    'price-desc': (a, b) => b.price.max - a.price.max,
  };
  out.sort(sorters[sort] || sorters.recommended);
  return { products: out.slice(offset, offset + limit), total: out.length, offset, limit, facets };
}

export function productDetail(all, categories, slug, settings) {
  const p = all.find((x) => x.slug === slug);
  if (!p) return null;
  const related = all.filter((x) => x.id !== p.id).sort((a, b) => Number(b.category === p.category) - Number(a.category === p.category)).slice(0, 4).map((x) => toCard(x, settings));
  return { product: p, related, category: categories.find((c) => c.slug === p.category) || null };
}

// categories marked "show in menu", grouped into sub-category/collection cards for the mega menu
export function menuCategories(products, categories) {
  const active = products.filter((p) => p.status === 'active');
  return categories.filter((c) => c.showInMenu !== false).map((c) => {
    const inCat = active.filter((p) => p.category === c.slug);
    let tiles = [];
    if (Array.isArray(c.subcategories) && c.subcategories.length) {
      tiles = c.subcategories.map((sub) => {
        const col = String(sub.collection || '').trim();
        const match = col ? inCat.find((p) => String(p.collection || '').trim().toLowerCase() === col.toLowerCase()) : inCat[0];
        return {
          label: sub.name || col || c.name,
          image: sub.image || match?.media?.[0]?.url || c.image || '',
          link: col ? `/category/${c.slug}?collection=${encodeURIComponent(col)}` : `/category/${c.slug}`,
        };
      });
    } else if (inCat.length) {
      const seen = new Map();
      for (const p of inCat) {
        const col = String(p.collection || '').trim();
        const key = col.toLowerCase();
        if (col && !seen.has(key)) {
          seen.set(key, { label: col, image: p.media?.[0]?.url || c.image || '', link: `/category/${c.slug}?collection=${encodeURIComponent(col)}` });
        }
      }
      tiles = seen.size ? [...seen.values()] : [{ label: c.name, image: inCat[0]?.media?.[0]?.url || c.image || '', link: `/category/${c.slug}` }];
    } else if (c.image) {
      tiles = [{ label: c.name, image: c.image, link: `/category/${c.slug}` }];
    }
    return { label: c.name, link: `/category/${c.slug}`, tiles };
  });
}

/* ---------- checkout ---------- */
export const ORDER_STATUSES = ['pending_payment', 'confirmed', 'in_progress', 'in_making', 'processing', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'refunded', 'payment_failed'];
export const variantImage = (p, v) => p.media.find((m) => Object.entries(m.tags || {}).every(([k, val]) => v.options[k] === val))?.url || p.media[0]?.url || '';

// Prices always come from the catalogue on the server — never from the browser.
export function priceCart(allProducts, items = [], settings) {
  const products = allProducts.filter((p) => p.status === 'active');
  const lines = [];
  const problems = [];
  for (const it of (Array.isArray(items) ? items : []).slice(0, 50)) {
    const qty = Math.max(1, Math.min(10, Math.floor(Number(it.qty) || 1)));
    const product = products.find((p) => p.variants.some((v) => v.id === it.variantId));
    const variant = product?.variants.find((v) => v.id === it.variantId);
    if (!product || !variant) { problems.push({ variantId: it.variantId, reason: 'This piece is no longer available' }); continue; }
    const price = Number(variant.price ?? product.price);
    if (Number(variant.stock) < qty) problems.push({ variantId: variant.id, reason: Number(variant.stock) > 0 ? `Only ${variant.stock} available` : 'Out of stock' });
    lines.push({ productId: product.id, slug: product.slug, name: product.name, variantId: variant.id, sku: variant.sku, options: variant.options, price, qty, image: variantImage(product, variant), total: price * qty, stock: Number(variant.stock) });
  }
  const rules = settings.shipping;
  const subtotal = lines.reduce((s, l) => s + l.total, 0);
  const shipping = !lines.length || subtotal >= Number(rules.freeAbove || 0) ? 0 : Number(rules.flatRate || 0);
  return { lines, subtotal, shipping, total: subtotal + shipping, problems, freeAbove: Number(rules.freeAbove || 0) };
}

const clean = (v, max = 200) => String(v ?? '').trim().slice(0, max);
export function validateAddress(a = {}, prefix = '') {
  const address = {
    ...(a.name !== undefined ? { recipientName: clean(a.name, 80) } : {}),
    ...(a.phone !== undefined ? { phone: clean(a.phone, 20).replace(/\D/g, '').slice(-10) } : {}),
    line1: clean(a.line1), line2: clean(a.line2), city: clean(a.city, 80), state: clean(a.state, 80), pincode: clean(a.pincode, 10), country: 'India',
  };
  const errors = {};
  const k = (f) => (prefix ? `${prefix}${f[0].toUpperCase()}${f.slice(1)}` : f);
  if (a.name !== undefined && address.recipientName.length < 2) errors[k('name')] = 'Please enter recipient full name';
  if (a.phone !== undefined && !/^[6-9]\d{9}$/.test(address.phone)) errors[k('phone')] = 'Please enter a valid 10-digit mobile number';
  if (address.line1.length < 4) errors[k('line1')] = 'Please enter your address';
  if (!address.city) errors[k('city')] = 'Please enter your city';
  if (!address.state) errors[k('state')] = 'Please choose your state';
  if (!/^[1-9]\d{5}$/.test(address.pincode)) errors[k('pincode')] = 'Please enter a valid 6-digit PIN code';
  return { address, errors };
}

export function validateCustomer(c = {}, a = {}) {
  const customer = { name: clean(c.name, 80), email: clean(c.email, 120).toLowerCase(), phone: clean(c.phone, 20).replace(/[^\d+]/g, '') };
  const { address, errors } = validateAddress(a);
  if (customer.name.length < 2) errors.name = 'Please enter your full name';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(customer.email)) errors.email = 'Please enter a valid email';
  if (!/^(\+?91)?[6-9]\d{9}$/.test(customer.phone)) errors.phone = 'Please enter a valid 10-digit mobile number';
  return { customer, address, errors };
}

// What the customer sees on the confirmation page.
export const publicOrder = (o) => ({
  number: o.number, createdAt: o.createdAt, status: o.status, paymentMethod: o.paymentMethod, paymentStatus: o.payment?.status,
  tracking: o.tracking || '',
  history: Array.isArray(o.history) ? o.history : [],
  customer: { name: o.customer.name, email: o.customer.email, phone: o.customer.phone },
  address: o.address,
  ...(o.differentShipping && o.billingAddress ? { differentShipping: true, billingAddress: o.billingAddress } : { differentShipping: false }),
  lines: o.lines, subtotal: o.subtotal, shipping: o.shipping, total: o.total,
});
export const publicOrderWithId = (o) => ({ id: o.id, token: o.accessToken, ...publicOrder(o) });

/* ---------- accounts ---------- */
export const normPhone = (p) => String(p || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '').slice(-10);
export const normEmail = (e) => String(e || '').trim().toLowerCase();
export function validateSignup({ name, email, phone, password }) {
  const errors = {};
  if (String(name || '').trim().length < 2) errors.name = 'Please enter your full name';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normEmail(email))) errors.email = 'Please enter a valid email';
  if (!/^[6-9]\d{9}$/.test(normPhone(phone))) errors.phone = 'Please enter a valid 10-digit mobile number';
  if (String(password || '').length < 6) errors.password = 'Password must be at least 6 characters';
  return errors;
}
export const publicCustomer = (c) => c && ({
  id: c.id,
  name: c.name,
  email: c.email,
  phone: c.phone,
  phoneVerified: !!c.phoneVerified,
  hasPassword: !!c.passwordHash,
  addresses: Array.isArray(c.addresses) ? c.addresses : [],
});

// contact / appointment form
export function cleanMessage(m) {
  const cl = (v, n) => String(v ?? '').trim().slice(0, n);
  const msg = {
    id: crypto.randomUUID(), at: new Date().toISOString(), read: false,
    name: cl(m.name, 80), email: cl(m.email, 120).toLowerCase(), phone: cl(m.phone, 20),
    topic: cl(m.topic, 40), orderNumber: cl(m.orderNumber, 20), message: cl(m.message, 3000),
    source: cl(m.source, 30) || 'contact page',
    preferredDate: cl(m.preferredDate, 20), preferredTime: cl(m.preferredTime, 30), mode: cl(m.mode, 40),
  };
  const errors = {};
  if (msg.name.length < 2) errors.name = 'Please enter your name';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(msg.email)) errors.email = 'Please enter a valid email';
  if (msg.topic === 'Appointment') {
    if (!/^[6-9]\d{9}$/.test(msg.phone.replace(/\D/g, '').slice(-10))) errors.phone = 'Please enter a valid 10-digit mobile number';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(msg.preferredDate) || new Date(msg.preferredDate) < new Date(new Date().toDateString())) errors.preferredDate = 'Please choose a date from today onwards';
    if (!msg.preferredTime) errors.preferredTime = 'Please choose a time';
    if (!msg.message) msg.message = 'Appointment request';
  } else if (msg.message.length < 5) errors.message = 'Please write a short message';
  return Object.keys(errors).length ? { errors } : { msg };
}
