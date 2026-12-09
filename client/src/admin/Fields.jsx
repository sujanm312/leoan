import { useState } from 'react';
import MediaPicker from './MediaPicker.jsx';

const isVideo = (u = '') => /\.(mp4|webm|mov)$/i.test(u);

function MediaField({ field, value, onChange, onExtra }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="f-media">
      <div className="f-media__thumb" onClick={() => setOpen(true)}>
        {value ? (isVideo(value) ? <video src={value} muted /> : <img src={value} alt="" />) : <span>No file</span>}
      </div>
      <div className="f-media__side">
        <input className="f-input" value={value || ''} placeholder="/uploads/… or https://…" onChange={(e) => onChange(e.target.value)} />
        <div className="f-row">
          <button type="button" className="a-btn" onClick={() => setOpen(true)}>Choose / Upload</button>
          {value && <button type="button" className="a-btn a-btn--ghost" onClick={() => onChange('')}>Remove</button>}
        </div>
      </div>
      {open && <MediaPicker accept={field.accept} onClose={() => setOpen(false)} onPick={(url, info) => { onChange(url); if (info) onExtra?.(info); setOpen(false); }} />}
    </div>
  );
}

function ListField({ field, value = [], onChange }) {
  const [openIdx, setOpenIdx] = useState(-1);
  const update = (i, v) => onChange(value.map((x, j) => (j === i ? v : x)));
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
    setOpenIdx(j);
  };
  return (
    <div className="f-list">
      {value.map((item, i) => {
        const title = (typeof item === 'object' && (field.titleOf?.(item) || item.label || item.title || item.name || item.platform)) || `${field.itemName} ${i + 1}`;
        return (
          <div className={`f-list__item ${openIdx === i ? 'is-open' : ''}`} key={i}>
            <div className="f-list__head">
              <button type="button" className="f-list__title" onClick={() => setOpenIdx(openIdx === i ? -1 : i)}>
                <span className="caret">{openIdx === i ? '▾' : '▸'}</span> {title}
              </button>
              <button type="button" title="Move up" onClick={() => move(i, -1)}>↑</button>
              <button type="button" title="Move down" onClick={() => move(i, 1)}>↓</button>
              <button type="button" title="Delete" className="danger" onClick={() => { if (confirm(`Delete "${title}"?`)) onChange(value.filter((_, j) => j !== i)); }}>✕</button>
            </div>
            {openIdx === i && (
              <div className="f-list__body">
                <Fields fields={field.fields} value={item} onChange={(v) => update(i, v)} />
              </div>
            )}
          </div>
        );
      })}
      <button type="button" className="a-btn a-btn--add" onClick={() => { onChange([...value, structuredClone(field.newItem)]); setOpenIdx(value.length); }}>
        + Add {field.itemName.toLowerCase()}
      </button>
    </div>
  );
}

export function Field({ field, value, onChange, onExtra }) {
  switch (field.type) {
    case 'textarea':
      return <textarea className="f-input" rows={4} value={value || ''} onChange={(e) => onChange(e.target.value)} />;
    case 'color':
      return (
        <div className="f-row">
          <input type="color" value={value || '#ffffff'} onChange={(e) => onChange(e.target.value)} />
          <input className="f-input" value={value || ''} onChange={(e) => onChange(e.target.value)} />
        </div>
      );
    case 'range':
      return (
        <div className="f-row">
          <input type="range" min={field.min} max={field.max} step={field.step} value={value ?? 0} onChange={(e) => onChange(Number(e.target.value))} />
          <span className="f-val">{Math.round((value ?? 0) * 100)}%</span>
        </div>
      );
    case 'select':
      return (
        <select className="f-input" value={value || ''} onChange={(e) => onChange(e.target.value)}>
          {field.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      );
    case 'toggle':
      return (
        <label className="f-toggle">
          <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />
          <span />
        </label>
      );
    case 'media':
      return <MediaField field={field} value={value} onChange={onChange} onExtra={onExtra} />;
    case 'code':
      return <textarea className="f-input f-code" rows={field.rows || 8} spellCheck={false} value={value || ''} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} />;
    case 'secret':
      return <input className="f-input" type="password" autoComplete="new-password" value={value || ''} placeholder={field.placeholder || 'Not set'} onChange={(e) => onChange(e.target.value)} />;
    case 'number':
      return <input className="f-input" type="number" value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} />;
    case 'stringList':
      return (
        <div className="f-list">
          {(value || []).map((t, i) => (
            <div className="f-row" key={i}>
              <input className="f-input" value={t} onChange={(e) => onChange(value.map((x, j) => (j === i ? e.target.value : x)))} />
              <button type="button" className="a-icon-btn danger" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove">✕</button>
            </div>
          ))}
          <button type="button" className="a-btn a-btn--add" onClick={() => onChange([...(value || []), ''])}>+ Add line</button>
        </div>
      );
    case 'group':
      return <div className="f-group"><Fields fields={field.fields} value={value || {}} onChange={onChange} /></div>;
    case 'list':
      return <ListField field={field} value={value} onChange={onChange} />;
    default:
      return <input className="f-input" value={value || ''} onChange={(e) => onChange(e.target.value)} />;
  }
}

export default function Fields({ fields, value = {}, onChange }) {
  return (
    <div className="fields">
      {fields.map((f) => (
        <div className={`f ${f.type === 'toggle' ? 'f--inline' : ''} ${f.wide ? 'f--wide' : ''}`} key={f.key}>
          <label className="f-label">{f.label}</label>
          <Field field={f} value={value[f.key]} onChange={(v) => onChange({ ...value, [f.key]: v })}
            onExtra={(info) => {
              // a new main video also fills in its 720p copy and poster frame automatically
              if (f.key === 'videoDesktop' && info.small) onChange({ ...value, videoDesktop: info.url, videoSmall: info.small, poster: info.poster || value.poster });
            }} />
          {f.help && <p className="f-help">{f.help}</p>}
        </div>
      ))}
    </div>
  );
}
