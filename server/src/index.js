import express from 'express';
import cors from 'cors';
import multer from 'multer';
import compression from 'compression';
import { imageResizer, optimiseImage, optimiseVideo, warmImages } from './media.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readHome, writeHome } from './store.js';
import { getProducts, saveProducts, saveProduct, getCategories, saveCategories, toCard, validateProduct, slugify } from './catalog.js';
import { getSettings, maskedSettings, applyAdminSettings, publicSettings } from './settings.js';
import {
  getOrders, findOrder, priceCart, validateAddress, validateCustomer, createOrder, updateOrder, createRazorpayOrder, verifyPaymentSignature,
  verifyWebhookSignature, markPaid, publicOrder, publicOrderWithId, ORDER_STATUSES,
} from './orders.js';
import {
  verifyAdmin, changeAdmin, adminUsername, ensureAdmin, getCustomers, validateSignup, createCustomer, findCustomer, findByPhone, findByEmail, updateCustomer,
  publicCustomer, normPhone, normEmail, sendOtp, checkOtp, verifyMsg91WidgetToken, hashPassword, checkPassword, addSubscriber, getSubscribers,
} from './accounts.js';
import { getPages, savePages, addMessage, getMessages, updateMessage, deleteMessage } from './pages.js';
import { initDb, getActivity, saveHistory, logActivity } from './db.js';
import { getCart, setCart, getWishlist, setWishlist, clearOrdered, shoppersOverview } from './shoppers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const UPLOADS = path.join(ROOT, 'uploads');
// the public address of the live site (Cloudflare); used to pre-load photos into Cloudflare's cache
const PUBLIC_URL = process.env.NODE_ENV === 'production' ? (process.env.PUBLIC_URL || 'https://leonnew.sujanmondal.com') : '';
const CLIENT_DIST = path.resolve(ROOT, '..', 'client', 'dist');

// --- minimal .env loader (no extra dependency) ---
const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
}
const PORT = Number(process.env.PORT || 5050);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'change-me';
const SECRET = process.env.TOKEN_SECRET || crypto.randomBytes(24).toString('hex');

const app = express();
// Express 4 does not catch errors from async handlers — wrap every route so a failed database write
// answers with an error instead of hanging the request or stopping the server.
for (const m of ['get', 'post', 'put', 'delete']) {
  const orig = app[m].bind(app);
  app[m] = (...args) => (args.length === 1 ? orig(...args) : orig(...args.map((f) => (typeof f === 'function' && f.length < 4
    ? (req, res, next) => { try { const r = f(req, res, next); if (r && typeof r.catch === 'function') r.catch(next); } catch (e) { next(e); } }
    : f))));
}
app.use(compression());
// one log line per API / admin request: time, method, path, status, duration (no bodies, no tokens)
app.use((req, res, next) => {
  if (!/^\/(api|admin)/.test(req.path)) return next();
  const t = Date.now();
  res.on('finish', () => console.log(`${new Date().toISOString().slice(11, 19)} ${req.method} ${req.path} → ${res.statusCode} ${Date.now() - t}ms ${String(req.headers['user-agent'] || '').match(/(Firefox|Edg|Chrome|Safari)\/[\d.]+/)?.[0] || ''}`));
  next();
}, );
app.use(cors());

// Razorpay webhook needs the raw body to check its signature, so it is registered before the JSON parser.
app.post('/api/razorpay/webhook', express.raw({ type: '*/*', limit: '1mb' }), async (req, res) => {
  const { webhookSecret } = getSettings().payments.razorpay;
  if (!webhookSecret || !verifyWebhookSignature(req.body, req.headers['x-razorpay-signature'], webhookSecret)) {
    return res.status(400).json({ error: 'Invalid signature' });
  }
  const event = JSON.parse(req.body.toString('utf8'));
  const pay = event.payload?.payment?.entity;
  const rzpOrderId = pay?.order_id || event.payload?.order?.entity?.id;
  const order = findOrder((o) => o.payment?.razorpayOrderId === rzpOrderId);
  if (order) {
    if (event.event === 'payment.captured' || event.event === 'order.paid') await markPaid(order, { razorpayPaymentId: pay?.id, method: pay?.method, via: 'webhook' });
    if (event.event === 'payment.failed' && order.payment?.status !== 'paid') await updateOrder(order.id, { status: 'payment_failed', payment: { ...order.payment, status: 'failed', error: pay?.error_description } });
  }
  res.json({ ok: true });
});

app.use(express.json({ limit: '2mb' }));
app.use('/uploads', imageResizer(UPLOADS));
app.use('/uploads', express.static(UPLOADS, { maxAge: '30d', dotfiles: 'ignore' }));

// --- auth: signed token, valid 7 days ---
const sign = (payload) => {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
};
const verify = (token = '') => {
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const good = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  const data = JSON.parse(Buffer.from(body, 'base64url').toString());
  return data.exp > Date.now() ? data : null;
};
const bearer = (req) => (req.headers.authorization || '').replace(/^Bearer /, '');
const requireAdmin = (req, res, next) => {
  if (verify(bearer(req))?.role !== 'admin') return res.status(401).json({ error: 'Unauthorized' });
  next();
};
// customers send their token in X-Customer-Token so it never collides with the admin header
const customerFrom = (req) => {
  const t = verify(String(req.headers['x-customer-token'] || ''));
  return t?.role === 'customer' ? findCustomer(t.id) : null;
};
const customerToken = (c) => sign({ role: 'customer', id: c.id, exp: Date.now() + 90 * 864e5 });

// very small in-memory rate limit for login / OTP endpoints
const hits = new Map();
const limited = (key, max = 10, windowMs = 10 * 60000) => {
  const now = Date.now();
  const h = (hits.get(key) || []).filter((t) => now - t < windowMs);
  h.push(now); hits.set(key, h);
  return h.length > max;
};

