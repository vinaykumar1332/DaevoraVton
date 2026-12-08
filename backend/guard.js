// Shared guard for the paid AI endpoints: signed-in user + a per-user request budget.
// The budget is in memory, so it is per warm serverless instance. It stops runaway loops and
// careless spend; it is not a hard global quota.
import { send, sessionFromReq, validateSessionFromReq } from '../api/_auth.js';

const WINDOW_MS = 60 * 1000;
const LIMITS = { chat: 40, job: 12, photo: 60, score: 60 };
const hits = new Map();

function overBudget(key, limit, now) {
  const list = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (list.length >= limit) {
    hits.set(key, list);
    return true;
  }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) hits.clear();
  return false;
}

/** Returns the session, or sends 401 / 429 and returns null. */
export function requireUser(req, res, bucket) {
  const session = sessionFromReq(req);
  if (!session) {
    send(res, 401, { error: { name: 'SessionExpired', message: 'Please sign in again.' } }, { 'X-Session-Expired': '1' });
    return null;
  }
  if (overBudget(`${bucket}:${session.username}`, LIMITS[bucket], Date.now())) {
    send(res, 429, { error: { name: 'RateLimitExceeded', message: 'Too many requests. Wait a minute and try again.' } }, { 'Retry-After': '60' });
    return null;
  }
  return session;
}

/** True when a client has a known balance of 0 or less. Admins and setups without a credit wallet are never out. */
export function outOfCredits(session) {
  return !!session && session.role !== 'admin' && typeof session.credits === 'number' && session.credits <= 0;
}

/**
 * Async version that also validates live Supabase profile status === 'active'.
 * needCredits: refuse (402 OutOfCredits) when the client's balance is 0, so a new or empty account
 * cannot spend AI tokens on chat, photo analysis or the prompt helper.
 */
export async function requireActiveUser(req, res, bucket, { needCredits = false } = {}) {
  const session = await validateSessionFromReq(req);
  if (!session) {
    send(res, 401, { error: { name: 'SessionExpired', message: 'Please sign in again.' } }, { 'X-Session-Expired': '1' });
    return null;
  }
  if (needCredits && outOfCredits(session)) {
    send(res, 402, { error: { name: 'OutOfCredits', message: 'You have no credits left. Request credits from the admin to continue.' } });
    return null;
  }
  if (overBudget(`${bucket}:${session.username}`, LIMITS[bucket], Date.now())) {
    send(res, 429, { error: { name: 'RateLimitExceeded', message: 'Too many requests. Wait a minute and try again.' } }, { 'Retry-After': '60' });
    return null;
  }
  return session;
}
