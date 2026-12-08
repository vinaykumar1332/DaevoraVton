import { memo, useState } from 'react';
import { Check, Loader2, MessageSquareQuote, Pencil, X } from 'lucide-react';
import { Button, Pill, RelativeTime } from '@/components/kit';
import { formatNumber } from '@/lib/format.js';
import { MAX_CREDIT_CHANGE, initials } from '../constants.js';

const REQ_TONE = { pending: 'warn', approved: 'ok', rejected: 'danger' };
const REQ_LABEL = { pending: 'Pending', approved: 'Approved', rejected: 'Declined' };

/**
 * One credit request: who, how much, their current balance, their note, and Approve / Decline.
 * The admin can change the amount before approving (the server accepts a custom amount).
 */
function RequestCard({ request: r, client, busy, onResolve, index = 0 }) {
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState(String(r.requested_amount));
  const pending = r.status === 'pending';
  const balance = client?.credits ?? null;
  const parsed = Number.parseInt(amount, 10);
  const valid = Number.isInteger(parsed) && parsed > 0 && parsed <= MAX_CREDIT_CHANGE;
  const grant = editing && valid ? parsed : r.requested_amount;

  return (
    <article
      className="adm-card adm-req ui-glass ui-rise"
      data-status={r.status}
      data-tone={REQ_TONE[r.status]}
      aria-busy={busy}
      aria-label={`Credit request from ${r.clientName || r.username}: ${r.requested_amount} credits, ${REQ_LABEL[r.status] ?? r.status}`}
      style={{ '--d': `${Math.min(index, 12) * 40}ms` }}
    >
      <header className="adm-card-head">
        <span className="adm-avatar" aria-hidden="true">
          {initials({ name: r.clientName, username: r.username })}
        </span>
        <div className="adm-card-id">
          <h3 title={r.clientName}>{r.clientName || r.username}</h3>
          <span title={r.email}>
            @{r.username}
            {r.email ? ` · ${r.email}` : ''}
          </span>
        </div>
        <Pill variant={REQ_TONE[r.status]} dot pulse={pending}>
          {REQ_LABEL[r.status] ?? r.status}
        </Pill>
      </header>

      <div className="adm-req-amounts">
        <div className="adm-req-ask">
          <span className="adm-kicker">Requested</span>
          <strong>+{formatNumber(r.requested_amount)}</strong>
          <small>credits</small>
        </div>
        <div className="adm-req-now" data-empty={balance === 0 || undefined}>
          <span className="adm-kicker">Balance now</span>
          <strong>{balance == null ? '–' : formatNumber(balance)}</strong>
          {pending && balance != null && <small>→ {formatNumber(balance + grant)} after</small>}
        </div>
      </div>

      {r.note ? (
        <blockquote className="adm-req-note">
          <MessageSquareQuote aria-hidden="true" />
          <p>{r.note}</p>
        </blockquote>
      ) : (
        <p className="adm-req-note adm-req-note--none">No note added.</p>
      )}

      <p className="adm-req-time">
        <RelativeTime value={r.created_at} prefix="Asked " />
        {r.reviewed_at && (
          <>
            {' · '}
            <RelativeTime value={r.reviewed_at} prefix={r.status === 'approved' ? 'approved ' : 'declined '} />
          </>
        )}
        {client && client.status !== 'active' && <span className="adm-req-warn"> · account {client.status}</span>}
      </p>

      {pending && (
        <>
          {editing && (
            <label className="adm-req-edit">
              <span>Credits to give</span>
              <input
                className="ui-input"
                type="number"
                min="1"
                max={MAX_CREDIT_CHANGE}
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-invalid={!valid || undefined}
                autoFocus
              />
            </label>
          )}
          <footer className="adm-card-actions">
            <Button variant="ok" className="adm-grow" disabled={busy || (editing && !valid)} onClick={() => onResolve(r, 'approved', editing ? parsed : undefined)}>
              {busy ? <Loader2 className="ui-spin" /> : <Check />} Approve +{formatNumber(grant)}
            </Button>
            <Button icon disabled={busy} onClick={() => setEditing((e) => !e)} aria-pressed={editing} title="Change amount" aria-label="Change the amount">
              <Pencil />
            </Button>
            <Button icon variant="danger" disabled={busy} onClick={() => onResolve(r, 'rejected')} title="Decline" aria-label={`Decline request from ${r.username}`}>
              <X />
            </Button>
          </footer>
        </>
      )}
    </article>
  );
}

export default memo(RequestCard);
