import crypto from 'node:crypto';
import { db, getDoc, setDoc, logActivity } from './db.js';

/* ---------- admin login (ID + password, changeable from the admin) ---------- */
const hash = (pw, salt = crypto.randomBytes(16).toString('hex')) => `${salt}:${crypto.scryptSync(pw, salt, 64).toString('hex')}`;
const check = (pw, stored) => {
  const [salt, h] = String(stored).split(':');
  if (!salt || !h) return false;
  const a = Buffer.from(h, 'hex'), b = crypto.scryptSync(pw, salt, 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

export const hashPassword = hash;
export const checkPassword = check;

export function getAdmin(envPassword) {
  return getDoc('admin') || { username: 'admin', password: hash(envPassword || 'change-me'), updatedAt: new Date().toISOString() };
}
// first start on a fresh database: store the admin login so it stays the same after restarts
export async function ensureAdmin(envPassword) {
  if (!getDoc('admin')) await setDoc('admin', getAdmin(envPassword));
}
export function verifyAdmin(username, password, envPassword) {
  const a = getAdmin(envPassword);
  return String(username || '').trim().toLowerCase() === a.username.toLowerCase() && check(String(password || ''), a.password);
}
export async function changeAdmin({ currentPassword, username, newPassword }, envPassword) {
  const a = getAdmin(envPassword);
  if (!check(String(currentPassword || ''), a.password)) return 'Current password is wrong';
  const u = String(username || a.username).trim();
  if (!/^[A-Za-z0-9@._-]{3,40}$/.test(u)) return 'Admin ID must be 3–40 letters, numbers or . _ - @';
  if (newPassword && String(newPassword).length < 6) return 'New password must be at least 6 characters';
  await setDoc('admin', { username: u, password: newPassword ? hash(String(newPassword)) : a.password, updatedAt: new Date().toISOString() });
  return null;
}
export const adminUsername = (envPassword) => getAdmin(envPassword).username;

/* ---------- customers ---------- */
export const getCustomers = () => db.customers.all();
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

export async function createCustomer({ name, email, phone, password, phoneVerified = false }) {
  const p = normPhone(phone), e = normEmail(email);
  if (db.customers.find((c) => c.phone === p)) return { error: 'An account with this mobile number already exists — please log in.', field: 'phone' };
  if (db.customers.find((c) => c.email === e)) return { error: 'An account with this email already exists — please log in.', field: 'email' };
  const now = new Date().toISOString();
  const c = {
    id: crypto.randomUUID(),
    name: String(name).trim().slice(0, 80),
    email: e,
    phone: p,
    ...(password ? { passwordHash: hash(String(password)) } : {}),
    phoneVerified: !!phoneVerified,
    createdAt: now,
    lastLoginAt: now,
  };
  try { await db.customers.upsert(c); }
  catch (err) { if (err.code === 'ER_DUP_ENTRY') return { error: 'An account with these details already exists — please log in.', field: 'phone' }; throw err; }
  await logActivity(c.id, 'signup', { detail: `${c.name} · ${c.phone}` });
  // a newsletter sign-up with the same email is linked to the new account
  if (db.subscribers.find((s) => s.email === e)) await db.subscribers.update(e, (s) => ({ ...s, customerId: c.id }));
  return { customer: c };
}

export const findCustomer = (id) => db.customers.find((c) => c.id === id);
export const findByPhone = (phone) => db.customers.find((c) => c.phone === normPhone(phone));
export const findByEmail = (email) => db.customers.find((c) => c.email === normEmail(email));

export const updateCustomer = (id, patch) => db.customers.update(id, (c) => ({ ...c, ...patch }));

export const publicCustomer = (c) => c && ({
  id: c.id,
  name: c.name,
  email: c.email,
  phone: c.phone,
  phoneVerified: !!c.phoneVerified,
  hasPassword: !!c.passwordHash,
  addresses: Array.isArray(c.addresses) ? c.addresses : [],
});

/* ---------- phone OTP (ready for an SMS provider; switch on in Admin → Customer accounts) ---------- */
const otps = new Map(); // phone -> { hash, exp, tries, sentAt }

async function deliverSms(provider, phone, code, cfg) {
  const key = String(cfg.apiKey || '').trim();
  if (provider === 'secureotp' && key) {
    const app = String(cfg.appName || 'LEON').replace(/\s+/g, '') || 'LEON';
    const r = await fetch('https://api.secureotp.cc/?' + new URLSearchParams({ API: key, PHONE: phone, OTP: code, APP: app }), {
      headers: { Accept: 'application/json', Origin: 'https://leonrare.com', Referer: 'https://leonrare.com/' },
    });
    const raw = await r.text();
    let d = null;
    try { d = JSON.parse(raw); } catch {}
    if (!r.ok || (d?.status && !/^(success|ok|true)$/i.test(String(d.status))) || d?.error) {
      console.error('[SecureOTP error]', r.status, raw);
      throw new Error(d?.message || d?.error || 'Could not send the OTP SMS');
    }
    return false;
  }
  if (provider === 'msg91' && key && cfg.templateId) {
    const r = await fetch('https://control.msg91.com/api/v5/otp?' + new URLSearchParams({ template_id: cfg.templateId.trim(), mobile: `91${phone}`, otp: code, otp_length: '6', otp_expiry: '5' }), {
      method: 'POST', headers: { authkey: key, 'Content-Type': 'application/json' }, body: '{}',
    });
    const d = await r.json().catch(() => null);
    if (!r.ok || d?.type === 'error') {
      console.error('[MSG91 OTP error]', r.status, d);
      throw new Error(d?.message || 'Could not send the OTP SMS');
    }
    return false;
  }
  console.log(`[OTP] ${phone}: ${code}`);
  return true;
}

export async function sendOtp(phone, cfg) {
  const p = normPhone(phone);
  if (!/^[6-9]\d{9}$/.test(p)) throw new Error('Please enter a valid 10-digit mobile number');
  const prev = otps.get(p);
  if (prev && Date.now() - prev.sentAt < 30000) throw new Error('Please wait 30 seconds before asking for a new code');
  const code = String(crypto.randomInt(100000, 1000000));
  otps.set(p, { hash: crypto.createHash('sha256').update(code).digest('hex'), exp: Date.now() + 5 * 60000, tries: 0, sentAt: Date.now() });
  const testMode = await deliverSms(cfg.provider, p, code, cfg);
  return { testOtp: testMode ? code : undefined };
}

export function checkOtp(phone, code) {
  const p = normPhone(phone);
  const o = otps.get(p);
  if (!o || Date.now() > o.exp) return 'The code has expired — please request a new one';
  if (++o.tries > 5) { otps.delete(p); return 'Too many attempts — please request a new code'; }
  const ok = crypto.createHash('sha256').update(String(code || '')).digest('hex') === o.hash;
  if (!ok) return 'That code is not correct';
  otps.delete(p);
  return null;
}

export async function verifyMsg91WidgetToken(accessToken, expectedPhone, cfg) {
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

/* ---------- newsletter ---------- */
export async function addSubscriber(email, source = 'home', customerId = null) {
  const e = normEmail(email);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return 'Please enter a valid email';
  const cust = customerId ? findCustomer(customerId) : db.customers.find((c) => c.email === e);
  const old = db.subscribers.find((s) => s.email === e);
  if (!old) {
    await db.subscribers.upsert({ email: e, source: String(source || 'home').slice(0, 60), customerId: cust?.id || null, status: 'subscribed', at: new Date().toISOString() });
    await logActivity(cust?.id || null, 'newsletter', { detail: e });
  } else if (old.status !== 'subscribed' || (!old.customerId && cust)) {
    await db.subscribers.upsert({ ...old, status: 'subscribed', customerId: old.customerId || cust?.id || null });
  }
  return null;
}
export const getSubscribers = () => db.subscribers.all();
