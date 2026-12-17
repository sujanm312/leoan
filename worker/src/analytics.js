import crypto from 'node:crypto';

/*
  LEON's own visitor statistics, shown in Admin → Visitors.
  - the site sends one hit per page view (POST /api/t) and a ping every minute while the tab is open
  - no cookies and no personal data: a visitor is a hash of IP + browser + the day, so it changes every day
  - bots, the admin and the shop's own API are not counted
*/

const BOT = /bot|crawl|spider|slurp|bing|facebookexternalhit|preview|headless|lighthouse|pingdom|uptime|monitor|curl|wget|python|axios|node-fetch|go-http/i;
const LIVE_MS = 2 * 60 * 1000; // "on the site now" = seen in the last 2 minutes
const KEEP_DAYS = 400;

// India time, so "today" matches the shop's day
const istDay = (ms) => new Date(ms + 5.5 * 3600000).toISOString().slice(0, 10);
const deviceOf = (ua) => (/ipad|tablet/i.test(ua) ? 'Tablet' : /mobi|android|iphone/i.test(ua) ? 'Mobile' : 'Desktop');
const cleanPath = (p) => {
  const s = String(p || '/').split('#')[0].split('?')[0].slice(0, 200);
  return s.startsWith('/') ? s : '/';
};
const refHost = (r, self) => {
  try { const h = new URL(String(r)).hostname.replace(/^www\./, ''); return h && h !== self ? h.slice(0, 120) : ''; } catch { return ''; }
};

function who(c, body) {
  const ua = c.req.header('user-agent') || '';
  if (!ua || BOT.test(ua)) return null;
  const path = cleanPath(body.path);
  if (/^\/(admin|api)(\/|$)/.test(path)) return null;
  const now = Date.now();
  const day = istDay(now);
  const ip = c.req.header('cf-connecting-ip') || '';
  const vid = crypto.createHash('sha256').update(`${day}|${ip}|${ua}|${c.env.TOKEN_SECRET}`).digest('hex').slice(0, 20);
  const cf = c.req.raw.cf || {};
  return {
    now, day, path, vid, sid: String(body.sid || '').slice(0, 40) || vid,
    ref: refHost(body.ref, 'leonrare.com'), country: String(cf.country || '').slice(0, 2), city: String(cf.city || '').slice(0, 60), device: deviceOf(ua),
  };
}

