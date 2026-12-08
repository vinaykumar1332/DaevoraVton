// Admin API handler: client approval/suspension, credit distribution, and usage ledger.
//
// Security model:
//  - Every request re-validates the encrypted session cookie against public.profiles (role + status).
//  - Mutations (POST) must be same-origin JSON: the Origin header (when sent) must match the Host,
//    and Content-Type must be application/json (blocks HTML-form / text/plain CSRF even from sibling sites).
//  - Admins can only act on *client* accounts; other admins and the caller's own account are off-limits.
//  - All inputs are validated and bounded; database error details are logged server-side, never returned.
import { readBody, send, validateSessionFromReq } from '../../api/_auth.js';
import { getSupabaseAdmin, supabaseConfigured } from '../../api/_supabase.js';
import { fetchUpstreamFashnCredits } from './credits.js';

const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,30}$/;
const EMAIL_RE = /^[^\s@,()*]+@[^\s@,()*]+\.[^\s@,()*]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES = ['active', 'suspended', 'pending'];
const MAX_CREDIT_CHANGE = 100_000;
const MAX_DESCRIPTION = 200;
const MAX_NAME = 80;
const PROFILE_COLUMNS =
  'id, email, username, name, role, status, credits, credits_used, generations_count, tokens_prompt, tokens_completion, tokens_total, last_active_at, created_at, updated_at';

const SECURITY_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' };
const reply = (res, status, body, headers = {}) => send(res, status, body, { ...SECURITY_HEADERS, ...headers });

function fail(res, status, error, message, cause) {
  if (cause) console.error(`[admin] ${error}:`, cause?.message || cause);
  return reply(res, status, { error, message });
}

