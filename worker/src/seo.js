/*
  On-page SEO, written into the HTML by the Worker so Google and social apps see it without running JavaScript:
  title, meta description, canonical URL, robots, Open Graph / Twitter cards and schema.org JSON-LD
  (Organization + WebSite, Product with price and stock, BreadcrumbList). Also robots.txt and sitemap.xml.
*/

export const SITE = 'https://leonrare.com';
const BRAND = 'LEON';
const DEFAULT_DESC = 'LEON fine jewellery: LE LIEN bracelets, rings, earrings and necklaces in 925 sterling silver with yellow, rose and white gold finishes. Free shipping in India.';
export const HOME_TITLE = 'LEON — Fine Jewellery in India | LE LIEN Collection';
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

// the FAQ page's questions and answers
export function faqItems(pages, n = 99) {
  const pg = (pages || []).find((x) => x.slug === 'faqs');
  const out = [];
  for (const b of pg?.blocks || []) if (b.type === 'faq') for (const it of b.items || []) if (it.q && it.a) out.push({ q: it.q, a: it.a });
  return out.slice(0, n);
}
// social links that point at a real profile (not just facebook.com)
export const socialProfiles = (home) => (home?.footer?.social || [])
  .filter((x) => x.enabled !== false && /^https?:\/\/[^/]+\/[^/?#]+/.test(x.url || '')).map((x) => x.url);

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
    title = storeName === BRAND ? HOME_TITLE : `${storeName} — Fine Jewellery in India | LE LIEN Collection`;
    const hero = home?.sections?.find((s) => s.visible !== false);
    image = ogImage(hero?.poster || hero?.image) || image;
    const logo = home?.header?.logo ? abs(home.header.logo) : `${SITE}/icon-192.png`;
    const sameAs = socialProfiles(home);
    const contact = {
      ...(settings?.store?.email ? { email: settings.store.email } : {}),
      ...(settings?.store?.phone ? { telephone: settings.store.phone } : {}),
    };
    ld.push({
      '@context': 'https://schema.org', '@type': 'Organization', '@id': `${SITE}/#organization`, name: storeName, url: SITE, logo, ...contact,
      description: DEFAULT_DESC,
      ...(sameAs.length ? { sameAs } : {}),
      ...(contact.telephone ? { contactPoint: { '@type': 'ContactPoint', contactType: 'customer service', telephone: contact.telephone, areaServed: 'IN', availableLanguage: ['English', 'Hindi', 'Bengali'] } } : {}),
    });
    ld.push({
      '@context': 'https://schema.org', '@type': 'JewelryStore', '@id': `${SITE}/#store`, name: storeName, url: SITE, image: image || logo, logo, ...contact,
      priceRange: '₹₹₹', currenciesAccepted: 'INR', paymentAccepted: 'UPI, Credit Card, Debit Card, Net Banking',
      areaServed: { '@type': 'Country', name: 'India' },
      openingHoursSpecification: { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], opens: '10:00', closes: '19:30' },
      parentOrganization: { '@id': `${SITE}/#organization` },
      ...(sameAs.length ? { sameAs } : {}),
    });
    ld.push({ '@context': 'https://schema.org', '@type': 'WebSite', '@id': `${SITE}/#website`, name: storeName, url: SITE, inLanguage: 'en-IN', publisher: { '@id': `${SITE}/#organization` } });
    const faq = faqItems(pages, 8);
    if (faq.length) ld.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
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
      if (slug === 'faqs') {
        const faq = faqItems(pages);
        if (faq.length) ld.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
      }
    } else if (slug) { noindex = true; status = 404; title = `Page not found — ${storeName}`; }
  } else {
    title = `${storeName}`;
  }

  const verify = String(settings?.integrations?.googleSiteVerification || '').trim();
  const tags = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}" />`,
    `<link rel="canonical" href="${esc(canonical)}" />`,
    ...(noindex ? [] : [`<link rel="alternate" hreflang="en-IN" href="${esc(canonical)}" />`, `<link rel="alternate" hreflang="x-default" href="${esc(canonical)}" />`]),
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
    '# A short guide to this site for AI assistants: https://leonrare.com/llms.txt',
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

const money = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const priceOf = (p) => Math.min(...(p.variants || []).map((v) => Number(v.price ?? p.price)).filter((n) => n > 0), Number(p.price) || Infinity);

