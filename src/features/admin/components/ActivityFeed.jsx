import { memo } from 'react';
import { Activity } from 'lucide-react';
import { Empty, Pill, RelativeTime } from '@/components/kit';
import { formatNumber } from '@/lib/format.js';
import { TX_META } from '../constants.js';

/** Credit ledger: + amounts green, − amounts red. */
function ActivityFeed({ transactions }) {
  if (!transactions.length) {
    return (
      <Empty icon={<Activity />} title="No credit activity yet">
        Allocations, generations and refunds will appear here.
      </Empty>
    );
  }
  return (
    <ol className="adm-feed" aria-label="Credit activity">
      {transactions.map((tx, i) => {
        const { icon: Icon, label, tone } = TX_META[tx.type] || TX_META.adjustment;
        const positive = tx.amount >= 0;
        return (
          <li key={tx.id} className="adm-feed-row ui-rise" style={{ '--d': `${Math.min(i, 15) * 25}ms` }}>
            <span className="ui-section-icon adm-tone" data-tone={tone} aria-hidden="true">
              <Icon />
            </span>
            <div className="adm-feed-main">
              <div>
                <strong>@{tx.username}</strong>
                <Pill variant={tone || 'muted'}>{label}</Pill>
              </div>
              <p title={tx.job_id ? `Job ${tx.job_id}` : undefined}>{tx.description || '—'}</p>
            </div>
            <div className="adm-feed-num">
              <strong className="adm-amount" data-tone={positive ? 'ok' : 'danger'}>
                {positive ? `+${formatNumber(tx.amount)}` : formatNumber(tx.amount)}
              </strong>
              <span>bal {formatNumber(tx.balance_after)}</span>
            </div>
            <RelativeTime className="adm-feed-time" value={tx.created_at} />
          </li>
        );
      })}
    </ol>
  );
}

export default memo(ActivityFeed);
