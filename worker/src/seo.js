/*
  On-page SEO, written into the HTML by the Worker so Google and social apps see it without running JavaScript:
  title, meta description, canonical URL, robots, Open Graph / Twitter cards and schema.org JSON-LD
  (Organization + WebSite, Product with price and stock, BreadcrumbList). Also robots.txt and sitemap.xml.
*/

export const SITE = 'https://leonrare.com';
const BRAND = 'LEON';
const DEFAULT_DESC = 'LEON fine jewellery — the LE LIEN collection of bracelets, rings, earrings and necklaces in 925 sterling silver with yellow, rose and white gold finishes. Complimentary shipping in India.';
const PRIVATE = /^\/(admin|account|cart|checkout|order|wishlist|track-order)(\/|$)/;

const esc = (v) => String(v ?? '').replace(/[&"<>]/g, (ch) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' }[ch]));
const clip = (t, n = 158) => {
  const s = String(t || '').replace(/\s+/g, ' ').trim();
  return s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…`;
};
const abs = (u) => (!u ? '' : /^https?:/.test(u) ? u : `${SITE}${u}`);
// a large, social-friendly version of an uploaded photo
const ogImage = (u) => (u && /^\/uploads\/.+\.(jpe?g|png|webp)$/i.test(u) ? `${abs(u)}?w=1200` : abs(u));
const jsonLd = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;

// first readable sentence of a content page (for its description)
function pageText(p) {
  const out = [];
  const walk = (v) => {
    if (out.join(' ').length > 300 || v == null) return;
    if (typeof v === 'string') { if (v.length > 40 && !/^\/|^https?:|<|\{/.test(v)) out.push(v); return; }
    if (Array.isArray(v)) v.forEach(walk); else if (typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(p.intro || p.blocks || p);
  return out.join(' ');
}

export function seoFor({ path, url, settings, home, products, categories, pages }) {
  const storeName = settings?.store?.name || BRAND;
  const canonical = `${SITE}${path === '/' ? '/' : path.replace(/\/+$/, '')}`;
  let title = `${storeName} — Fine Jewellery`;
  let desc = DEFAULT_DESC;
  let image = home?.header?.logo ? `${abs(home.header.logo)}` : `${SITE}/apple-touch-icon.png`;
  let type = 'website';
  const ld = [];
  let noindex = PRIVATE.test(path) || !!url.searchParams.get('preview');
  let status = 200;

  const crumbs = (list) => ({
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: list.map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE}${u}` })),
  });

  const pm = path.match(/^\/product\/([^/]+)\/?$/);
  const cm = path.match(/^\/category\/([^/]+)\/?$/);
  if (path === '/') {
    title = `${storeName} — Fine Jewellery | LE LIEN Collection`;
    const hero = home?.sections?.find((s) => s.visible !== false);
    image = ogImage(hero?.poster || hero?.image) || image;
    ld.push({
      '@context': 'https://schema.org', '@type': 'Organization', name: storeName, url: SITE,
      logo: home?.header?.logo ? abs(home.header.logo) : `${SITE}/icon-192.png`,
      ...(settings?.store?.email ? { email: settings.store.email } : {}),
      ...(settings?.store?.phone ? { telephone: settings.store.phone } : {}),
    });
    ld.push({ '@context': 'https://schema.org', '@type': 'WebSite', name: storeName, url: SITE });
  } else if (pm) {
    const slug = decodeURIComponent(pm[1]);
    const p = products.find((x) => x.slug === slug && x.status === 'active');
    if (!p) { noindex = true; status = 404; title = `Not found — ${storeName}`; } else {
      const colour = url.searchParams.get('colour');
      const cat = categories.find((c) => c.slug === p.category);
      title = `${p.name}${p.material ? ` — ${p.material.split('·').slice(1).join(' ·').trim() || p.material}` : ''} | ${storeName}`;
      const body = p.shortDescription || p.description || '';
      // the short description often already starts with the subtitle — don't say it twice
      desc = clip(p.subtitle && !body.startsWith(p.subtitle) ? `${p.subtitle} ${body}` : body);
      const imgs = (p.media || []).filter((m) => !colour || m.tags?.Colour === colour).map((m) => m.url);
      image = ogImage(imgs[0] || p.media?.[0]?.url) || image;
      type = 'product';
      const prices = (p.variants || []).map((v) => Number(v.price ?? p.price)).filter((n) => n > 0);
      const inStock = (p.variants || []).some((v) => Number(v.stock) > 0);
      ld.push({
        '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: clip(p.description || p.shortDescription, 500),
        image: [...new Set((p.media || []).slice(0, 8).map((m) => ogImage(m.url)))],
        sku: p.variants?.[0]?.sku || p.id, brand: { '@type': 'Brand', name: storeName },
        ...(p.material ? { material: p.material } : {}),
        ...(cat ? { category: cat.name } : {}),
        offers: {
          '@type': 'AggregateOffer', priceCurrency: 'INR', lowPrice: Math.min(...prices, Number(p.price) || 0), highPrice: Math.max(...prices, Number(p.price) || 0),
          offerCount: (p.variants || []).length || 1, availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', url: `${SITE}/product/${p.slug}`,
        },
      });
      ld.push(crumbs([['Home', '/'], ...(cat ? [[cat.name, `/category/${cat.slug}`]] : []), [p.name, `/product/${p.slug}`]]));
    }
  } else if (cm) {
    const cat = categories.find((c) => c.slug === decodeURIComponent(cm[1]));
    if (!cat) { noindex = true; status = 404; title = `Not found — ${storeName}`; } else {
      const collection = url.searchParams.get('collection');
      title = `${collection ? `${collection} ` : ''}${cat.name} — ${storeName} Fine Jewellery`;
      desc = clip(cat.intro ? `${cat.intro} Discover ${storeName} ${cat.name.toLowerCase()}${collection ? ` from the ${collection} collection` : ''}, crafted in 925 sterling silver.` : DEFAULT_DESC);
      image = ogImage(cat.image) || image;
      ld.push(crumbs([['Home', '/'], [cat.name, `/category/${cat.slug}`]]));
    }
  } else if (/^\/shop\/?$/.test(path)) {
    const collection = url.searchParams.get('collection');
    title = `${collection ? `${collection} — ` : ''}All Jewellery — ${storeName}`;
    desc = clip(`Discover every ${storeName} creation${collection ? ` in the ${collection} collection` : ''}: bracelets, rings, earrings and necklaces in 925 sterling silver.`);
  } else if (!PRIVATE.test(path)) {
    const slug = path.replace(/^\/|\/$/g, '');
    const pg = pages.find((x) => x.slug === slug);
    if (pg) {
      title = `${pg.title} — ${storeName}`;
      desc = clip(pg.metaDescription || pageText(pg) || DEFAULT_DESC);
    } else if (slug) { noindex = true; status = 404; title = `Page not found — ${storeName}`; }
  } else {
    title = `${storeName}`;
  }

  const verify = String(settings?.integrations?.googleSiteVerification || '').trim();
  const tags = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}" />`,
    `<link rel="canonical" href="${esc(canonical)}" />`,
    `<meta name="robots" content="${noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}" />`,
    `<meta property="og:site_name" content="${esc(storeName)}" />`,
    `<meta property="og:type" content="${type}" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(desc)}" />`,
    `<meta property="og:url" content="${esc(canonical)}" />`,
    `<meta property="og:image" content="${esc(image)}" />`,
    '<meta property="og:locale" content="en_IN" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${esc(desc)}" />`,
    `<meta name="twitter:image" content="${esc(image)}" />`,
    ...(verify ? [`<meta name="google-site-verification" content="${esc(verify.replace(/^.*content="([^"]+)".*$/, '$1'))}" />`] : []),
    ...ld.map(jsonLd),
  ];
  return { head: tags.join(''), title, status };
}

