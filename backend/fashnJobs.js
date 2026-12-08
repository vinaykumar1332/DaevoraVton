// Settles image jobs to their real cost. A job is charged an estimate when it starts (credits.js); the render
// service reports the real cost when the job finishes, and the difference is charged or refunded once
// (migration 005). Before 005 is applied every call here quietly does nothing, so jobs keep the estimate.
import { getSupabaseAdmin, supabaseConfigured } from '../api/_supabase.js';

const RUN_PATH = /^v1\/(run|agent\/images\/run)$/;
const STATUS_PATH = /^v1\/(status|agent\/status)\/([\w-]+)$/;
const DONE = new Set(['completed', 'failed', 'canceled', 'cancelled']);

export const isRunPath = (subPath) => RUN_PATH.test(subPath);
export const statusJobId = (subPath) => STATUS_PATH.exec(subPath)?.[2] ?? null;

/**
 * What a finished job really cost, or null while it is still running (or when a completed job reports no cost,
 * in which case the estimate stands). Failed and canceled jobs are free.
 * @param {{ get(name: string): string | null }} headers upstream response headers
 */
export function actualCredits(body, headers) {
  const status = String(body?.status ?? '').toLowerCase();
  if (!DONE.has(status)) return null;
  if (status !== 'completed') return 0;
  const fromHeader = Number.parseInt(headers?.get?.('x-fashn-credits-used') ?? '', 10);
  if (Number.isInteger(fromHeader) && fromHeader >= 0) return fromHeader;
  const fromBody = Number(body?.credits_used);
  if (Number.isFinite(fromBody) && fromBody >= 0) return Math.round(fromBody);
  return null;
}

const missing005 = (error) => /fashn_job|PGRST202|PGRST205|42883|42P01/i.test(`${error?.code} ${error?.message}`);

/** Remember a started job and its estimated charge. Never throws. */
export async function registerFashnJob(jobId, userId, charged, kind = '') {
  if (!supabaseConfigured() || !jobId || !userId) return;
  try {
    const { error } = await getSupabaseAdmin().rpc('register_fashn_job', { p_job_id: jobId, p_user_id: userId, p_charged: charged, p_kind: kind });
    if (error && !missing005(error)) console.error('[jobs] register failed', error.message);
  } catch (e) {
    console.error('[jobs] register failed', e?.message);
  }
}

/** false only when the job is known and belongs to someone else. Unknown jobs (older, or before 005) pass. */
export async function ownsJob(jobId, userId) {
  if (!supabaseConfigured() || !jobId || !userId) return true;
  try {
    const { data, error } = await getSupabaseAdmin().from('fashn_jobs').select('user_id').eq('job_id', jobId).maybeSingle();
    if (error) return true;
    return !data || data.user_id === userId;
  } catch {
    return true;
  }
}

/**
 * Called with every status poll. When the job has finished, settles it to the real cost (once).
 * Resolves { applied, balance } when money moved, otherwise null. Never throws.
 */
export async function settleFromStatus(jobId, userId, body, headers) {
  const actual = actualCredits(body, headers);
  if (actual === null || !supabaseConfigured() || !jobId || !userId) return null;
  try {
    const { data, error } = await getSupabaseAdmin().rpc('settle_fashn_job', { p_job_id: jobId, p_user_id: userId, p_actual: actual });
    if (error) {
      if (!missing005(error)) console.error('[jobs] settle failed', error.message);
      return null;
    }
    const row = Array.isArray(data) ? data[0] : data;
    return row?.applied ? { applied: row.applied, balance: row.new_balance } : null;
  } catch (e) {
    console.error('[jobs] settle failed', e?.message);
    return null;
  }
}
