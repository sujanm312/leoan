import mysql from 'mysql2/promise';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/*
  MySQL storage for the whole store.

  Every record lives in its own table row (products, orders, customers, carts, wish lists, newsletter…).
  Each table has plain columns for the things you search and sort by, plus a `data` column holding the
  full record as JSON, so new fields never need a schema change.

  For speed the server also keeps a copy of each table in memory and answers reads from it.
  Every change is written to MySQL FIRST and only then to the memory copy, so the database is always
  the source of truth: if the server restarts, everything is read back from MySQL.
  Writes to one table run one after another, so two orders placed at the same moment can never
  overwrite each other.

  Works with MySQL 5.7+/8/9 and MariaDB 10.3+ (Hostinger).
*/

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.resolve(__dirname, '..', 'data');

export let pool;

const TABLES = [
  `CREATE TABLE IF NOT EXISTS kv (
    k VARCHAR(64) PRIMARY KEY,
    data LONGTEXT NOT NULL,
    updated_at DATETIME(3) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // earlier versions of the home page, settings, products, pages… (rollback / audit)
  `CREATE TABLE IF NOT EXISTS history (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    entity VARCHAR(40) NOT NULL,
    entity_id VARCHAR(190) NOT NULL DEFAULT '',
    data LONGTEXT NOT NULL,
    saved_at DATETIME(3) NOT NULL,
    INDEX idx_hist (entity, entity_id, saved_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS products (
    id VARCHAR(190) PRIMARY KEY,
    slug VARCHAR(190) NOT NULL,
    name VARCHAR(255) NOT NULL DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'draft',
    category VARCHAR(190) NOT NULL DEFAULT '',
    price DECIMAL(12,2) NOT NULL DEFAULT 0,
    position INT NOT NULL DEFAULT 0,
    data LONGTEXT NOT NULL,
    created_at DATETIME(3) NULL,
    updated_at DATETIME(3) NULL,
    INDEX idx_slug (slug), INDEX idx_cat (category), INDEX idx_pos (position)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS categories (
    slug VARCHAR(190) PRIMARY KEY,
    name VARCHAR(255) NOT NULL DEFAULT '',
    position INT NOT NULL DEFAULT 0,
    data LONGTEXT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS pages (
    slug VARCHAR(190) PRIMARY KEY,
    title VARCHAR(255) NOT NULL DEFAULT '',
    position INT NOT NULL DEFAULT 0,
    data LONGTEXT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS customers (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(120) NOT NULL DEFAULT '',
    email VARCHAR(190) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    phone_verified TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME(3) NULL,
    last_login_at DATETIME(3) NULL,
    data LONGTEXT NOT NULL,
    UNIQUE KEY uq_email (email), UNIQUE KEY uq_phone (phone)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // orders are never deleted — the full history stays for years
  `CREATE TABLE IF NOT EXISTS orders (
    id VARCHAR(64) PRIMARY KEY,
    number VARCHAR(30) NOT NULL,
    customer_id VARCHAR(64) NULL,
    customer_name VARCHAR(120) NOT NULL DEFAULT '',
    email VARCHAR(190) NOT NULL DEFAULT '',
    phone VARCHAR(20) NOT NULL DEFAULT '',
    status VARCHAR(30) NOT NULL,
    payment_method VARCHAR(20) NOT NULL DEFAULT '',
    payment_status VARCHAR(30) NOT NULL DEFAULT '',
    subtotal DECIMAL(12,2) NOT NULL DEFAULT 0,
    shipping DECIMAL(12,2) NOT NULL DEFAULT 0,
    total DECIMAL(12,2) NOT NULL DEFAULT 0,
    currency VARCHAR(5) NOT NULL DEFAULT 'INR',
    city VARCHAR(80) NOT NULL DEFAULT '',
    state VARCHAR(80) NOT NULL DEFAULT '',
    pincode VARCHAR(10) NOT NULL DEFAULT '',
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    data LONGTEXT NOT NULL,
    UNIQUE KEY uq_number (number), INDEX idx_customer (customer_id), INDEX idx_created (created_at), INDEX idx_status (status)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // one row per piece in an order — handy for sales reports
  `CREATE TABLE IF NOT EXISTS order_items (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    order_id VARCHAR(64) NOT NULL,
    product_id VARCHAR(190) NOT NULL DEFAULT '',
    variant_id VARCHAR(190) NOT NULL DEFAULT '',
    sku VARCHAR(120) NOT NULL DEFAULT '',
    name VARCHAR(255) NOT NULL DEFAULT '',
    options VARCHAR(255) NOT NULL DEFAULT '',
    price DECIMAL(12,2) NOT NULL DEFAULT 0,
    qty INT NOT NULL DEFAULT 1,
    total DECIMAL(12,2) NOT NULL DEFAULT 0,
    INDEX idx_order (order_id), INDEX idx_product (product_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS messages (
    id VARCHAR(64) PRIMARY KEY,
    created_at DATETIME(3) NOT NULL,
    name VARCHAR(120) NOT NULL DEFAULT '',
    email VARCHAR(190) NOT NULL DEFAULT '',
    phone VARCHAR(20) NOT NULL DEFAULT '',
    topic VARCHAR(60) NOT NULL DEFAULT '',
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    data LONGTEXT NOT NULL,
    INDEX idx_created (created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS subscribers (
    email VARCHAR(190) PRIMARY KEY,
    source VARCHAR(60) NOT NULL DEFAULT '',
    customer_id VARCHAR(64) NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'subscribed',
    created_at DATETIME(3) NOT NULL,
    data LONGTEXT NOT NULL,
    INDEX idx_created (created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // what each signed-in customer has in their bag right now
  `CREATE TABLE IF NOT EXISTS cart_items (
    id VARCHAR(255) PRIMARY KEY,
    customer_id VARCHAR(64) NOT NULL,
    variant_id VARCHAR(190) NOT NULL,
    product_id VARCHAR(190) NOT NULL DEFAULT '',
    slug VARCHAR(190) NOT NULL DEFAULT '',
    name VARCHAR(255) NOT NULL DEFAULT '',
    options VARCHAR(255) NOT NULL DEFAULT '',
    price DECIMAL(12,2) NOT NULL DEFAULT 0,
    qty INT NOT NULL DEFAULT 1,
    added_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    data LONGTEXT NOT NULL,
    INDEX idx_customer (customer_id), INDEX idx_updated (updated_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS wishlist_items (
    id VARCHAR(255) PRIMARY KEY,
    customer_id VARCHAR(64) NOT NULL,
    slug VARCHAR(190) NOT NULL,
    product_id VARCHAR(190) NOT NULL DEFAULT '',
    name VARCHAR(255) NOT NULL DEFAULT '',
    price DECIMAL(12,2) NOT NULL DEFAULT 0,
    added_at DATETIME(3) NOT NULL,
    data LONGTEXT NOT NULL,
    INDEX idx_customer (customer_id), INDEX idx_added (added_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  // permanent log: added to bag, removed, wish list, signed up, ordered…
  `CREATE TABLE IF NOT EXISTS activity (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    customer_id VARCHAR(64) NULL,
    action VARCHAR(30) NOT NULL,
    slug VARCHAR(190) NOT NULL DEFAULT '',
    variant_id VARCHAR(190) NOT NULL DEFAULT '',
    name VARCHAR(255) NOT NULL DEFAULT '',
    qty INT NOT NULL DEFAULT 0,
    detail VARCHAR(255) NOT NULL DEFAULT '',
    at DATETIME(3) NOT NULL,
    INDEX idx_customer (customer_id, at), INDEX idx_at (at), INDEX idx_action (action)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

const toDate = (v) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
const str = (v, n = 255) => String(v ?? '').slice(0, n);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
export const json = (v) => JSON.stringify(v);

/* ---------------- a table kept in memory, written to MySQL first ---------------- */
class Table {
  constructor(name, { key, columns, order = 'position ASC', positioned = false }) {
    this.name = name;
    this.key = key; // function(record) → primary key value
    this.columns = columns; // function(record, index) → { column: value }
    this.order = order;
    this.positioned = positioned; // list order matters (categories, pages, products)
    this.rows = [];
    this.saved = new Map(); // key → JSON as stored, to write only what changed
    this.chain = Promise.resolve();
  }

  async load() {
    const [r] = await pool.query(`SELECT data FROM \`${this.name}\` ORDER BY ${this.order}`);
    this.rows = r.map((x) => JSON.parse(x.data));
    this.saved = new Map(this.rows.map((x) => [String(this.key(x)), json(x)]));
  }

  // one write at a time per table
  serial(fn) {
    const run = this.chain.then(fn, fn);
    this.chain = run.catch(() => {});
    return run;
  }

  all() { return structuredClone(this.rows); }
  find(fn) { const r = this.rows.find(fn); return r ? structuredClone(r) : null; }
  filter(fn) { return structuredClone(this.rows.filter(fn)); }
  get size() { return this.rows.length; }

  rowSql(rec, index) {
    const cols = { ...this.columns(rec, index), data: json(rec) };
    const names = Object.keys(cols);
    return {
      sql: `INSERT INTO \`${this.name}\` (${names.map((n) => `\`${n}\``).join(',')}) VALUES (${names.map(() => '?').join(',')})
            ON DUPLICATE KEY UPDATE ${names.filter((n) => n !== 'id').map((n) => `\`${n}\`=VALUES(\`${n}\`)`).join(',')}`,
      params: names.map((n) => cols[n]),
    };
  }

  // the actual write (call only from inside serial)
  async _write(rec, { first = true, after } = {}) {
    const k = String(this.key(rec));
    const i = this.rows.findIndex((x) => String(this.key(x)) === k);
    const index = i >= 0 ? i : first ? 0 : this.rows.length;
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const { sql, params } = this.rowSql(rec, index);
      await conn.query(sql, params);
      if (after) await after(conn, rec);
      await conn.commit();
    } catch (e) { await conn.rollback().catch(() => {}); throw e; } finally { conn.release(); }
    const copy = structuredClone(rec);
    if (i >= 0) this.rows[i] = copy; else if (first) this.rows.unshift(copy); else this.rows.push(copy);
    this.saved.set(k, json(rec));
    return structuredClone(copy);
  }

  // insert or update one record; `first` puts a new record at the top of the list
  upsert(rec, opts) { return this.serial(() => this._write(rec, opts)); }

  // change one record by key with a function; returns the new record (or null if not found)
  update(k, fn, opts) {
    return this.serial(async () => {
      const cur = this.rows.find((x) => String(this.key(x)) === String(k));
      if (!cur) return null;
      const next = fn(structuredClone(cur));
      return next ? this._write(next, opts) : null;
    });
  }

  // several writes as one queued step (e.g. read-modify-write on the whole table)
  run(fn) { return this.serial(() => fn((rec, opts) => this._write(rec, opts))); }

  remove(k) {
    return this.serial(async () => {
      await pool.query(`DELETE FROM \`${this.name}\` WHERE \`${this.keyColumn}\` = ?`, [String(k)]);
      this.rows = this.rows.filter((x) => String(this.key(x)) !== String(k));
      this.saved.delete(String(k));
    });
  }

  // replace the whole list (admin saves): writes only rows that changed, deletes removed ones, all in one transaction
  replaceAll(list) {
    return this.serial(async () => {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const keep = new Set();
        for (let i = 0; i < list.length; i++) {
          const rec = list[i];
          const k = String(this.key(rec));
          keep.add(k);
          const changed = this.saved.get(k) !== json(rec) || (this.positioned && this.rows.findIndex((x) => String(this.key(x)) === k) !== i);
          if (!changed) continue;
          const { sql, params } = this.rowSql(rec, i);
          await conn.query(sql, params);
        }
        const gone = [...this.saved.keys()].filter((k) => !keep.has(k));
        if (gone.length) await conn.query(`DELETE FROM \`${this.name}\` WHERE \`${this.keyColumn}\` IN (?)`, [gone]);
        await conn.commit();
      } catch (e) { await conn.rollback().catch(() => {}); throw e; } finally { conn.release(); }
      this.rows = structuredClone(list);
      this.saved = new Map(list.map((x) => [String(this.key(x)), json(x)]));
    });
  }
}

export const db = {
  products: new Table('products', {
    key: (p) => p.id, positioned: true, order: 'position ASC, created_at DESC',
    columns: (p, i) => ({ id: str(p.id, 190), slug: str(p.slug, 190), name: str(p.name), status: str(p.status || 'draft', 20), category: str(p.category, 190), price: num(p.price), position: i, created_at: toDate(p.createdAt), updated_at: toDate(p.updatedAt) }),
  }),
  categories: new Table('categories', {
    key: (c) => c.slug, positioned: true,
    columns: (c, i) => ({ slug: str(c.slug, 190), name: str(c.name), position: i }),
  }),
  pages: new Table('pages', {
    key: (p) => p.slug, positioned: true,
    columns: (p, i) => ({ slug: str(p.slug, 190), title: str(p.title), position: i }),
  }),
  customers: new Table('customers', {
    key: (c) => c.id, order: 'created_at DESC',
    columns: (c) => ({ id: c.id, name: str(c.name, 120), email: str(c.email, 190), phone: str(c.phone, 20), phone_verified: c.phoneVerified ? 1 : 0, created_at: toDate(c.createdAt), last_login_at: toDate(c.lastLoginAt) }),
  }),
  orders: new Table('orders', {
    key: (o) => o.id, order: 'created_at DESC',
    columns: (o) => ({
      id: o.id, number: str(o.number, 30), customer_id: o.customerId || null, customer_name: str(o.customer?.name, 120), email: str(o.customer?.email, 190), phone: str(o.customer?.phone, 20),
      status: str(o.status, 30), payment_method: str(o.paymentMethod, 20), payment_status: str(o.payment?.status, 30),
      subtotal: num(o.subtotal), shipping: num(o.shipping), total: num(o.total), currency: str(o.currency || 'INR', 5),
      city: str(o.address?.city, 80), state: str(o.address?.state, 80), pincode: str(o.address?.pincode, 10),
      created_at: toDate(o.createdAt) || new Date(), updated_at: new Date(),
    }),
  }),
  messages: new Table('messages', {
    key: (m) => m.id, order: 'created_at DESC',
    columns: (m) => ({ id: m.id, created_at: toDate(m.at) || new Date(), name: str(m.name, 120), email: str(m.email, 190), phone: str(m.phone, 20), topic: str(m.topic, 60), is_read: m.read ? 1 : 0 }),
  }),
  subscribers: new Table('subscribers', {
    key: (s) => s.email, order: 'created_at DESC',
    columns: (s) => ({ email: str(s.email, 190), source: str(s.source, 60), customer_id: s.customerId || null, status: str(s.status || 'subscribed', 20), created_at: toDate(s.at) || new Date() }),
  }),
  cart: new Table('cart_items', {
    key: (c) => `${c.customerId}:${c.variantId}`, order: 'updated_at DESC',
    columns: (c) => ({ id: `${c.customerId}:${c.variantId}`, customer_id: c.customerId, variant_id: str(c.variantId, 190), product_id: str(c.productId, 190), slug: str(c.slug, 190), name: str(c.name), options: str(Object.values(c.options || {}).join(' · ')), price: num(c.price), qty: num(c.qty) || 1, added_at: toDate(c.addedAt) || new Date(), updated_at: toDate(c.updatedAt) || new Date() }),
  }),
  wishlist: new Table('wishlist_items', {
    key: (w) => `${w.customerId}:${w.slug}`, order: 'added_at DESC',
    columns: (w) => ({ id: `${w.customerId}:${w.slug}`, customer_id: w.customerId, slug: str(w.slug, 190), product_id: str(w.productId, 190), name: str(w.name), price: num(w.price), added_at: toDate(w.addedAt) || new Date() }),
  }),
};
// primary-key column of each table (for deletes)
db.products.keyColumn = 'id'; db.categories.keyColumn = 'slug'; db.pages.keyColumn = 'slug'; db.customers.keyColumn = 'id';
db.orders.keyColumn = 'id'; db.messages.keyColumn = 'id'; db.subscribers.keyColumn = 'email'; db.cart.keyColumn = 'id'; db.wishlist.keyColumn = 'id';

/* ---------------- single documents: home page, settings, admin login ---------------- */
const docs = new Map();
export const getDoc = (k) => (docs.has(k) ? structuredClone(docs.get(k)) : null);
let docChain = Promise.resolve();
export function setDoc(k, value, { keepHistory = false } = {}) {
  const run = docChain.then(async () => {
    const now = new Date();
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      if (keepHistory && docs.has(k)) await conn.query('INSERT INTO history (entity, entity_id, data, saved_at) VALUES (?,?,?,?)', [k, '', json(docs.get(k)), now]);
      await conn.query('INSERT INTO kv (k, data, updated_at) VALUES (?,?,?) ON DUPLICATE KEY UPDATE data=VALUES(data), updated_at=VALUES(updated_at)', [k, json(value), now]);
      await conn.commit();
    } catch (e) { await conn.rollback().catch(() => {}); throw e; } finally { conn.release(); }
    docs.set(k, structuredClone(value));
    if (keepHistory) pruneHistory(k, '').catch(() => {});
  });
  docChain = run.catch(() => {});
  return run;
}

// keep the last 50 versions of each thing
async function pruneHistory(entity, id) {
  await pool.query(
    `DELETE FROM history WHERE entity=? AND entity_id=? AND id NOT IN (SELECT id FROM (SELECT id FROM history WHERE entity=? AND entity_id=? ORDER BY id DESC LIMIT 50) t)`,
    [entity, id, entity, id],
  );
}
export async function saveHistory(entity, id, data) {
  await pool.query('INSERT INTO history (entity, entity_id, data, saved_at) VALUES (?,?,?,?)', [entity, String(id), json(data), new Date()]);
  pruneHistory(entity, String(id)).catch(() => {});
}

/* ---------------- activity log ---------------- */
export async function logActivity(customerId, action, { slug = '', variantId = '', name = '', qty = 0, detail = '' } = {}) {
  try {
    await pool.query('INSERT INTO activity (customer_id, action, slug, variant_id, name, qty, detail, at) VALUES (?,?,?,?,?,?,?,?)',
      [customerId || null, action, str(slug, 190), str(variantId, 190), str(name), num(qty), str(detail), new Date()]);
  } catch (e) { console.error('activity log failed', e.message); }
}
export async function getActivity({ customerId, limit = 300 } = {}) {
  const [r] = customerId
    ? await pool.query('SELECT * FROM activity WHERE customer_id=? ORDER BY id DESC LIMIT ?', [customerId, limit])
    : await pool.query('SELECT * FROM activity ORDER BY id DESC LIMIT ?', [limit]);
  return r;
}

/* ---------------- order line rows (reporting) ---------------- */
export async function writeOrderItems(conn, o) {
  await conn.query('DELETE FROM order_items WHERE order_id=?', [o.id]);
  for (const l of o.lines || []) {
    await conn.query('INSERT INTO order_items (order_id, product_id, variant_id, sku, name, options, price, qty, total) VALUES (?,?,?,?,?,?,?,?,?)',
      [o.id, str(l.productId, 190), str(l.variantId, 190), str(l.sku, 120), str(l.name), str(Object.values(l.options || {}).join(' · ')), num(l.price), num(l.qty) || 1, num(l.total)]);
  }
}

/* ---------------- start-up ---------------- */
const readJson = (f, d) => { try { return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : d; } catch { return d; } };

// First start on an empty database: bring over everything from the old JSON files (nothing is deleted from disk).
async function importJsonIfEmpty() {
  const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM kv');
  if (n > 0) return false;
  const f = (name) => path.join(DATA, name);
  if (!fs.existsSync(f('home.json')) && !fs.existsSync(f('products.json'))) return false;
  console.log('MySQL is empty — importing the JSON data files…');
  for (const k of ['home', 'settings', 'admin']) {
    const v = readJson(f(`${k}.json`), null);
    if (v) await pool.query('INSERT INTO kv (k, data, updated_at) VALUES (?,?,?)', [k, json(v), new Date()]);
  }
  const seed = async (table, file) => {
    const list = readJson(f(file), []);
    for (let i = 0; i < list.length; i++) { const { sql, params } = table.rowSql(list[i], i); await pool.query(sql, params); }
    return list.length;
  };
  const counts = {
    products: await seed(db.products, 'products.json'),
    categories: await seed(db.categories, 'categories.json'),
    pages: await seed(db.pages, 'pages.json'),
    customers: await seed(db.customers, 'customers.json'),
    messages: await seed(db.messages, 'messages.json'),
    subscribers: await seed(db.subscribers, 'subscribers.json'),
  };
  const orders = readJson(f('orders.json'), []);
  for (const o of orders) {
    const { sql, params } = db.orders.rowSql(o, 0);
    await pool.query(sql, params);
    await writeOrderItems(pool, o);
  }
  counts.orders = orders.length;
  console.log('Imported into MySQL:', JSON.stringify(counts));
  return true;
}

export async function initDb() {
  const cfg = {
    host: process.env.DB_HOST || 'localhost', port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME,
    // on a Mac with MySQL 8/9 the local socket is used (DB_SOCKET=/tmp/mysql.sock); Hostinger uses host + port
    ...(process.env.DB_SOCKET ? { socketPath: process.env.DB_SOCKET } : {}),
  };
  if (!cfg.user || !cfg.database) throw new Error('Database is not configured: set DB_HOST, DB_NAME, DB_USER and DB_PASSWORD in server/.env');
  pool = mysql.createPool({ ...cfg, connectionLimit: 10, charset: 'utf8mb4', timezone: 'Z', waitForConnections: true, enableKeepAlive: true });
  for (const sql of TABLES) await pool.query(sql);
  await importJsonIfEmpty();
  for (const t of Object.values(db)) await t.load();
  const [docRows] = await pool.query('SELECT k, data FROM kv');
  for (const r of docRows) docs.set(r.k, JSON.parse(r.data));
  console.log(`MySQL ready (${cfg.database}@${cfg.host}): ${db.products.size} products, ${db.orders.size} orders, ${db.customers.size} customers`);
}
