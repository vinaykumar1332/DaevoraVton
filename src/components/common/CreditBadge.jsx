import { Coins, Infinity as InfinityIcon, Loader2 } from 'lucide-react';
import { formatNumber } from '@/lib/format.js';

/** A green ∞ (unlimited), "120 credits" or a spinner: the same credit display in the phone header and the sidebar. */
export default function CreditBadge({ credits, loading, onClick, className = '', title }) {
  const unlimited = !!credits?.unlimited;
  const total = credits?.total;
  const value = total != null ? formatNumber(total) : 'n/a';
  const Icon = loading ? Loader2 : unlimited ? InfinityIcon : Coins;

  return (
    <button
      type="button"
      className={`credit-badge ${className}`}
      data-unlimited={unlimited || undefined}
      data-low={!unlimited && total != null && total <= 10 ? true : undefined}
      onClick={onClick}
      disabled={loading}
      title={title ?? (unlimited ? 'Unlimited credits' : 'Credits left. Click to refresh')}
      aria-label={`${unlimited ? 'Unlimited' : (total ?? 'Unknown')} credits. Refresh balance`}
    >
      <Icon className={loading ? 'credit-badge-spin' : undefined} aria-hidden="true" />
      {!unlimited && <b>{loading ? '…' : value}</b>}
      {!unlimited && !loading && <span className="credit-badge-word">credits</span>}
    </button>
  );
}
