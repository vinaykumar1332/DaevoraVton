// Per-client credit balance & atomic deduction/refund helpers.
import { readBody, send, validateSessionFromReq } from '../../api/_auth.js';
import { getSupabaseAdmin, supabaseConfigured } from '../../api/_supabase.js';

const AGENT_COST = {
  fast: { '1k': 1, '2k': 1, '3k': 1, '4k': 1 },
  balanced: { '1k': 1, '2k': 2, '3k': 3, '4k': 3 },
  quality: { '1k': 2, '2k': 3, '3k': 4, '4k': 4 },
};
const TRYON_COST = {
  fast: { '1k': 1, '2k': 2, '4k': 3 },
  balanced: { '1k': 2, '2k': 3, '4k': 4 },
  quality: { '1k': 3, '2k': 4, '4k': 5 },
};

export function computeAgentCost(mode = 'balanced', resolution = '1k') {
  return AGENT_COST[mode]?.[resolution] ?? 1;
}

export function computeTryonCost(mode = 'balanced', resolution = '1k', n = 1) {
  return (TRYON_COST[mode]?.[resolution] ?? 2) * Math.max(1, Number(n) || 1);
}

/** Fetch the master FASHN API account credit balance (server-side only). */
export async function fetchUpstreamFashnCredits() {
  const key = process.env.FASHN_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch('https://api.fashn.ai/v1/credits', {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (!data) return null;
    if (typeof data.total === 'number') return data;
    const sub = Number(data.subscription ?? 0);
    const onDemand = Number(data.on_demand ?? data.onDemand ?? 0);
    return { total: sub + onDemand, subscription: sub, onDemand };
  } catch {
    return null;
  }
}

/** Atomically deduct credits from a Supabase client before starting an AI generation job. */
export async function deductClientCredits(userId, cost, description, jobId = null) {
  if (!supabaseConfigured() || !userId) return { ok: true, skipped: true };
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.rpc('deduct_client_credits', {
    p_user_id: userId,
    p_cost: cost,
    p_description: description,
    p_job_id: jobId,
  });
  if (error) {
    return { ok: false, message: error.message || 'Could not verify credit balance.' };
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.ok) {
    return { ok: false, balance: row?.balance ?? 0, message: row?.message || 'Insufficient credits.' };
  }
  return { ok: true, balance: row.balance, txId: row.tx_id };
}

/** Refund credits to a client if the upstream AI generation call fails. */
export async function refundClientCredits(userId, cost, description = 'Refund for failed AI generation', jobId = null) {
  if (!supabaseConfigured() || !userId || !cost) return;
  const admin = getSupabaseAdmin();
  const { data: prof } = await admin.from('profiles').select('role').eq('id', userId).maybeSingle();
  if (prof?.role === 'admin') return;
  await admin.rpc('allocate_client_credits', {
    p_user_id: userId,
    p_amount: cost,
    p_admin_id: userId,
    p_description: jobId ? `${description} (${jobId})` : description,
    p_type: 'refund',
  });
}

/** Fire-and-forget O(1) token usage tracking per client (never blocks AI responses). */
export function recordClientTokenUsage(userId, usage) {
  if (!supabaseConfigured() || !userId || !usage) return;
  const prompt = Number(usage.prompt_tokens ?? 0) || 0;
  const completion = Number(usage.completion_tokens ?? 0) || 0;
  const total = Number(usage.total_tokens ?? (prompt + completion)) || 0;
  if (total <= 0 && prompt <= 0 && completion <= 0) return;
  const admin = getSupabaseAdmin();
  admin
    .rpc('record_client_token_usage', {
      p_user_id: userId,
      p_prompt_tokens: prompt,
      p_completion_tokens: completion,
      p_total_tokens: total,
    })
    .then(() => {})
    .catch(() => {});
}

/** GET /api/credits (balance + pending request) & POST /api/credits (client credit top-up request). */
export async function creditsHandler(req, res) {
  const session = await validateSessionFromReq(req);
  if (!session) {
    return send(res, 401, { error: { name: 'SessionExpired', message: 'Please sign in again.' } }, { 'X-Session-Expired': '1' });
  }

  if (req.method === 'POST') {
    if (!supabaseConfigured() || !session.id) {
      return send(res, 503, { error: 'NotConfigured', message: 'Credit requests require Supabase.' });
    }
    let input;
    try {
      input = JSON.parse((await readBody(req)).toString() || '{}');
    } catch (e) {
      return send(res, e.status === 413 ? 413 : 400, { error: 'BadRequest', message: 'Invalid JSON body.' });
    }
    const amount = Number.parseInt(input.amount, 10);
    const note = String(input.note ?? '').trim().slice(0, 300);
    if (!Number.isInteger(amount) || amount < 1 || amount > 10000) {
      return send(res, 400, { error: 'ValidationError', message: 'Request between 1 and 10,000 credits.' });
    }
    const db = getSupabaseAdmin();
    const { data: existing } = await db
      .from('credit_requests')
      .select('id')
      .eq('user_id', session.id)
      .eq('status', 'pending')
      .limit(1)
      .maybeSingle();

    if (existing) {
      return send(res, 409, { error: 'AlreadyPending', message: 'You already have a pending credit request awaiting admin review.' });
    }

    const { data: created, error } = await db
      .from('credit_requests')
      .insert({ user_id: session.id, requested_amount: amount, note, status: 'pending' })
      .select('id, requested_amount, note, status, created_at')
      .single();

    if (error) {
      console.error('[credits] request insert failed', error.message);
      return send(res, 500, { error: 'DatabaseError', message: 'Could not save your request. Try again.' });
    }
    return send(res, 201, { ok: true, request: created });
  }

  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' }, { Allow: 'GET, POST' });

  if (supabaseConfigured() && session.id) {
    if (session.role === 'admin') {
      const upstream = await fetchUpstreamFashnCredits();
      return send(res, 200, {
        total: upstream?.total ?? null,
        unlimited: true,
        role: 'admin',
        status: session.status,
        source: 'admin_unlimited',
        upstreamPool: upstream,
      });
    }

    const db = getSupabaseAdmin();
    const { data: pendingRequest } = await db
      .from('credit_requests')
      .select('id, requested_amount, note, status, created_at')
      .eq('user_id', session.id)
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    return send(res, 200, {
      total: session.credits ?? 0,
      unlimited: false,
      role: session.role,
      status: session.status,
      source: 'client_wallet',
      pendingRequest: pendingRequest ?? null,
    });
  }

  // Fallback when Supabase is not configured: return upstream FASHN balance directly
  const upstream = await fetchUpstreamFashnCredits();
  if (!upstream) {
    return send(res, 500, { error: { name: 'UnauthorizedAccess', message: 'FASHN_API_KEY is not set.' } });
  }
  return send(res, 200, upstream);
}