app.post('/api/admin/login', (req, res) => {
  if (limited(`admin:${req.ip}`, 10)) return res.status(429).json({ error: 'Too many attempts — please wait a few minutes' });
  if (!verifyAdmin(req.body?.username, req.body?.password, ADMIN_PASSWORD)) {
    return res.status(401).json({ error: 'Wrong admin ID or password' });
  }
  res.json({ token: sign({ role: 'admin', exp: Date.now() + 7 * 864e5 }) });
});
// public: just the look of the admin sign-in page (background image)
app.get('/api/admin/look', (_req, res) => {
  const { background, darkness } = getSettings().adminLogin;
  res.json({ background, darkness, logo: readHome().header.logo });
});
app.get('/api/admin/account', requireAdmin, (_req, res) => res.json({ username: adminUsername(ADMIN_PASSWORD) }));
app.put('/api/admin/account', requireAdmin, async (req, res) => {
  const err = await changeAdmin(req.body || {}, ADMIN_PASSWORD);
  if (err) return res.status(400).json({ error: err });
  res.json({ ok: true, username: adminUsername(ADMIN_PASSWORD) });
});

const verifyPhoneToken = (token, phone) => {
  const t = verify(String(token || ''));
  return !!(t && t.role === 'phone_verify' && t.phone === normPhone(phone));
};

