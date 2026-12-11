const TOKEN_KEY = 'leon_admin_token';

export const getToken = () => {
  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
};
export const setToken = (t) => {
  try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch {}
};

const CUSTOMER_KEY = 'leon_customer_token';
export const getCustomerToken = () => { try { return localStorage.getItem(CUSTOMER_KEY) || ''; } catch { return ''; } };
export const setCustomerToken = (t) => { try { t ? localStorage.setItem(CUSTOMER_KEY, t) : localStorage.removeItem(CUSTOMER_KEY); } catch {} };

/*
  Speed: public GET data is read from what the server put inside the page (window.__PRELOAD__),
  then kept in memory for a minute, so going back and forth between pages needs no new request.
*/
const normal = (path) => {
  const [p, q] = path.split('?');
  if (!q) return p;
  return `${p}?${new URLSearchParams([...new URLSearchParams(q)].sort(([a], [b]) => a.localeCompare(b)))}`;
};
const memo = new Map(); // key → { at, promise }
const TTL = 60 * 1000;
const PUBLIC_GET = /^\/api\/(products|categories|menu-categories|pages\/)/;
function cachedGet(path) {
  const key = normal(path);
  const pre = typeof window !== 'undefined' && window.__PRELOAD__;
  if (pre && key in pre) {
    const data = pre[key];
    delete pre[key];
    memo.set(key, { at: Date.now(), promise: Promise.resolve(data) });
  }
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.promise;
  const promise = request(path, { _skipCache: true });
  memo.set(key, { at: Date.now(), promise });
  promise.catch(() => memo.delete(key));
  return promise;
}
// warm a page's data before the click (hover / touch / scrolled into view)
export const prefetch = (path) => { cachedGet(path).catch(() => {}); };

async function request(path, { method = 'GET', body, auth = false, raw = false, customer = false, _skipCache = false } = {}) {
  if (method === 'GET' && !auth && !customer && !_skipCache && PUBLIC_GET.test(path)) return cachedGet(path);
  const headers = {};
  if (auth) headers.Authorization = `Bearer ${getToken()}`;
  if (customer || path.startsWith('/api/checkout')) { const t = getCustomerToken(); if (t) headers['X-Customer-Token'] = t; }
  if (body && !raw) headers['Content-Type'] = 'application/json';
  const res = await fetch(path, { method, headers, body: raw ? body : body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    if (data.fields) err.fields = data.fields;
    throw err;
  }
  if (method !== 'GET') {
    memo.clear();
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('leon:catalog-updated'));
  }
  return data;
}

