// Copies every table from the MySQL database (server/.env) into one SQL file that D1 can import.
// usage: node scripts/export-mysql.mjs <out.sql>
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SERVER = path.resolve(here, '..', '..', 'server');
const mysql = createRequire(path.join(SERVER, 'package.json'))('mysql2/promise');
for (const line of fs.readFileSync(path.join(SERVER, '.env'), 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
}
const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/export-mysql.mjs <out.sql>');

const db = await mysql.createConnection({
  host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USER, password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME, ...(process.env.DB_SOCKET ? { socketPath: process.env.DB_SOCKET } : {}), timezone: 'Z', charset: 'utf8mb4',
});
const q = (v) => {
  if (v === null || v === undefined) return 'NULL';
  if (v instanceof Date) return `'${v.toISOString()}'`;
  if (typeof v === 'number') return String(v);
  return `'${String(v).replace(/'/g, "''")}'`;
};
const lines = ['-- LEON data exported from MySQL'];
const counts = {};
const copy = async (table, mapRow = (r) => r) => {
  const [rows] = await db.query(`SELECT * FROM \`${table}\``);
  for (const r0 of rows) {
    const r = mapRow({ ...r0 });
    for (const k of Object.keys(r)) if (typeof r[k] === 'string' && /^\d+\.\d+$/.test(r[k]) && ['price', 'subtotal', 'shipping', 'total'].includes(k)) r[k] = Number(r[k]);
    const cols = Object.keys(r);
    lines.push(`INSERT OR REPLACE INTO ${table} (${cols.join(',')}) VALUES (${cols.map((k) => q(r[k])).join(',')});`);
  }
  counts[table] = rows.length;
};
await copy('kv');
await copy('history', ({ id, ...r }) => r);
await copy('products');
await copy('categories');
await copy('pages');
await copy('customers');
await copy('orders', (r) => {
  const o = JSON.parse(r.data);
  return { ...r, seq: Number(String(r.number).replace(/\D/g, '')) || 1000, access_token: o.accessToken || '', razorpay_order_id: o.payment?.razorpayOrderId || '' };
});
await copy('order_items', ({ id, ...r }) => r);
await copy('messages');
await copy('subscribers');
await copy('cart_items');
await copy('wishlist_items');
await copy('activity', ({ id, ...r }) => r);
await db.end();
fs.writeFileSync(out, lines.join('\n') + '\n');
console.log('exported', JSON.stringify(counts));