// --- customer accounts (name + email + verified phone + password) ---
app.post('/api/account/signup', async (req, res) => {
  if (limited(`signup:${req.ip}`, 20)) return res.status(429).json({ error: 'Too many attempts — please try again later' });
  const b = req.body || {};
  const errors = validateSignup(b);
  if (Object.keys(errors).length) return res.status(400).json({ error: 'Please check your details', fields: errors });
  const p = normPhone(b.phone);
  const tokenOk = verifyPhoneToken(b.phoneToken, p);
  if (!tokenOk) {
    const e = checkOtp(p, b.otp);
    if (e) return res.status(400).json({ error: e, fields: { otp: e } });
  }
  const r = await createCustomer({ ...b, phoneVerified: true });
  if (r.error) return res.status(409).json({ error: r.error, fields: { [r.field]: r.error } });
  res.json({ token: customerToken(r.customer), customer: publicCustomer(findCustomer(r.customer.id)) });
});
app.post('/api/account/otp', async (req, res) => {
  const cfg = getSettings().accounts.otp;
  const { phone, purpose } = req.body || {};
  const p = normPhone(phone);
  if (limited(`otp:${p}`, 8) || limited(`otpip:${req.ip}`, 25)) return res.status(429).json({ error: 'Too many codes requested — please try later' });
  if (!/^[6-9]\d{9}$/.test(p)) return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number', fields: { phone: 'Please enter a valid 10-digit mobile number' } });
  if (purpose === 'signup' && findByPhone(p)) return res.status(409).json({ error: 'An account with this mobile number already exists — please log in.', fields: { phone: 'An account with this mobile number already exists — please log in.' } });
  if (purpose === 'login' && !findByPhone(p)) return res.status(404).json({ error: 'No account with this mobile number — please sign up.', fields: { phone: 'No account with this mobile number — please sign up.' } });
  if (cfg.provider === 'msg91_widget' && cfg.widgetId && cfg.tokenAuth) {
    return res.json({ ok: true, mode: 'msg91_widget', widgetId: String(cfg.widgetId).trim(), tokenAuth: String(cfg.tokenAuth).trim() });
  }
  try {
    const { testOtp } = await sendOtp(p, cfg);
    res.json({ ok: true, ...(testOtp ? { testOtp } : {}) });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.post('/api/account/verify-otp', async (req, res) => {
  if (limited(`votp:${req.ip}`, 25)) return res.status(429).json({ error: 'Too many attempts — please wait a few minutes' });
  const cfg = getSettings().accounts.otp;
  const p = normPhone(req.body?.phone);
  if (!/^[6-9]\d{9}$/.test(p)) return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number', fields: { phone: 'Please enter a valid 10-digit mobile number' } });
  let e = null;
  if (req.body?.accessToken && cfg.provider === 'msg91_widget' && cfg.widgetId && cfg.tokenAuth) {
    e = await verifyMsg91WidgetToken(req.body.accessToken, p, cfg);
  } else {
    e = checkOtp(p, req.body?.otp);
  }
  if (e) return res.status(400).json({ error: e, fields: { otp: e } });
  const phoneToken = sign({ role: 'phone_verify', phone: p, exp: Date.now() + 30 * 60000 });
  res.json({ ok: true, phone: p, phoneToken });
});
app.post('/api/account/verify-phone', async (req, res) => {
  const c = customerFrom(req);
  if (!c) return res.status(401).json({ error: 'Please log in' });
  const p = normPhone(req.body?.phone || c.phone);
  if (!/^[6-9]\d{9}$/.test(p)) return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number' });
  if (p !== c.phone && findByPhone(p)) return res.status(409).json({ error: 'This mobile number is already used by another account' });
  if (!verifyPhoneToken(req.body?.phoneToken, p)) {
    const e = checkOtp(p, req.body?.otp);
    if (e) return res.status(400).json({ error: e, fields: { otp: e } });
  }
  const updated = await updateCustomer(c.id, { phone: p, phoneVerified: true });
  res.json({ ok: true, customer: publicCustomer(updated) });
});
// log in: mobile + OTP OR mobile + password
app.post('/api/account/login', async (req, res) => {
  if (limited(`login:${req.ip}`, 15)) return res.status(429).json({ error: 'Too many attempts — please wait a few minutes' });
  const b = req.body || {};
  const p = normPhone(b.phone);
  if (!/^[6-9]\d{9}$/.test(p)) return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number', fields: { phone: 'Please enter a valid 10-digit mobile number' } });
  const c = findByPhone(p);
  if (!c) return res.status(401).json({ error: 'No account with this mobile number — please sign up.', fields: { phone: 'No account with this mobile number — please sign up.' } });
  const useOtp = b.mode === 'otp' || (!!b.otp && !b.password) || !!b.phoneToken;
  if (useOtp) {
    if (!verifyPhoneToken(b.phoneToken, p)) {
      const e = checkOtp(p, b.otp);
      if (e) return res.status(401).json({ error: e, fields: { otp: e } });
    }
    await updateCustomer(c.id, { phoneVerified: true, lastLoginAt: new Date().toISOString() });
  } else {
    const pw = String(b.password || '');
    if (!c.passwordHash) return res.status(401).json({ error: 'No password set on this account yet — please log in with OTP.', fields: { password: 'Log in with OTP to verify and set a password.' } });
    if (!pw || !checkPassword(pw, c.passwordHash)) return res.status(401).json({ error: 'Incorrect mobile number or password', fields: { password: 'Incorrect password' } });
    await updateCustomer(c.id, { lastLoginAt: new Date().toISOString() });
  }
  await logActivity(c.id, 'login');
  res.json({ token: customerToken(c), customer: publicCustomer(findCustomer(c.id)) });
});
app.get('/api/account/me', (req, res) => {
  const c = customerFrom(req);
  if (!c) return res.status(401).json({ error: 'Please log in' });
  const orders = getOrders().filter((o) => o.customerId === c.id).map(publicOrderWithId);
  res.json({ customer: publicCustomer(c), orders });
});
app.put('/api/account/me', async (req, res) => {
  const c = customerFrom(req);
  if (!c) return res.status(401).json({ error: 'Please log in' });
  const patch = {};
  if (req.body?.name !== undefined) {
    const name = String(req.body.name || '').trim();
    if (name.length < 2) return res.status(400).json({ error: 'Please enter your full name' });
    patch.name = name.slice(0, 80);
  }
  if (req.body?.email !== undefined) {
    const email = normEmail(req.body.email);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: 'Please enter a valid email' });
    if (email !== c.email && findByEmail(email)) return res.status(409).json({ error: 'This email is already used by another account' });
    patch.email = email;
  }
  if (req.body?.password !== undefined && String(req.body.password) !== '') {
    const pw = String(req.body.password);
    if (pw.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    patch.passwordHash = hashPassword(pw);
  }
  if (req.body?.phoneToken && req.body?.phone) {
    const p = normPhone(req.body.phone);
    if (!verifyPhoneToken(req.body.phoneToken, p)) return res.status(400).json({ error: 'Mobile verification expired — please verify again' });
    if (p !== c.phone && findByPhone(p)) return res.status(409).json({ error: 'This mobile number is already used by another account' });
    patch.phone = p;
    patch.phoneVerified = true;
  }
  res.json({ customer: publicCustomer(await updateCustomer(c.id, patch)) });
});

// --- saved addresses (multiple delivery addresses per account) ---
app.post('/api/account/addresses', async (req, res) => {
  const c = customerFrom(req);
  if (!c) return res.status(401).json({ error: 'Please log in' });
  const b = req.body || {};
  const list = Array.isArray(c.addresses) ? c.addresses : [];
  if (list.length >= 10) return res.status(400).json({ error: 'You can save up to 10 addresses' });
  const { address, errors } = validateAddress({ name: b.name || c.name, phone: b.phone || c.phone, line1: b.line1, line2: b.line2, city: b.city, state: b.state, pincode: b.pincode });
  if (Object.keys(errors).length) return res.status(400).json({ error: Object.values(errors)[0], fields: errors });
  const phoneOk = (address.phone === c.phone && c.phoneVerified) || verifyPhoneToken(b.phoneToken, address.phone);
  if (!phoneOk) return res.status(400).json({ error: 'Please verify this mobile number with OTP', fields: { phone: 'Please verify this mobile number with OTP' } });
  const isDefault = b.isDefault || list.length === 0;
  const entry = {
    id: crypto.randomUUID(),
    label: String(b.label || 'Home').trim().slice(0, 30) || 'Home',
    name: address.recipientName,
    phone: address.phone,
    phoneVerified: true,
    line1: address.line1, line2: address.line2, city: address.city, state: address.state, pincode: address.pincode,
    isDefault,
  };
  const next = (isDefault ? list.map((x) => ({ ...x, isDefault: false })) : list).concat(entry);
  res.json({ customer: publicCustomer(await updateCustomer(c.id, { addresses: next })) });
});
app.put('/api/account/addresses/:id', async (req, res) => {
  const c = customerFrom(req);
  if (!c) return res.status(401).json({ error: 'Please log in' });
  const list = Array.isArray(c.addresses) ? c.addresses : [];
  const prev = list.find((x) => x.id === req.params.id);
  if (!prev) return res.status(404).json({ error: 'Address not found' });
  const b = req.body || {};
  const { address, errors } = validateAddress({ name: b.name || prev.name, phone: b.phone || prev.phone, line1: b.line1, line2: b.line2, city: b.city, state: b.state, pincode: b.pincode });
  if (Object.keys(errors).length) return res.status(400).json({ error: Object.values(errors)[0], fields: errors });
  const phoneOk = (address.phone === prev.phone && prev.phoneVerified) || (address.phone === c.phone && c.phoneVerified) || verifyPhoneToken(b.phoneToken, address.phone);
  if (!phoneOk) return res.status(400).json({ error: 'Please verify this mobile number with OTP', fields: { phone: 'Please verify this mobile number with OTP' } });
  const isDefault = b.isDefault !== undefined ? !!b.isDefault : !!prev.isDefault;
  const next = list.map((x) => {
    if (x.id !== prev.id) return isDefault ? { ...x, isDefault: false } : x;
    return { ...x, label: String(b.label || prev.label || 'Home').trim().slice(0, 30) || 'Home', name: address.recipientName, phone: address.phone, phoneVerified: true, line1: address.line1, line2: address.line2, city: address.city, state: address.state, pincode: address.pincode, isDefault };
  });
  res.json({ customer: publicCustomer(await updateCustomer(c.id, { addresses: next })) });
});
app.delete('/api/account/addresses/:id', async (req, res) => {
  const c = customerFrom(req);
  if (!c) return res.status(401).json({ error: 'Please log in' });
  const list = Array.isArray(c.addresses) ? c.addresses : [];
  const next = list.filter((x) => x.id !== req.params.id);
  if (next.length && !next.some((x) => x.isDefault)) next[0] = { ...next[0], isDefault: true };
  res.json({ customer: publicCustomer(await updateCustomer(c.id, { addresses: next })) });
});

// --- saved bag + wish list of the signed-in customer (adding needs an account) ---
app.get('/api/account/cart', (req, res) => {
  const c = customerFrom(req);
  if (!c) return res.status(401).json({ error: 'Please log in' });
  res.json({ items: getCart(c.id), wishlist: getWishlist(c.id) });
});
app.put('/api/account/cart', async (req, res) => {
  const c = customerFrom(req);
  if (!c) return res.status(401).json({ error: 'Please log in to add to your bag', needAccount: true });
  res.json({ items: await setCart(c.id, req.body?.items) });
});
app.put('/api/account/wishlist', async (req, res) => {
  const c = customerFrom(req);
  if (!c) return res.status(401).json({ error: 'Please log in to save to your wish list', needAccount: true });
  res.json({ wishlist: await setWishlist(c.id, req.body?.slugs) });
});
app.get('/api/admin/customers', requireAdmin, (_req, res) => {
  const orders = getOrders();
  const { shoppers } = shoppersOverview();
  const byId = new Map(shoppers.map((s) => [s.customerId, s]));
  const customers = getCustomers();
  const cById = new Map(customers.map((c) => [c.id, c]));
  const cByEmail = new Map(customers.map((c) => [c.email, c]));
  res.json({
    customers: customers.map((c) => {
      const mine = orders.filter((o) => o.customerId === c.id);
      const s = byId.get(c.id);
      return { ...c, orders: mine.length, spent: mine.filter((o) => !['cancelled', 'refunded', 'payment_failed', 'pending_payment'].includes(o.status)).reduce((sum, o) => sum + o.total, 0),
        lastOrderAt: mine[0]?.createdAt || null, inCart: s?.cart.length || 0, cartValue: s?.cartValue || 0, inWishlist: s?.wishlist.length || 0,
        subscribed: !!getSubscribers().find((x) => x.email === c.email && x.status === 'subscribed') };
    }),
    // newsletter sign-ups, with the customer's name and phone when they also have an account
    subscribers: getSubscribers().map((s) => {
      const c = (s.customerId && cById.get(s.customerId)) || cByEmail.get(s.email);
      return { ...s, name: c?.name || '', phone: c?.phone || '', customerId: c?.id || null };
    }),
  });
});
// who has what in their bag / wish list right now
app.get('/api/admin/shoppers', requireAdmin, (_req, res) => res.json(shoppersOverview()));
// permanent activity history (all customers, or one with ?customer=id)
app.get('/api/admin/activity', requireAdmin, async (req, res) => {
  const rows = await getActivity({ customerId: req.query.customer || undefined, limit: Math.min(2000, Number(req.query.limit) || 300) });
  const names = new Map(getCustomers().map((c) => [c.id, c]));
  res.json(rows.map((r) => ({ ...r, customer: names.get(r.customer_id) ? { name: names.get(r.customer_id).name, email: names.get(r.customer_id).email, phone: names.get(r.customer_id).phone } : null })));
});

// --- content pages (About, Contact, policies…) ---
app.get('/api/pages', (_req, res) => res.json(getPages().map(({ slug, title, showInFooter }) => ({ slug, title, showInFooter }))));
app.get('/api/pages/:slug', (req, res) => {
  const p = getPages().find((x) => x.slug === req.params.slug);
  if (!p) return res.status(404).json({ error: 'Page not found' });
  res.json(p);
});
app.get('/api/admin/pages', requireAdmin, (_req, res) => res.json(getPages()));
app.put('/api/admin/pages', requireAdmin, async (req, res) => {
  if (!Array.isArray(req.body)) return res.status(400).json({ error: 'Expected a list' });
  const RESERVED = ['shop', 'product', 'category', 'cart', 'checkout', 'order', 'account', 'wishlist', 'admin', 'api', 'uploads'];
  const seen = new Set();
  for (const p of req.body) {
    p.slug = slugify(p.slug || p.title);
    if (!p.slug || RESERVED.includes(p.slug)) return res.status(400).json({ error: `“${p.slug || '(empty)'}” cannot be used as a page address` });
    if (seen.has(p.slug)) return res.status(400).json({ error: `Two pages use the address /${p.slug}` });
    seen.add(p.slug);
  }
  await savePages(req.body);
  res.json({ ok: true });
});

// --- contact form ---
app.post('/api/contact', async (req, res) => {
  if (limited(`contact:${req.ip}`, 6)) return res.status(429).json({ error: 'Please wait a little before sending another message' });
  const r = await addMessage(req.body || {});
  if (r.errors) return res.status(400).json({ error: 'Please check the form', fields: r.errors });
  res.json({ ok: true });
});
app.get('/api/admin/messages', requireAdmin, (_req, res) => res.json(getMessages()));
app.put('/api/admin/messages/:id', requireAdmin, async (req, res) => res.json((await updateMessage(req.params.id, { read: !!req.body?.read })) || {}));
app.delete('/api/admin/messages/:id', requireAdmin, async (req, res) => { await deleteMessage(req.params.id); res.json({ ok: true }); });

// --- order tracking (order number + checkout email) ---
app.post('/api/track', (req, res) => {
  if (limited(`track:${req.ip}`, 20)) return res.status(429).json({ error: 'Too many attempts — please try later' });
  const num = String(req.body?.number || '').trim().toUpperCase().replace(/^#/, '');
  const email = normEmail(req.body?.email);
  const o = findOrder((x) => x.number.toUpperCase() === num && x.customer.email === email);
  if (!o) return res.status(404).json({ error: 'We could not find an order with this number and email' });
  res.json({ number: o.number, createdAt: o.createdAt, status: o.status, tracking: o.tracking || '', history: o.history || [],
    lines: o.lines.map((l) => ({ name: l.name, options: l.options, qty: l.qty, image: l.image })) });
});

// --- newsletter ---
app.post('/api/newsletter', async (req, res) => {
  if (limited(`nl:${req.ip}`, 10)) return res.status(429).json({ error: 'Please try again later' });
  const err = await addSubscriber(req.body?.email, req.body?.source, customerFrom(req)?.id || null);
  if (err) return res.status(400).json({ error: err });
  res.json({ ok: true });
});

// --- home page content ---
app.get('/api/home', (_req, res) => res.json(readHome()));
app.put('/api/home', requireAdmin, async (req, res) => {
  const data = req.body;
  if (!data || typeof data !== 'object' || !Array.isArray(data.sections)) {
    return res.status(400).json({ error: 'Invalid content' });
  }
  const current = readHome();
  if (data._version && current._version && data._version !== current._version) {
    return res.status(409).json({ error: 'The home page was changed somewhere else after you opened this page. Reload to get the latest version, then make your change again.' });
  }
  data._version = Date.now();
  await writeHome(data);
  res.json({ ok: true, savedAt: new Date().toISOString(), _version: data._version });
});

// --- media library ---
const ALLOWED = /\.(jpe?g|png|webp|avif|gif|svg|mp4|webm|mov|glb|gltf|woff2?)$/i;
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOADS,
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const base = path.basename(file.originalname, ext).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'file';
      cb(null, `${base}-${Date.now().toString(36)}${ext}`);
    },
  }),
  limits: { fileSize: 200 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, ALLOWED.test(file.originalname)),
});
app.post('/api/upload', requireAdmin, upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'File type not allowed' });
  const rel = (p) => (p ? `/uploads/${path.basename(p)}` : undefined);
  try {
    let file = req.file.path, extra = {};
    if (/\.(jpe?g|png|webp|avif)$/i.test(file)) {
      file = await optimiseImage(file);
      // make its sizes now and put them on Cloudflare, so the first visitor never waits
      warmImages(UPLOADS, PUBLIC_URL, [path.basename(file)]).catch(() => {});
    }
    else if (/\.(mp4|mov|webm)$/i.test(file)) {
      const v = await optimiseVideo(file);
      file = v.file;
      extra = { small: rel(v.small), poster: rel(v.poster) };
    }
    res.json({ url: rel(file), name: path.basename(file), size: fs.statSync(file).size, ...extra });
  } catch (e) {
    console.error('optimise failed', e);
    res.json({ url: `/uploads/${req.file.filename}`, name: req.file.filename, size: req.file.size });
  }
});
// lists uploads plus one level of sub-folders (e.g. products/), newest first
app.get('/api/media', requireAdmin, (_req, res) => {
  const out = [];
  const scan = (dir, prefix) => {
    for (const f of fs.readdirSync(dir)) {
      if (f.startsWith('.')) continue;
      const full = path.join(dir, f);
      const st = fs.statSync(full);
      if (st.isDirectory()) { if (!prefix) scan(full, `${f}/`); continue; }
      if (ALLOWED.test(f)) out.push({ url: `/uploads/${prefix}${f}`, name: `${prefix}${f}`, size: st.size, mtime: st.mtimeMs });
    }
  };
  scan(UPLOADS, '');
  res.json(out.sort((a, b) => b.mtime - a.mtime));
});
app.delete('/api/media/*', requireAdmin, (req, res) => {
  const rel = path.normalize(req.params[0] || '').replace(/^([/\\])+/, '');
  const p = path.join(UPLOADS, rel);
  if (!p.startsWith(UPLOADS + path.sep) || rel.startsWith('.')) return res.status(400).json({ error: 'Bad path' });
  if (fs.existsSync(p) && fs.statSync(p).isFile()) fs.unlinkSync(p);
  res.json({ ok: true });
});