export function robotsTxt() {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /api/',
    'Disallow: /account',
    'Disallow: /cart',
    'Disallow: /checkout',
    'Disallow: /order/',
    'Disallow: /wishlist',
    'Disallow: /*?*preview=',
    '',
    `Sitemap: ${SITE}/sitemap.xml`,
    '',
  ].join('\n');
}

export function sitemapXml({ products, categories, pages }) {
  const now = new Date().toISOString().slice(0, 10);
  const day = (d) => (d ? String(d).slice(0, 10) : now);
  const urls = [
    { loc: '/', lastmod: now, priority: '1.0', changefreq: 'daily' },
    { loc: '/shop', lastmod: now, priority: '0.9', changefreq: 'daily' },
    ...categories.map((c) => ({ loc: `/category/${c.slug}`, lastmod: now, priority: '0.8', changefreq: 'weekly' })),
    ...products.filter((p) => p.status === 'active').map((p) => ({
      loc: `/product/${p.slug}`, lastmod: day(p.updatedAt || p.createdAt), priority: '0.8', changefreq: 'weekly',
      images: (p.media || []).slice(0, 6).map((m) => ({ loc: `${SITE}${m.url}`, title: m.alt || p.name })),
    })),
    ...pages.filter((pg) => pg.slug && !PRIVATE.test(`/${pg.slug}`)).map((pg) => ({ loc: `/${pg.slug}`, lastmod: now, priority: '0.5', changefreq: 'monthly' })),
  ];
  const x = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[ch]));
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.map((u) => `  <url><loc>${x(SITE + u.loc)}</loc><lastmod>${u.lastmod}</lastmod><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority>${(u.images || []).map((i) => `<image:image><image:loc>${x(i.loc)}</image:loc><image:title>${x(i.title)}</image:title></image:image>`).join('')}</url>`).join('\n')}
</urlset>
`;
}
