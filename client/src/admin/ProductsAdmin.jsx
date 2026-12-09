import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api.js';
import Fields from './Fields.jsx';
import MediaPicker from './MediaPicker.jsx';
import { sized } from '../lib/img.js';
import { inr } from '../lib/store.js';

const uid = () => Math.random().toString(36).slice(2, 8);
const slugify = (s = '') => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const comboKey = (o) => Object.entries(o).map(([k, v]) => `${k}=${v}`).sort().join('|');
const hexToRgb = (h = '#cccccc') => [1, 3, 5].map((i) => +(parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3));
const rgbToHex = (a) => (a ? '#' + a.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, '0')).join('') : '#cccccc');

const BLANK = () => ({
  id: '', slug: '', name: 'New Creation', subtitle: '', collection: '', category: '', status: 'draft', featured: false,
  price: 0, compareAt: null, shortDescription: '', description: '', specs: [],
  options: [{ name: 'Colour', type: 'colour', values: [{ value: 'Yellow Gold', hex: '#D9B46A' }] }],
  variants: [], media: [], model3d: null,
});

// every combination of option values, keeping prices/stock already entered
function buildVariants(p) {
  let combos = [{}];
  for (const o of p.options) {
    if (!o.values.length) continue;
    combos = combos.flatMap((c) => o.values.map((v) => ({ ...c, [o.name]: v.value })));
  }
  const old = new Map(p.variants.map((v) => [comboKey(v.options), v]));
  const code = (p.specs.find((s) => /code/i.test(s.label))?.value || p.slug || 'LEON').toUpperCase();
  return combos.map((c) => old.get(comboKey(c)) || {
    id: `${p.slug || 'p'}-${uid()}`, options: c, price: p.price, stock: 0,
    sku: `${code}-${Object.values(c).map((x) => x.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase()).join('-')}`,
  });
}

const BASIC_FIELDS = (cats) => [
  { key: 'name', label: 'Product name', type: 'text' },
  { key: 'subtitle', label: 'Subtitle (shown in italics)', type: 'text' },
  { key: 'collection', label: 'Collection (e.g. EON)', type: 'text' },
  { key: 'category', label: 'Category', type: 'select', options: [['', '— none —'], ...cats.map((c) => [c.slug, c.name])] },
  { key: 'status', label: 'Status', type: 'select', options: [['active', 'Active — visible in the shop'], ['draft', 'Draft — hidden']] },
  { key: 'featured', label: 'Featured (shown first)', type: 'toggle' },
  { key: 'badge', label: 'Badge on the product (e.g. New, Must have — empty for none)', type: 'text' },
  { key: 'type', label: 'Type (used in the category filters, e.g. Rigid, Band, Hoop)', type: 'text' },
  { key: 'material', label: 'Material line under the name (category pages)', type: 'text' },
  { key: 'shortDescription', label: 'Product description (shown at the top, 3 lines + Read more)', type: 'textarea' },
  { key: 'story', label: 'Product story (opens in a popup — leave empty to hide the button)', type: 'textarea' },
  { key: 'description', label: 'Full description', type: 'textarea' },
  {
    key: 'specs', label: 'Specifications', type: 'list', itemName: 'Spec',
    fields: [{ key: 'label', label: 'Label', type: 'text' }, { key: 'value', label: 'Value', type: 'text' }],
    newItem: { label: 'Material', value: '' },
  },
];