/** Reject cross-origin or non-JSON mutations. */
function sameOriginJson(req) {
  const type = String(req.headers['content-type'] || '').toLowerCase();
  if (!type.startsWith('application/json')) return false;
  const origin = req.headers.origin;
  if (!origin) return true; // same-origin fetches from older browsers may omit Origin; SameSite=Strict still applies
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

async function requireAdmin(req, res) {
  const session = await validateSessionFromReq(req);
  if (!session) {
    reply(res, 401, { error: 'SessionExpired', message: 'Please sign in again.' }, { 'X-Session-Expired': '1' });
    return null;
  }
  if (session.role !== 'admin') {
    reply(res, 403, { error: 'Forbidden', message: 'Administrator access is required.' });
    return null;
  }
  if (!supabaseConfigured()) {
    reply(res, 503, { error: 'NotConfigured', message: 'Supabase is not configured on the server.' });
    return null;
  }
  return session;
}

/** Load a client account the admin may act on (never another admin). */
async function loadClient(db, userId) {
  const { data, error } = await db.from('profiles').select('id, role, status, credits').eq('id', userId).maybeSingle();
  if (error) throw error;
  if (!data || data.role === 'admin') return null;
  return data;
}

/** Credits still unallocated in the upstream recharge pool, or null when the pool is unknown. */
async function remainingPool(db) {
  const [upstream, { data: rows, error }] = await Promise.all([
    fetchUpstreamFashnCredits(),
    db.from('profiles').select('credits').neq('role', 'admin'),
  ]);
  if (error) throw error;
  if (upstream?.total == null) return null;
  const allocated = (rows || []).reduce((s, r) => s + (r.credits || 0), 0);
  return Math.max(0, upstream.total - allocated);
}

async function handleGet(req, res, db) {
  const action = new URL(req.url, 'http://localhost').searchParams.get('action');

  // Lightweight badge count for the sidebar: HEAD counts, no rows transferred.
  if (action === 'summary') {
    const [{ count: pendingClients, error: cErr }, { count: pendingRequests, error: rErr }] = await Promise.all([
      db.from('profiles').select('id', { count: 'exact', head: true }).eq('status', 'pending').neq('role', 'admin'),
      db.from('credit_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    ]);
    if (cErr) return fail(res, 500, 'DatabaseError', 'Could not load admin summary.', cErr);
    return reply(res, 200, {
      pendingClients: pendingClients ?? 0,
      pendingRequests: rErr ? 0 : (pendingRequests ?? 0),
    });
  }

  const [{ data: profiles, error: profErr }, { data: transactions, error: txErr }, { data: requests, error: reqErr }, upstreamPool] = await Promise.all([
    db.from('profiles').select(PROFILE_COLUMNS).order('created_at', { ascending: false }),
    db
      .from('credit_transactions')
      .select('id, user_id, amount, balance_after, type, description, job_id, created_at')
      .order('created_at', { ascending: false })
      .limit(500), // the activity tab scrolls and searches these on the client
    db
      .from('credit_requests')
      .select('id, user_id, requested_amount, note, status, created_at, reviewed_at')
      .order('created_at', { ascending: false })
      .limit(50),
    fetchUpstreamFashnCredits(),
  ]);

  if (profErr || txErr) return fail(res, 500, 'DatabaseError', 'Could not load admin data.', profErr || txErr);

  const byId = Object.fromEntries((profiles || []).map((p) => [p.id, p]));
  const enrichedTx = (transactions || []).map((t) => ({
    ...t,
    username: byId[t.user_id]?.username ?? 'unknown',
    clientName: byId[t.user_id]?.name ?? '',
  }));
  const enrichedRequests = (reqErr ? [] : requests || []).map((r) => ({
    ...r,
    username: byId[r.user_id]?.username ?? 'unknown',
    clientName: byId[r.user_id]?.name ?? '',
    email: byId[r.user_id]?.email ?? '',
    clientStatus: byId[r.user_id]?.status ?? 'pending',
  }));

  const clients = (profiles || []).filter((p) => p.role !== 'admin');
  const allocatedCredits = clients.reduce((sum, c) => sum + (c.credits || 0), 0);
  const stats = {
    totalClients: clients.length,
    activeClients: clients.filter((c) => c.status === 'active').length,
    pendingClients: clients.filter((c) => c.status === 'pending').length,
    suspendedClients: clients.filter((c) => c.status === 'suspended').length,
    pendingRequests: enrichedRequests.filter((r) => r.status === 'pending').length,
    allocatedCredits,
    remainingPool: upstreamPool?.total != null ? Math.max(0, upstreamPool.total - allocatedCredits) : null,
    totalCreditsUsed: clients.reduce((sum, c) => sum + (c.credits_used || 0), 0),
    totalGenerations: clients.reduce((sum, c) => sum + (c.generations_count || 0), 0),
    totalTokensUsed: clients.reduce((sum, c) => sum + Number(c.tokens_total || 0), 0),
  };

  // Only client rows are returned: admin accounts are not managed from this panel.
  return reply(res, 200, {
    clients,
    transactions: enrichedTx,
    creditRequests: enrichedRequests,
    upstreamPool,
    stats,
    generatedAt: new Date().toISOString(),
  });
}

async function setStatus(res, db, admin, input) {
  const { userId, status } = input;
  if (!UUID_RE.test(String(userId)) || !STATUSES.includes(status)) {
    return fail(res, 400, 'BadRequest', 'A valid client and status are required.');
  }
  if (userId === admin.id) return fail(res, 400, 'BadRequest', 'You cannot change your own account status.');

  const target = await loadClient(db, userId);
  if (!target) return fail(res, 404, 'NotFound', 'Client account not found.');

  const { data, error } = await db
    .from('profiles')
    .update({ status })
    .eq('id', userId)
    .neq('role', 'admin')
    .select('id, email, username, name, role, status, credits')
    .single();
  if (error) return fail(res, 500, 'DatabaseError', 'Could not update the client status.', error);
  return reply(res, 200, { ok: true, client: data });
}

async function allocate(res, db, admin, input) {
  const userId = String(input.userId ?? '');
  const amount = Number(input.amount);
  const note = String(input.description ?? '').trim().slice(0, MAX_DESCRIPTION);
  const description = note || (amount >= 0 ? 'Admin credit distribution' : 'Admin credit deduction');

  if (!UUID_RE.test(userId)) return fail(res, 400, 'BadRequest', 'A valid client is required.');
  if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > MAX_CREDIT_CHANGE) {
    return fail(res, 400, 'BadRequest', `Enter a whole number of credits between 1 and ${MAX_CREDIT_CHANGE.toLocaleString('en')}.`);
  }

  const target = await loadClient(db, userId);
  if (!target) return fail(res, 404, 'NotFound', 'Client account not found.');
  if (amount > 0 && target.status !== 'active') {
    return fail(res, 400, 'ClientNotActive', 'Approve the client account before allocating credits.');
  }

  const { data, error } = await db.rpc('allocate_client_credits', {
    p_user_id: userId,
    p_amount: amount,
    p_admin_id: admin.id,
    p_description: description,
    p_type: amount > 0 ? 'allocation' : 'adjustment',
  });
  if (error) return fail(res, 500, 'DatabaseError', 'Could not update credits.', error);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.ok) return fail(res, 400, 'AllocationFailed', row?.message || 'Could not update credits.');
  return reply(res, 200, { ok: true, balance: row.balance, txId: row.tx_id });
}

async function createClient(res, db, admin, input) {
  const email = String(input.email ?? '').trim().toLowerCase();
  const username = String(input.username ?? '').trim();
  const name = (String(input.name ?? '').trim() || username).slice(0, MAX_NAME);
  const password = String(input.password ?? '');
  const initialCredits = Number(input.credits ?? 0);

  if (!EMAIL_RE.test(email) || email.length > 254) return fail(res, 400, 'ValidationError', 'A valid email is required.');
  if (!USERNAME_RE.test(username)) {
    return fail(res, 400, 'ValidationError', 'Username must be 3–30 characters (letters, numbers, _, ., -).');
  }
  if (password.length < 8 || password.length > 128) {
    return fail(res, 400, 'ValidationError', 'Password must be 8–128 characters.');
  }
  if (!Number.isInteger(initialCredits) || initialCredits < 0 || initialCredits > MAX_CREDIT_CHANGE) {
    return fail(res, 400, 'ValidationError', 'Initial credits must be a whole number of 0 or more.');
  }

  const { data: created, error: createErr } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role: 'client' },
    user_metadata: { name, username },
  });
  if (createErr || !created?.user) {
    const exists = /already|registered|exists/i.test(createErr?.message || '');
    return fail(res, exists ? 409 : 400, exists ? 'AlreadyExists' : 'CreateFailed',
      exists ? 'An account with this email already exists.' : 'Could not create the client account.', createErr);
  }

  const { data: profile, error: profErr } = await db
    .from('profiles')
    .insert({ id: created.user.id, email, username, name, role: 'client', status: 'active', credits: 0 })
    .select('id, email, username, name, role, status, credits')
    .single();

  if (profErr) {
    await db.auth.admin.deleteUser(created.user.id).catch(() => {});
    const dup = profErr.code === '23505';
    return fail(res, dup ? 409 : 500, dup ? 'AlreadyExists' : 'DatabaseError',
      dup ? 'That username or email is already taken.' : 'Could not create the client profile.', profErr);
  }

  let creditWarning;
  if (initialCredits > 0) {
    const { data, error } = await db.rpc('allocate_client_credits', {
      p_user_id: profile.id,
      p_amount: initialCredits,
      p_admin_id: admin.id,
      p_description: 'Initial client credit allocation',
      p_type: 'allocation',
    });
    const row = Array.isArray(data) ? data[0] : data;
    if (error || !row?.ok) {
      console.error('[admin] initial allocation failed:', error?.message || row?.message);
      creditWarning = 'Client created, but the initial credits could not be allocated.';
    } else {
      profile.credits = row.balance;
    }
  }

  return reply(res, 201, { ok: true, client: profile, warning: creditWarning });
}

