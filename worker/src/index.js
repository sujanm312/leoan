import { Hono } from 'hono';
import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import * as D from './data.js';
import {
  slugify, toCard, validateProduct, listProducts, productDetail, menuCategories, priceCart, validateAddress, validateCustomer, variantImage,
  publicOrder, publicOrderWithId, ORDER_STATUSES, normPhone, normEmail, validateSignup, publicCustomer, cleanMessage,
} from './logic.js';
import { withDefaults, maskedSettings, applyAdminSettings, publicSettings } from './settings.js';
import { defaultHome } from './defaultHome.js';
import builtinMedia from './builtin-media.json';
import { mountAnalytics } from './analytics.js';
import { seoFor, robotsTxt, sitemapXml, llmsTxt, staticBody } from './seo.js';

/*
  LEON store on Cloudflare: this Worker answers the API, serves photos/videos and the React site.
  Data → D1 (see data.js). Photos that came with the site → static assets; photos uploaded later from the admin → KV.
*/

const app = new Hono();
const WIDTHS = [480, 720, 1080, 1440, 1920, 2560];
// same rule as client/src/lib/img.js: /uploads/x.png at 1080px → /uploads/_w/1080/x.png.webp (a static file)
const sizedUrl = (u, w) => `/uploads/_w/${WIDTHS.find((x) => x >= w) || WIDTHS[WIDTHS.length - 1]}/${u.slice('/uploads/'.length)}.webp`;

const settingsOf = async (env) => withDefaults(await D.getDoc(env, 'settings'));
const homeOf = async (env) => (await D.getDoc(env, 'home')) || structuredClone(defaultHome);
const ip = (c) => c.req.header('cf-connecting-ip') || 'x';
const bad = (c, status, error, extra = {}) => c.json({ error, ...extra }, status);

/* ---------------- tokens (signed, like the Node server) ---------------- */
const sign = (env, payload) => {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${crypto.createHmac('sha256', env.TOKEN_SECRET).update(body).digest('base64url')}`;
};
const verify = (env, token = '') => {
  const [body, sig] = String(token).split('.');
  if (!body || !sig) return null;
  const good = crypto.createHmac('sha256', env.TOKEN_SECRET).update(body).digest('base64url');
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  try { const data = JSON.parse(Buffer.from(body, 'base64url').toString()); return data.exp > Date.now() ? data : null; } catch { return null; }
};
const isAdmin = (c) => verify(c.env, (c.req.header('authorization') || '').replace(/^Bearer /, ''))?.role === 'admin';
const requireAdmin = async (c, next) => (isAdmin(c) ? next() : bad(c, 401, 'Unauthorized'));
const customerFrom = async (c) => {
  const t = verify(c.env, c.req.header('x-customer-token') || '');
  return t?.role === 'customer' ? D.findCustomer(c.env, t.id) : null;
};
const customerToken = (env, cu) => sign(env, { role: 'customer', id: cu.id, exp: Date.now() + 90 * 864e5 });

/* ---------------- admin password (scrypt, same format as before) ---------------- */
const hash = (pw, salt = crypto.randomBytes(16).toString('hex')) => `${salt}:${crypto.scryptSync(pw, salt, 64).toString('hex')}`;
const check = (pw, stored) => {
  const [salt, h] = String(stored).split(':');
  if (!salt || !h) return false;
  const a = Buffer.from(h, 'hex'), b = crypto.scryptSync(pw, salt, 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
const adminOf = async (env) => (await D.getDoc(env, 'admin')) || { username: 'admin', password: hash(env.ADMIN_PASSWORD || 'change-me') };

// the old preview address (and anything not leonrare.com) goes to the real site
app.use('*', async (c, next) => {
  const host = new URL(c.req.url).hostname;
  // always the secure address: http://leonrare.com → https://leonrare.com
  if (new URL(c.req.url).protocol === 'http:' && host === 'leonrare.com') {
    const u = new URL(c.req.url);
    return c.redirect(`https://leonrare.com${u.pathname}${u.search}`, 301);
  }
  // one address for Google: www.leonrare.com → leonrare.com
  if (host === 'www.leonrare.com') {
    const u = new URL(c.req.url);
    return c.redirect(`https://leonrare.com${u.pathname}${u.search}`, 301);
  }
  if (host === 'leonnew.sujanmondal.com') {
    const u = new URL(c.req.url);
    return c.redirect(`https://leonrare.com${u.pathname}${u.search}`, 301);
  }
  return next();
});

app.onError((err, c) => {
  console.error(`${c.req.method} ${c.req.path} failed:`, err?.stack || err);
  return c.json({ error: 'Something went wrong on our side — please try again.' }, 500);
});

/* ================= admin login ================= */
app.post('/api/admin/login', async (c) => {
  if (await D.limited(c.env, `admin:${ip(c)}`, 10)) return bad(c, 429, 'Too many attempts — please wait a few minutes');
  const b = await c.req.json().catch(() => ({}));
  const a = await adminOf(c.env);
  if (String(b.username || '').trim().toLowerCase() !== a.username.toLowerCase() || !check(String(b.password || ''), a.password)) return bad(c, 401, 'Wrong admin ID or password');
  return c.json({ token: sign(c.env, { role: 'admin', exp: Date.now() + 7 * 864e5 }) });
});
app.get('/api/admin/look', async (c) => {
  const { background, darkness } = (await settingsOf(c.env)).adminLogin;
  return c.json({ background, darkness, logo: (await homeOf(c.env)).header.logo });
});
app.get('/api/admin/account', requireAdmin, async (c) => c.json({ username: (await adminOf(c.env)).username }));
app.put('/api/admin/account', requireAdmin, async (c) => {
  const { currentPassword, username, newPassword } = await c.req.json().catch(() => ({}));
  const a = await adminOf(c.env);
  if (!check(String(currentPassword || ''), a.password)) return bad(c, 400, 'Current password is wrong');
  const u = String(username || a.username).trim();
  if (!/^[A-Za-z0-9@._-]{3,40}$/.test(u)) return bad(c, 400, 'Admin ID must be 3–40 letters, numbers or . _ - @');
  if (newPassword && String(newPassword).length < 6) return bad(c, 400, 'New password must be at least 6 characters');
  await D.setDoc(c.env, 'admin', { username: u, password: newPassword ? hash(String(newPassword)) : a.password, updatedAt: new Date().toISOString() });
  return c.json({ ok: true, username: u });
});

const verifyPhoneToken = (env, token, phone) => {
  const t = verify(env, token);
  return !!(t && t.role === 'phone_verify' && t.phone === normPhone(phone));
};

