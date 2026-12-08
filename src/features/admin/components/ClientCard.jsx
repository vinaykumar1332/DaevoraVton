import { memo, useEffect, useState } from 'react';
import { CheckCircle2, ChevronDown, Clock, Coins, Inbox, Loader2, Lock, Mail, Plus, RotateCcw, UserX } from 'lucide-react';
import { Button, Collapse, Meter, Pill, RelativeTime } from '@/components/kit';
import { formatCompact, formatNumber } from '@/lib/format.js';
import { LOW_BALANCE, STATUS_LABEL, STATUS_TONE, initials } from '../constants.js';
import CreditControls from './CreditControls.jsx';

/** One client: identity, status, balance, usage and actions. Memoised: only re-renders when its own props change. */
function ClientCard({ client: c, index, busy, onApprove, onSuspend, onReclaim, onAllocate, pendingRequest, onReviewRequest }) {
  const [open, setOpen] = useState(false);
  const credits = c.credits ?? 0;
  const used = c.credits_used ?? 0;
  const usedPct = used + credits > 0 ? (used / (used + credits)) * 100 : 0;
  const isActive = c.status === 'active';
  const empty = isActive && credits <= 0;
  const low = isActive && !empty && credits < LOW_BALANCE;
  const panelId = `adm-credit-${c.id}`;

  useEffect(() => {
    if (!isActive) setOpen(false);
  }, [isActive]);

  return (
    <article
      className="adm-card ui-glass ui-rise"
      data-status={c.status}
      data-tone={STATUS_TONE[c.status]}
      data-open={open}
      data-empty={empty || undefined}
      aria-busy={busy}
      aria-label={`${c.name || c.username}, ${STATUS_LABEL[c.status] || c.status}`}
      style={{ '--d': `${Math.min(index, 12) * 40}ms` }}
    >
      <header className="adm-card-head">
        <span className="adm-avatar" aria-hidden="true">
          {initials(c)}
          <i className="adm-avatar-dot" />
        </span>
        <div className="adm-card-id">
          <h3 title={c.name}>{c.name || c.username}</h3>
          <span>@{c.username}</span>
        </div>
        <Pill variant={STATUS_TONE[c.status]} dot pulse={c.status === 'pending'}>
          {STATUS_LABEL[c.status] || c.status}
        </Pill>
      </header>

      <div className="adm-card-meta">
        <span title={c.email}>
          <Mail aria-hidden="true" /> {c.email}
        </span>
        <span>
          <Clock aria-hidden="true" />
          {c.last_active_at ? <RelativeTime value={c.last_active_at} prefix="Active " /> : <RelativeTime value={c.created_at} prefix="Joined " />}
        </span>
      </div>

      {pendingRequest && (
        <button type="button" className="adm-card-req" onClick={onReviewRequest}>
          <Inbox aria-hidden="true" />
          <span>
            Asked for <b>+{formatNumber(pendingRequest.requested_amount)}</b> credits
          </span>
          <span className="adm-card-req-go">Review</span>
        </button>
      )}

      <div className="adm-balance ui-well" data-low={low} data-empty={empty || undefined}>
        <div className="adm-balance-top">
          <div>
            <span className="adm-kicker">Balance</span>
            <strong>{formatNumber(credits)}</strong>
            <small>credits</small>
          </div>
          <span className="adm-used">
            {empty ? (
              <>
                <Lock aria-hidden="true" /> Locked
              </>
            ) : low ? (
              'Low balance'
            ) : (
              `${Math.round(usedPct)}% used`
            )}
          </span>
        </div>
        {empty ? (
          <div className="adm-quick" role="group" aria-label="Quick top-up">
            <span>No credits: chat and generation are locked.</span>
            {[10, 50].map((n) => (
              <button key={n} type="button" className="ui-pill adm-chip" data-tone="ok" disabled={busy} onClick={() => onAllocate(c.id, n, 'Quick top-up')}>
                <Plus aria-hidden="true" />
                {n}
              </button>
            ))}
          </div>
        ) : (
          <Meter value={usedPct} label="Lifetime credits used" />
        )}
      </div>

      <dl className="adm-card-stats">
        <div>
          <dt>Used</dt>
          <dd>{formatCompact(used)}</dd>
        </div>
        <div>
          <dt>Runs</dt>
          <dd>{formatCompact(c.generations_count)}</dd>
        </div>
        <div title={`Prompt ${formatNumber(c.tokens_prompt ?? 0)} · Completion ${formatNumber(c.tokens_completion ?? 0)}`}>
          <dt>Tokens</dt>
          <dd>{formatCompact(c.tokens_total)}</dd>
        </div>
      </dl>

      <footer className="adm-card-actions">
        {c.status === 'pending' && (
          <>
            <Button variant="ok" className="adm-grow" disabled={busy} onClick={() => onApprove(c)}>
              {busy ? <Loader2 className="ui-spin" /> : <CheckCircle2 />} Approve
            </Button>
            <Button icon disabled={busy} onClick={() => onSuspend(c)} title="Decline" aria-label={`Decline ${c.username}`}>
              <UserX />
            </Button>
          </>
        )}
        {c.status === 'suspended' && (
          <>
            <Button variant="ok" className="adm-grow" disabled={busy} onClick={() => onApprove(c)}>
              {busy ? <Loader2 className="ui-spin" /> : <RotateCcw />} Reactivate
            </Button>
            {credits > 0 && (
              <Button variant="danger" disabled={busy} onClick={() => onReclaim(c)}>
                Reclaim {formatNumber(credits)}
              </Button>
            )}
          </>
        )}
        {isActive && (
          <>
            <Button className="adm-grow" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}>
              <Coins /> Manage credits <ChevronDown className="ui-chev" />
            </Button>
            <Button icon disabled={busy} onClick={() => onSuspend(c)} title="Suspend" aria-label={`Suspend ${c.username}`}>
              <UserX />
            </Button>
          </>
        )}
      </footer>

      {isActive && (
        <Collapse open={open} id={panelId} className="adm-collapse">
          <CreditControls client={c} busy={busy} onAllocate={onAllocate} />
        </Collapse>
      )}
    </article>
  );
}

export default memo(ClientCard);
