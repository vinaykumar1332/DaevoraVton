import { memo, useDeferredValue, useMemo, useRef, useState } from 'react';
import { Activity, ArrowUp, Search, X } from 'lucide-react';
import { Button, Empty, Pill, RelativeTime, Segmented } from '@/components/kit';
import { formatNumber } from '@/lib/format.js';
import { TX_META } from '../constants.js';

const TYPES = ['allocation', 'generation', 'usage', 'refund', 'adjustment'];

const dayKey = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'unknown' : `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

function dayLabel(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Earlier';
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (dayKey(d) === dayKey(today)) return 'Today';
  if (dayKey(d) === dayKey(yesterday)) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}

/** Does the row match every word of the search (user, name, type, description, job id, amount)? */
function matches(tx, words) {
  if (!words.length) return true;
  const label = (TX_META[tx.type] || TX_META.adjustment).label;
  const hay = `@${tx.username} ${tx.clientName ?? ''} ${label} ${tx.type} ${tx.description ?? ''} ${tx.job_id ?? ''} ${tx.amount}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}

/** Credit ledger: search, filter by type, grouped by day, in its own scroll area. + amounts green, − red. */
function ActivityFeed({ transactions }) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [scrolled, setScrolled] = useState(false);
  const scroller = useRef(null);
  const deferred = useDeferredValue(query);

  const counts = useMemo(() => {
    const c = { all: transactions.length };
    for (const t of transactions) c[t.type] = (c[t.type] ?? 0) + 1;
    return c;
  }, [transactions]);

  const shown = useMemo(() => {
    const words = deferred.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return transactions.filter((t) => (type === 'all' || t.type === type) && matches(t, words));
  }, [transactions, type, deferred]);

  const totals = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    for (const t of shown) (t.amount >= 0 ? (inflow += t.amount) : (outflow -= t.amount));
    return { inflow, outflow };
  }, [shown]);

  const groups = useMemo(() => {
    const out = [];
    for (const t of shown) {
      const key = dayKey(t.created_at);
      const last = out[out.length - 1];
      if (last?.key === key) last.items.push(t);
      else out.push({ key, label: dayLabel(t.created_at), items: [t] });
    }
    return out;
  }, [shown]);

  if (!transactions.length) {
    return (
      <Empty icon={<Activity />} title="No credit activity yet">
        Allocations, generations and refunds will appear here.
      </Empty>
    );
  }

  const typeOptions = [{ value: 'all', label: 'All', count: counts.all }].concat(
    TYPES.filter((t) => counts[t]).map((t) => ({ value: t, label: TX_META[t].label, count: counts[t] })),
  );
  const filtered = type !== 'all' || deferred.trim();
  const toTop = () => scroller.current?.scrollTo({ top: 0, behavior: 'smooth' });

  return (
    <div className="adm-act">
      <div className="adm-act-bar">
        <label className="adm-search">
          <Search aria-hidden="true" />
          <input
            className="ui-input"
            type="search"
            enterKeyHint="search"
            placeholder="Search user, description or job id…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search activity"
          />
          {query && (
            <Button variant="ghost" size="sm" icon onClick={() => setQuery('')} aria-label="Clear search">
              <X />
            </Button>
          )}
        </label>
        <div className="adm-filters">
          <Segmented label="Filter by type" value={type} onChange={setType} options={typeOptions} />
        </div>
      </div>

      <div className="adm-act-sum" aria-live="polite">
        <span>
          {filtered ? `${formatNumber(shown.length)} of ${formatNumber(transactions.length)}` : formatNumber(transactions.length)} entries
        </span>
        <span className="adm-act-flow">
          <strong data-tone="ok">+{formatNumber(totals.inflow)}</strong> in
          <strong data-tone="danger">−{formatNumber(totals.outflow)}</strong> out
        </span>
        {filtered && (
          <button
            type="button"
            className="adm-link"
            onClick={() => {
              setQuery('');
              setType('all');
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      {shown.length === 0 ? (
        <Empty icon={<Search />} title="Nothing matches">
          Try another word, or pick a different type.
        </Empty>
      ) : (
        <div className="adm-act-scroll" ref={scroller} tabIndex={0} aria-label="Credit activity, scrollable" onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 240)}>
          {groups.map((g) => (
            <section key={g.key} className="adm-act-day" aria-label={g.label}>
              <h4 className="adm-act-head">
                <span>{g.label}</span>
                <span>{g.items.length}</span>
              </h4>
              <ol className="adm-feed">
                {g.items.map((tx) => {
                  const { icon: Icon, label, tone } = TX_META[tx.type] || TX_META.adjustment;
                  const positive = tx.amount >= 0;
                  return (
                    <li key={tx.id} className="adm-feed-row">
                      <span className="ui-section-icon adm-tone" data-tone={tone} aria-hidden="true">
                        <Icon />
                      </span>
                      <div className="adm-feed-main">
                        <div>
                          <button type="button" className="adm-feed-user" onClick={() => setQuery(`@${tx.username}`)} title={`Show only @${tx.username}`}>
                            @{tx.username}
                          </button>
                          <Pill variant={tone || 'muted'}>{label}</Pill>
                        </div>
                        <p title={[tx.description, tx.job_id && `Job ${tx.job_id}`].filter(Boolean).join('\n') || undefined}>{tx.description || '—'}</p>
                      </div>
                      <div className="adm-feed-num">
                        <strong className="adm-amount" data-tone={positive ? 'ok' : 'danger'}>
                          {positive ? `+${formatNumber(tx.amount)}` : `−${formatNumber(-tx.amount)}`}
                        </strong>
                        <span>bal {formatNumber(tx.balance_after)}</span>
                      </div>
                      <RelativeTime className="adm-feed-time" value={tx.created_at} />
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
          <button type="button" className="adm-act-top ui-glass" data-show={scrolled || undefined} onClick={toTop} aria-label="Back to top" tabIndex={scrolled ? 0 : -1}>
            <ArrowUp />
          </button>
        </div>
      )}
    </div>
  );
}

export default memo(ActivityFeed);