/* ================= customer accounts ================= */
async function sendOtp(env, phone, cfg) {
  const p = normPhone(phone);
  if (!/^[6-9]\d{9}$/.test(p)) throw new Error('Please enter a valid 10-digit mobile number');
  const prev = await D.getOtp(env, p);
  if (prev && Date.now() - prev.sent_at < 30000) throw new Error('Please wait 30 seconds before asking for a new code');
  const code = String(crypto.randomInt(100000, 1000000));
  let testMode = true;
  const key = String(cfg.apiKey || '').trim();
  if (cfg.provider === 'secureotp' && key) {
    const app = String(cfg.appName || 'LEON').replace(/\s+/g, '') || 'LEON';
    const r = await fetch('https://api.secureotp.cc/?' + new URLSearchParams({ API: key, PHONE: p, OTP: code, APP: app }), {
      headers: { Accept: 'application/json', Origin: 'https://leonrare.com', Referer: 'https://leonrare.com/' },
    });
    const raw = await r.text();
    let d = null;
    try { d = JSON.parse(raw); } catch {}
    if (!r.ok || (d?.status && !/^(success|ok|true)$/i.test(String(d.status))) || d?.error) {
      console.error('[SecureOTP error]', r.status, raw);
      throw new Error(d?.message || d?.error || 'Could not send the OTP SMS');
    }
    testMode = false;
  } else if (cfg.provider === 'msg91' && key && cfg.templateId) {
    const r = await fetch('https://control.msg91.com/api/v5/otp?' + new URLSearchParams({ template_id: cfg.templateId.trim(), mobile: `91${p}`, otp: code, otp_length: '6', otp_expiry: '5' }), {
      method: 'POST', headers: { authkey: key, 'Content-Type': 'application/json' }, body: '{}',
    });
    const d = await r.json().catch(() => null);
    if (!r.ok || d?.type === 'error') {
      console.error('[MSG91 OTP error]', r.status, d);
      throw new Error(d?.message || 'Could not send the OTP SMS');
    }
    testMode = false;
  } else if (env.OTP_TEST === '1') {
    // local testing only (.dev.vars): the code is printed and shown on screen instead of sent by SMS
    console.log(`[OTP] ${p}: ${code}`);
  } else {
    // on the live site a code is never shown on screen — without an SMS provider no code is sent at all
    throw new Error('Mobile verification is not available right now. Please try again later or contact us.');
  }
  await D.setOtp(env, { phone: p, hash: crypto.createHash('sha256').update(code).digest('hex'), exp: Date.now() + 5 * 60000, tries: 0, sentAt: Date.now() });
  return { testOtp: testMode ? code : undefined };
}
async function checkOtp(env, phone, code) {
  const p = normPhone(phone);
  const o = await D.getOtp(env, p);
  if (!o || Date.now() > o.exp) return 'The code has expired — please request a new one';
  if (o.tries + 1 > 5) { await D.dropOtp(env, p); return 'Too many attempts — please request a new code'; }
  await D.bumpOtp(env, p);
  if (crypto.createHash('sha256').update(String(code || '')).digest('hex') !== o.hash) return 'That code is not correct';
  await D.dropOtp(env, p);
  return null;
}
async function verifyMsg91WidgetToken(accessToken, expectedPhone, cfg) {
  if (!cfg.apiKey) return 'MSG91 AuthKey is not configured in Admin → Customer accounts';
  if (!accessToken || typeof accessToken !== 'string') return 'Missing OTP verification token';
  const r = await fetch('https://control.msg91.com/api/v5/widget/verifyAccessToken', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ authkey: String(cfg.apiKey).trim(), 'access-token': accessToken.trim() }),
  });
  const d = await r.json().catch(() => null);
  if (!r.ok || d?.type !== 'success') {
    console.error('[MSG91 verifyAccessToken error]', r.status, d);
    return d?.message || 'OTP verification failed — please try again';
  }
  const returned = normPhone(d?.message || d?.data?.identifier || '');
  if (returned && expectedPhone && returned !== normPhone(expectedPhone)) {
    return 'Verified mobile number does not match the number entered';
  }
  return null;
}

