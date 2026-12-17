/*
  All store data in Cloudflare D1.
  Each table has searchable columns + `data` (the full record as JSON), same as the MySQL version.
  Small, often-read things (settings, home page, products, categories, pages) are kept for a few
  seconds in this Worker's memory so pages stay fast; every write clears that copy at once.
*/

const TTL = 8000;
const mem = new Map();
const cached = async (key, load) => {
  const hit = mem.get(key);
  if (hit && Date.now() - hit.at < TTL) return structuredClone(hit.value);
  let value;
  try { value = await load(); } catch (e) {
    // database unavailable: keep showing the last copy this Worker had rather than an error page
    if (hit) return structuredClone(hit.value);
    throw e;
  }
  mem.set(key, { at: Date.now(), value });
  return structuredClone(value);
};
const bust = (...keys) => keys.forEach((k) => mem.delete(k));

const now = () => new Date().toISOString();
const str = (v, n = 255) => String(v ?? '').slice(0, n);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const J = (v) => JSON.stringify(v);
const rows = async (db, sql, ...p) => (await db.prepare(sql).bind(...p).all()).results || [];
const one = (db, sql, ...p) => db.prepare(sql).bind(...p).first();
const parsed = (list) => list.map((r) => JSON.parse(r.data));
const opts = (o) => Object.values(o || {}).join(' · ');

/* ---------------- documents: home page, settings, admin login ---------------- */
export const getDoc = (env, k) => cached(`doc:${k}`, async () => {
  const r = await one(env.DB, 'SELECT data FROM kv WHERE k=?', k);
  return r ? JSON.parse(r.data) : null;
});
export async function setDoc(env, k, value, { keepHistory = false } = {}) {
  const st = [];
  if (keepHistory) st.push(env.DB.prepare("INSERT INTO history (entity, entity_id, data, saved_at) SELECT k, '', data, ? FROM kv WHERE k=?").bind(now(), k));
  st.push(env.DB.prepare('INSERT INTO kv (k, data, updated_at) VALUES (?,?,?) ON CONFLICT(k) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at').bind(k, J(value), now()));
  await env.DB.batch(st);
  bust(`doc:${k}`);
  if (keepHistory) await pruneHistory(env, k, '');
}

// keep the last 50 versions of each thing
const pruneHistory = (env, entity, id) => env.DB.prepare(
  'DELETE FROM history WHERE entity=? AND entity_id=? AND id NOT IN (SELECT id FROM history WHERE entity=? AND entity_id=? ORDER BY id DESC LIMIT 50)',
).bind(entity, id, entity, id).run();
export async function saveHistory(env, entity, id, data) {
  await env.DB.prepare('INSERT INTO history (entity, entity_id, data, saved_at) VALUES (?,?,?,?)').bind(entity, String(id), J(data), now()).run();
  await pruneHistory(env, entity, String(id));
}

/* ---------------- catalogue ---------------- */
const productRow = (env, p, i) => env.DB.prepare(
  `INSERT INTO products (id, slug, name, status, category, price, position, data, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)
   ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name=excluded.name, status=excluded.status, category=excluded.category, price=excluded.price,
   position=excluded.position, data=excluded.data, created_at=excluded.created_at, updated_at=excluded.updated_at`,
).bind(str(p.id, 190), str(p.slug, 190), str(p.name), str(p.status || 'draft', 20), str(p.category, 190), num(p.price), i, J(p), p.createdAt || null, p.updatedAt || null);

export const getProducts = (env) => cached('products', async () => parsed(await rows(env.DB, 'SELECT data FROM products ORDER BY position ASC, created_at DESC')));

// save one product (keeps its place in the list; a new one goes first)
export async function saveProduct(env, p) {
  const list = await getProducts(env);
  const i = list.findIndex((x) => x.id === p.id);
  const st = [];
  if (i >= 0) {
    st.push(env.DB.prepare('INSERT INTO history (entity, entity_id, data, saved_at) VALUES (?,?,?,?)').bind('product', p.id, J(list[i]), now()));
    st.push(productRow(env, p, i));
  } else {
    st.push(env.DB.prepare('UPDATE products SET position = position + 1'));
    st.push(productRow(env, p, 0));
  }
  await env.DB.batch(st);
  bust('products');
  return p;
}
export async function deleteProduct(env, id) {
  const p = (await getProducts(env)).find((x) => x.id === id);
  const st = [env.DB.prepare('DELETE FROM products WHERE id=?').bind(id)];
  if (p) st.unshift(env.DB.prepare('INSERT INTO history (entity, entity_id, data, saved_at) VALUES (?,?,?,?)').bind('product', id, J(p), now()));
  await env.DB.batch(st);
  bust('products');
}
// stock after an order: read the product, lower the variant's stock, write it back
export async function lowerStock(env, lines) {
  bust('products');
  const list = await getProducts(env);
  const st = [];
  for (const l of lines) {
    const i = list.findIndex((p) => p.id === l.productId);
    const v = list[i]?.variants.find((x) => x.id === l.variantId);
    if (!v) continue;
    v.stock = Math.max(0, Number(v.stock) - l.qty);
    st.push(productRow(env, list[i], i));
  }
  if (st.length) await env.DB.batch(st);
  bust('products');
}

