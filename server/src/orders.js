import crypto from 'node:crypto';
import { getProducts } from './catalog.js';
import { getSettings } from './settings.js';
import { db, writeOrderItems, logActivity } from './db.js';

// Orders are never deleted: every order ever placed stays in MySQL (orders + order_items tables).
export const getOrders = () => db.orders.all();
export const findOrder = (fn) => db.orders.find(fn);
const withItems = { after: writeOrderItems };

export const ORDER_STATUSES = ['pending_payment', 'confirmed', 'in_progress', 'in_making', 'processing', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'refunded', 'payment_failed'];

// Prices always come from the catalogue on the server — never from the browser.
export function priceCart(items = []) {
  const products = getProducts().filter((p) => p.status === 'active');
  const lines = [];
  const problems = [];
  for (const it of items.slice(0, 50)) {
    const qty = Math.max(1, Math.min(10, Math.floor(Number(it.qty) || 1)));
    const product = products.find((p) => p.variants.some((v) => v.id === it.variantId));
    const variant = product?.variants.find((v) => v.id === it.variantId);
    if (!product || !variant) { problems.push({ variantId: it.variantId, reason: 'This piece is no longer available' }); continue; }
    const price = Number(variant.price ?? product.price);
    const image = product.media.find((m) => Object.entries(m.tags || {}).every(([k, v]) => variant.options[k] === v))?.url || product.media[0]?.url || '';
    if (Number(variant.stock) < qty) problems.push({ variantId: variant.id, reason: Number(variant.stock) > 0 ? `Only ${variant.stock} available` : 'Out of stock' });
    lines.push({ productId: product.id, slug: product.slug, name: product.name, variantId: variant.id, sku: variant.sku, options: variant.options, price, qty, image, total: price * qty, stock: Number(variant.stock) });
  }
  const { shipping: rules } = getSettings();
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

export async function createOrder({ cart, customer, address, billingAddress, differentShipping = false, paymentMethod, note, customerId }) {
  // numbering happens inside the orders write queue, so two orders at the same moment never share a number
  const order = await db.orders.run(async (write) => {
  const last = db.orders.rows.reduce((m, o) => Math.max(m, Number(String(o.number).replace(/\D/g, '')) || 1000), 1000);
  const order = {
    id: crypto.randomUUID(),
    number: `LEON-${last + 1}`,
    accessToken: crypto.randomBytes(16).toString('hex'), // lets the customer open their confirmation page
    createdAt: new Date().toISOString(),
    status: paymentMethod === 'cod' ? 'confirmed' : 'pending_payment',
    paymentMethod,
    payment: { status: paymentMethod === 'cod' ? 'due_on_delivery' : 'pending' },
    customerId, customer, address,
    ...(differentShipping && billingAddress ? { differentShipping: true, billingAddress } : { differentShipping: false }),
    note: clean(note, 500),
    lines: cart.lines.map(({ stock, ...l }) => l),
    subtotal: cart.subtotal, shipping: cart.shipping, total: cart.total, currency: 'INR',
    history: [{ at: new Date().toISOString(), status: paymentMethod === 'cod' ? 'confirmed' : 'pending_payment' }],
  };
  return write(order, withItems);
  });
  await logActivity(customerId, 'order', { detail: `${order.number} · ₹${order.total} · ${order.paymentMethod}` });
  if (paymentMethod === 'cod') return reduceStock(order);
  return order;
}

export function updateOrder(id, patch) {
  return db.orders.update(id, (prev) => {
    const next = { ...prev, ...patch, updatedAt: new Date().toISOString() };
    if (patch.status && patch.status !== prev.status) next.history = [...(prev.history || []), { at: new Date().toISOString(), status: patch.status }];
    return next;
  });
}

export async function reduceStock(order) {
  if (order.stockReduced) return order;
  await db.products.run(async (write) => {
    for (const l of order.lines) {
      const p = db.products.rows.find((x) => x.id === l.productId);
      const v = p?.variants.find((x) => x.id === l.variantId);
      if (!v) continue;
      const next = structuredClone(p);
      const nv = next.variants.find((x) => x.id === l.variantId);
      nv.stock = Math.max(0, Number(nv.stock) - l.qty);
      await write(next);
    }
  });
  return updateOrder(order.id, { stockReduced: true });
}

// ---------- Razorpay ----------
export async function createRazorpayOrder(order) {
  const { keyId, keySecret } = getSettings().payments.razorpay;
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64') },
    body: JSON.stringify({ amount: Math.round(order.total * 100), currency: 'INR', receipt: order.number, notes: { order_id: order.id } }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.description || 'Could not start the payment');
  return data;
}

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

// Checkout handler signature: HMAC_SHA256(order_id + "|" + payment_id, key_secret)
export function verifyPaymentSignature({ razorpay_order_id, razorpay_payment_id, razorpay_signature }, secret) {
  const expected = crypto.createHmac('sha256', secret).update(`${razorpay_order_id}|${razorpay_payment_id}`).digest('hex');
  return safeEqual(expected, razorpay_signature || '');
}

// Webhook signature: HMAC_SHA256(raw body, webhook secret)
export function verifyWebhookSignature(rawBody, signature, secret) {
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return safeEqual(expected, signature || '');
}

export async function markPaid(order, payment) {
  if (order.payment?.status === 'paid') return order;
  const updated = await updateOrder(order.id, { status: 'confirmed', payment: { ...order.payment, status: 'paid', ...payment, paidAt: new Date().toISOString() } });
  await logActivity(order.customerId, 'paid', { detail: `${order.number} · ₹${order.total}` });
  return reduceStock(updated);
}

// What the customer sees on the confirmation page.
export const publicOrderWithId = (o) => ({ id: o.id, token: o.accessToken, ...publicOrder(o) });
export const publicOrder = (o) => ({
  number: o.number, createdAt: o.createdAt, status: o.status, paymentMethod: o.paymentMethod, paymentStatus: o.payment?.status,
  tracking: o.tracking || '',
  history: Array.isArray(o.history) ? o.history : [],
  customer: { name: o.customer.name, email: o.customer.email, phone: o.customer.phone },
  address: o.address,
  ...(o.differentShipping && o.billingAddress ? { differentShipping: true, billingAddress: o.billingAddress } : { differentShipping: false }),
  lines: o.lines, subtotal: o.subtotal, shipping: o.shipping, total: o.total,
});