function OptionsEditor({ p, set }) {
  const update = (i, o) => set({ ...p, options: p.options.map((x, j) => (j === i ? o : x)) });
  return (
    <div className="pa-options">
      {p.options.map((o, i) => (
        <div className="pa-opt" key={i}>
          <div className="f-row">
            <input className="f-input" value={o.name} onChange={(e) => update(i, { ...o, name: e.target.value })} placeholder="Option name (Colour, Size, Style…)" />
            <select className="f-input" style={{ width: 150 }} value={o.type} onChange={(e) => update(i, { ...o, type: e.target.value })}>
              <option value="colour">Colour dots</option>
              <option value="chip">Boxes</option>
            </select>
            <button className="a-btn a-btn--ghost danger" onClick={() => set({ ...p, options: p.options.filter((_, j) => j !== i) })}>Remove</button>
          </div>
          <div className="pa-vals">
            {o.values.map((v, k) => (
              <span className="pa-val" key={k}>
                {o.type === 'colour' && <input type="color" value={v.hex || '#cccccc'} onChange={(e) => update(i, { ...o, values: o.values.map((x, m) => (m === k ? { ...x, hex: e.target.value } : x)) })} />}
                <input value={v.value} onChange={(e) => update(i, { ...o, values: o.values.map((x, m) => (m === k ? { ...x, value: e.target.value } : x)) })} />
                <button onClick={() => update(i, { ...o, values: o.values.filter((_, m) => m !== k) })} aria-label="Remove value">✕</button>
              </span>
            ))}
            <button className="a-btn" onClick={() => update(i, { ...o, values: [...o.values, { value: `New ${o.name.toLowerCase()}`, ...(o.type === 'colour' ? { hex: '#cccccc' } : {}) }] })}>+ Value</button>
          </div>
        </div>
      ))}
      <button className="a-btn a-btn--add" onClick={() => set({ ...p, options: [...p.options, { name: 'Size', type: 'chip', values: [] }] })}>+ Add option (Size, Style…)</button>
      <p className="f-help">An option named “Size” must be chosen by the customer; other options start on their first value.</p>
    </div>
  );
}

