import { PROGRESS_STEPS, progressStepIndex, statusLabel, statusTone } from '../lib/orderStatus.js';

const fmtDate = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function OrderTracker({ order }) {
  if (!order) return null;
  const idx = progressStepIndex(order.status);
  const cancelled = idx < 0;
  const history = Array.isArray(order.history) ? order.history : [];

  return (
    <div className="ot">
      <div className="ot__head">
        <span className={`ot__pill ot__pill--${statusTone(order.status)}`}>{statusLabel(order.status)}</span>
        {order.tracking && (
          <span className="ot__trk">
            Tracking:{' '}
            {/^(https?:\/\/)/i.test(order.tracking) ? (
              <a href={order.tracking} target="_blank" rel="noreferrer">{order.tracking}</a>
            ) : (
              <b>{order.tracking}</b>
            )}
          </span>
        )}
      </div>

      {!cancelled ? (
        <ol className="ot__steps" aria-label="Order progress">
          {PROGRESS_STEPS.map((st, i) => {
            const done = i <= idx;
            const cur = i === idx;
            return (
              <li key={st.key} className={`ot__step ${done ? 'is-done' : ''} ${cur ? 'is-current' : ''}`}>
                <span className="ot__dot" aria-hidden="true">{done ? '✓' : i + 1}</span>
                <span className="ot__lbl">{st.label}</span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="ot__closed">This order is marked as <b>{statusLabel(order.status)}</b>.</p>
      )}

      {history.length > 0 && (
        <ul className="ot__hist">
          {[...history].reverse().map((h, i) => (
            <li key={i}>
              <b>{statusLabel(h.status)}</b>
              <span>{fmtDate(h.at)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
