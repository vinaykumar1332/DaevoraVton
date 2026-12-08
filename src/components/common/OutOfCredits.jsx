import { Clock, Coins, Lock } from 'lucide-react';
import { Button } from '@/components/kit';
import { formatNumber } from '@/lib/format.js';

/**
 * Shown wherever an action needs credits and the user has none: the page stays visible,
 * actions are locked, and this explains why and offers the one way forward.
 * pendingRequest: the user's open request, if any ({ requested_amount }).
 */
export default function OutOfCredits({ onRequest, pendingRequest, compact = false, className = '' }) {
  const pending = pendingRequest?.requested_amount;
  return (
    <div className={`occ ${compact ? 'occ--compact' : ''} ${className}`} role="status">
      <span className="occ-icon" aria-hidden="true">
        {pending ? <Clock /> : <Lock />}
      </span>
      <span className="occ-text">
        <b>{pending ? 'Waiting for credits' : 'You have no credits'}</b>
        <span>
          {pending
            ? `Your request for ${formatNumber(pending)} credits is with the admin. You can start as soon as it is approved.`
            : 'Chat and generation are locked until the admin adds credits to your account.'}
        </span>
      </span>
      {onRequest && !pending && (
        <Button size="sm" variant="solid" onClick={onRequest}>
          <Coins aria-hidden="true" />
          Request credits
        </Button>
      )}
    </div>
  );
}
