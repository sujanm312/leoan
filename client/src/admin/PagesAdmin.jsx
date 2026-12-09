import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import Fields from './Fields.jsx';

const slugify = (s = '') => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const BLOCK_TYPES = {
  heading: { name: 'Heading', fields: [{ key: 'text', label: 'Heading', type: 'text' }, { key: 'level', label: 'Size', type: 'select', options: [[2, 'Section heading'], [3, 'Small heading']] }], blank: { text: 'New heading', level: 2 } },
  text: { name: 'Paragraphs', fields: [{ key: 'text', label: 'Text (each line becomes a paragraph)', type: 'textarea' }], blank: { text: '' } },
  list: { name: 'Bullet list', fields: [{ key: 'items', label: 'Points', type: 'stringList' }], blank: { items: [''] } },
  faq: { name: 'Questions & answers', fields: [{ key: 'items', label: 'Questions', type: 'list', itemName: 'Question', fields: [{ key: 'q', label: 'Question', type: 'text' }, { key: 'a', label: 'Answer', type: 'textarea' }], newItem: { q: 'New question', a: '' } }], blank: { items: [] } },
  perks: { name: 'Three highlights', fields: [{ key: 'items', label: 'Highlights', type: 'list', itemName: 'Highlight', fields: [{ key: 'title', label: 'Title', type: 'text' }, { key: 'text', label: 'Text', type: 'textarea' }], newItem: { title: 'Highlight', text: '' } }], blank: { items: [] } },
  feature: {
    name: 'Image + text',
    fields: [
      { key: 'image', label: 'Image', type: 'media', accept: 'image/*' },
      { key: 'side', label: 'Image side', type: 'select', options: [['left', 'Left'], ['right', 'Right']] },
      { key: 'eyebrow', label: 'Small heading', type: 'text' },
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'text', label: 'Text', type: 'textarea' },
      { key: 'ctaLabel', label: 'Button text (optional)', type: 'text' },
      { key: 'ctaLink', label: 'Button link', type: 'text' },
    ],
    blank: { image: '', side: 'left', eyebrow: '', title: 'New section', text: '', ctaLabel: '', ctaLink: '' },
  },
  image: { name: 'Full-width image', fields: [{ key: 'image', label: 'Image', type: 'media', accept: 'image/*' }, { key: 'caption', label: 'Caption', type: 'text' }], blank: { image: '', caption: '' } },
};

const PAGE_FIELDS = [
  { key: 'title', label: 'Page title', type: 'text' },
  { key: 'titleAccent', label: 'Gold italic word(s) in the title', type: 'text' },
  { key: 'eyebrow', label: 'Small heading above the title', type: 'text' },
  { key: 'intro', label: 'Intro text', type: 'textarea' },
  { key: 'note', label: 'Small note under the intro (e.g. Last updated…)', type: 'text' },
  { key: 'layout', label: 'Layout', type: 'select', options: [['policy', 'Text page (policies, FAQs) — table of contents'], ['story', 'Story page (About, Care) — big images'], ['contact', 'Contact page (cards + form)'], ['tracking', 'Order tracking form']] },
  { key: 'heroImage', label: 'Top image (optional)', type: 'media', accept: 'image/*' },
  { key: 'heroMobileImage', label: '📱 Top image for phones (optional)', type: 'media', accept: 'image/*' },
  { key: 'showInFooter', label: 'Listed as a page (for footer links)', type: 'toggle' },
];
const CONTACT_FIELDS = [{
  key: 'contact', label: 'Contact details', type: 'group', fields: [
    { key: 'phone', label: 'Phone', type: 'text' },
    { key: 'hours', label: 'Opening hours', type: 'text' },
    { key: 'whatsapp', label: 'WhatsApp number (with country code, digits only)', type: 'text' },
    { key: 'email', label: 'Email', type: 'text' },
    { key: 'address', label: 'Address (one line per row)', type: 'textarea' },
    { key: 'mapLink', label: 'Google Maps link', type: 'text' },
    { key: 'formTitle', label: 'Form title', type: 'text' },
    { key: 'formText', label: 'Form text', type: 'text' },
  ],
}];