// --- settings ---
app.get('/api/settings', (_req, res) => res.json(publicSettings()));
app.get('/api/admin/settings', requireAdmin, (_req, res) => res.json(maskedSettings()));
app.put('/api/admin/settings', requireAdmin, async (req, res) => {
  if (!req.body || typeof req.body !== 'object') return res.status(400).json({ error: 'Invalid settings' });
  const r = await applyAdminSettings(req.body);
  if (r?.stale) return res.status(409).json({ error: 'These settings were changed somewhere else after you opened this page. Reload to get the latest version, then make your change again.' });
  res.json(maskedSettings());
});

// --- Instagram feed (Instagram API with Instagram Login: long-lived token from Meta) ---
let igCache = { at: 0, data: null };
app.get('/api/instagram', async (_req, res) => {
  const { accessToken, cacheMinutes } = getSettings().instagram;
  if (!accessToken) return res.json({ connected: false, posts: [] });
  if (igCache.data && Date.now() - igCache.at < (cacheMinutes || 60) * 60000) return res.json(igCache.data);
  try {
    const url = `https://graph.instagram.com/me/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp&limit=24&access_token=${encodeURIComponent(accessToken)}`;
    const r = await fetch(url);
    const d = await r.json();
    if (!r.ok) throw new Error(d?.error?.message || 'Instagram error');
    const posts = (d.data || []).map((p) => ({ id: p.id, image: p.media_type === 'VIDEO' ? p.thumbnail_url : p.media_url, link: p.permalink, caption: p.caption || '', video: p.media_type === 'VIDEO' }));
    igCache = { at: Date.now(), data: { connected: true, posts } };
    res.json(igCache.data);
  } catch (e) {
    res.json({ connected: false, error: e.message, posts: igCache.data?.posts || [] });
  }
});

