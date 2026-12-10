import { getDoc, setDoc } from './db.js';

// Store-wide settings edited from the admin. Secrets never leave the server (see publicSettings).
export const defaultSettings = {
  store: { name: 'LEON', currency: 'INR', email: 'hello.leon.com@gmail.com', phone: '+91 96741 23893', whatsapp: '919674123893' },
  shipping: { freeAbove: 10000, flatRate: 100, note: 'Each piece is prepared for you within 30 days and delivered across India in about 5 days.' },
  payments: {
    razorpay: { enabled: false, keyId: '', keySecret: '', webhookSecret: '', brandColor: '#143F1B' },
    cod: { enabled: false, label: 'Cash on delivery', note: 'Pay when your order arrives.' },
  },
  checkout: {
    title: 'Secure Checkout',
    termsText: 'By placing your order you agree to our Terms & Conditions and Return Policy.',
    termsLink: '/terms',
    thankYouTitle: 'Thank you for your order',
    thankYouText: 'We have received your order. Our client advisors will contact you shortly to confirm the details and keep you updated at every step.',
  },
  cart: {
    title: 'Your Shopping Bag',
    emptyText: 'Your shopping bag is empty.',
    note: 'Every LEON creation arrives in our signature presentation box.',
  },
  productPage: {
    perks: ['Complimentary shipping on orders above ₹10,000', '7-day returns · Lifetime warranty', 'Presented in the LEON gift box'],
    accordions: [
      { title: 'Delivery & Timelines', text: 'Every LEON creation is crafted to order. Production requires 30 days, followed by an additional 5 days for delivery.\nThank you for choosing LEON.' },
      { title: 'Delivery & Returns', text: 'Each piece is prepared for you within 30 days and delivered across India in about 5 days. Shipping is free on orders above ₹10,000. You may return an unworn piece within 7 days of delivery.' },
      { title: 'LEON Care', text: 'Keep your jewellery away from perfume and water, store it in its pouch, and polish gently with a soft cloth. Our Lifetime Care Service is always available for cleaning and inspection.' },
    ],
    sizeGuide: 'Rings: sizes 10–20 (Indian). Measure a ring that fits you well and compare its inside diameter, or ask our advisors — we will help you choose before your order is prepared.\nBracelets: S (15–16 cm wrist), M (16–17 cm), L (17–18 cm).\nNecklaces: 16 inch sits at the collarbone, 18 inch just below, 20 inch on the upper chest.',
    // "Find your size" panel (Cartier pattern): one guide per category, two tabs, size table + how to measure
    findSize: {
      linkLabel: 'Find your size',
      title: 'Size guide',
      tabRecommended: 'Recommended size',
      tabYours: 'Your size',
      selectLabel: 'Select your size',
      contactLabel: 'Contact an advisor',
      contactLink: '',
      ctaLabel: 'Add to bag',
      chooseLabel: 'Select a size',
    },
    sizeGuides: [
      {
        label: 'Bracelets', categories: 'bracelets', unit: 'cm', allowToggle: true,
        recIntro: 'Sizes can differ from one collection to another. Use your wrist circumference to find the size we recommend for this design.',
        measureTitle: 'Wrist circumference', sizeTitle: 'Recommended size',
        rows: [
          { from: 14, to: 14.9, text: '', size: 'S' },
          { from: 15, to: 15.9, text: '', size: 'S' },
          { from: 16, to: 16.9, text: '', size: 'M' },
          { from: 17, to: 17.9, text: '', size: 'L' },
          { from: 18, to: 18.9, text: '', size: 'L' },
        ],
        yourIntro: 'For the most accurate result, measure your wrist itself rather than a bracelet you already own.',
        stepsTitle: 'How to measure',
        steps: [
          'Wrap a piece of string or ribbon around your wrist. For a comfortable fit, measure at the widest point — usually just over the wrist bone.',
          'Mark the string with a pen where the end meets it.',
          'Lay the string flat and measure it with a ruler, in millimetres or inches.',
        ],
        printText: 'You can also use our printable sizer to measure your wrist.', printLabel: 'Download the printable sizing tool', printFile: '',
        tipsTitle: 'Measuring tips',
        tips: ['Your left and right wrists are rarely exactly the same size.', 'If you prefer a looser fit, choose one size above the size recommended here.'],
      },
      {
        label: 'Rings', categories: 'rings', unit: 'mm', allowToggle: true,
        recIntro: 'Sizes can differ from one collection to another. Use the inside circumference of your finger to find the size we recommend for this design.',
        measureTitle: 'Finger circumference', sizeTitle: 'Recommended size',
        rows: [
          { from: 49.9, to: 0, text: '', size: '10' }, { from: 51.2, to: 0, text: '', size: '11' }, { from: 51.8, to: 0, text: '', size: '12' },
          { from: 53.1, to: 0, text: '', size: '13' }, { from: 54.4, to: 0, text: '', size: '14' }, { from: 55.7, to: 0, text: '', size: '15' },
          { from: 56.3, to: 0, text: '', size: '16' }, { from: 57.6, to: 0, text: '', size: '17' }, { from: 58.9, to: 0, text: '', size: '18' },
          { from: 59.5, to: 0, text: '', size: '19' }, { from: 60.8, to: 0, text: '', size: '20' },
        ],
        yourIntro: 'For the most accurate result, measure the finger you will wear the ring on, at the end of the day when fingers are at their largest.',
        stepsTitle: 'How to measure',
        steps: [
          'Wrap a thin strip of paper or string around the base of your finger.',
          'Mark the point where the end meets it.',
          'Lay it flat and measure the length in millimetres — this is your finger circumference.',
        ],
        printText: 'You can also use our printable sizer to measure your finger.', printLabel: 'Download the printable sizing tool', printFile: '',
        tipsTitle: 'Measuring tips',
        tips: ['Make sure the ring can slide over your knuckle.', 'Fingers are slightly smaller in the cold — avoid measuring when your hands are cold.', 'If you are between two sizes, choose the larger one.'],
      },
      {
        label: 'Necklaces', categories: 'necklaces', unit: 'inch', allowToggle: false,
        recIntro: 'Chain length changes where the pendant rests. Choose the length that suits your neckline.',
        measureTitle: 'Where it rests', sizeTitle: 'Chain length',
        rows: [
          { from: 0, to: 0, text: 'At the base of the neck, on the collarbone', size: '16 inch' },
          { from: 0, to: 0, text: 'Just below the collarbone', size: '18 inch' },
          { from: 0, to: 0, text: 'On the upper chest', size: '20 inch' },
        ],
        yourIntro: 'Use a necklace you already love, or a piece of string, to see where each length will sit.',
        stepsTitle: 'How to measure',
        steps: [
          'Lay a necklace you own flat and measure it end to end, including the clasp.',
          'Or drape a piece of string around your neck so it falls where you would like the pendant to rest.',
          'Measure the string — that is the chain length to choose.',
        ],
        printText: '', printLabel: '', printFile: '',
        tipsTitle: 'Measuring tips',
        tips: ['Higher necklines suit shorter chains; open necklines suit longer ones.', 'Not sure? Our advisors will gladly help you choose.'],
      },
    ],
    advisorLabel: 'Speak to a client advisor',
    advisorLink: 'https://wa.me/919674123893',
    show3dFirst: true,
    deliveryTag: '35 days',
    features: [{"icon": "truck", "title": "Free Shipping", "text": "Free shipping on orders of ₹10,000 and above. Returns accepted within 7 days of delivery."}, {"icon": "gift", "title": "Signature LEON Packaging", "text": "Gift-ready in our signature packaging for a memorable unboxing experience."}, {"icon": "diamond", "title": "Premium Craftsmanship", "text": "Expertly crafted with premium materials and lasting elegance."}],
    contactLine: 'For more information, please call +91 96741 23893',
    contactPhone: '+919674123893',
    appointmentLabel: 'Book an appointment',
    appointmentLink: 'https://wa.me/919674123893?text=I%20would%20like%20to%20book%20an%20appointment',
    relatedTitle: 'Related Creations',
    relatedText: 'Get inspired by the other unique designs.',
  },
  integrations: { metaPixelId: '', googleAnalyticsId: '', headCode: '', bodyStartCode: '', bodyEndCode: '' },
  instagram: { accessToken: '', cacheMinutes: 60 },
  offerPopup: {
    enabled: false, image: '/uploads/leon-banner-crafted-to-shine-mobile.webp', eyebrow: 'Winter Privilege',
    title: 'A gift for your first creation', text: 'Enjoy complimentary gift packaging and a handwritten note with every order this season.',
    code: '', ctaLabel: 'Discover the collection', ctaLink: '/shop', delaySeconds: 4, frequency: 'day', pages: 'home',
  },
  location: { ask: true, fallbackCurrency: 'USD' },
  // floating "Contact us" chat button (Cartier-style): WhatsApp, email form, appointment booking
  chat: {
    enabled: true, buttonLabel: 'Contact us', title: 'LEON at your service',
    greeting: 'Our client advisors are here to help — choose how you would like to reach us.',
    whatsapp: '919674123893', whatsappMessage: 'Hello LEON, I would like some help with…',
    email: 'hello.leon.com@gmail.com',
    appointmentIntro: 'Meet an advisor in person or on a video call, at a time that suits you.',
    appointmentModes: ['In person', 'Video call', 'Phone call'],
    appointmentTimes: ['11:00 am – 1:00 pm', '1:00 pm – 3:00 pm', '3:00 pm – 5:00 pm', '5:00 pm – 7:30 pm'],
    closedDays: 'Sunday',
  },
  // client preview: only the home page is reachable; every other page sends visitors back home
  preview: { homeOnly: false, openShop: false, message: 'This page is coming soon.' },
  // rate = how many rupees one unit is worth (set by you). Product prices can also be set per currency on each variant.
  currencies: [
    { code: 'INR', name: 'Indian Rupee', countries: 'IN', rate: 1, roundTo: 1, enabled: true },
    { code: 'USD', name: 'US Dollar', countries: 'US', rate: 84, roundTo: 5, enabled: true },
    { code: 'GBP', name: 'British Pound', countries: 'GB', rate: 106, roundTo: 5, enabled: true },
    { code: 'EUR', name: 'Euro', countries: 'DE,FR,IT,ES,NL,BE,AT,IE,PT,FI,GR,LU', rate: 90, roundTo: 5, enabled: true },
    { code: 'AED', name: 'UAE Dirham', countries: 'AE', rate: 23, roundTo: 10, enabled: true },
    { code: 'SAR', name: 'Saudi Riyal', countries: 'SA', rate: 22.4, roundTo: 10, enabled: true },
    { code: 'QAR', name: 'Qatari Riyal', countries: 'QA', rate: 23, roundTo: 10, enabled: true },
    { code: 'SGD', name: 'Singapore Dollar', countries: 'SG', rate: 63, roundTo: 5, enabled: true },
    { code: 'CAD', name: 'Canadian Dollar', countries: 'CA', rate: 60, roundTo: 5, enabled: true },
    { code: 'AUD', name: 'Australian Dollar', countries: 'AU', rate: 55, roundTo: 5, enabled: true },
  ],
  adminLogin: { background: '/uploads/leon-banner-crafted-to-shine-v3.webp', darkness: 0.45 },
  accounts: {
    otp: { enabled: false, provider: 'console', appName: 'LEON', widgetId: '366c6a666952343530383531', tokenAuth: '', apiKey: '', templateId: '' },
  },
};