function BlocksEditor({ blocks = [], onChange }) {
  const [open, setOpen] = useState(-1);
  const [adding, setAdding] = useState(false);
  const move = (i, d) => { const j = i + d; if (j < 0 || j >= blocks.length) return; const n = [...blocks]; [n[i], n[j]] = [n[j], n[i]]; onChange(n); setOpen(j); };
  return (
    <div className="f-list">
      {blocks.map((b, i) => {
        const t = BLOCK_TYPES[b.type];
        const label = b.title || b.text || (b.items?.[0]?.q) || (typeof b.items?.[0] === 'string' ? b.items[0] : '') || '';
        return (
          <div key={i} className={`f-list__item ${open === i ? 'is-open' : ''}`}>
            <div className="f-list__head">
              <button type="button" className="f-list__title" onClick={() => setOpen(open === i ? -1 : i)}>
                <span className="caret">{open === i ? '▾' : '▸'}</span> <small className="pg-type">{t?.name || b.type}</small> {String(label).slice(0, 60)}
              </button>
              <button type="button" title="Move up" onClick={() => move(i, -1)}>↑</button>
              <button type="button" title="Move down" onClick={() => move(i, 1)}>↓</button>
              <button type="button" className="danger" title="Delete" onClick={() => { if (confirm('Delete this block?')) onChange(blocks.filter((_, j) => j !== i)); }}>✕</button>
            </div>
            {open === i && t && <div className="f-list__body"><Fields fields={t.fields} value={b} onChange={(v) => onChange(blocks.map((x, j) => (j === i ? v : x)))} /></div>}
          </div>
        );
      })}
      {adding ? (
        <div className="ad-addgrid">
          {Object.entries(BLOCK_TYPES).map(([k, t]) => <button key={k} onClick={() => { onChange([...blocks, { type: k, ...structuredClone(t.blank) }]); setOpen(blocks.length); setAdding(false); }}>{t.name}</button>)}
          <button className="ghost" onClick={() => setAdding(false)}>Cancel</button>
        </div>
      ) : <button className="a-btn a-btn--add" onClick={() => setAdding(true)}>+ Add block</button>}
    </div>
  );
}