// --- cart & checkout ---
app.post('/api/cart/quote', (req, res) => res.json(priceCart(req.body?.items)));

app.post('/api/checkout', async (req, res) => {
  const { items, address: a, billingAddress: bAddr, shippingAddress: sAddr, differentShipping, shippingPhoneToken, accountPhoneToken, paymentMethod, note } = req.body || {};
  let account = customerFrom(req);
  if (!account) return res.status(401).json({ error: 'Please create an account or log in to place your order', needAccount: true });
  if (!account.phoneVerified) {
    if (verifyPhoneToken(accountPhoneToken, account.phone)) account = await updateCustomer(account.id, { phoneVerified: true });
    else return res.status(400).json({ error: 'Please verify your mobile number with OTP before placing your order', fields: { accountPhone: 'Verify your mobile number' } });
  }
  const c = { name: req.body?.customer?.name || account.name, email: account.email, phone: account.phone };
  const settings = getSettings();
  const cart = priceCart(items);
  if (!cart.lines.length) return res.status(400).json({ error: 'Your bag is empty' });
  if (cart.problems.length) return res.status(409).json({ error: 'Some pieces in your bag changed', problems: cart.problems, cart });
  const { customer, address: billing, errors } = validateCustomer(c, bAddr || a);
  let shipping = { ...billing, recipientName: customer.name, phone: account.phone, phoneVerified: true };
  if (differentShipping) {
    const sh = validateAddress(sAddr || {}, 'ship');
    Object.assign(errors, sh.errors);
    const shipPhoneVerified = (sh.address.phone === account.phone && account.phoneVerified)
      || (Array.isArray(account.addresses) && account.addresses.some((x) => x.phone === sh.address.phone && x.phoneVerified))
      || verifyPhoneToken(shippingPhoneToken, sh.address.phone);
    if (!sh.errors.shipPhone && !shipPhoneVerified) {
      errors.shipPhone = 'Please verify the shipping mobile number with OTP';
    }
    shipping = { ...sh.address, phoneVerified: true };
  }
  if (Object.keys(errors).length) return res.status(400).json({ error: 'Please check your details', fields: errors });
  const rz = settings.payments.razorpay;
  const method = paymentMethod === 'cod' ? 'cod' : 'razorpay';
  if (method === 'cod' && !settings.payments.cod.enabled) return res.status(400).json({ error: 'Cash on delivery is not available' });
  if (method === 'razorpay' && !(rz.enabled && rz.keyId && rz.keySecret)) return res.status(400).json({ error: 'Online payment is not set up yet. Please contact us to complete your order.' });

  const order = await createOrder({ cart, customer, address: shipping, billingAddress: billing, differentShipping: !!differentShipping, paymentMethod: method, note, customerId: account.id });
  await clearOrdered(account.id, cart.lines.map((l) => l.variantId));
  if (method === 'cod') return res.json({ orderId: order.id, number: order.number, token: order.accessToken, method });
  try {
    const rzOrder = await createRazorpayOrder(order);
    await updateOrder(order.id, { payment: { ...order.payment, razorpayOrderId: rzOrder.id } });
    res.json({
      orderId: order.id, number: order.number, token: order.accessToken, method,
      razorpay: { key: rz.keyId, orderId: rzOrder.id, amount: rzOrder.amount, currency: 'INR', name: settings.store.name, color: rz.brandColor, prefill: { name: customer.name, email: customer.email, contact: customer.phone } },
    });
  } catch (e) {
    await updateOrder(order.id, { status: 'payment_failed', payment: { status: 'failed', error: e.message } });
    res.status(502).json({ error: e.message });
  }
});