export const api = {
  getHome: () => request('/api/home'),
  settings: () => request('/api/settings'),
  page: (slug) => request(`/api/pages/${encodeURIComponent(slug)}`),
  contact: (b) => request('/api/contact', { method: 'POST', body: b }),
  track: (b) => request('/api/track', { method: 'POST', body: b }),
  adminPages: () => request('/api/admin/pages', { auth: true }),
  savePages: (l) => request('/api/admin/pages', { method: 'PUT', body: l, auth: true }),
  adminMessages: () => request('/api/admin/messages', { auth: true }),
  markMessage: (id, read) => request(`/api/admin/messages/${id}`, { method: 'PUT', body: { read }, auth: true }),
  deleteMessage: (id) => request(`/api/admin/messages/${id}`, { method: 'DELETE', auth: true }),
  menuCategories: () => request('/api/menu-categories'),
  newsletter: (email, source) => request('/api/newsletter', { method: 'POST', body: { email, source }, customer: true }),
  getCart: () => request('/api/account/cart', { customer: true }),
  saveCart: (items) => request('/api/account/cart', { method: 'PUT', body: { items }, customer: true }),
  saveWishlist: (slugs) => request('/api/account/wishlist', { method: 'PUT', body: { slugs }, customer: true }),
  adminShoppers: () => request('/api/admin/shoppers', { auth: true }),
  adminBadges: () => request('/api/admin/badges', { auth: true }),
  adminAnalytics: (days) => request(`/api/admin/analytics?days=${days}`, { auth: true }),
  adminLive: () => request('/api/admin/analytics/live', { auth: true }),
  badgesSeen: (section) => request('/api/admin/badges/seen', { method: 'POST', body: { section }, auth: true }),
  adminActivity: (customer) => request(`/api/admin/activity${customer ? `?customer=${encodeURIComponent(customer)}&limit=1000` : '?limit=500'}`, { auth: true }),
  signup: (b) => request('/api/account/signup', { method: 'POST', body: b }),
  login: (b) => request('/api/account/login', { method: 'POST', body: b }),
  sendOtp: (phone, purpose) => request('/api/account/otp', { method: 'POST', body: { phone, purpose } }),
  verifyOtp: (phone, otpOrToken) => request('/api/account/verify-otp', { method: 'POST', body: typeof otpOrToken === 'object' ? { phone, ...otpOrToken } : { phone, otp: otpOrToken } }),
  verifyAccountPhone: (b) => request('/api/account/verify-phone', { method: 'POST', body: b, customer: true }),
  me: () => request('/api/account/me', { customer: true }),
  updateMe: (b) => request('/api/account/me', { method: 'PUT', body: b, customer: true }),
  addAddress: (b) => request('/api/account/addresses', { method: 'POST', body: b, customer: true }),
  updateAddress: (id, b) => request(`/api/account/addresses/${encodeURIComponent(id)}`, { method: 'PUT', body: b, customer: true }),
  deleteAddress: (id) => request(`/api/account/addresses/${encodeURIComponent(id)}`, { method: 'DELETE', customer: true }),
  trackOrder: (number, phone) => request(`/api/orders/track?number=${encodeURIComponent(number)}${phone ? `&phone=${encodeURIComponent(phone)}` : ''}`, { customer: true }),
  adminLook: () => request('/api/admin/look'),
  adminAccount: () => request('/api/admin/account', { auth: true }),
  saveAdminAccount: (b) => request('/api/admin/account', { method: 'PUT', body: b, auth: true }),
  adminCustomers: () => request('/api/admin/customers', { auth: true }),
  adminSettings: () => request('/api/admin/settings', { auth: true }),
  saveSettings: (s) => request('/api/admin/settings', { method: 'PUT', body: s, auth: true }),
  quote: (items) => request('/api/cart/quote', { method: 'POST', body: { items } }),
  checkout: (body) => request('/api/checkout', { method: 'POST', body }),
  verifyPayment: (body) => request('/api/checkout/verify', { method: 'POST', body }),
  order: (id, token) => request(`/api/orders/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}`),
  adminOrders: () => request('/api/admin/orders', { auth: true }),
  updateOrder: (id, patch) => request(`/api/admin/orders/${encodeURIComponent(id)}`, { method: 'PUT', body: patch, auth: true }),
  instagram: () => request('/api/instagram'),
  categories: () => request('/api/categories'),
  products: (params = {}) => request('/api/products?' + new URLSearchParams(Object.entries(params).filter(([, v]) => v))),
  product: (slug, preview) => request(`/api/products/${encodeURIComponent(slug)}${preview ? '?preview=1' : ''}`, { auth: !!preview }),
  productStories: () => request('/api/product-stories'),
  adminProducts: () => request('/api/admin/products', { auth: true }),
  saveProduct: (id, p) => request(`/api/admin/products/${encodeURIComponent(id)}`, { method: 'PUT', body: p, auth: true }),
  deleteProduct: (id) => request(`/api/admin/products/${encodeURIComponent(id)}`, { method: 'DELETE', auth: true }),
  saveCategories: (list) => request('/api/categories', { method: 'PUT', body: list, auth: true }),
  saveHome: (data) => request('/api/home', { method: 'PUT', body: data, auth: true }),
  adminLogin: (username, password) => request('/api/admin/login', { method: 'POST', body: { username, password } }),
  media: () => request('/api/media', { auth: true }),
  deleteMedia: (name) => request(`/api/media/${name.split('/').map(encodeURIComponent).join('/')}`, { method: 'DELETE', auth: true }),
  upload: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return request('/api/upload', { method: 'POST', body: fd, auth: true, raw: true });
  },
};