export const getCategories = (env) => cached('categories', async () => parsed(await rows(env.DB, 'SELECT data FROM categories ORDER BY position ASC')));
export async function saveCategories(env, list) {
  const st = [env.DB.prepare('DELETE FROM categories')];
  list.forEach((c, i) => st.push(env.DB.prepare('INSERT INTO categories (slug, name, position, data) VALUES (?,?,?,?)').bind(str(c.slug, 190), str(c.name), i, J(c))));
  await env.DB.batch(st);
  bust('categories');
}

export const getPages = (env) => cached('pages', async () => parsed(await rows(env.DB, 'SELECT data FROM pages ORDER BY position ASC')));
export async function savePages(env, list) {
  const st = [env.DB.prepare("INSERT INTO history (entity, entity_id, data, saved_at) SELECT 'pages', '', COALESCE(json_group_array(json(data)), '[]'), ? FROM (SELECT data FROM pages ORDER BY position)").bind(now()),
    env.DB.prepare('DELETE FROM pages')];
  list.forEach((p, i) => st.push(env.DB.prepare('INSERT INTO pages (slug, title, position, data) VALUES (?,?,?,?)').bind(str(p.slug, 190), str(p.title), i, J(p))));
  await env.DB.batch(st);
  bust('pages');
  await pruneHistory(env, 'pages', '');
}

/* ---------------- customers ---------------- */
const customerRow = (env, c) => env.DB.prepare(
  `INSERT INTO customers (id, name, email, phone, phone_verified, created_at, last_login_at, data) VALUES (?,?,?,?,?,?,?,?)
   ON CONFLICT(id) DO UPDATE SET name=excluded.name, email=excluded.email, phone=excluded.phone, phone_verified=excluded.phone_verified,
   created_at=excluded.created_at, last_login_at=excluded.last_login_at, data=excluded.data`,
).bind(c.id, str(c.name, 120), str(c.email, 190), str(c.phone, 20), c.phoneVerified ? 1 : 0, c.createdAt || null, c.lastLoginAt || null, J(c));

export const getCustomers = async (env) => parsed(await rows(env.DB, 'SELECT data FROM customers ORDER BY created_at DESC'));
const oneCustomer = async (env, col, v) => { const r = await one(env.DB, `SELECT data FROM customers WHERE ${col}=?`, v); return r ? JSON.parse(r.data) : null; };
export const findCustomer = (env, id) => oneCustomer(env, 'id', id);
export const findCustomerByPhone = (env, phone) => oneCustomer(env, 'phone', phone);
export const findCustomerByEmail = (env, email) => oneCustomer(env, 'email', email);
export async function insertCustomer(env, c) { await customerRow(env, c).run(); return c; }
export async function updateCustomer(env, id, patch) {
  const c = await findCustomer(env, id);
  if (!c) return null;
  const next = { ...c, ...patch };
  await customerRow(env, next).run();
  return next;
}

/* ---------------- orders (never deleted) ---------------- */
const orderCols = (o) => [
  o.customerId || null, str(o.customer?.name, 120), str(o.customer?.email, 190), str(o.customer?.phone, 20), str(o.status, 30),
  str(o.paymentMethod, 20), str(o.payment?.status, 30), str(o.payment?.razorpayOrderId, 80), num(o.subtotal), num(o.shipping), num(o.total),
  str(o.currency || 'INR', 5), str(o.address?.city, 80), str(o.address?.state, 80), str(o.address?.pincode, 10),
];
const itemRows = (env, o) => [
  env.DB.prepare('DELETE FROM order_items WHERE order_id=?').bind(o.id),
  ...(o.lines || []).map((l) => env.DB.prepare('INSERT INTO order_items (order_id, product_id, variant_id, sku, name, options, price, qty, total) VALUES (?,?,?,?,?,?,?,?,?)')
    .bind(o.id, str(l.productId, 190), str(l.variantId, 190), str(l.sku, 120), str(l.name), str(opts(l.options)), num(l.price), num(l.qty) || 1, num(l.total))),
];