const merge = (base, extra) => {
  if (Array.isArray(base) || typeof base !== 'object' || base === null) return extra ?? base;
  const out = { ...base };
  for (const k of Object.keys(extra || {})) out[k] = k in base ? merge(base[k], extra[k]) : extra[k];
  return out;
};

export function getSettings() {
  return merge(defaultSettings, getDoc('settings') || {});
}

export function saveSettings(next) {
  return setDoc('settings', next, { keepHistory: true });
}

const SECRET_PATHS = [['payments', 'razorpay', 'keySecret'], ['payments', 'razorpay', 'webhookSecret'], ['instagram', 'accessToken'], ['accounts', 'otp', 'apiKey']];
const MASK = '••••••••';

// For the admin: secrets are replaced by a mask so they are never sent to the browser.
export function maskedSettings() {
  const s = structuredClone(getSettings());
  for (const p of SECRET_PATHS) {
    const parent = p.slice(0, -1).reduce((o, k) => o[k], s);
    const key = p[p.length - 1];
    parent[key] = parent[key] ? MASK + String(parent[key]).slice(-4) : '';
  }
  return s;
}

// When the admin saves, a still-masked secret means "keep the old one".
export async function applyAdminSettings(incoming) {
  const current = getSettings();
  // refuse a save made from an older copy (an admin tab left open would otherwise undo newer changes)
  if (incoming?._version && current._version && incoming._version !== current._version) return { stale: true };
  const next = merge(current, incoming);
  for (const p of SECRET_PATHS) {
    const parent = p.slice(0, -1).reduce((o, k) => o[k], next);
    const key = p[p.length - 1];
    if (String(parent[key] || '').startsWith(MASK)) parent[key] = p.slice(0, -1).reduce((o, k) => o[k], current)[key];
  }
  next._version = Date.now();
  await saveSettings(next);
  return next;
}

// What any visitor may see.
export function publicSettings() {
  const s = getSettings();
  return {
    store: s.store,
    shipping: s.shipping,
    checkout: s.checkout,
    cart: s.cart,
    productPage: s.productPage,
    payments: {
      razorpay: { enabled: !!(s.payments.razorpay.enabled && s.payments.razorpay.keyId && s.payments.razorpay.keySecret) },
      cod: s.payments.cod,
    },
    integrations: { metaPixelId: s.integrations.metaPixelId, googleAnalyticsId: s.integrations.googleAnalyticsId },
    offerPopup: s.offerPopup,
    location: s.location,
    preview: s.preview,
    chat: s.chat,
    currencies: s.currencies.filter((c) => c.enabled !== false),
    accounts: {
      otp: !!s.accounts.otp.enabled,
      otpProvider: s.accounts.otp.provider || 'console',
      widget: s.accounts.otp.provider === 'msg91_widget' && s.accounts.otp.widgetId && s.accounts.otp.tokenAuth
        ? { widgetId: String(s.accounts.otp.widgetId).trim(), tokenAuth: String(s.accounts.otp.tokenAuth).trim() }
        : null,
    },
  };
}