app.post('/api/account/signup', async (c) => {
  if (await D.limited(c.env, `signup:${ip(c)}`, 20)) return bad(c, 429, 'Too many attempts — please try again later');
  const b = await c.req.json().catch(() => ({}));
  const errors = validateSignup(b);
  if (Object.keys(errors).length) return bad(c, 400, 'Please check your details', { fields: errors });
  const p = normPhone(b.phone), e = normEmail(b.email);
  if (!verifyPhoneToken(c.env, b.phoneToken, p)) {
    const errOtp = await checkOtp(c.env, p, b.otp);
    if (errOtp) return bad(c, 400, errOtp, { fields: { otp: errOtp } });
  }
  if (await D.findCustomerByPhone(c.env, p)) return bad(c, 409, 'An account with this mobile number already exists — please log in.', { fields: { phone: 'An account with this mobile number already exists — please log in.' } });
  if (await D.findCustomerByEmail(c.env, e)) return bad(c, 409, 'An account with this email already exists — please log in.', { fields: { email: 'An account with this email already exists — please log in.' } });
  const t = new Date().toISOString();
  const cu = { id: crypto.randomUUID(), name: String(b.name).trim().slice(0, 80), email: e, phone: p, passwordHash: hash(String(b.password)), phoneVerified: true, createdAt: t, lastLoginAt: t };
  try { await D.insertCustomer(c.env, cu); } catch (err) { if (/UNIQUE/i.test(err.message)) return bad(c, 409, 'An account with these details already exists — please log in.', { fields: { phone: 'Already registered' } }); throw err; }
  await D.logActivity(c.env, cu.id, 'signup', { detail: `${cu.name} · ${cu.phone}` });
  const sub = await D.findSubscriber(c.env, e);
  if (sub && !sub.customerId) await D.saveSubscriber(c.env, { ...sub, customerId: cu.id });
  return c.json({ token: customerToken(c.env, cu), customer: publicCustomer(cu) });
});
app.post('/api/account/otp', async (c) => {
  const cfg = (await settingsOf(c.env)).accounts.otp;
  const b = await c.req.json().catch(() => ({}));
  const p = normPhone(b.phone);
  if ((await D.limited(c.env, `otp:${p}`, 8)) || (await D.limited(c.env, `otpip:${ip(c)}`, 25))) return bad(c, 429, 'Too many codes requested — please try later');
  if (!/^[6-9]\d{9}$/.test(p)) return bad(c, 400, 'Please enter a valid 10-digit mobile number', { fields: { phone: 'Please enter a valid 10-digit mobile number' } });
  if (b.purpose === 'signup' && (await D.findCustomerByPhone(c.env, p))) return bad(c, 409, 'An account with this mobile number already exists — please log in.', { fields: { phone: 'An account with this mobile number already exists — please log in.' } });
  if (b.purpose === 'login' && !(await D.findCustomerByPhone(c.env, p))) return bad(c, 404, 'No account with this mobile number — please sign up.', { fields: { phone: 'No account with this mobile number — please sign up.' } });
  if (cfg.provider === 'msg91_widget' && cfg.widgetId && cfg.tokenAuth) {
    return c.json({ ok: true, mode: 'msg91_widget', widgetId: String(cfg.widgetId).trim(), tokenAuth: String(cfg.tokenAuth).trim() });
  }
  try {
    const { testOtp } = await sendOtp(c.env, p, cfg);
    return c.json({ ok: true, ...(testOtp ? { testOtp } : {}) });
  } catch (e) { return bad(c, 400, e.message); }
});
app.post('/api/account/verify-otp', async (c) => {
  if (await D.limited(c.env, `votp:${ip(c)}`, 25)) return bad(c, 429, 'Too many attempts — please wait a few minutes');
  const cfg = (await settingsOf(c.env)).accounts.otp;
  const b = await c.req.json().catch(() => ({}));
  const p = normPhone(b.phone);
  if (!/^[6-9]\d{9}$/.test(p)) return bad(c, 400, 'Please enter a valid 10-digit mobile number', { fields: { phone: 'Please enter a valid 10-digit mobile number' } });
  let errOtp = null;
  if (b.accessToken && cfg.provider === 'msg91_widget' && cfg.widgetId && cfg.tokenAuth) {
    errOtp = await verifyMsg91WidgetToken(b.accessToken, p, cfg);
  } else {
    errOtp = await checkOtp(c.env, p, b.otp);
  }
  if (errOtp) return bad(c, 400, errOtp, { fields: { otp: errOtp } });
  const phoneToken = sign(c.env, { role: 'phone_verify', phone: p, exp: Date.now() + 30 * 60000 });
  return c.json({ ok: true, phone: p, phoneToken });
});
app.post('/api/account/verify-phone', async (c) => {
  const cu = await customerFrom(c);
  if (!cu) return bad(c, 401, 'Please log in');
  const b = await c.req.json().catch(() => ({}));
  const p = normPhone(b.phone || cu.phone);
  if (!/^[6-9]\d{9}$/.test(p)) return bad(c, 400, 'Please enter a valid 10-digit mobile number');
  if (p !== cu.phone && (await D.findCustomerByPhone(c.env, p))) return bad(c, 409, 'This mobile number is already used by another account');
  if (!verifyPhoneToken(c.env, b.phoneToken, p)) {
    const errOtp = await checkOtp(c.env, p, b.otp);
    if (errOtp) return bad(c, 400, errOtp, { fields: { otp: errOtp } });
  }
  const updated = await D.updateCustomer(c.env, cu.id, { phone: p, phoneVerified: true });
  return c.json({ ok: true, customer: publicCustomer(updated) });
});
// log in: mobile + OTP OR mobile + password
app.post('/api/account/login', async (c) => {
  if (await D.limited(c.env, `login:${ip(c)}`, 15)) return bad(c, 429, 'Too many attempts — please wait a few minutes');
  const b = await c.req.json().catch(() => ({}));
  const p = normPhone(b.phone);
  if (!/^[6-9]\d{9}$/.test(p)) return bad(c, 400, 'Please enter a valid 10-digit mobile number', { fields: { phone: 'Please enter a valid 10-digit mobile number' } });
  const cu = await D.findCustomerByPhone(c.env, p);
  if (!cu) return bad(c, 401, 'No account with this mobile number — please sign up.', { fields: { phone: 'No account with this mobile number — please sign up.' } });
  const useOtp = b.mode === 'otp' || (!!b.otp && !b.password) || !!b.phoneToken;
  let patch = { lastLoginAt: new Date().toISOString() };
  if (useOtp) {
    if (!verifyPhoneToken(c.env, b.phoneToken, p)) {
      const errOtp = await checkOtp(c.env, p, b.otp);
      if (errOtp) return bad(c, 401, errOtp, { fields: { otp: errOtp } });
    }
    patch.phoneVerified = true;
  } else {
    const pw = String(b.password || '');
    if (!cu.passwordHash) return bad(c, 401, 'No password set on this account yet — please log in with OTP.', { fields: { password: 'Log in with OTP to verify and set a password.' } });
    if (!pw || !check(pw, cu.passwordHash)) return bad(c, 401, 'Incorrect mobile number or password', { fields: { password: 'Incorrect password' } });
  }
  const next = await D.updateCustomer(c.env, cu.id, patch);
  await D.logActivity(c.env, cu.id, 'login');
  return c.json({ token: customerToken(c.env, next), customer: publicCustomer(next) });
});
app.get('/api/account/me', async (c) => {
  const cu = await customerFrom(c);
  if (!cu) return bad(c, 401, 'Please log in');
  return c.json({ customer: publicCustomer(cu), orders: (await D.ordersOf(c.env, cu.id)).map(publicOrderWithId) });
});
app.put('/api/account/me', async (c) => {
  const cu = await customerFrom(c);
  if (!cu) return bad(c, 401, 'Please log in');
  const b = await c.req.json().catch(() => ({}));
  const patch = {};
  if (b.name !== undefined) {
    const name = String(b.name || '').trim();
    if (name.length < 2) return bad(c, 400, 'Please enter your full name');
    patch.name = name.slice(0, 80);
  }
  if (b.email !== undefined) {
    const email = normEmail(b.email);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return bad(c, 400, 'Please enter a valid email');
    if (email !== cu.email && (await D.findCustomerByEmail(c.env, email))) return bad(c, 409, 'This email is already used by another account');
    patch.email = email;
  }
  if (b.password !== undefined && String(b.password) !== '') {
    const pw = String(b.password);
    if (pw.length < 6) return bad(c, 400, 'Password must be at least 6 characters');
    patch.passwordHash = hash(pw);
  }
  if (b.phoneToken && b.phone) {
    const p = normPhone(b.phone);
    if (!verifyPhoneToken(c.env, b.phoneToken, p)) return bad(c, 400, 'Mobile verification expired — please verify again');
    if (p !== cu.phone && (await D.findCustomerByPhone(c.env, p))) return bad(c, 409, 'This mobile number is already used by another account');
    patch.phone = p;
    patch.phoneVerified = true;
  }
  return c.json({ customer: publicCustomer(await D.updateCustomer(c.env, cu.id, patch)) });
});
app.post('/api/account/addresses', async (c) => {
  const cu = await customerFrom(c);
  if (!cu) return bad(c, 401, 'Please log in');
  const b = await c.req.json().catch(() => ({}));
  const list = Array.isArray(cu.addresses) ? cu.addresses : [];
  if (list.length >= 10) return bad(c, 400, 'You can save up to 10 addresses');
  const { address, errors } = validateAddress({ name: b.name || cu.name, phone: b.phone || cu.phone, line1: b.line1, line2: b.line2, city: b.city, state: b.state, pincode: b.pincode });
  if (Object.keys(errors).length) return bad(c, 400, Object.values(errors)[0], { fields: errors });
  const phoneOk = (address.phone === cu.phone && cu.phoneVerified) || verifyPhoneToken(c.env, b.phoneToken, address.phone);
  if (!phoneOk) return bad(c, 400, 'Please verify this mobile number with OTP', { fields: { phone: 'Please verify this mobile number with OTP' } });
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
  return c.json({ customer: publicCustomer(await D.updateCustomer(c.env, cu.id, { addresses: next })) });
});
app.put('/api/account/addresses/:id', async (c) => {
  const cu = await customerFrom(c);
  if (!cu) return bad(c, 401, 'Please log in');
  const list = Array.isArray(cu.addresses) ? cu.addresses : [];
  const prev = list.find((x) => x.id === c.req.param('id'));
  if (!prev) return bad(c, 404, 'Address not found');
  const b = await c.req.json().catch(() => ({}));
  const { address, errors } = validateAddress({ name: b.name || prev.name, phone: b.phone || prev.phone, line1: b.line1, line2: b.line2, city: b.city, state: b.state, pincode: b.pincode });
  if (Object.keys(errors).length) return bad(c, 400, Object.values(errors)[0], { fields: errors });
  const phoneOk = (address.phone === prev.phone && prev.phoneVerified) || (address.phone === cu.phone && cu.phoneVerified) || verifyPhoneToken(c.env, b.phoneToken, address.phone);
  if (!phoneOk) return bad(c, 400, 'Please verify this mobile number with OTP', { fields: { phone: 'Please verify this mobile number with OTP' } });
  const isDefault = b.isDefault !== undefined ? !!b.isDefault : !!prev.isDefault;
  const next = list.map((x) => {
    if (x.id !== prev.id) return isDefault ? { ...x, isDefault: false } : x;
    return { ...x, label: String(b.label || prev.label || 'Home').trim().slice(0, 30) || 'Home', name: address.recipientName, phone: address.phone, phoneVerified: true, line1: address.line1, line2: address.line2, city: address.city, state: address.state, pincode: address.pincode, isDefault };
  });
  return c.json({ customer: publicCustomer(await D.updateCustomer(c.env, cu.id, { addresses: next })) });
});
app.delete('/api/account/addresses/:id', async (c) => {
  const cu = await customerFrom(c);
  if (!cu) return bad(c, 401, 'Please log in');
  const list = Array.isArray(cu.addresses) ? cu.addresses : [];
  const next = list.filter((x) => x.id !== c.req.param('id'));
  if (next.length && !next.some((x) => x.isDefault)) next[0] = { ...next[0], isDefault: true };
  return c.json({ customer: publicCustomer(await D.updateCustomer(c.env, cu.id, { addresses: next })) });
});

/* ---------------- saved bag + wish list ---------------- */
const toLine = (x) => ({ key: x.variantId, productId: x.productId, slug: x.slug, name: x.name, variantId: x.variantId, options: x.options, price: x.price, prices: x.prices || null, image: x.image, qty: x.qty });
const cartView = async (env, id) => (await D.cartOf(env, id)).map(toLine);
const wishView = async (env, id) => (await D.wishlistOf(env, id)).map((w) => w.slug);