function VariantsTable({ p, set, currencies = [] }) {
  const [bulk, setBulk] = useState('');
  const others = currencies.filter((c) => c.enabled !== false && c.code !== 'INR');
  const conv = (inr, c) => { const step = Number(c.roundTo) || 1; return Math.max(step, Math.round((Number(inr) || 0) / Number(c.rate || 1) / step) * step); };
  const update = (i, patch) => set({ ...p, variants: p.variants.map((v, j) => (j === i ? { ...v, ...patch } : v)) });
  return (
    <div>
      <div className="f-row" style={{ marginBottom: 10 }}>
        <button className="a-btn" onClick={() => set({ ...p, variants: buildVariants(p) })}>↻ Update combinations from options</button>
        <input className="f-input" style={{ width: 120 }} placeholder="Price for all" value={bulk} onChange={(e) => setBulk(e.target.value)} />
        <button className="a-btn" disabled={!bulk} onClick={() => { set({ ...p, variants: p.variants.map((v) => ({ ...v, price: Number(bulk) })) }); setBulk(''); }}>Apply</button>
      </div>
      <div className="pa-table">
        <table>
          <thead><tr>{p.options.map((o) => <th key={o.name}>{o.name}</th>)}<th>Price ₹</th>{others.map((c) => <th key={c.code} title={`Leave empty to convert from ₹ at ${c.rate}`}>{c.code}</th>)}<th>Stock</th><th>SKU</th></tr></thead>
          <tbody>
            {p.variants.map((v, i) => (
              <tr key={v.id}>
                {p.options.map((o) => <td key={o.name}>{v.options[o.name] ?? '—'}</td>)}
                <td><input type="number" value={v.price ?? ''} onChange={(e) => update(i, { price: Number(e.target.value) })} /></td>
                {others.map((c) => (
                  <td key={c.code}>
                    <input type="number" className="pa-cur" placeholder={String(conv(v.price ?? p.price, c))} value={v.prices?.[c.code] ?? ''}
                      onChange={(e) => {
                        const prices = { ...(v.prices || {}) };
                        if (e.target.value === '') delete prices[c.code]; else prices[c.code] = Number(e.target.value);
                        update(i, { prices });
                      }} />
                  </td>
                ))}
                <td><input type="number" value={v.stock ?? 0} onChange={(e) => update(i, { stock: Number(e.target.value) })} className={Number(v.stock) > 0 ? '' : 'zero'} /></td>
                <td><input value={v.sku || ''} onChange={(e) => update(i, { sku: e.target.value })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!p.variants.length && <p className="a-muted" style={{ padding: 12 }}>No variants yet — press “Update combinations”.</p>}
      </div>
    </div>
  );
}

function MediaEditor({ p, set }) {
  const [pick, setPick] = useState(false);
  const update = (i, m) => set({ ...p, media: p.media.map((x, j) => (j === i ? m : x)) });
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= p.media.length) return;
    const n = [...p.media];
    [n[i], n[j]] = [n[j], n[i]];
    set({ ...p, media: n });
  };
  return (
    <div>
      <p className="f-help">Tag each photo with the finish/style it shows — the product page shows only the photos that match the customer’s choice. “Any” shows it for every choice.</p>
      <div className="pa-media">
        {p.media.map((m, i) => (
          <div className="pa-media__item" key={m.url + i}>
            <img src={sized(m.url, 480)} alt="" />
            {p.options.filter((o) => !/size/i.test(o.name)).map((o) => (
              <select key={o.name} value={m.tags?.[o.name] || ''} onChange={(e) => {
                const tags = { ...(m.tags || {}) };
                if (e.target.value) tags[o.name] = e.target.value; else delete tags[o.name];
                update(i, { ...m, tags });
              }}>
                <option value="">{o.name}: Any</option>
                {o.values.map((v) => <option key={v.value} value={v.value}>{v.value}</option>)}
              </select>
            ))}
            <div className="pa-media__btns">
              <button onClick={() => move(i, -1)} title="Move earlier">←</button>
              <button onClick={() => move(i, 1)} title="Move later">→</button>
              <button className="danger" onClick={() => set({ ...p, media: p.media.filter((_, j) => j !== i) })} title="Remove">✕</button>
            </div>
          </div>
        ))}
        <button className="pa-media__add" onClick={() => setPick(true)}>+ Add photos</button>
      </div>
      {pick && (
        <MediaPicker accept="image/*" onClose={() => setPick(false)}
          onPick={(url) => { set({ ...p, media: [...p.media, { url, alt: p.name, tags: {} }] }); setPick(false); }}
          onPickMany={(urls) => { set({ ...p, media: [...p.media, ...urls.map((url) => ({ url, alt: p.name, tags: {} }))] }); setPick(false); }} />
      )}
    </div>
  );
}

function ModelEditor({ p, set }) {
  const m = p.model3d;
  const [pickFor, setPickFor] = useState(null); // 'main' | option value
  const colourOpt = p.options.find((o) => o.type === 'colour');
  const switchOpt = p.options.find((o) => o.name === m?.switchBy);
  const upd = (patch) => set({ ...p, model3d: { ...m, ...patch } });
  if (!m) {
    return (
      <div>
        <p className="f-help">Add a GLB, glTF, or GTS 3D model to show an interactive 360° view as the first gallery item. GTS files convert to GLB automatically on upload, and the metal colour follows the chosen finish.</p>
        <button className="a-btn" onClick={() => set({ ...p, model3d: { url: '', material: 'metal', colourBy: colourOpt?.name || '', colours: Object.fromEntries((colourOpt?.values || []).map((v) => [v.value, hexToRgb(v.hex)])), environment: '/uploads/products/leon-3d-gold-studio.png', exposure: 1.4, roughness: 0.14, switchBy: '', byValue: {} } })}>+ Add 3D model</button>
      </div>
    );
  }
  return (
    <div className="fields">
      <div className="f">
        <label className="f-label">Main model (.glb / .gts)</label>
        <div className="f-row">
          <input className="f-input" value={m.url} onChange={(e) => upd({ url: e.target.value })} />
          <button className="a-btn" onClick={() => setPickFor('main')}>Choose / Upload</button>
        </div>
      </div>
      <div className="f">
        <label className="f-label">Different model for each…</label>
        <select className="f-input" value={m.switchBy || ''} onChange={(e) => upd({ switchBy: e.target.value })}>
          <option value="">— same model for all —</option>
          {p.options.filter((o) => o.type !== 'colour').map((o) => <option key={o.name} value={o.name}>{o.name}</option>)}
        </select>
      </div>
      {switchOpt && switchOpt.values.map((v) => (
        <div className="f" key={v.value}>
          <label className="f-label">Model for {v.value}</label>
          <div className="f-row">
            <input className="f-input" value={m.byValue?.[v.value] || ''} onChange={(e) => upd({ byValue: { ...m.byValue, [v.value]: e.target.value } })} />
            <button className="a-btn" onClick={() => setPickFor(v.value)}>Choose</button>
          </div>
        </div>
      ))}
      {colourOpt && (
        <div className="f">
          <label className="f-label">Metal colour in 3D for each finish</label>
          <div className="pa-vals">
            {colourOpt.values.map((v) => (
              <span className="pa-val" key={v.value}>
                <input type="color" value={rgbToHex(m.colours?.[v.value])} onChange={(e) => upd({ colourBy: colourOpt.name, colours: { ...m.colours, [v.value]: hexToRgb(e.target.value) } })} />
                <em>{v.value}</em>
              </span>
            ))}
          </div>
        </div>
      )}
      <Fields
        fields={[
          { key: 'material', label: 'Name of the metal material inside the model', type: 'text' },
          { key: 'exposure', label: 'Brightness', type: 'range', min: 0.5, max: 2.5, step: 0.05 },
          { key: 'roughness', label: 'Shine (lower = shinier)', type: 'range', min: 0, max: 0.6, step: 0.01 },
          { key: 'environment', label: 'Lighting image (HDR/PNG)', type: 'media', accept: 'image/*' },
        ]}
        value={m}
        onChange={(v) => set({ ...p, model3d: v })}
      />
      <button className="a-btn a-btn--ghost danger" onClick={() => set({ ...p, model3d: null })}>Remove 3D model</button>
      {pickFor && (
        <MediaPicker accept=".glb,.gltf,.gts" onClose={() => setPickFor(null)} onPick={(url) => {
          if (pickFor === 'main') upd({ url }); else upd({ byValue: { ...m.byValue, [pickFor]: url } });
          setPickFor(null);
        }} />
      )}
    </div>
  );
}

// 360° view from ordinary photos: shots taken all around the piece, in order
function SpinEditor({ p, set }) {
  const [pick, setPick] = useState(false);
  const frames = p.spin360?.frames || [];
  const put = (f) => set({ ...p, spin360: { frames: f } });
  return (
    <div className="pa-spin">
      <h3>360° view from photos</h3>
      <p className="f-help">
        Put the piece on a turntable (or turn it by hand on a fixed spot), keep the camera still, and take one photo every 10–15° — 24 to 36 photos for a full turn,
        same light and background. Upload them all at once in order. With 8 or more photos the product page shows a 360° view customers can drag to turn.
        {frames.length > 0 && frames.length < 8 && <b> Add at least {8 - frames.length} more.</b>}
      </p>
      <div className="pa-spin__grid">
        {frames.map((f, i) => (
          <div key={f + i} className="pa-spin__item">
            <img src={sized(f, 480)} alt="" />
            <span>{i + 1}</span>
            <button className="danger" onClick={() => put(frames.filter((_, j) => j !== i))} aria-label="Remove">✕</button>
          </div>
        ))}
        <button className="pa-media__add" onClick={() => setPick(true)}>+ Add photos</button>
      </div>
      {frames.length > 0 && (
        <div className="f-row" style={{ marginTop: 10 }}>
          <button className="a-btn" onClick={() => put([...frames].reverse())}>Reverse order</button>
          <button className="a-btn" onClick={() => put([...frames].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })))}>Sort by file name</button>
          <button className="a-btn a-btn--ghost danger" onClick={() => { if (confirm('Remove all 360° photos?')) put([]); }}>Remove all</button>
        </div>
      )}
      {pick && (
        <MediaPicker accept="image/*" onClose={() => setPick(false)}
          onPick={(url) => { put([...frames, url]); setPick(false); }}
          onPickMany={(urls) => { put([...frames, ...urls]); setPick(false); }} />
      )}
    </div>
  );
}