async function resolveRequest(res, db, admin, input) {
  const requestId = String(input.requestId ?? '');
  const decision = input.decision;
  if (!UUID_RE.test(requestId) || !['approved', 'rejected'].includes(decision)) {
    return fail(res, 400, 'BadRequest', 'A valid requestId and decision (approved/rejected) are required.');
  }

  const { data: reqRow, error: reqErr } = await db
    .from('credit_requests')
    .select('id, user_id, requested_amount, status')
    .eq('id', requestId)
    .maybeSingle();

  if (reqErr) return fail(res, 500, 'DatabaseError', 'Could not load credit request.', reqErr);
  if (!reqRow) return fail(res, 404, 'NotFound', 'Credit request not found.');
  if (reqRow.status !== 'pending') return fail(res, 400, 'AlreadyResolved', 'This request has already been processed.');

  if (decision === 'approved') {
    const customAmount = input.amount != null ? Number(input.amount) : reqRow.requested_amount;
    if (!Number.isInteger(customAmount) || customAmount <= 0 || customAmount > MAX_CREDIT_CHANGE) {
      return fail(res, 400, 'BadRequest', `Amount must be between 1 and ${MAX_CREDIT_CHANGE.toLocaleString('en')}.`);
    }
    const target = await loadClient(db, reqRow.user_id);
    if (!target) return fail(res, 404, 'NotFound', 'Client account not found.');
    if (target.status !== 'active') {
      await db.from('profiles').update({ status: 'active' }).eq('id', reqRow.user_id).neq('role', 'admin');
    }
    const { data: allocData, error: allocErr } = await db.rpc('allocate_client_credits', {
      p_user_id: reqRow.user_id,
      p_amount: customAmount,
      p_admin_id: admin.id,
      p_description: `Approved credit request (+${customAmount})`,
      p_type: 'allocation',
    });
    const allocRow = Array.isArray(allocData) ? allocData[0] : allocData;
    if (allocErr || !allocRow?.ok) {
      return fail(res, 500, 'AllocationFailed', allocRow?.message || 'Could not allocate requested credits.', allocErr);
    }
  }

  const { error: updErr } = await db
    .from('credit_requests')
    .update({ status: decision, reviewed_by: admin.id, reviewed_at: new Date().toISOString() })
    .eq('id', requestId);

  if (updErr) return fail(res, 500, 'DatabaseError', 'Could not update credit request.', updErr);
  return reply(res, 200, { ok: true, status: decision });
}