app.get('/api/account/cart', async (c) => {
  const cu = await customerFrom(c);
  if (!cu) return bad(c, 401, 'Please log in');
  return c.json({ items: await cartView(c.env, cu.id), wishlist: await wishView(c.env, cu.id) });
});
// the browser sends the whole bag; names and prices are taken from the catalogue, only changes are written + logged
app.put('/api/account/cart', async (c) => {
  const cu = await customerFrom(c);
  if (!cu) return bad(c, 401, 'Please log in to add to your bag', { needAccount: true });
  const items = (await c.req.json().catch(() => ({}))).items;
  const products = await D.getProducts(c.env);
  const t = new Date().toISOString();
  const want = new Map();
  for (const it of (Array.isArray(items) ? items : []).slice(0, 50)) {
    const p = products.find((x) => x.variants?.some((v) => v.id === it.variantId));
    const v = p?.variants.find((x) => x.id === it.variantId);
    if (p && v) want.set(v.id, { p, v, qty: Math.max(1, Math.min(10, Math.floor(Number(it.qty) || 1))) });
  }
  const have = new Map((await D.cartOf(c.env, cu.id)).map((x) => [x.variantId, x]));
  const st = [];
  for (const [vid, { p, v, qty }] of want) {
    const old = have.get(vid);
    if (old && old.qty === qty) continue;
    st.push(D.cartRow(c.env, { customerId: cu.id, variantId: vid, productId: p.id, slug: p.slug, name: p.name, options: v.options, sku: v.sku || '', price: Number(v.price ?? p.price), prices: v.prices || null, image: variantImage(p, v), qty, addedAt: old?.addedAt || t, updatedAt: t }));
    st.push(D.activityRow(c.env, cu.id, old ? 'cart_qty' : 'cart_add', { slug: p.slug, variantId: vid, name: p.name, qty, detail: Object.values(v.options || {}).join(' · ') }));
  }
  for (const [vid, old] of have) {
    if (want.has(vid)) continue;
    st.push(D.cartDelete(c.env, cu.id, vid));
    st.push(D.activityRow(c.env, cu.id, 'cart_remove', { slug: old.slug, variantId: vid, name: old.name, qty: old.qty, detail: Object.values(old.options || {}).join(' · ') }));
  }
  if (st.length) await c.env.DB.batch(st);
  return c.json({ items: await cartView(c.env, cu.id) });
});
app.put('/api/account/wishlist', async (c) => {
  const cu = await customerFrom(c);
  if (!cu) return bad(c, 401, 'Please log in to save to your wish list', { needAccount: true });
  const slugs = (await c.req.json().catch(() => ({}))).slugs;
  const products = await D.getProducts(c.env);
  const want = [...new Set((Array.isArray(slugs) ? slugs : []).map(String))].slice(0, 100).filter((s) => products.some((p) => p.slug === s));
  const have = new Map((await D.wishlistOf(c.env, cu.id)).map((w) => [w.slug, w]));
  const st = [];
  want.forEach((slug, i) => {
    if (have.has(slug)) return;
    const p = products.find((x) => x.slug === slug);
    st.push(D.wishRow(c.env, { customerId: cu.id, slug, productId: p.id, name: p.name, price: Number(p.price), image: p.media?.[0]?.url || '', addedAt: new Date(Date.now() + i).toISOString() }));
    st.push(D.activityRow(c.env, cu.id, 'wish_add', { slug, name: p.name }));
  });
  for (const [slug, old] of have) {
    if (want.includes(slug)) continue;
    st.push(D.wishDelete(c.env, cu.id, slug));
    st.push(D.activityRow(c.env, cu.id, 'wish_remove', { slug, name: old.name }));
  }
  if (st.length) await c.env.DB.batch(st);
  return c.json({ wishlist: await wishView(c.env, cu.id) });
});

/* ---------------- admin: customers, bags, history ---------------- */
async function shoppersOverview(env) {
  const customers = new Map((await D.getCustomers(env)).map((x) => [x.id, x]));
  const people = new Map();
  const person = (id) => {
    if (!people.has(id)) {
      const x = customers.get(id) || {};
      people.set(id, { customerId: id, name: x.name || '(deleted account)', email: x.email || '', phone: x.phone || '', joined: x.createdAt || null, cart: [], wishlist: [], cartValue: 0, lastActivity: null });
    }
    return people.get(id);
  };
  const later = (a, b) => (!a || String(b) > String(a) ? b : a);
  for (const x of await D.allCarts(env)) {
    const pp = person(x.customerId);
    pp.cart.push({ slug: x.slug, name: x.name, options: x.options, qty: x.qty, price: x.price, image: x.image, addedAt: x.addedAt, updatedAt: x.updatedAt });
    pp.cartValue += x.price * x.qty;
    pp.lastActivity = later(pp.lastActivity, x.updatedAt);
  }
  for (const w of await D.allWishlists(env)) {
    const pp = person(w.customerId);
    pp.wishlist.push({ slug: w.slug, name: w.name, price: w.price, image: w.image, addedAt: w.addedAt });
    pp.lastActivity = later(pp.lastActivity, w.addedAt);
  }
  const popular = new Map();
  for (const pp of people.values()) {
    for (const x of pp.cart) { const p = popular.get(x.slug) || { slug: x.slug, name: x.name, image: x.image, inCarts: 0, inWishlists: 0 }; p.inCarts += 1; popular.set(x.slug, p); }
    for (const w of pp.wishlist) { const p = popular.get(w.slug) || { slug: w.slug, name: w.name, image: w.image, inCarts: 0, inWishlists: 0 }; p.inWishlists += 1; popular.set(w.slug, p); }
  }
  return {
    shoppers: [...people.values()].sort((a, b) => String(b.lastActivity).localeCompare(String(a.lastActivity))),
    popular: [...popular.values()].sort((a, b) => b.inCarts + b.inWishlists - (a.inCarts + a.inWishlists)),
  };
}
app.get('/api/admin/customers', requireAdmin, async (c) => {
  const [orders, customers, subs, { shoppers }] = await Promise.all([D.getOrders(c.env), D.getCustomers(c.env), D.getSubscribers(c.env), shoppersOverview(c.env)]);
  const byId = new Map(shoppers.map((s) => [s.customerId, s]));
  const cById = new Map(customers.map((x) => [x.id, x]));
  const cByEmail = new Map(customers.map((x) => [x.email, x]));
  return c.json({
    customers: customers.map((cu) => {
      const mine = orders.filter((o) => o.customerId === cu.id);
      const s = byId.get(cu.id);
      return { ...cu, orders: mine.length, spent: mine.filter((o) => !['cancelled', 'refunded', 'payment_failed', 'pending_payment'].includes(o.status)).reduce((sum, o) => sum + o.total, 0),
        lastOrderAt: mine[0]?.createdAt || null, inCart: s?.cart.length || 0, cartValue: s?.cartValue || 0, inWishlist: s?.wishlist.length || 0,
        subscribed: subs.some((x) => x.email === cu.email && x.status === 'subscribed') };
    }),
    subscribers: subs.map((s) => { const cu = (s.customerId && cById.get(s.customerId)) || cByEmail.get(s.email); return { ...s, name: cu?.name || '', phone: cu?.phone || '', customerId: cu?.id || null }; }),
  });
});
app.get('/api/admin/shoppers', requireAdmin, async (c) => c.json(await shoppersOverview(c.env)));
app.get('/api/admin/activity', requireAdmin, async (c) => {
  const list = await D.getActivity(c.env, { customerId: c.req.query('customer') || undefined, limit: Math.min(2000, Number(c.req.query('limit')) || 300) });
  const names = new Map((await D.getCustomers(c.env)).map((x) => [x.id, x]));
  return c.json(list.map((r) => { const cu = names.get(r.customer_id); return { ...r, customer: cu ? { name: cu.name, email: cu.email, phone: cu.phone } : null }; }));
});

/* ================= content pages, contact, tracking, newsletter ================= */
app.get('/api/pages', async (c) => c.json((await D.getPages(c.env)).map(({ slug, title, showInFooter }) => ({ slug, title, showInFooter }))));
app.get('/api/pages/:slug', async (c) => {
  const p = (await D.getPages(c.env)).find((x) => x.slug === c.req.param('slug'));
  return p ? c.json(p) : bad(c, 404, 'Page not found');
});
app.get('/api/admin/pages', requireAdmin, async (c) => c.json(await D.getPages(c.env)));
app.put('/api/admin/pages', requireAdmin, async (c) => {
  const list = await c.req.json().catch(() => null);
  if (!Array.isArray(list)) return bad(c, 400, 'Expected a list');
  const RESERVED = ['shop', 'product', 'category', 'cart', 'checkout', 'order', 'account', 'wishlist', 'admin', 'api', 'uploads'];
  const seen = new Set();
  for (const p of list) {
    p.slug = slugify(p.slug || p.title);
    if (!p.slug || RESERVED.includes(p.slug)) return bad(c, 400, `“${p.slug || '(empty)'}” cannot be used as a page address`);
    if (seen.has(p.slug)) return bad(c, 400, `Two pages use the address /${p.slug}`);
    seen.add(p.slug);
  }
  await D.savePages(c.env, list);
  return c.json({ ok: true });
});

app.post('/api/contact', async (c) => {
  if (await D.limited(c.env, `contact:${ip(c)}`, 6)) return bad(c, 429, 'Please wait a little before sending another message');
  const r = cleanMessage(await c.req.json().catch(() => ({})));
  if (r.errors) return bad(c, 400, 'Please check the form', { fields: r.errors });
  await D.insertMessage(c.env, r.msg);
  return c.json({ ok: true });
});
app.get('/api/admin/messages', requireAdmin, async (c) => c.json(await D.getMessages(c.env)));
app.put('/api/admin/messages/:id', requireAdmin, async (c) => c.json((await D.updateMessage(c.env, c.req.param('id'), { read: !!(await c.req.json().catch(() => ({}))).read })) || {}));
app.delete('/api/admin/messages/:id', requireAdmin, async (c) => { await D.deleteMessage(c.env, c.req.param('id')); return c.json({ ok: true }); });

