import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api.js';

/*
  Admin → Visitors: LEON's own statistics (no cookies), refreshed live.
  - "On the site now" + page views per minute for the last 30 minutes (every 30 s)
  - visitors per day for 7 / 30 / 90 days with a hover crosshair (every minute)
  - top pages, where visitors came from, countries and devices
  Google Analytics and Search Console have the full detail; links at the top.
*/
const INK = '#1f6b3a';
const n0 = (n) => Number(n || 0).toLocaleString('en-IN');
const flag = (cc) => (cc && cc.length === 2 ? String.fromCodePoint(...[...cc.toUpperCase()].map((ch) => 0x1f1a5 + ch.charCodeAt(0))) : '');
const COUNTRY = { IN: 'India', US: 'United States', GB: 'United Kingdom', AE: 'UAE', CA: 'Canada', AU: 'Australia', SG: 'Singapore', BD: 'Bangladesh', DE: 'Germany', FR: 'France', SA: 'Saudi Arabia', NP: 'Nepal' };
const dayLabel = (d, long) => new Date(`${d}T12:00:00`).toLocaleDateString('en-IN', long ? { weekday: 'short', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short' });
const pageName = (p) => (p === '/' ? 'Home' : p.replace(/^\/(product|category)\//, '').replace(/^\//, '').replace(/-/g, ' '));

// visitors per day: a single-series area line with a hover crosshair
function DailyChart({ series }) {
  const W = 760, H = 230, L = 40, R = 12, T = 14, B = 28;
  const [hover, setHover] = useState(-1);
  const box = useRef(null);
  const max = Math.max(4, ...series.map((d) => d.visitors));
  const nice = Math.ceil(max / 4) * 4;
  const x = (i) => L + (series.length <= 1 ? 0 : (i * (W - L - R)) / (series.length - 1));
  const y = (v) => T + (H - T - B) * (1 - v / nice);
  const line = series.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.visitors).toFixed(1)}`).join('');
  const area = `${line}L${x(series.length - 1)},${y(0)}L${x(0)},${y(0)}Z`;
  const ticks = [0, 1, 2, 3, 4].map((k) => (nice / 4) * k);
  const every = Math.ceil(series.length / 7);
  const onMove = (e) => {
    const r = box.current.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - L) / (W - L - R)) * (series.length - 1));
    setHover(Math.max(0, Math.min(series.length - 1, i)));
  };
  const h = series[hover];
  return (
    <div className="an-chart">
      <svg ref={box} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Visitors per day" onMouseMove={onMove} onMouseLeave={() => setHover(-1)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="an-grid" />
            <text x={L - 8} y={y(t) + 4} textAnchor="end" className="an-tick">{n0(t)}</text>
          </g>
        ))}
        {series.map((d, i) => (i % every === 0 || i === series.length - 1) && (
          <text key={d.day} x={x(i)} y={H - 8} textAnchor={i === 0 ? 'start' : i === series.length - 1 ? 'end' : 'middle'} className="an-tick">{dayLabel(d.day)}</text>
        ))}
        <path d={area} fill={INK} opacity=".12" />
        <path d={line} fill="none" stroke={INK} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {h && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={T} y2={y(0)} className="an-cross" />
            <circle cx={x(hover)} cy={y(h.visitors)} r="5" fill={INK} stroke="#fff" strokeWidth="2" />
          </g>
        )}
      </svg>
      {h && (
        <div className="an-tip" style={{ left: `${(x(hover) / W) * 100}%` }}>
          <b>{dayLabel(h.day, true)}</b>
          <span>{n0(h.visitors)} visitors</span>
          <span>{n0(h.views)} page views</span>
        </div>
      )}
    </div>
  );
}

// page views per minute, last 30 minutes (newest on the right)
function MinuteBars({ minutes }) {
  const W = 360, H = 90, gap = 2;
  const max = Math.max(3, ...minutes);
  const bw = (W - gap * (minutes.length - 1)) / minutes.length;
  const [hover, setHover] = useState(-1);
  return (
    <div className="an-chart an-chart--mini">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Page views per minute, last 30 minutes" onMouseLeave={() => setHover(-1)}>
        {minutes.map((v, i) => {
          const h = v ? Math.max(4, (v / max) * (H - 4)) : 2;
          return (
            <g key={i} onMouseEnter={() => setHover(i)}>
              <rect x={i * (bw + gap)} y={0} width={bw} height={H} fill="transparent" />
              <rect x={i * (bw + gap)} y={H - h} width={bw} height={h} rx={v ? 3 : 1} fill={v ? INK : '#e3e6e0'} opacity={hover === -1 || hover === i ? 1 : 0.45} />
            </g>
          );
        })}
      </svg>
      <div className="an-mini-foot"><span>30 min ago</span><span>{hover >= 0 ? `${minutes[hover]} page views · ${minutes.length - hover} min ago` : 'per minute'}</span><span>now</span></div>
    </div>
  );
}

const List = ({ title, rows, label, value, empty = 'No data yet' }) => {
  const max = Math.max(1, ...(rows || []).map(value));
  return (
    <div className="ad-card an-list">
      <h3>{title}</h3>
      {!rows?.length ? <p className="an-empty">{empty}</p> : rows.map((r, i) => (
        <div key={i} className="an-row">
          <span className="an-row__bar" style={{ width: `${(value(r) / max) * 100}%` }} />
          <span className="an-row__label">{label(r)}</span>
          <b>{n0(value(r))}</b>
        </div>
      ))}
    </div>
  );
};

export default function AnalyticsAdmin({ onAuthError }) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [live, setLive] = useState(null);
  const [table, setTable] = useState(false);
  const fail = (e) => { if (e.status === 401) onAuthError(); };

  useEffect(() => {
    let stop = false;
    const load = () => { if (document.hidden) return; api.adminAnalytics(days).then((d) => { if (!stop) setData(d); }).catch(fail); };
    load();
    const t = setInterval(load, 600000);
    return () => { stop = true; clearInterval(t); };
  }, [days]); // eslint-disable-line
  useEffect(() => {
    let stop = false;
    const load = () => { if (document.hidden) return; api.adminLive().then((d) => { if (!stop) setLive(d); }).catch(fail); };
    load();
    const t = setInterval(load, 30000);
    return () => { stop = true; clearInterval(t); };
  }, []); // eslint-disable-line

  const change = useMemo(() => {
    if (!data?.previous?.visitors) return null;
    return Math.round(((data.totals.visitors - data.previous.visitors) / data.previous.visitors) * 100);
  }, [data]);

  return (
    <div className="an">
      <div className="an-top">
        <div className="a-seg">{[7, 30, 90].map((d) => <button key={d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>{d} days</button>)}</div>
        <a className="a-btn" href="https://analytics.google.com/analytics/web/#/a404072915p549191512/realtime/overview" target="_blank" rel="noreferrer">Google Analytics ↗</a>
        <a className="a-btn" href="https://search.google.com/search-console?resource_id=https%3A%2F%2Fleonrare.com%2F" target="_blank" rel="noreferrer">Search Console ↗</a>
      </div>

      <div className="an-tiles">
        <div className="ad-card an-tile an-tile--live">
          <small><i className="an-pulse" />On the site now</small>
          <b>{live ? n0(live.now) : '…'}</b>
          <span>updates every 30 seconds</span>
        </div>
        <div className="ad-card an-tile"><small>Visitors today</small><b>{data ? n0(data.today.visitors) : '…'}</b><span>{data ? `${n0(data.today.views)} page views` : ''}</span></div>
        <div className="ad-card an-tile">
          <small>Visitors · last {days} days</small><b>{data ? n0(data.totals.visitors) : '…'}</b>
          <span>{change == null ? 'no earlier period to compare' : `${change >= 0 ? '▲' : '▼'} ${Math.abs(change)}% vs the ${days} days before`}</span>
        </div>
        <div className="ad-card an-tile"><small>Page views · last {days} days</small><b>{data ? n0(data.totals.views) : '…'}</b><span>{data ? `${n0(data.totals.sessions)} visits (sessions)` : ''}</span></div>
      </div>

      <div className="an-grid2">
        <div className="ad-card an-card">
          <div className="an-card__head">
            <h3>Visitors per day</h3>
            <button className="an-link" onClick={() => setTable(!table)}>{table ? 'Show graph' : 'Show as table'}</button>
          </div>
          {!data ? <p className="an-empty">Loading…</p> : table ? (
            <div className="an-table">
              <table><thead><tr><th>Day</th><th className="r">Visitors</th><th className="r">Page views</th></tr></thead>
                <tbody>{[...data.series].reverse().map((d) => <tr key={d.day}><td>{dayLabel(d.day, true)}</td><td className="r">{n0(d.visitors)}</td><td className="r">{n0(d.views)}</td></tr>)}</tbody></table>
            </div>
          ) : <DailyChart series={data.series} />}
          <p className="an-note">Visitors are counted once per day per browser. Counting started on the day this page was added.</p>
        </div>
        <div className="ad-card an-card">
          <h3>Right now</h3>
          {live ? <MinuteBars minutes={live.minutes} /> : <p className="an-empty">Loading…</p>}
          <h4>Pages being viewed</h4>
          {!live?.pages?.length ? <p className="an-empty">Nobody on the site at the moment</p> : live.pages.map((p) => (
            <div key={p.path} className="an-live-row"><span>{pageName(p.path)}</span><b>{p.n}</b></div>
          ))}
        </div>
      </div>

      <div className="an-grid4">
        <List title="Top pages" rows={data?.pages} label={(r) => pageName(r.path)} value={(r) => r.views} />
        <List title="Where visitors came from" rows={data?.referrers} label={(r) => r.ref} value={(r) => r.visitors} empty="Mostly direct visits so far" />
        <List title="Countries" rows={data?.countries} label={(r) => `${flag(r.country)} ${COUNTRY[r.country] || r.country}`} value={(r) => r.visitors} />
        <List title="Devices" rows={data?.devices} label={(r) => r.device} value={(r) => r.visitors} />
      </div>
    </div>
  );
}
