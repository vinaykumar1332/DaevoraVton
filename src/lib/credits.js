// Credit state helpers shared by the chat, the studio pages and the shell.

/** True when the balance is known and is 0 or less. Unlimited (admin) and unknown balances never block. */
export function isOutOfCredits(credits) {
  return !!credits && !credits.unlimited && typeof credits.total === 'number' && credits.total <= 0;
}

/** True when the balance is known and below `cost`. */
export function cannotAfford(credits, cost = 1) {
  return !!credits && !credits.unlimited && typeof credits.total === 'number' && credits.total < cost;
}
