import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { convertGtsToGlb } from './gtsToGlb.js';

const isVideo = (u = '') => /\.(mp4|webm|mov)$/i.test(u);
const kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

export default function MediaPicker({ accept = '', onPick, onPickMany, onClose, manage = false }) {
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const input = useRef(null);
  const wantVideo = accept === 'video/*';
  const wantImage = accept === 'image/*';
  const wantModel = accept.includes('.glb');

  const load = () => api.media().then(setFiles).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  const upload = async (list) => {
    setBusy(true); setErr('');
    if (list.some((f) => f.type.startsWith('video'))) setErr('Optimising the video for the web — this can take a minute…');
    else if (list.some((f) => /\.gts$/i.test(f.name))) setErr('Converting .gts 3D file to .glb…');
    try {
      const done = [];
      for (const raw of list) {
        const file = /\.gts$/i.test(raw.name) ? await convertGtsToGlb(raw) : raw;
        done.push(await api.upload(file));
      }
      setErr('');
      await load();
      if (!manage && done.length === 1) onPick?.(done[0].url, done[0]);
      else if (!manage && done.length > 1 && onPickMany) onPickMany(done.map((d) => d.url));
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  const isModel = (u) => /\.(glb|gltf)$/i.test(u);
  const shown = files.filter((f) => (wantModel ? isModel(f.url) : wantVideo ? isVideo(f.url) : wantImage ? !isVideo(f.url) && !isModel(f.url) : true));

  const body = (
    <>
      <div
        className="mp__drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); upload([...e.dataTransfer.files]); }}
        onClick={() => input.current.click()}
      >
        <input ref={input} type="file" hidden multiple accept={accept} onChange={(e) => upload([...e.target.files])} />
        {busy ? 'Uploading…' : `Drop ${wantVideo ? 'a video' : wantImage ? 'an image' : 'files'} here, or click to upload`}
      </div>
      {err && <p className="a-err">{err}</p>}
      <div className="mp__grid">
        {shown.map((f) => (
          <div key={f.name} className="mp__item" onClick={() => !manage && onPick?.(f.url)} title={f.name}>
            {isModel(f.url) ? <span className="mp__model">3D</span> : isVideo(f.url) ? <video src={f.url} muted preload="metadata" /> : <img src={/\.(jpe?g|png|webp|avif)$/i.test(f.url) ? `${f.url}?w=480` : f.url} alt="" loading="lazy" />}
            <span className="mp__name">{f.name}</span>
            <span className="mp__size">{kb(f.size)}</span>
            {manage && (
              <div className="mp__actions">
                <button onClick={() => navigator.clipboard?.writeText(f.url)}>Copy link</button>
                <button className="danger" onClick={async () => { if (confirm(`Delete ${f.name}? Pages using it will show a blank.`)) { await api.deleteMedia(f.name); load(); } }}>Delete</button>
              </div>
            )}
          </div>
        ))}
        {!shown.length && <p className="a-muted">No files yet.</p>}
      </div>
    </>
  );

  if (manage) return <div className="mp mp--page">{body}</div>;
  return (
    <div className="mp__backdrop" onClick={onClose}>
      <div className="mp" onClick={(e) => e.stopPropagation()}>
        <div className="mp__head">
          <h3>Media library</h3>
          <button onClick={onClose} aria-label="Close">✕</button>
        </div>
        {body}
      </div>
    </div>
  );
}
