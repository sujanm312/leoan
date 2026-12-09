// Meta (Facebook) Pixel + Google Analytics, switched on from Admin → Marketing.
let pixelId = '';
let gaId = '';

export function initTracking(settings) {
  const ig = settings?.integrations || {};
  if (ig.metaPixelId && !pixelId) {
    pixelId = ig.metaPixelId;
    /* eslint-disable */
    !function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0;
      t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    /* eslint-enable */
    window.fbq('init', pixelId);
  }
  if (ig.googleAnalyticsId && !gaId) {
    gaId = ig.googleAnalyticsId;
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', gaId, { send_page_view: false });
  }
}

export function pageView(path) {
  if (pixelId && window.fbq) window.fbq('track', 'PageView');
  if (gaId && window.gtag) window.gtag('event', 'page_view', { page_path: path });
}

// Standard events: ViewContent, AddToCart, InitiateCheckout, Purchase
export function track(event, data = {}) {
  if (pixelId && window.fbq) window.fbq('track', event, data);
  if (gaId && window.gtag) {
    const map = { ViewContent: 'view_item', AddToCart: 'add_to_cart', InitiateCheckout: 'begin_checkout', Purchase: 'purchase' };
    window.gtag('event', map[event] || event, { value: data.value, currency: data.currency });
  }
}