app.post('/api/track', async (c) => {
  if (await D.limited(c.env, `track:${ip(c)}`, 20)) return bad(c, 429, 'Too many attempts — please try later');
  const b = await c.req.json().catch(() => ({}));
  const o = await D.findOrderByNumber(c.env, String(b.number || '').trim().toUpperCase().replace(/^#/, ''));
  if (!o || o.customer.email !== normEmail(b.email)) return bad(c, 404, 'We could not find an order with this number and email');
  return c.json({ number: o.number, createdAt: o.createdAt, status: o.status, tracking: o.tracking || '', history: o.history || [],
    lines: o.lines.map((l) => ({ name: l.name, options: l.options, qty: l.qty, image: l.image })) });
});

app.post('/api/newsletter', async (c) => {
  if (await D.limited(c.env, `nl:${ip(c)}`, 10)) return bad(c, 429, 'Please try again later');
  const b = await c.req.json().catch(() => ({}));
  const e = normEmail(b.email);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return bad(c, 400, 'Please enter a valid email');
  const signed = await customerFrom(c);
  const cu = signed || (await D.findCustomerByEmail(c.env, e));
  const old = await D.findSubscriber(c.env, e);
  if (!old) {
    await D.saveSubscriber(c.env, { email: e, source: String(b.source || 'home').slice(0, 60), customerId: cu?.id || null, status: 'subscribed', at: new Date().toISOString() });
    await D.logActivity(c.env, cu?.id || null, 'newsletter', { detail: e });
  } else if (old.status !== 'subscribed' || (!old.customerId && cu)) {
    await D.saveSubscriber(c.env, { ...old, status: 'subscribed', customerId: old.customerId || cu?.id || null });
  }
  return c.json({ ok: true });
});

/* ================= home page + settings ================= */
app.get('/api/home', async (c) => c.json(await homeOf(c.env)));
app.put('/api/home', requireAdmin, async (c) => {
  const data = await c.req.json().catch(() => null);
  if (!data || typeof data !== 'object' || !Array.isArray(data.sections)) return bad(c, 400, 'Invalid content');
  const current = await homeOf(c.env);
  if (data._version && current._version && data._version !== current._version) return bad(c, 409, 'The home page was changed somewhere else after you opened this page. Reload to get the latest version, then make your change again.');
  data._version = Date.now();
  await D.setDoc(c.env, 'home', data, { keepHistory: true });
  return c.json({ ok: true, savedAt: new Date().toISOString(), _version: data._version });
});
app.get('/api/settings', async (c) => c.json(publicSettings(await settingsOf(c.env))));
app.get('/api/admin/settings', requireAdmin, async (c) => c.json(maskedSettings(await settingsOf(c.env))));
app.put('/api/admin/settings', requireAdmin, async (c) => {
  const incoming = await c.req.json().catch(() => null);
  if (!incoming || typeof incoming !== 'object') return bad(c, 400, 'Invalid settings');
  const next = applyAdminSettings(await settingsOf(c.env), incoming);
  if (next?.stale) return bad(c, 409, 'These settings were changed somewhere else after you opened this page. Reload to get the latest version, then make your change again.');
  await D.setDoc(c.env, 'settings', next, { keepHistory: true });
  return c.json(maskedSettings(next));
});

/* ---------------- Instagram feed ---------------- */
let igCache = { at: 0, data: null };
app.get('/api/instagram', async (c) => {
  const { accessToken, cacheMinutes } = (await settingsOf(c.env)).instagram;
  if (!accessToken) return c.json({ connected: false, posts: [] });
  if (igCache.data && Date.now() - igCache.at < (cacheMinutes || 60) * 60000) return c.json(igCache.data);
  try {
    const r = await fetch(`https://graph.instagram.com/me/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp&limit=24&access_token=${encodeURIComponent(accessToken)}`);
    const d = await r.json();
    if (!r.ok) throw new Error(d?.error?.message || 'Instagram error');
    igCache = { at: Date.now(), data: { connected: true, posts: (d.data || []).map((p) => ({ id: p.id, image: p.media_type === 'VIDEO' ? p.thumbnail_url : p.media_url, link: p.permalink, caption: p.caption || '', video: p.media_type === 'VIDEO' })) } };
    return c.json(igCache.data);
  } catch (e) { return c.json({ connected: false, error: e.message, posts: igCache.data?.posts || [] }); }
});

/* ================= cart, checkout, Razorpay ================= */
const visibleProducts = async (c) => {
  const all = await D.getProducts(c.env);
  return all.filter((p) => p.status === 'active' || (c.req.query('preview') && isAdmin(c)));
};
app.post('/api/cart/quote', async (c) => c.json(priceCart(await D.getProducts(c.env), (await c.req.json().catch(() => ({}))).items, await settingsOf(c.env))));

const safeEqual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
async function markPaid(env, order, payment) {
  if (!(await D.claimPayment(env, order.id))) return D.findOrder(env, order.id); // already paid
  const o = await D.findOrder(env, order.id);
  o.status = 'confirmed';
  o.payment = { ...o.payment, status: 'paid', ...payment, paidAt: new Date().toISOString() };
  o.history = [...(o.history || []), { at: new Date().toISOString(), status: 'confirmed' }];
  if (!o.stockReduced) { await D.lowerStock(env, o.lines); o.stockReduced = true; }
  await D.writeOrder(env, o);
  await D.logActivity(env, o.customerId, 'paid', { detail: `${o.number} · ₹${o.total}` });
  return o;
}
async function updateOrder(env, id, patch) {
  const o = await D.findOrder(env, id);
  if (!o) return null;
  const next = { ...o, ...patch };
  if (patch.status && patch.status !== o.status) next.history = [...(o.history || []), { at: new Date().toISOString(), status: patch.status }];
  return D.writeOrder(env, next);
}

app.post('/api/checkout', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  let account = await customerFrom(c);
  if (!account) return bad(c, 401, 'Please create an account or log in to place your order', { needAccount: true });
  if (!account.phoneVerified) {
    if (verifyPhoneToken(c.env, b.accountPhoneToken, account.phone)) account = await D.updateCustomer(c.env, account.id, { phoneVerified: true });
    else return bad(c, 400, 'Please verify your mobile number with OTP before placing your order', { fields: { accountPhone: 'Verify your mobile number' } });
  }
  const settings = await settingsOf(c.env);
  const cart = priceCart(await D.getProducts(c.env), b.items, settings);
  if (!cart.lines.length) return bad(c, 400, 'Your bag is empty');
  if (cart.problems.length) return bad(c, 409, 'Some pieces in your bag changed', { problems: cart.problems, cart });
  const { customer, address: billing, errors } = validateCustomer({ name: b.customer?.name || account.name, email: account.email, phone: account.phone }, b.billingAddress || b.address);
  let shipping = { ...billing, recipientName: customer.name, phone: account.phone, phoneVerified: true };
  if (b.differentShipping) {
    const sh = validateAddress(b.shippingAddress || {}, 'ship');
    Object.assign(errors, sh.errors);
    const shipPhoneVerified = (sh.address.phone === account.phone && account.phoneVerified)
      || (Array.isArray(account.addresses) && account.addresses.some((x) => x.phone === sh.address.phone && x.phoneVerified))
      || verifyPhoneToken(c.env, b.shippingPhoneToken, sh.address.phone);
    if (!sh.errors.shipPhone && !shipPhoneVerified) {
      errors.shipPhone = 'Please verify the shipping mobile number with OTP';
    }
    shipping = { ...sh.address, phoneVerified: true };
  }
  if (Object.keys(errors).length) return bad(c, 400, 'Please check your details', { fields: errors });
  const rz = settings.payments.razorpay;
  const method = b.paymentMethod === 'cod' ? 'cod' : 'razorpay';
  if (method === 'cod' && !settings.payments.cod.enabled) return bad(c, 400, 'Cash on delivery is not available');
  if (method === 'razorpay' && !(rz.enabled && rz.keyId && rz.keySecret)) return bad(c, 400, 'Online payment is not set up yet. Please contact us to complete your order.');

  const t = new Date().toISOString();
  let order = await D.insertOrder(c.env, {
    id: crypto.randomUUID(), accessToken: crypto.randomBytes(16).toString('hex'), createdAt: t,
    status: method === 'cod' ? 'confirmed' : 'pending_payment', paymentMethod: method,
    payment: { status: method === 'cod' ? 'due_on_delivery' : 'pending' },
    customerId: account.id, customer, address: shipping,
    ...(b.differentShipping ? { differentShipping: true, billingAddress: billing } : { differentShipping: false }),
    note: String(b.note ?? '').trim().slice(0, 500),
    lines: cart.lines.map(({ stock, ...l }) => l), subtotal: cart.subtotal, shipping: cart.shipping, total: cart.total, currency: 'INR',
    history: [{ at: t, status: method === 'cod' ? 'confirmed' : 'pending_payment' }],
  });
  // the pieces bought leave the saved bag
  await c.env.DB.batch(cart.lines.map((l) => D.cartDelete(c.env, account.id, l.variantId)));
  await D.logActivity(c.env, account.id, 'order', { detail: `${order.number} · ₹${order.total} · ${method}` });
  if (method === 'cod') {
    await D.lowerStock(c.env, order.lines);
    order = await updateOrder(c.env, order.id, { stockReduced: true });
    return c.json({ orderId: order.id, number: order.number, token: order.accessToken, method });
  }
  try {
    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + btoa(`${rz.keyId}:${rz.keySecret}`) },
      body: JSON.stringify({ amount: Math.round(order.total * 100), currency: 'INR', receipt: order.number, notes: { order_id: order.id } }),
    });
    const rzOrder = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(rzOrder?.error?.description || 'Could not start the payment');
    await updateOrder(c.env, order.id, { payment: { ...order.payment, razorpayOrderId: rzOrder.id } });
    return c.json({
      orderId: order.id, number: order.number, token: order.accessToken, method,
      razorpay: { key: rz.keyId, orderId: rzOrder.id, amount: rzOrder.amount, currency: 'INR', name: settings.store.name, color: rz.brandColor, prefill: { name: customer.name, email: customer.email, contact: customer.phone } },
    });
  } catch (e) {
    await updateOrder(c.env, order.id, { status: 'payment_failed', payment: { status: 'failed', error: e.message } });
    return bad(c, 502, e.message);
  }
});
app.post('/api/checkout/verify', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const order = await D.findOrder(c.env, b.orderId);
  if (!order || order.accessToken !== b.token) return bad(c, 404, 'Order not found');
  const { keySecret } = (await settingsOf(c.env)).payments.razorpay;
  const expected = crypto.createHmac('sha256', keySecret).update(`${b.razorpay_order_id}|${b.razorpay_payment_id}`).digest('hex');
  if (b.razorpay_order_id !== order.payment?.razorpayOrderId || !safeEqual(expected, b.razorpay_signature || '')) {
    if (order.payment?.status !== 'paid') await updateOrder(c.env, order.id, { status: 'payment_failed', payment: { ...order.payment, status: 'failed', error: 'Signature mismatch' } });
    return bad(c, 400, 'We could not verify your payment. If money was deducted, please contact us.');
  }
  const paid = await markPaid(c.env, order, { razorpayPaymentId: b.razorpay_payment_id, via: 'checkout' });
  return c.json({ ok: true, number: paid.number });
});
app.post('/api/razorpay/webhook', async (c) => {
  const raw = await c.req.text();
  const { webhookSecret } = (await settingsOf(c.env)).payments.razorpay;
  const expected = webhookSecret && crypto.createHmac('sha256', webhookSecret).update(raw).digest('hex');
  if (!webhookSecret || !safeEqual(expected, c.req.header('x-razorpay-signature') || '')) return bad(c, 400, 'Invalid signature');
  const event = JSON.parse(raw);
  const pay = event.payload?.payment?.entity;
  const order = await D.findOrderByRazorpay(c.env, pay?.order_id || event.payload?.order?.entity?.id || '');
  if (order) {
    if (event.event === 'payment.captured' || event.event === 'order.paid') await markPaid(c.env, order, { razorpayPaymentId: pay?.id, method: pay?.method, via: 'webhook' });
    if (event.event === 'payment.failed' && order.payment?.status !== 'paid') await updateOrder(c.env, order.id, { status: 'payment_failed', payment: { ...order.payment, status: 'failed', error: pay?.error_description } });
  }
  return c.json({ ok: true });
});
app.get('/api/orders/track', async (c) => {
  const raw = String(c.req.query('number') || '').trim().replace(/^#/, '').toUpperCase();
  if (!raw) return bad(c, 400, 'Please enter an order number (e.g. LEON-1001)');
  const normalized = /^\d+$/.test(raw) ? `LEON-${raw}` : raw;
  let o = await D.findOrderByNumber(c.env, raw);
  if (!o && normalized !== raw) o = await D.findOrderByNumber(c.env, normalized);
  if (!o) return bad(c, 404, 'No order found with this order number');
  const cu = await customerFrom(c);
  if (cu && o.customerId === cu.id) return c.json(publicOrderWithId(o));
  const ph = normPhone(c.req.query('phone'));
  if (ph && (ph === normPhone(o.customer.phone) || ph === normPhone(o.address?.phone))) return c.json(publicOrder(o));
  return bad(c, 403, 'Please enter the mobile number used on this order to view tracking');
});
app.get('/api/orders/:id', async (c) => {
  const o = await D.findOrder(c.env, c.req.param('id'));
  if (!o || o.accessToken !== c.req.query('token')) return bad(c, 404, 'Order not found');
  return c.json(publicOrder(o));
});
app.get('/api/admin/orders', requireAdmin, async (c) => c.json((await D.getOrders(c.env)).map(({ accessToken, ...o }) => o)));
app.put('/api/admin/orders/:id', requireAdmin, async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const patch = {};
  if (b.status) { if (!ORDER_STATUSES.includes(b.status)) return bad(c, 400, 'Unknown status'); patch.status = b.status; }
  if (typeof b.adminNote === 'string') patch.adminNote = b.adminNote.slice(0, 2000);
  if (typeof b.tracking === 'string') patch.tracking = b.tracking.slice(0, 200);
  const o = await updateOrder(c.env, c.req.param('id'), patch);
  if (!o) return bad(c, 404, 'Order not found');
  const { accessToken, ...rest } = o;
  return c.json(rest);
});