export function mountAnalytics(app, { requireAdmin }) {
  // one page view
  app.post('/api/t', async (c) => {
    const w = who(c, await c.req.json().catch(() => ({})));
    if (!w) return c.body(null, 204);
    await c.env.DB.batch([
      c.env.DB.prepare('INSERT INTO visits (at, day, path, vid, sid, ref, country, city, device) VALUES (?,?,?,?,?,?,?,?,?)')
        .bind(w.now, w.day, w.path, w.vid, w.sid, w.ref, w.country, w.city, w.device),
      c.env.DB.prepare('INSERT INTO live (sid, vid, path, country, device, at) VALUES (?,?,?,?,?,?) ON CONFLICT(sid) DO UPDATE SET path=excluded.path, at=excluded.at')
        .bind(w.sid, w.vid, w.path, w.country, w.device, w.now),
    ]);
    // tidy up now and then (old live rows, visits older than ~13 months)
    if (Math.random() < 0.02) {
      c.executionCtx.waitUntil(c.env.DB.batch([
        c.env.DB.prepare('DELETE FROM live WHERE at < ?').bind(w.now - 3600000),
        c.env.DB.prepare('DELETE FROM visits WHERE at < ?').bind(w.now - KEEP_DAYS * 864e5),
      ]));
    }
    return c.body(null, 204);
  });
  // still here (every minute while the tab is open and visible)
  app.post('/api/t/ping', async (c) => {
    const w = who(c, await c.req.json().catch(() => ({})));
    if (!w) return c.body(null, 204);
    await c.env.DB.prepare('INSERT INTO live (sid, vid, path, country, device, at) VALUES (?,?,?,?,?,?) ON CONFLICT(sid) DO UPDATE SET path=excluded.path, at=excluded.at')
      .bind(w.sid, w.vid, w.path, w.country, w.device, w.now).run();
    return c.body(null, 204);
  });

  // right now: visitors on the site and the pages they are on
  app.get('/api/admin/analytics/live', requireAdmin, async (c) => {
    const since = Date.now() - LIVE_MS;
    const [n, pages, countries, devices] = await c.env.DB.batch([
      c.env.DB.prepare('SELECT COUNT(DISTINCT vid) AS n FROM live WHERE at > ?').bind(since),
      c.env.DB.prepare('SELECT path, COUNT(DISTINCT vid) AS n FROM live WHERE at > ? GROUP BY path ORDER BY n DESC LIMIT 10').bind(since),
      c.env.DB.prepare("SELECT country, COUNT(DISTINCT vid) AS n FROM live WHERE at > ? AND country <> '' GROUP BY country ORDER BY n DESC LIMIT 8").bind(since),
      c.env.DB.prepare('SELECT device, COUNT(DISTINCT vid) AS n FROM live WHERE at > ? GROUP BY device ORDER BY n DESC').bind(since),
    ]);
    // page views per minute over the last 30 minutes
    const from = Date.now() - 30 * 60000;
    const per = await c.env.DB.prepare('SELECT CAST((at - ?) / 60000 AS INTEGER) AS m, COUNT(*) AS n FROM visits WHERE at > ? GROUP BY m').bind(from, from).all();
    const minutes = Array.from({ length: 30 }, (_, i) => (per.results || []).find((r) => r.m === i)?.n || 0);
    return c.json({ now: n.results?.[0]?.n || 0, pages: pages.results, countries: countries.results, devices: devices.results, minutes, at: Date.now() });
  });

  // a period: daily visitors / page views, and the top pages, sources, countries and devices
  // these totals scan the whole visits table, so one result is kept for 10 minutes
  // (an admin tab left open used to re-run them every minute and used up D1's free daily reads)
  app.get('/api/admin/analytics', requireAdmin, async (c) => {
    const days = Math.max(1, Math.min(365, Number(c.req.query('days')) || 30));
    const cacheKey = new Request(`https://analytics.cache/summary?days=${days}`);
    const hit = await caches.default.match(cacheKey).catch(() => null);
    if (hit) return c.json(await hit.json());
    const today = istDay(Date.now());
    const first = istDay(Date.now() - (days - 1) * 864e5);
    const prevFirst = istDay(Date.now() - (2 * days - 1) * 864e5);
    const q = (sql, ...p) => c.env.DB.prepare(sql).bind(...p);
    const [daily, pages, refs, countries, devices, totals, prev, todayRow] = await c.env.DB.batch([
      q('SELECT day, COUNT(DISTINCT vid) AS visitors, COUNT(*) AS views FROM visits WHERE day >= ? GROUP BY day ORDER BY day', first),
      q('SELECT path, COUNT(*) AS views, COUNT(DISTINCT vid) AS visitors FROM visits WHERE day >= ? GROUP BY path ORDER BY views DESC LIMIT 12', first),
      q("SELECT ref, COUNT(DISTINCT vid) AS visitors FROM visits WHERE day >= ? AND ref <> '' GROUP BY ref ORDER BY visitors DESC LIMIT 10", first),
      q("SELECT country, COUNT(DISTINCT vid) AS visitors FROM visits WHERE day >= ? AND country <> '' GROUP BY country ORDER BY visitors DESC LIMIT 10", first),
      q('SELECT device, COUNT(DISTINCT vid) AS visitors FROM visits WHERE day >= ? GROUP BY device ORDER BY visitors DESC', first),
      q('SELECT COUNT(DISTINCT vid || day) AS visitors, COUNT(*) AS views, COUNT(DISTINCT sid) AS sessions FROM visits WHERE day >= ?', first),
      q('SELECT COUNT(DISTINCT vid || day) AS visitors, COUNT(*) AS views FROM visits WHERE day >= ? AND day < ?', prevFirst, first),
      q('SELECT COUNT(DISTINCT vid) AS visitors, COUNT(*) AS views FROM visits WHERE day = ?', today),
    ]);
    // every day in the period, also days with no visits
    const byDay = new Map((daily.results || []).map((r) => [r.day, r]));
    const series = Array.from({ length: days }, (_, i) => {
      const d = istDay(Date.now() - (days - 1 - i) * 864e5);
      const r = byDay.get(d);
      return { day: d, visitors: r?.visitors || 0, views: r?.views || 0 };
    });
    const t = totals.results?.[0] || {};
    const body = {
      days, series, today: todayRow.results?.[0] || { visitors: 0, views: 0 },
      totals: { visitors: t.visitors || 0, views: t.views || 0, sessions: t.sessions || 0 },
      previous: prev.results?.[0] || { visitors: 0, views: 0 },
      pages: pages.results, referrers: refs.results, countries: countries.results, devices: devices.results,
    };
    c.executionCtx.waitUntil(caches.default.put(cacheKey, new Response(JSON.stringify(body), { headers: { 'Cache-Control': 'max-age=600' } })).catch(() => {}));
    return c.json(body);
  });
}