export default function ProductsAdmin({ onAuthError }) {
  const [list, setList] = useState(null);
  const [cats, setCats] = useState([]);
  const [currencies, setCurrencies] = useState([]);
  useEffect(() => { api.settings().then((s) => setCurrencies(s.currencies || [])).catch(() => {}); }, []);
  const [selId, setSelId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [section, setSection] = useState('basics');

  const load = () => api.adminProducts().then(setList).catch((e) => { if (e.status === 401) onAuthError(); else setStatus(e.message); });
  useEffect(() => { load(); api.categories().then(setCats); }, []);

  const saved = useMemo(() => list?.find((x) => x.id === selId), [list, selId]);
  const dirty = draft && JSON.stringify(draft) !== JSON.stringify(saved || null);

  const open = (p) => {
    if (dirty && !confirm('Discard unsaved changes to this product?')) return;
    setSelId(p.id); setDraft(structuredClone(p)); setSection('basics'); setStatus('');
  };
  const create = () => {
    if (dirty && !confirm('Discard unsaved changes to this product?')) return;
    const p = BLANK(); p.id = `new-${uid()}`; p.slug = `new-creation-${uid()}`;
    p.variants = buildVariants(p);
    setSelId(p.id); setDraft(p); setSection('basics');
  };
  const save = async () => {
    setStatus('Saving…');
    try {
      const p = { ...draft, slug: slugify(draft.slug || draft.name) };
      if (!p.variants.length) p.variants = buildVariants(p);
      const out = await api.saveProduct(selId.startsWith('new-') ? p.slug : selId, { ...p, id: selId.startsWith('new-') ? p.slug : p.id });
      await load();
      setSelId(out.id); setDraft(structuredClone(out));
      setStatus('Saved ✓'); setTimeout(() => setStatus(''), 2000);
    } catch (e) { if (e.status === 401) onAuthError(); setStatus(e.message); }
  };
  const remove = async () => {
    if (!confirm(`Delete "${draft.name}" permanently? This cannot be undone.`)) return;
    if (!selId.startsWith('new-')) await api.deleteProduct(selId);
    setSelId(null); setDraft(null); load();
  };

  const shown = (list || []).filter((p) => !q || `${p.name} ${p.collection} ${p.category}`.toLowerCase().includes(q.toLowerCase()));
  const optsChanged = draft && draft.variants.length !== buildVariants({ ...draft, variants: [] }).length;

  return (
    <div className="pa">
      <aside className="a-panel pa-list">
        <div className="f-row" style={{ marginBottom: 10 }}>
          <input className="f-input" placeholder="Search products…" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="a-btn a-btn--primary" onClick={create}>+ New</button>
        </div>
        {!list && <p className="a-muted">Loading…</p>}
        {shown.map((p) => (
          <button key={p.id} className={`pa-row ${p.id === selId ? 'on' : ''}`} onClick={() => open(p)}>
            {p.media[0] ? <img src={sized(p.media[0].url, 480)} alt="" /> : <span className="pa-row__noimg" />}
            <span className="pa-row__meta">
              <b>{p.name}</b>
              <small>{p.collection} · {inr(Math.min(...p.variants.map((v) => v.price ?? p.price), p.price || Infinity))} · {p.variants.length} variants</small>
            </span>
            <span className={`pa-pill ${p.status === 'active' ? 'on' : ''}`}>{p.status === 'active' ? 'Live' : 'Draft'}</span>
          </button>
        ))}
        {draft?.id.startsWith('new-') && <div className="pa-row on"><span className="pa-row__noimg" /><span className="pa-row__meta"><b>{draft.name}</b><small>Not saved yet</small></span></div>}
      </aside>

      <section className="pa-edit">
        {!draft ? (
          <div className="pa-empty"><p>Choose a product on the left, or create a new one.</p></div>
        ) : (
          <>
            <div className="pa-head">
              <div>
                <h2>{draft.name || 'Untitled'}</h2>
                <small className="a-muted">/product/{slugify(draft.slug || draft.name)}</small>
              </div>
              <div className="a-actions">
                <span className="a-status">{status || (dirty ? 'Unsaved changes' : 'Saved')}</span>
                {!draft.id.startsWith('new-') && <a className="a-btn a-btn--ghost" href={`/product/${draft.slug}${draft.status !== 'active' ? '?preview=1' : ''}`} target="_blank" rel="noreferrer">View ↗</a>}
                <button className="a-btn a-btn--ghost danger" onClick={remove}>Delete</button>
                <button className="a-btn a-btn--primary" disabled={!dirty} onClick={save}>Save product</button>
              </div>
            </div>
            <nav className="pa-tabs">
              {[['basics', 'Details'], ['pricing', 'Options & variants'], ['media', `Photos (${draft.media.length})`], ['3d', draft.model3d || (draft.spin360?.frames?.length >= 8) ? '3D / 360° ✓' : '3D / 360°']].map(([k, l]) => (
                <button key={k} className={section === k ? 'on' : ''} onClick={() => setSection(k)}>{l}</button>
              ))}
            </nav>
            <div className="pa-body">
              {section === 'basics' && (
                <>
                  <div className="f"><label className="f-label">URL slug</label>
                    <input className="f-input" value={draft.slug} onChange={(e) => setDraft({ ...draft, slug: e.target.value })} onBlur={(e) => setDraft({ ...draft, slug: slugify(e.target.value || draft.name) })} />
                  </div>
                  <Fields fields={BASIC_FIELDS(cats)} value={draft} onChange={setDraft} />
                  <div className="pa-newcat">
                    <span>Need a new category?</span>
                    <button className="a-btn" onClick={async () => {
                      const name = prompt('New category name (e.g. Pendants)');
                      if (!name?.trim()) return;
                      const slug = slugify(name);
                      if (cats.some((c) => c.slug === slug)) { setDraft({ ...draft, category: slug }); return; }
                      const next = [...cats, { name: name.trim(), slug, image: draft.media[0]?.url || '', intro: '', showInMenu: true }];
                      await api.saveCategories(next);
                      setCats(next);
                      setDraft({ ...draft, category: slug });
                      setStatus(`Category “${name.trim()}” added — it also appears in the menu`);
                    }}>+ Add category</button>
                  </div>
                </>
              )}
              {section === 'pricing' && (
                <div className="fields">
                  <div className="f-row">
                    <div className="f" style={{ flex: 1 }}><label className="f-label">Base price ₹ (new variants start here)</label>
                      <input className="f-input" type="number" value={draft.price} onChange={(e) => setDraft({ ...draft, price: Number(e.target.value) })} /></div>
                    <div className="f" style={{ flex: 1 }}><label className="f-label">Compare-at price ₹ (shown struck through)</label>
                      <input className="f-input" type="number" value={draft.compareAt ?? ''} onChange={(e) => setDraft({ ...draft, compareAt: e.target.value ? Number(e.target.value) : null })} /></div>
                  </div>
                  <h3>Options</h3>
                  <OptionsEditor p={draft} set={setDraft} />
                  <h3>Variants {optsChanged && <span className="pa-warn">Options changed — update combinations</span>}</h3>
                  <p className="f-help">Grey numbers in the currency columns are converted automatically from ₹ — type a number to set an exact price for that currency.</p>
                  <VariantsTable p={draft} set={setDraft} currencies={currencies} />
                </div>
              )}
              {section === 'media' && <MediaEditor p={draft} set={setDraft} />}
              {section === '3d' && (
                <>
                  <SpinEditor p={draft} set={setDraft} />
                  <h3>3D model (GLB file from CAD)</h3>
                  <ModelEditor p={draft} set={setDraft} />
                </>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