/* ================= catalogue ================= */
app.get('/api/categories', async (c) => c.json(await D.getCategories(c.env), 200, { 'Cache-Control': 'no-store' }));
app.get('/api/menu-categories', async (c) => c.json(menuCategories(await D.getProducts(c.env), await D.getCategories(c.env)), 200, { 'Cache-Control': 'no-store' }));
app.put('/api/categories', requireAdmin, async (c) => {
  const list = await c.req.json().catch(() => null);
  if (!Array.isArray(list)) return bad(c, 400, 'Expected a list');
  await D.saveCategories(c.env, list.map((x) => ({ ...x, slug: slugify(x.slug || x.name) })));
  return c.json({ ok: true });
});
app.get('/api/products', async (c) => c.json(listProducts(await visibleProducts(c), c.req.query(), await settingsOf(c.env))));
app.get('/api/product-stories', async (c) => {
  const list = await visibleProducts(c);
  const stories = list
    .filter((p) => p.story && String(p.story).trim())
    .map((p) => ({ id: p.id, slug: p.slug, name: p.name, collection: p.collection || '', story: String(p.story).trim() }));
  return c.json({ stories });
});
app.get('/api/products/:slug', async (c) => {
  const d = productDetail(await visibleProducts(c), await D.getCategories(c.env), c.req.param('slug'), await settingsOf(c.env));
  return d ? c.json(d) : bad(c, 404, 'Product not found');
});
app.get('/api/admin/products', requireAdmin, async (c) => c.json(await D.getProducts(c.env)));
app.put('/api/admin/products/:id', requireAdmin, async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const p = { ...body, slug: slugify(body?.slug || body?.name) };
  const err = validateProduct(p);
  if (err) return bad(c, 400, err);
  const list = await D.getProducts(c.env);
  const id = c.req.param('id');
  if (list.some((x) => x.slug === p.slug && x.id !== id)) return bad(c, 400, 'Another product already uses this URL slug');
  const old = list.find((x) => x.id === id);
  const saved = { ...p, id: old ? old.id : p.id || p.slug, updatedAt: new Date().toISOString(), createdAt: p.createdAt || new Date().toISOString() };
  await D.saveProduct(c.env, saved);
  return c.json(saved);
});
app.delete('/api/admin/products/:id', requireAdmin, async (c) => { await D.deleteProduct(c.env, c.req.param('id')); return c.json({ ok: true }); });