app.post('/api/checkout/verify', async (req, res) => {
  const { orderId, token } = req.body || {};
  const order = findOrder((o) => o.id === orderId && o.accessToken === token);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  const { keySecret } = getSettings().payments.razorpay;
  const ok = req.body.razorpay_order_id === order.payment?.razorpayOrderId && verifyPaymentSignature(req.body, keySecret);
  if (!ok) {
    await updateOrder(order.id, { status: 'payment_failed', payment: { ...order.payment, status: 'failed', error: 'Signature mismatch' } });
    return res.status(400).json({ error: 'We could not verify your payment. If money was deducted, please contact us.' });
  }
  const paid = await markPaid(order, { razorpayPaymentId: req.body.razorpay_payment_id, via: 'checkout' });
  res.json({ ok: true, number: paid.number });
});

app.get('/api/orders/track', (req, res) => {
  const raw = String(req.query.number || '').trim().replace(/^#/, '').toUpperCase();
  if (!raw) return res.status(400).json({ error: 'Please enter an order number (e.g. LEON-1001)' });
  const normalized = /^\d+$/.test(raw) ? `LEON-${raw}` : raw;
  const o = findOrder((x) => String(x.number).toUpperCase() === raw || String(x.number).toUpperCase() === normalized);
  if (!o) return res.status(404).json({ error: 'No order found with this order number' });
  const c = customerFrom(req);
  if (c && o.customerId === c.id) return res.json(publicOrderWithId(o));
  const ph = normPhone(req.query.phone);
  if (ph && (ph === normPhone(o.customer.phone) || ph === normPhone(o.address?.phone))) return res.json(publicOrder(o));
  return res.status(403).json({ error: 'Please enter the mobile number used on this order to view tracking' });
});

app.get('/api/orders/:id', (req, res) => {
  const o = findOrder((x) => x.id === req.params.id && x.accessToken === req.query.token);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  res.json(publicOrder(o));
});

app.get('/api/admin/orders', requireAdmin, (_req, res) => res.json(getOrders().map(({ accessToken, ...o }) => o)));
app.put('/api/admin/orders/:id', requireAdmin, async (req, res) => {
  const patch = {};
  if (req.body?.status) {
    if (!ORDER_STATUSES.includes(req.body.status)) return res.status(400).json({ error: 'Unknown status' });
    patch.status = req.body.status;
  }
  if (typeof req.body?.adminNote === 'string') patch.adminNote = req.body.adminNote.slice(0, 2000);
  if (typeof req.body?.tracking === 'string') patch.tracking = req.body.tracking.slice(0, 200);
  const o = await updateOrder(req.params.id, patch);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  const { accessToken, ...rest } = o;
  res.json(rest);
});

// --- catalogue ---
const isAdmin = (req) => verify(bearer(req))?.role === 'admin';
const visible = (req) => getProducts().filter((p) => p.status === 'active' || (req.query.preview && isAdmin(req)));

app.get('/api/categories', (_req, res) => { res.set('Cache-Control', 'no-store'); res.json(getCategories()); });
// categories marked "show in menu", grouped into sub-category/collection cards for the mega menu
const menuCategories = () => {
  const products = getProducts().filter((p) => p.status === 'active');
  return getCategories().filter((c) => c.showInMenu !== false).map((c) => {
    const inCat = products.filter((p) => p.category === c.slug);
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
};
app.get('/api/menu-categories', (_req, res) => { res.set('Cache-Control', 'no-store'); res.json(menuCategories()); });
app.put('/api/categories', requireAdmin, async (req, res) => {
  if (!Array.isArray(req.body)) return res.status(400).json({ error: 'Expected a list' });
  await saveCategories(req.body.map((c) => ({ ...c, slug: slugify(c.slug || c.name) })));
  res.json({ ok: true });
});

function listProducts(req, query) {
  req = { ...req, query };
  const list = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean);
  const { category, q, sort = 'recommended', slugs } = req.query;
  const want = { collection: list(req.query.collection), colour: list(req.query.colour), type: list(req.query.type), badge: list(req.query.badge) };
  const priceMin = Number(req.query.min) || 0, priceMax = Number(req.query.max) || Infinity;
  const offset = Math.max(0, Number(req.query.offset) || 0), limit = Math.min(60, Number(req.query.limit) || 24);

  let base = visible(req);
  if (slugs) { const s = list(slugs); base = base.filter((p) => s.includes(p.slug)); }
  if (category) base = base.filter((p) => p.category === category);
  if (q) {
    const needle = String(q).toLowerCase();
    base = base.filter((p) => `${p.name} ${p.subtitle} ${p.collection} ${p.shortDescription} ${p.material} ${p.type}`.toLowerCase().includes(needle));
  }
  const cards = base.map(toCard);
  const coloursOf = (c) => c.colours.map((x) => x.value);
  // each filter group ignores itself when counting, like Cartier's "Filter by" panel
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
  let out = cards.filter((c) => pass(c));
  const sorters = {
    recommended: (a, b) => Number(!!b.badge) - Number(!!a.badge) || Number(b.featured) - Number(a.featured),
    featured: (a, b) => Number(b.featured) - Number(a.featured),
    newest: (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)),
    'price-asc': (a, b) => a.price.min - b.price.min,
    'price-desc': (a, b) => b.price.max - a.price.max,
  };
  out.sort(sorters[sort] || sorters.recommended);
  const total = out.length;
  return { products: out.slice(offset, offset + limit), total, offset, limit, facets };
}
app.get('/api/products', (req, res) => res.json(listProducts(req, req.query)));
app.get('/api/product-stories', (req, res) => {
  const stories = visible(req)
    .filter((p) => p.story && String(p.story).trim())
    .map((p) => ({ id: p.id, slug: p.slug, name: p.name, collection: p.collection || '', story: String(p.story).trim() }));
  res.json({ stories });
});

function productDetail(req, slug) {
  const all = visible(req);
  const p = all.find((x) => x.slug === slug);
  if (!p) return null;
  const related = all.filter((x) => x.id !== p.id).sort((a, b) => Number(b.category === p.category) - Number(a.category === p.category)).slice(0, 4).map(toCard);
  const category = getCategories().find((c) => c.slug === p.category) || null;
  return { product: p, related, category };
}
app.get('/api/products/:slug', (req, res) => {
  const d = productDetail(req, req.params.slug);
  if (!d) return res.status(404).json({ error: 'Product not found' });
  res.json(d);
});

// admin: full product records
app.get('/api/admin/products', requireAdmin, (_req, res) => res.json(getProducts()));
app.put('/api/admin/products/:id', requireAdmin, async (req, res) => {
  const p = { ...req.body, slug: slugify(req.body?.slug || req.body?.name) };
  const err = validateProduct(p);
  if (err) return res.status(400).json({ error: err });
  const list = getProducts();
  if (list.some((x) => x.slug === p.slug && x.id !== req.params.id)) return res.status(400).json({ error: 'Another product already uses this URL slug' });
  const i = list.findIndex((x) => x.id === req.params.id);
  const saved = { ...p, id: i >= 0 ? list[i].id : p.id || p.slug, updatedAt: new Date().toISOString(), createdAt: p.createdAt || new Date().toISOString() };
  if (i >= 0) await saveHistory('product', list[i].id, list[i]);
  await saveProduct(saved);
  res.json(saved);
});
app.delete('/api/admin/products/:id', requireAdmin, async (req, res) => {
  await saveProducts(getProducts().filter((x) => x.id !== req.params.id));
  res.json({ ok: true });
});

// --- production: serve the built React app ---
if (fs.existsSync(CLIENT_DIST)) {
  // hashed JS/CSS never change → cache for a year
  app.use('/assets', express.static(path.join(CLIENT_DIST, 'assets'), { maxAge: '1y', immutable: true }));
  app.use(express.static(CLIENT_DIST, { maxAge: '1d', index: false }));
  const template = fs.readFileSync(path.join(CLIENT_DIST, 'index.html'), 'utf8');
  const esc = (v) => String(v).replace(/[&"<>]/g, (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' }[c]));
  // The home page ships its content inside the HTML (no extra API round trip) and preloads the hero poster.
  app.get(/^\/(?!api|uploads).*/, (req, res) => {
    // home-only preview: every page except the home page and the admin goes back to the home page
    const pv = getSettings().preview || {};
    const shopPage = /^\/(shop|category|product)(\/|$)/.test(req.path);
    if (pv.homeOnly && req.path !== '/' && !/^\/admin(\/|$)/.test(req.path) && !(pv.openShop && shopPage)) return res.redirect(302, '/');
    let html = template;
    const { integrations: ig } = getSettings();
    const pub = publicSettings();
    html = html.replace('</head>', `<script>window.__SETTINGS__=${JSON.stringify(pub).replace(/</g, '\\u003c')};window.__CODE_INJECTED__=true</script>${ig.headCode || ''}</head>`);
    html = html.replace(/<body([^>]*)>/, `<body$1>${ig.bodyStartCode || ''}`);
    html = html.replace('</body>', `${ig.bodyEndCode || ''}</body>`);
    // Speed: ship the data each page needs inside the HTML (keyed by its API URL), so the page
    // draws on the first trip instead of waiting for 2–3 more requests through the tunnel.
    const pre = { '/api/menu-categories': menuCategories(), '/api/categories': getCategories() };
    const links = [];
    const imgPreload = (url, widths, sizes) => {
      if (!url) return;
      if (/^\/uploads\/.+\.(jpe?g|png|webp|avif)$/i.test(url)) links.push(`<link rel="preload" as="image" imagesrcset="${widths.map((w) => `${esc(url)}?w=${w} ${w}w`).join(', ')}" imagesizes="${sizes}" fetchpriority="high">`);
      else links.push(`<link rel="preload" as="image" href="${esc(url)}" fetchpriority="high">`);
    };
    const pm = req.path.match(/^\/product\/([^/]+)\/?$/);
    const cm = req.path.match(/^\/(?:shop|category\/([^/]+))\/?$/);
    if (pm) {
      const d = productDetail({ query: {} }, decodeURIComponent(pm[1]));
      if (d) {
        pre[`/api/products/${encodeURIComponent(d.product.slug)}`] = d;
        imgPreload(d.product.media?.[0]?.url, [720, 1080, 1440, 1920], '(max-width: 1024px) 100vw, 50vw');
      }
    } else if (cm && !Object.keys(req.query).length) {
      const q = { sort: 'recommended', limit: '15', ...(cm[1] ? { category: decodeURIComponent(cm[1]) } : {}) };
      pre[`/api/products?${new URLSearchParams(Object.entries(q).sort(([a], [b]) => a.localeCompare(b)))}`] = listProducts({ query: {} }, q);
      const cat = cm[1] && getCategories().find((c) => c.slug === cm[1]);
      imgPreload(cat?.image || '/uploads/leon-banner-crafted-to-shine-v3.webp', [720, 1080, 1440, 1920], '100vw');
    }
    html = html.replace('</head>', `${links.join('')}<script>window.__PRELOAD__=${JSON.stringify(pre).replace(/</g, '\\u003c')}</script></head>`);
    // header, menu and footer content come with every page (10 KB) — no separate request
    const home = readHome();
    const head = [`<script>window.__HOME__=${JSON.stringify(home).replace(/</g, '\\u003c')}</script>`];
    if (req.path === '/') {
      const hero = home.sections.find((s) => s.visible !== false);
      const poster = hero?.poster || hero?.image;
      if (poster) head.unshift(`<link rel="preload" as="image" href="${esc(poster)}" fetchpriority="high">`);
    }
    html = html.replace('</head>', `${head.join('')}</head>`);
    res.set('Cache-Control', 'no-cache').type('html').send(html);
  });
}

// any error left over → a short JSON answer (details stay in the server log)
app.use((err, req, res, _next) => {
  console.error(`${req.method} ${req.path} failed:`, err);
  if (!res.headersSent) res.status(500).json({ error: 'Something went wrong on our side — please try again.' });
});

await initDb();
await ensureAdmin(ADMIN_PASSWORD);
app.listen(PORT, () => {
  console.log(`LEON API on http://localhost:${PORT}`);
  // make every photo size now; on the live site also pre-load them into Cloudflare
  setTimeout(() => warmImages(UPLOADS, PUBLIC_URL).then((r) => console.log('images ready', JSON.stringify(r))).catch((e) => console.log('image warm-up failed', e.message)), 1500);
});

// exit immediately on restart/stop (node --watch otherwise waits for open keep-alive connections)
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => process.exit(0));