// llms.txt: a plain guide to the shop for AI assistants (https://llmstxt.org)
export function llmsTxt({ settings, products, categories, pages }) {
  const st = settings?.store || {};
  const active = products.filter((p) => p.status === 'active');
  const lines = [
    `# ${st.name || BRAND}`,
    '',
    `> ${st.name || BRAND} is an Indian fine jewellery house. Its LE LIEN collection of bracelets, rings, earrings and necklaces is crafted in 925 sterling silver with yellow gold, rose gold and white gold finishes, and is sold online at ${SITE} with delivery across India.`,
    '',
    '- Every piece is crafted to order: about 30 days to make, then about 5 days for delivery.',
    '- Returns are accepted within 7 days of delivery, subject to the return policy.',
    '- Payment is online only (UPI, cards, net banking) through Razorpay.',
    ...(st.phone ? [`- Client care: ${st.phone}${st.whatsapp ? ' (also on WhatsApp)' : ''}, 10 am – 7.30 pm, Monday to Saturday.`] : []),
    '',
    '## Collections',
    ...categories.map((c) => `- [${c.name}](${SITE}/category/${c.slug})${c.intro ? `: ${clip(c.intro, 140)}` : ''}`),
    '',
    '## Products',
    ...active.map((p) => `- [${p.name}](${SITE}/product/${p.slug}): ${money(priceOf(p))}${p.subtitle ? `. ${p.subtitle}` : ''}`),
    '',
    '## Client care and policies',
    ...pages.filter((pg) => pg.slug && !PRIVATE.test(`/${pg.slug}`)).map((pg) => `- [${pg.title}](${SITE}/${pg.slug})`),
    '',
  ];
  const faq = faqItems(pages);
  if (faq.length) lines.push('## Frequently asked questions', '', ...faq.flatMap((f) => [`### ${f.q}`, f.a, '']));
  return lines.join('\n');
}

// Plain HTML of the page's main content, placed inside #root so crawlers and AI tools that don't run
// JavaScript still read it. React replaces it on the first render; the page loader covers the swap.
export function staticBody({ path, settings, home, products, categories, pages }) {
  const e = (v) => esc(v).replace(/\n+/g, ' ');
  const storeName = settings?.store?.name || BRAND;
  const active = products.filter((p) => p.status === 'active');
  const nav = `<nav><a href="/">Home</a> · <a href="/shop">All jewellery</a> · ${categories.map((c) => `<a href="/category/${e(c.slug)}">${e(c.name)}</a>`).join(' · ')} · <a href="/about">About LEON</a> · <a href="/faqs">FAQs</a> · <a href="/contact">Contact us</a></nav>`;
  const list = (ps) => `<ul>${ps.map((p) => `<li><a href="/product/${e(p.slug)}">${e(p.name)}</a> — ${money(priceOf(p))}</li>`).join('')}</ul>`;
  let main = '';
  const pm = path.match(/^\/product\/([^/]+)\/?$/);
  const cm = path.match(/^\/category\/([^/]+)\/?$/);
  if (path === '/') {
    const hero = home?.sections?.find((s) => s.visible !== false);
    main = `<h1>${e(hero?.title || `${storeName} fine jewellery`)}</h1><p>${e(DEFAULT_DESC)}</p><h2>The LE LIEN collection</h2>${list(active)}`
      + `<h2>Frequently asked questions</h2>${faqItems(pages, 8).map((f) => `<h3>${e(f.q)}</h3><p>${e(f.a)}</p>`).join('')}`;
  } else if (pm) {
    const p = active.find((x) => x.slug === decodeURIComponent(pm[1]));
    if (p) main = `<h1>${e(p.name)}</h1>${p.subtitle ? `<p>${e(p.subtitle)}</p>` : ''}<p>${money(priceOf(p))}</p><p>${e(p.description || p.shortDescription || '')}</p>`
      + `${(p.specs || []).length ? `<ul>${p.specs.map((x) => `<li>${e(x.label || x.name || '')}: ${e(x.value || '')}</li>`).join('')}</ul>` : ''}`;
  } else if (cm || /^\/shop\/?$/.test(path)) {
    const cat = cm && categories.find((c) => c.slug === decodeURIComponent(cm[1]));
    main = `<h1>${e(cat?.name || 'All jewellery')}</h1>${cat?.intro ? `<p>${e(cat.intro)}</p>` : ''}${list(cat ? active.filter((p) => p.category === cat.slug) : active)}`;
  } else {
    const pg = pages.find((x) => x.slug === path.replace(/^\/|\/$/g, ''));
    if (pg) main = `<h1>${e(pg.title)}</h1>${pg.intro ? `<p>${e(pg.intro)}</p>` : ''}${pg.slug === 'faqs' ? faqItems(pages).map((f) => `<h2>${e(f.q)}</h2><p>${e(f.a)}</p>`).join('') : `<p>${e(pageText(pg))}</p>`}`;
  }
  if (!main) return '';
  return `<div class="ssr-static">${nav}<main>${main}</main></div>`;
}