/* ================= media: photos, videos, 3D ================= */
const TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif', gif: 'image/gif', svg: 'image/svg+xml', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', glb: 'model/gltf-binary', gltf: 'model/gltf+json', woff: 'font/woff', woff2: 'font/woff2' };
const ALLOWED = /\.(jpe?g|png|webp|avif|gif|svg|mp4|webm|mov|glb|gltf|woff2?)$/i;
const typeOf = (name) => TYPES[String(name).split('.').pop().toLowerCase()] || 'application/octet-stream';

// /uploads/<file>?w=1080 → the 1080px WebP made for it (uploads from the admin first, then the built-in ones)
app.get('/uploads/*', async (c) => {
  const url = new URL(c.req.url);
  const rel = decodeURIComponent(url.pathname.slice('/uploads/'.length));
  if (!rel || rel.includes('..')) return c.notFound();
  const cache = caches.default;
  // photos never change under the same name (uploads get new names), so one cache key per URL is enough
  const cacheKey = new Request(`${url.origin}${url.pathname}?${url.searchParams.toString()}`);
  const hit = await cache.match(cacheKey);
  if (hit) return hit;
  let res = null;
  // /uploads/_w/<width>/<file>.webp is normally a static file; it only reaches the Worker for photos uploaded after the last deploy
  const sizedPath = rel.match(/^_w\/(\d+)\/(.+)\.webp$/);
  if (sizedPath) {
    const width = Number(sizedPath[1]), orig = sizedPath[2];
    const st = await c.env.ASSETS.fetch(new URL(url.pathname, url));
    if (st.ok) {
      res = new Response(st.body, { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable', 'Access-Control-Allow-Origin': '*' } });
      c.executionCtx.waitUntil(cache.put(cacheKey, res.clone()));
      return res;
    }
    let kv = await c.env.MEDIA.get(`sizes/${width}/${orig}`, 'arrayBuffer');
    for (const wd of [...WIDTHS].reverse()) { if (kv) break; if (wd < width) kv = await c.env.MEDIA.get(`sizes/${wd}/${orig}`, 'arrayBuffer'); }
    if (kv) res = new Response(kv, { headers: { 'Content-Type': 'image/webp' } });
    else {
      const f = await c.env.MEDIA.get(`files/${orig}`, 'arrayBuffer');
      if (f) res = new Response(f, { headers: { 'Content-Type': typeOf(orig) } });
      else {
        const a = await c.env.ASSETS.fetch(new URL(`/uploads/${orig}`, url));
        if (!a.ok) return c.notFound();
        res = new Response(a.body, { headers: { 'Content-Type': typeOf(orig) } });
      }
    }
    res.headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    res.headers.set('Access-Control-Allow-Origin', '*');
    c.executionCtx.waitUntil(cache.put(cacheKey, res.clone()));
    return res;
  }
  const w = Number(url.searchParams.get('w'));
  const raster = /\.(jpe?g|png|webp|avif)$/i.test(rel);
  if (w > 0 && raster) {
    const width = WIDTHS.find((x) => x >= w) || WIDTHS[WIDTHS.length - 1];
    const a = await c.env.ASSETS.fetch(new URL(`/uploads/_w/${width}/${rel}.webp`, url));
    if (a.ok) res = new Response(a.body, { headers: { 'Content-Type': 'image/webp' } });
    else {
      const kv = await c.env.MEDIA.get(`sizes/${width}/${rel}`, 'arrayBuffer');
      if (kv) res = new Response(kv, { headers: { 'Content-Type': 'image/webp' } });
    }
  }
  if (!res) {
    const a = await c.env.ASSETS.fetch(new URL(`/uploads/${rel}`, url));
    if (a.ok) res = new Response(a.body, { headers: { 'Content-Type': typeOf(rel) } });
    else {
      const kv = await c.env.MEDIA.get(`files/${rel}`, 'arrayBuffer');
      if (!kv) return c.notFound();
      res = new Response(kv, { headers: { 'Content-Type': typeOf(rel) } });
    }
  }
  res.headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  res.headers.set('Access-Control-Allow-Origin', '*');
  c.executionCtx.waitUntil(cache.put(cacheKey, res.clone()));
  return res;
});

// upload from the admin: the file, plus the smaller sizes the browser made (w480…w2560) and a video poster
app.post('/api/upload', requireAdmin, async (c) => {
  const form = await c.req.formData();
  const file = form.get('file');
  if (!file || typeof file === 'string' || !ALLOWED.test(file.name)) return bad(c, 400, 'File type not allowed');
  if (file.size > 25 * 1024 * 1024) return bad(c, 400, 'Files up to 25 MB can be uploaded — please make the video or file smaller first.');
  const ext = file.name.split('.').pop().toLowerCase();
  const base = file.name.slice(0, -(ext.length + 1)).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'file';
  const name = `${base}-${Date.now().toString(36)}.${ext}`;
  const t = new Date().toISOString();
  await c.env.MEDIA.put(`files/${name}`, await file.arrayBuffer());
  for (const wd of WIDTHS) {
    const s = form.get(`w${wd}`);
    if (s && typeof s !== 'string') await c.env.MEDIA.put(`sizes/${wd}/${name}`, await s.arrayBuffer());
  }
  const st = [D.mediaRow(c.env, { path: name, size: file.size, type: typeOf(name), createdAt: t })];
  let poster;
  const pf = form.get('poster');
  if (pf && typeof pf !== 'string') {
    const pname = `${base}-${Date.now().toString(36)}-poster.webp`;
    await c.env.MEDIA.put(`files/${pname}`, await pf.arrayBuffer());
    st.push(D.mediaRow(c.env, { path: pname, size: pf.size, type: 'image/webp', createdAt: t }));
    poster = `/uploads/${pname}`;
  }
  await c.env.DB.batch(st);
  return c.json({ url: `/uploads/${name}`, name, size: file.size, ...(poster ? { poster } : {}) });
});
app.get('/api/media', requireAdmin, async (c) => {
  const rows = await D.listMedia(c.env);
  const hidden = new Set(rows.filter((r) => r.deleted).map((r) => r.path));
  const uploaded = rows.filter((r) => !r.deleted).map((r) => ({ url: `/uploads/${r.path}`, name: r.path, size: r.size, mtime: Date.parse(r.created_at) }));
  const builtIn = builtinMedia.filter((m) => !hidden.has(m.name) && !uploaded.some((u) => u.name === m.name)).map((m) => ({ url: `/uploads/${m.name}`, name: m.name, size: m.size, mtime: m.mtime }));
  return c.json([...uploaded, ...builtIn].sort((a, b) => b.mtime - a.mtime));
});
app.delete('/api/media/*', requireAdmin, async (c) => {
  const rel = decodeURIComponent(new URL(c.req.url).pathname.slice('/api/media/'.length));
  if (!rel || rel.includes('..')) return bad(c, 400, 'Bad path');
  await c.env.MEDIA.delete(`files/${rel}`);
  await Promise.all(WIDTHS.map((wd) => c.env.MEDIA.delete(`sizes/${wd}/${rel}`)));
  // built-in files cannot be removed from the site bundle, so they are hidden from the library instead
  await D.mediaRow(c.env, { path: rel, deleted: true }).run();
  return c.json({ ok: true });
});

/* ---------------- admin menu badges ----------------
   orders: new orders since the admin last opened Orders · messages: unread messages
   customers: all customers · shoppers: new bag / wish-list adds since the admin last opened that page */
const BADGE_SECTIONS = ['orders', 'shoppers'];
app.get('/api/admin/badges', requireAdmin, async (c) => {
  const seen = (await D.getDoc(c.env, 'adminSeen')) || {};
  const since = (k) => seen[k] || '1970-01-01T00:00:00.000Z';
  const [o, m, cu, s] = await c.env.DB.batch([
    c.env.DB.prepare('SELECT COUNT(*) AS n FROM orders WHERE created_at > ?').bind(since('orders')),
    c.env.DB.prepare('SELECT COUNT(*) AS n FROM messages WHERE is_read = 0'),
    c.env.DB.prepare('SELECT COUNT(*) AS n FROM customers'),
    c.env.DB.prepare("SELECT COUNT(*) AS n FROM activity WHERE action IN ('cart_add','wish_add') AND at > ?").bind(since('shoppers')),
  ]);
  const n = (r) => r.results?.[0]?.n || 0;
  return c.json({ orders: n(o), messages: n(m), customers: n(cu), shoppers: n(s) });
});
app.post('/api/admin/badges/seen', requireAdmin, async (c) => {
  const { section } = await c.req.json().catch(() => ({}));
  if (!BADGE_SECTIONS.includes(section)) return bad(c, 400, 'Unknown section');
  const seen = (await D.getDoc(c.env, 'adminSeen')) || {};
  seen[section] = new Date().toISOString();
  await D.setDoc(c.env, 'adminSeen', seen);
  return c.json({ ok: true });
});

mountAnalytics(app, { requireAdmin });

/* ================= cookie card: remember "Allow cookies" per IP address ================= */
const ipHash = (c) => crypto.createHash('sha256').update(`consent|${c.req.header('cf-connecting-ip') || ''}|${c.env.TOKEN_SECRET}`).digest('hex').slice(0, 32);
const ipAllowed = async (c) => {
  if (!c.req.header('cf-connecting-ip')) return false;
  try {
    const r = await c.env.DB.prepare("SELECT 1 FROM consent_ips WHERE iph = ? AND at > datetime('now', '-180 days')").bind(ipHash(c)).first();
    return !!r;
  } catch { return false; }
};
app.post('/api/consent', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  if (b.choice !== 'all' || !c.req.header('cf-connecting-ip')) return c.json({ ok: true });
  await c.env.DB.prepare("INSERT INTO consent_ips (iph, at) VALUES (?, datetime('now')) ON CONFLICT(iph) DO UPDATE SET at = excluded.at").bind(ipHash(c)).run();
  return c.json({ ok: true });
});

app.all('/api/*', (c) => bad(c, 404, 'Not found'));

/* ================= search engines ================= */
app.get('/robots.txt', (c) => c.text(robotsTxt(), 200, { 'Cache-Control': 'public, max-age=3600' }));
app.get('/sitemap.xml', async (c) => {
  const [products, categories, pages] = await Promise.all([D.getProducts(c.env), D.getCategories(c.env), D.getPages(c.env)]);
  return c.body(sitemapXml({ products, categories, pages }), 200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
});

app.get('/llms.txt', async (c) => {
  const [settings, products, categories, pages] = await Promise.all([settingsOf(c.env), D.getProducts(c.env), D.getCategories(c.env), D.getPages(c.env)]);
  return c.body(llmsTxt({ settings, products, categories, pages }), 200, { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
});

/* ================= the React site ================= */
const esc = (v) => String(v).replace(/[&"<>]/g, (ch) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' }[ch]));
const safeJson = (v) => JSON.stringify(v).replace(/</g, '\\u003c');

app.get('*', async (c) => {
  const url = new URL(c.req.url);
  const path = url.pathname;
  // files (JS, CSS, fonts, icons…) come straight from the static assets
  if (/\.[a-z0-9]{2,5}$/i.test(path) || path.startsWith('/assets/') || path.startsWith('/fonts/')) return c.env.ASSETS.fetch(c.req.raw);

  const settings = await settingsOf(c.env);
  const pv = settings.preview || {};
  const shopPage = /^\/(shop|category|product)(\/|$)/.test(path);
  if (pv.homeOnly && path !== '/' && !/^\/admin(\/|$)/.test(path) && !(pv.openShop && shopPage)) return c.redirect('/', 302);

  const [tplRes, home, products, categories, pages] = await Promise.all([c.env.ASSETS.fetch(new URL('/', url)), homeOf(c.env), D.getProducts(c.env), D.getCategories(c.env), D.getPages(c.env)]);
  let html = await tplRes.text();
  // SEO: this page's own title, description, canonical, social cards and schema
  const seo = seoFor({ path, url, settings, home, products, categories, pages });
  html = html.replace(/<title>[^<]*<\/title>/, '').replace(/<meta name="description"[^>]*>/, '');
  html = html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />${seo.head}`);
  const ig = settings.integrations;
  const allowedIp = await ipAllowed(c);
  html = html.replace('</head>', `<script>window.__SETTINGS__=${safeJson(publicSettings(settings))};window.__CODE_INJECTED__=true${allowedIp ? ';window.__CONSENT_IP__=true' : ''}</script>${ig.headCode || ''}</head>`);
  html = html.replace(/<body([^>]*)>/, `<body$1>${ig.bodyStartCode || ''}`);
  html = html.replace('</body>', `${ig.bodyEndCode || ''}</body>`);

  // ship each page's data inside the HTML (keyed by its API URL) so it draws on the first trip
  const active = products.filter((p) => p.status === 'active');
  const pre = { '/api/menu-categories': menuCategories(products, categories), '/api/categories': categories };
  const links = [];
  const imgPreload = (u, widths, sizes) => {
    if (!u) return;
    if (/^\/uploads\/.+\.(jpe?g|png|webp|avif)$/i.test(u)) links.push(`<link rel="preload" as="image" imagesrcset="${widths.map((w) => `${esc(sizedUrl(u, w))} ${w}w`).join(', ')}" imagesizes="${sizes}" fetchpriority="high">`);
    else links.push(`<link rel="preload" as="image" href="${esc(u)}" fetchpriority="high">`);
  };
  const pm = path.match(/^\/product\/([^/]+)\/?$/);
  const cm = path.match(/^\/(?:shop|category\/([^/]+))\/?$/);
  if (pm) {
    const d = productDetail(active, categories, decodeURIComponent(pm[1]), settings);
    if (d) {
      pre[`/api/products/${encodeURIComponent(d.product.slug)}`] = d;
      imgPreload(d.product.media?.[0]?.url, [720, 1080, 1440, 1920], '(max-width: 1024px) 100vw, 50vw');
    }
  } else if (cm && !url.search) {
    const q = { sort: 'recommended', limit: '15', ...(cm[1] ? { category: decodeURIComponent(cm[1]) } : {}) };
    pre[`/api/products?${new URLSearchParams(Object.entries(q).sort(([a], [b]) => a.localeCompare(b)))}`] = listProducts(active, q, settings);
    const cat = cm[1] && categories.find((x) => x.slug === cm[1]);
    imgPreload(cat?.image || '/uploads/leon-banner-crafted-to-shine-v3.webp', WIDTHS, '(max-aspect-ratio: 8/3) 267vh, 100vw');
  }
  html = html.replace('</head>', `${links.join('')}<script>window.__PRELOAD__=${safeJson(pre)}</script></head>`);
  const head = [`<script>window.__HOME__=${safeJson(home)}</script>`];
  if (path === '/') {
    const hero = home.sections.find((s) => s.visible !== false);
    // the hero picture each screen actually shows (phones get their own image), at a sensible size
    const desk = hero?.poster || hero?.image;
    const phone = hero?.mobileImage || hero?.mobilePoster || desk;
    const pre = (u, widths, media) => (/^\/uploads\/.+\.(jpe?g|png|webp|avif)$/i.test(u || '')
      ? `<link rel="preload" as="image" imagesrcset="${widths.map((w) => `${esc(sizedUrl(u, w))} ${w}w`).join(', ')}" imagesizes="100vw" media="${media}" fetchpriority="high">`
      : u ? `<link rel="preload" as="image" href="${esc(u)}" media="${media}" fetchpriority="high">` : '');
    head.unshift(pre(desk, [1080, 1440, 1920, 2560], '(min-width: 768px)'), pre(phone, [480, 720, 1080], '(max-width: 767px)'));
  }
  html = html.replace('</head>', `${head.join('')}</head>`);
  // readable content for crawlers that don't run JavaScript (React replaces it)
  if (seo.status === 200 && !/^\/admin(\/|$)/.test(path)) html = html.replace('<div id="root"></div>', `<div id="root">${staticBody({ path, settings, home, products, categories, pages })}</div>`);
  return c.html(html, seo.status, { 'Cache-Control': 'no-cache' });
});

export default app;
