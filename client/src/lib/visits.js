// LEON's own visitor counter (Admin → Visitors). No cookies: one id per browser tab, kept only for that tab.
let sid = '';
try { sid = sessionStorage.getItem('leon_sid') || ''; } catch {}
if (!sid) {
  sid = Math.random().toString(36).slice(2) + Date.now().toString(36);
  try { sessionStorage.setItem('leon_sid', sid); } catch {}
}

const send = (url, data) => {
  const body = JSON.stringify({ ...data, sid });
  try {
    if (navigator.sendBeacon && navigator.sendBeacon(url, new Blob([body], { type: 'application/json' }))) return;
  } catch {}
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
};

let current = '/';
let firstView = true;
export function trackVisit(path) {
  if (/^\/admin/.test(path)) return;
  current = path;
  send('/api/t', { path, ref: firstView ? document.referrer : '' });
  firstView = false;
}

// "on the site now": a ping every minute while the tab is visible
let timer = null;
const ping = () => { if (document.visibilityState === 'visible' && !/^\/admin/.test(current)) send('/api/t/ping', { path: current }); };
export function startLivePing() {
  if (timer) return;
  timer = setInterval(ping, 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') ping(); });
}