export async function adminHandler(req, res) {
  try {
    if (req.method !== 'GET' && req.method !== 'POST') {
      return reply(res, 405, { error: 'Method not allowed' }, { Allow: 'GET, POST' });
    }
    if (req.method === 'POST' && !sameOriginJson(req)) {
      return fail(res, 403, 'Forbidden', 'Cross-origin or non-JSON admin requests are not allowed.');
    }

    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const db = getSupabaseAdmin();

    if (req.method === 'GET') return await handleGet(req, res, db);

    let input;
    try {
      input = JSON.parse((await readBody(req)).toString() || '{}');
    } catch (e) {
      return fail(res, e.status === 413 ? 413 : 400, 'BadRequest', 'Invalid JSON body.');
    }
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      return fail(res, 400, 'BadRequest', 'Invalid JSON body.');
    }

    switch (input.action) {
      case 'set-status':
        return await setStatus(res, db, admin, input);
      case 'allocate':
        return await allocate(res, db, admin, input);
      case 'create-client':
        return await createClient(res, db, admin, input);
      case 'resolve-request':
        return await resolveRequest(res, db, admin, input);
      default:
        return fail(res, 400, 'BadRequest', 'Unknown admin action.');
    }
  } catch (err) {
    if (res.headersSent || res.writableEnded) return undefined;
    return fail(res, 500, 'ServerError', 'Something went wrong. Please try again.', err);
  }
}