export default function PagesAdmin({ onStatus, onAuthError }) {
  const [pages, setPages] = useState(null);
  const [saved, setSaved] = useState(null);
  const [sel, setSel] = useState(0);
  const [err, setErr] = useState('');
  useEffect(() => { api.adminPages().then((p) => { setPages(p); setSaved(p); }).catch((e) => { if (e.status === 401) onAuthError(); }); }, []); // eslint-disable-line
  if (!pages) return <p className="ad-empty">Loading…</p>;
  const dirty = JSON.stringify(pages) !== JSON.stringify(saved);
  const page = pages[sel];
  const setPage = (v) => setPages(pages.map((p, i) => (i === sel ? v : p)));
  const save = async () => {
    setErr('');
    try { await api.savePages(pages); setSaved(structuredClone(pages)); onStatus('Pages saved ✓'); } catch (e) { setErr(e.message); }
  };

  return (
    <div className="pg">
      <aside className="pg-list">
        {pages.map((p, i) => (
          <button key={i} className={`pg-row ${i === sel ? 'on' : ''}`} onClick={() => setSel(i)}>
            <b>{p.title}</b><small>/{p.slug}</small>
          </button>
        ))}
        <button className="a-btn a-btn--add" onClick={() => {
          const title = prompt('Name of the new page (e.g. Gift Guide)');
          if (!title?.trim()) return;
          setPages([...pages, { slug: slugify(title), title: title.trim(), eyebrow: '', intro: '', layout: 'policy', heroImage: '', heroMobileImage: '', blocks: [{ type: 'text', text: '' }], showInFooter: true }]);
          setSel(pages.length);
        }}>+ New page</button>
      </aside>
      <div className="pg-edit">
        <div className="pg-head">
          <div><h2>{page?.title}</h2>{page && <a href={`/${page.slug}`} target="_blank" rel="noreferrer" className="a-link">leon…/{page.slug} ↗</a>}</div>
          <div className="a-actions">
            <span className="ad-status">{dirty ? 'Unsaved changes' : 'All changes saved'}</span>
            {page && <button className="a-btn a-btn--ghost danger" onClick={() => { if (confirm(`Delete the page “${page.title}”?`)) { setPages(pages.filter((_, i) => i !== sel)); setSel(0); } }}>Delete page</button>}
            <button className="a-btn a-btn--primary" disabled={!dirty} onClick={save}>Save & publish</button>
          </div>
        </div>
        {err && <p className="a-err">{err}</p>}
        {page && (
          <div className="pg-cols">
            <div className="ad-card ad-form">
              <div className="f"><label className="f-label">Page address (/{page.slug})</label>
                <input className="f-input" value={page.slug} onChange={(e) => setPage({ ...page, slug: e.target.value })} onBlur={(e) => setPage({ ...page, slug: slugify(e.target.value || page.title) })} /></div>
              <div style={{ height: 14 }} />
              <Fields fields={PAGE_FIELDS} value={page} onChange={setPage} />
              {page.layout === 'contact' && <><div style={{ height: 18 }} /><Fields fields={CONTACT_FIELDS} value={page} onChange={setPage} /></>}
            </div>
            {!['contact', 'tracking'].includes(page.layout) && (
              <div className="ad-card ad-form">
                <h3 className="ad-form__title">Page content</h3>
                <BlocksEditor blocks={page.blocks} onChange={(b) => setPage({ ...page, blocks: b })} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function MessagesAdmin({ onAuthError }) {
  const [list, setList] = useState(null);
  const [open, setOpen] = useState(null);
  const load = () => api.adminMessages().then(setList).catch((e) => { if (e.status === 401) onAuthError(); });
  useEffect(() => { load(); }, []); // eslint-disable-line
  const when = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  return (
    <div className="ad-card ad-table">
      <table>
        <thead><tr><th>From</th><th>Subject</th><th>Message</th><th>Received</th></tr></thead>
        <tbody>
          {(list || []).map((m) => (
            <tr key={m.id} className={m.read ? '' : 'unread'} onClick={async () => { setOpen(m); if (!m.read) { await api.markMessage(m.id, true); load(); } }}>
              <td><b>{m.name}</b><small>{m.email}</small></td>
              <td>{m.topic === 'Appointment' ? <span className="pill pill--blue">Appointment</span> : m.topic}{m.orderNumber && <small>{m.orderNumber}</small>}{m.topic === 'Appointment' && <small>{m.preferredDate} · {m.preferredTime}</small>}</td>
              <td className="msg-cell">{m.message.slice(0, 90)}{m.message.length > 90 ? '…' : ''}</td>
              <td>{when(m.at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {list && !list.length && <p className="ad-empty">No messages yet. Messages from the Contact page arrive here.</p>}
      {open && (
        <div className="ad-drawer" onClick={() => setOpen(null)}>
          <aside className="ad-drawer__panel" onClick={(e) => e.stopPropagation()}>
            <div className="ad-drawer__head"><div><h2>{open.name}</h2><small>{when(open.at)} · {open.topic}</small></div><button className="a-icon-btn" onClick={() => setOpen(null)}>✕</button></div>
            <div className="ad-drawer__body">
              <p><a href={`mailto:${open.email}?subject=${encodeURIComponent('Re: ' + open.topic)}`}>{open.email}</a>{open.phone && <> · <a href={`tel:${open.phone}`}>{open.phone}</a></>}</p>
              {open.orderNumber && <p>Order: <b>{open.orderNumber}</b></p>}
              {open.topic === 'Appointment' && (
                <p className="msg-appt">📅 <b>{open.preferredDate && new Date(open.preferredDate).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</b>, {open.preferredTime}<br />Type: <b>{open.mode}</b></p>
              )}
              {open.source && <p className="a-muted">Sent from: {open.source}</p>}
              <p style={{ whiteSpace: 'pre-wrap' }}>{open.message}</p>
              <div className="f-row">
                <a className="a-btn a-btn--primary" href={`mailto:${open.email}?subject=${encodeURIComponent('Re: ' + open.topic)}`}>Reply by email</a>
                {open.phone && <a className="a-btn" href={`https://wa.me/${open.phone.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}`} target="_blank" rel="noreferrer">WhatsApp</a>}
                <button className="a-btn a-btn--ghost danger" onClick={async () => { if (confirm('Delete this message?')) { await api.deleteMessage(open.id); setOpen(null); load(); } }}>Delete</button>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