// The order number is given by the database in the same statement (LEON-1001, LEON-1002…),
// so two orders at the same moment can never get the same number.
export async function insertOrder(env, o) {
  const t = now();
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO orders (id, seq, number, access_token, customer_id, customer_name, email, phone, status, payment_method, payment_status, razorpay_order_id,
      subtotal, shipping, total, currency, city, state, pincode, created_at, updated_at, data)
      VALUES (?, (SELECT COALESCE(MAX(seq), 1000) + 1 FROM orders), 'LEON-' || (SELECT COALESCE(MAX(seq), 1000) + 1 FROM orders), ?, ${Array(15).fill('?').join(',')}, ?, ?, ?)`)
      .bind(o.id, o.accessToken, ...orderCols(o), o.createdAt || t, t, J(o)),
    env.DB.prepare("UPDATE orders SET data = json_set(data, '$.number', number) WHERE id=?").bind(o.id),
    ...itemRows(env, o),
  ]);
  return findOrder(env, o.id);
}
export async function writeOrder(env, o) {
  o.updatedAt = now();
  await env.DB.batch([
    env.DB.prepare(`UPDATE orders SET customer_id=?, customer_name=?, email=?, phone=?, status=?, payment_method=?, payment_status=?, razorpay_order_id=?,
      subtotal=?, shipping=?, total=?, currency=?, city=?, state=?, pincode=?, updated_at=?, data=? WHERE id=?`).bind(...orderCols(o), o.updatedAt, J(o), o.id),
    ...itemRows(env, o),
  ]);
  return o;
}
const oneOrder = async (env, where, ...p) => { const r = await one(env.DB, `SELECT data FROM orders WHERE ${where}`, ...p); return r ? JSON.parse(r.data) : null; };
export const findOrder = (env, id) => oneOrder(env, 'id=?', id);
export const findOrderByRazorpay = (env, rzp) => oneOrder(env, 'razorpay_order_id=?', rzp);
export const findOrderByNumber = (env, number) => oneOrder(env, 'upper(number)=?', number);
export const getOrders = async (env) => parsed(await rows(env.DB, 'SELECT data FROM orders ORDER BY created_at DESC'));
export const ordersOf = async (env, customerId) => parsed(await rows(env.DB, 'SELECT data FROM orders WHERE customer_id=? ORDER BY created_at DESC', customerId));
// marks paid only once, even if the checkout page and the webhook both arrive at the same moment
export async function claimPayment(env, id) {
  const r = await env.DB.prepare("UPDATE orders SET payment_status='paid' WHERE id=? AND payment_status <> 'paid'").bind(id).run();
  return r.meta.changes > 0;
}

/* ---------------- messages ---------------- */
export const getMessages = async (env) => parsed(await rows(env.DB, 'SELECT data FROM messages ORDER BY created_at DESC'));
const messageRow = (env, m) => env.DB.prepare(
  `INSERT INTO messages (id, created_at, name, email, phone, topic, is_read, data) VALUES (?,?,?,?,?,?,?,?)
   ON CONFLICT(id) DO UPDATE SET is_read=excluded.is_read, data=excluded.data`,
).bind(m.id, m.at, str(m.name, 120), str(m.email, 190), str(m.phone, 20), str(m.topic, 60), m.read ? 1 : 0, J(m));
export const insertMessage = (env, m) => messageRow(env, m).run();
export async function updateMessage(env, id, patch) {
  const r = await one(env.DB, 'SELECT data FROM messages WHERE id=?', id);
  if (!r) return null;
  const m = { ...JSON.parse(r.data), ...patch };
  await messageRow(env, m).run();
  return m;
}
export const deleteMessage = (env, id) => env.DB.prepare('DELETE FROM messages WHERE id=?').bind(id).run();

/* ---------------- newsletter ---------------- */
export const getSubscribers = async (env) => parsed(await rows(env.DB, 'SELECT data FROM subscribers ORDER BY created_at DESC'));
export const findSubscriber = async (env, email) => { const r = await one(env.DB, 'SELECT data FROM subscribers WHERE email=?', email); return r ? JSON.parse(r.data) : null; };
export const saveSubscriber = (env, s) => env.DB.prepare(
  `INSERT INTO subscribers (email, source, customer_id, status, created_at, data) VALUES (?,?,?,?,?,?)
   ON CONFLICT(email) DO UPDATE SET source=excluded.source, customer_id=excluded.customer_id, status=excluded.status, data=excluded.data`,
).bind(str(s.email, 190), str(s.source, 60), s.customerId || null, str(s.status || 'subscribed', 20), s.at, J(s)).run();

/* ---------------- bags + wish lists ---------------- */
export const cartOf = async (env, customerId) => parsed(await rows(env.DB, 'SELECT data FROM cart_items WHERE customer_id=? ORDER BY added_at, id', customerId));
export const wishlistOf = async (env, customerId) => parsed(await rows(env.DB, 'SELECT data FROM wishlist_items WHERE customer_id=? ORDER BY added_at, id', customerId));
export const allCarts = async (env) => parsed(await rows(env.DB, 'SELECT data FROM cart_items ORDER BY updated_at DESC'));
export const allWishlists = async (env) => parsed(await rows(env.DB, 'SELECT data FROM wishlist_items ORDER BY added_at DESC'));
export const cartRow = (env, c) => env.DB.prepare(
  `INSERT INTO cart_items (id, customer_id, variant_id, product_id, slug, name, options, price, qty, added_at, updated_at, data) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
   ON CONFLICT(id) DO UPDATE SET qty=excluded.qty, price=excluded.price, name=excluded.name, updated_at=excluded.updated_at, data=excluded.data`,
).bind(`${c.customerId}:${c.variantId}`, c.customerId, str(c.variantId, 190), str(c.productId, 190), str(c.slug, 190), str(c.name), str(opts(c.options)), num(c.price), num(c.qty) || 1, c.addedAt, c.updatedAt, J(c));
export const cartDelete = (env, customerId, variantId) => env.DB.prepare('DELETE FROM cart_items WHERE id=?').bind(`${customerId}:${variantId}`);
export const wishRow = (env, w) => env.DB.prepare(
  `INSERT INTO wishlist_items (id, customer_id, slug, product_id, name, price, added_at, data) VALUES (?,?,?,?,?,?,?,?)
   ON CONFLICT(id) DO UPDATE SET name=excluded.name, price=excluded.price, data=excluded.data`,
).bind(`${w.customerId}:${w.slug}`, w.customerId, str(w.slug, 190), str(w.productId, 190), str(w.name), num(w.price), w.addedAt, J(w));
export const wishDelete = (env, customerId, slug) => env.DB.prepare('DELETE FROM wishlist_items WHERE id=?').bind(`${customerId}:${slug}`);

/* ---------------- activity log ---------------- */
export const activityRow = (env, customerId, action, { slug = '', variantId = '', name = '', qty = 0, detail = '' } = {}) => env.DB.prepare(
  'INSERT INTO activity (customer_id, action, slug, variant_id, name, qty, detail, at) VALUES (?,?,?,?,?,?,?,?)',
).bind(customerId || null, action, str(slug, 190), str(variantId, 190), str(name), num(qty), str(detail), now());
export async function logActivity(env, ...args) {
  try { await activityRow(env, ...args).run(); } catch (e) { console.error('activity log failed', e.message); }
}
export const getActivity = (env, { customerId, limit = 300 } = {}) => (customerId
  ? rows(env.DB, 'SELECT * FROM activity WHERE customer_id=? ORDER BY id DESC LIMIT ?', customerId, limit)
  : rows(env.DB, 'SELECT * FROM activity ORDER BY id DESC LIMIT ?', limit));

/* ---------------- uploads made from the admin ---------------- */
export const listMedia = (env) => rows(env.DB, 'SELECT * FROM media ORDER BY created_at DESC');
export const mediaRow = (env, m) => env.DB.prepare(
  'INSERT INTO media (path, size, type, deleted, created_at) VALUES (?,?,?,?,?) ON CONFLICT(path) DO UPDATE SET size=excluded.size, type=excluded.type, deleted=excluded.deleted',
).bind(m.path, num(m.size), str(m.type, 60), m.deleted ? 1 : 0, m.createdAt || now());

/* ---------------- phone codes + rate limits ---------------- */
export const getOtp = (env, phone) => one(env.DB, 'SELECT * FROM otps WHERE phone=?', phone);
export const setOtp = (env, o) => env.DB.prepare('INSERT INTO otps (phone, hash, exp, tries, sent_at) VALUES (?,?,?,?,?) ON CONFLICT(phone) DO UPDATE SET hash=excluded.hash, exp=excluded.exp, tries=excluded.tries, sent_at=excluded.sent_at')
  .bind(o.phone, o.hash, o.exp, o.tries, o.sentAt).run();
export const bumpOtp = (env, phone) => env.DB.prepare('UPDATE otps SET tries = tries + 1 WHERE phone=?').bind(phone).run();
export const dropOtp = (env, phone) => env.DB.prepare('DELETE FROM otps WHERE phone=?').bind(phone).run();

// true when `key` was used more than `max` times in the last `windowMs`
export async function limited(env, key, max = 10, windowMs = 10 * 60000) {
  const t = Date.now();
  const [, , r] = await env.DB.batch([
    env.DB.prepare('DELETE FROM hits WHERE at < ?').bind(t - 24 * 3600000),
    env.DB.prepare('INSERT INTO hits (k, at) VALUES (?,?)').bind(key, t),
    env.DB.prepare('SELECT COUNT(*) AS n FROM hits WHERE k=? AND at >= ?').bind(key, t - windowMs),
  ]);
  return (r.results?.[0]?.n || 0) > max;
}

export const bustAll = () => mem.clear();
