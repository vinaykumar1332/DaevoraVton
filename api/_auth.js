// Server-side sign-in & signup, shared by Vercel functions (api/*.js), Express (backend/server.js),
// and the Vite dev server (vite.config.js).
//
// Environment variables (server only, never VITE_-prefixed):
//   SUPABASE_URL              Supabase project URL
//   SUPABASE_SERVICE_ROLE_KEY Supabase service role key (server-side only)
//   SUPABASE_ANON_KEY         (optional) Supabase anon/publishable key for password verification
//   AUTO_APPROVE_SIGNUPS      (optional) "true" to activate new signups immediately; default requires admin approval
//   APP_USERS                 (optional fallback when Supabase is not configured) JSON array of accounts
//   SESSION_SECRET            random string, 32+ characters. Encrypts & authenticates the session cookie (AES-256-GCM).
//
// The session is an AES-256-GCM encrypted, HttpOnly, SameSite=Strict cookie that expires after SESSION_MINUTES.
import crypto from 'node:crypto';
import { getSupabaseAdmin, getSupabaseAuthClient, supabaseConfigured } from './_supabase.js';

export const COOKIE = 'vton_session';
// Sessions are short: 30 minutes from sign-in, not renewed by activity. The browser signs out at the
// same moment and warns shortly before (src/auth/context/AuthContext.jsx), but this server check is the real limit.
export const SESSION_MINUTES = 30;
export const SESSION_MS = SESSION_MINUTES * 60 * 1000;
const SESSION_SECONDS = SESSION_MINUTES * 60;
const MAX_FAILS = 5; // per client IP ...
const FAIL_WINDOW_MS = 15 * 60 * 1000; // ... per 15 minutes (best effort: memory is per serverless instance)
const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,30}$/;
const EMAIL_RE = /^[^\s@,()*]+@[^\s@,()*]+\.[^\s@,()*]+$/;

/** Escape LIKE wildcards so user input matches literally in .ilike() (PostgREST also treats * as %). */
const escapeLike = (s) => String(s).replace(/[\\%_]/g, (c) => `\\${c}`);

/* ---------- small Node helpers (work for Vercel and Vite, no framework helpers needed) ---------- */

export function send(res, status, body, headers = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}

export async function readBody(req, limit = 16 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw Object.assign(new Error('Request too large'), { status: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function parseCookies(header = '') {
  return Object.fromEntries(
    header
      .split(';')
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => {
        const i = p.indexOf('=');
        return [p.slice(0, i), decodeURIComponent(p.slice(i + 1))];
      })
  );
}

const isHttps = (req) => (req.headers['x-forwarded-proto'] || '').split(',')[0] === 'https';

/* ---------- configuration ---------- */

export function getUsers() {
  try {
    const list = JSON.parse(process.env.APP_USERS || '[]');
    return Array.isArray(list) ? list.filter((u) => u && u.username && u.password) : [];
  } catch {
    return [];
  }
}

const getSecret = () => {
  const s = process.env.SESSION_SECRET || '';
  return s.length >= 32 ? s : null;
};

/** Derive a 32-byte AES-256 key from SESSION_SECRET. */
const deriveKey = (secret) => crypto.createHash('sha256').update(secret).digest();

/** Why sign-in cannot work on this server (no values are included), or null when it is set up. */
export function authProblem() {
  if (!supabaseConfigured()) {
    const raw = process.env.APP_USERS;
    if (!raw) return 'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY (or APP_USERS) is not set';
    let list;
    try {
      list = JSON.parse(raw);
    } catch {
      return 'APP_USERS is not valid JSON (it must be one line, with double quotes)';
    }
    if (!Array.isArray(list) || getUsers().length === 0) return 'APP_USERS must be a JSON array of accounts with "username" and "password"';
  }
  const secret = process.env.SESSION_SECRET || '';
  if (!secret) return 'SESSION_SECRET is not set';
  if (secret.length < 32) return 'SESSION_SECRET must be at least 32 characters';
  return null;
}
export const authConfigured = () => authProblem() === null;

/* ---------- credentials + AES-256-GCM encrypted tokens ---------- */

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
const safeEqual = (a, b) => crypto.timingSafeEqual(sha(a), sha(b)); // equal length digests, constant time

export function checkCredentials(username, password) {
  const name = String(username ?? '').trim();
  let found = null;
  for (const u of getUsers()) {
    // no early exit: every user is compared, so timing does not reveal which usernames exist
    const ok = safeEqual(u.username, name) & safeEqual(u.password, String(password ?? ''));
    if (ok) found = u;
  }
  return found ? { username: found.username, role: found.role || 'viewer', name: found.name || found.username } : null;
}

/**
 * Encrypt and authenticate a session object with AES-256-GCM.
 * Format: <iv_b64url>.<ciphertext_b64url>.<authTag_b64url>
 */
export function createToken(session, now = Date.now()) {
  const secret = getSecret();
  const key = deriveKey(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify({ ...session, exp: now + SESSION_MS }), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${encrypted.toString('base64url')}.${tag.toString('base64url')}`;
}

/** Decrypt and verify an AES-256-GCM session token, returning the user payload or null. */
export function verifyToken(token, now = Date.now()) {
  const data = decodeToken(token, now);
  if (!data) return null;
  const out = { username: data.username, role: data.role, name: data.name };
  if (data.id) out.id = data.id;
  if (data.email) out.email = data.email;
  return out;
}

/** When the session in this request ends (ms since epoch), or null. */
export const sessionExpiresAt = (req, now = Date.now()) => decodeToken(parseCookies(req.headers.cookie)[COOKIE], now)?.exp ?? null;

/** The full decrypted payload (including exp) of a valid, unexpired token, or null. */
function decodeToken(token, now = Date.now()) {
  const secret = getSecret();
  if (!secret || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [ivB64, encB64, tagB64] = parts;
  if (!ivB64 || !encB64 || !tagB64) return null;
  try {
    const iv = Buffer.from(ivB64, 'base64url');
    const enc = Buffer.from(encB64, 'base64url');
    const tag = Buffer.from(tagB64, 'base64url');
    if (iv.length !== 12 || tag.length !== 16) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', deriveKey(secret), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
    const data = JSON.parse(decrypted);
    if (!(data.exp > now)) return null;
    return data;
  } catch {
    return null;
  }
}

/** The signed-in user decoded from the encrypted cookie, or null. */
export const sessionFromReq = (req) => verifyToken(parseCookies(req.headers.cookie)[COOKIE]);

/**
 * Full server-side session validation: decrypts the cookie and (when Supabase is enabled)
 * verifies that the user still exists and has status === 'active' in public.profiles.
 */
export async function validateSessionFromReq(req) {
  const session = sessionFromReq(req);
  if (!session) return null;
  if (!supabaseConfigured() || !session.id) return session;

  const admin = getSupabaseAdmin();
  const { data: profile, error } = await admin
    .from('profiles')
    .select('id, email, username, name, role, status, credits')
    .eq('id', session.id)
    .maybeSingle();

  if (error || !profile || profile.status !== 'active') return null;
  return {
    id: profile.id,
    email: profile.email,
    username: profile.username,
    name: profile.name,
    role: profile.role,
    status: profile.status,
    credits: profile.credits,
  };
}

function cookie(req, value, maxAge) {
  return [`${COOKIE}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAge}`, isHttps(req) ? 'Secure' : ''].filter(Boolean).join('; ');
}

/** A new session for user: the Set-Cookie header, and when it ends (sent to the browser so it can sign out on time). */
function issueSession(req, user, now = Date.now()) {
  return { setCookie: cookie(req, createToken(user, now), SESSION_SECONDS), expiresAt: now + SESSION_MS };
}

/* ---------- login rate limit ---------- */

const fails = new Map();
const clientIp = (req) => (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
function recentFails(ip, now) {
  const list = (fails.get(ip) || []).filter((t) => now - t < FAIL_WINDOW_MS);
  fails.set(ip, list);
  return list;
}
export const resetRateLimit = () => fails.clear();

/* ---------- handlers ---------- */

export async function loginHandler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' }, { Allow: 'POST' });
  const problem = authProblem();
  if (problem) {
    return send(res, 503, { error: 'NotConfigured', message: `Sign-in is not set up on the server: ${problem}. Add it in the environment variables and redeploy.` });
  }
  const ip = clientIp(req);
  const now = Date.now();
  const list = recentFails(ip, now);
  if (list.length >= MAX_FAILS) {
    const wait = Math.ceil((FAIL_WINDOW_MS - (now - list[0])) / 60000);
    return send(res, 429, { error: 'TooManyAttempts', message: `Too many attempts. Try again in ${wait} minute(s).` }, { 'Retry-After': String(wait * 60) });
  }

  let input;
  try {
    input = JSON.parse((await readBody(req)).toString() || '{}');
  } catch (e) {
    return send(res, e.status === 413 ? 413 : 400, { error: 'BadRequest', message: 'Invalid request' });
  }

  // Supabase-backed encrypted login
  if (supabaseConfigured()) {
    const identifier = String(input.username ?? input.email ?? '').trim();
    const password = String(input.password ?? '');
    if (!identifier || !password) {
      return send(res, 400, { error: 'BadRequest', message: 'Username/email and password are required.' });
    }

    const admin = getSupabaseAdmin();
    const authClient = getSupabaseAuthClient();

    // Resolve username -> email if the user typed a username instead of an email.
    // Input is format-checked and LIKE-escaped so wildcards (%, _, *) can't match other accounts.
    const isEmail = identifier.includes('@');
    const wellFormed = isEmail ? EMAIL_RE.test(identifier) && identifier.length <= 254 : USERNAME_RE.test(identifier);
    let profile = null;
    if (wellFormed) {
      const { data } = await admin
        .from('profiles')
        .select('id, email, username, name, role, status, credits')
        .ilike(isEmail ? 'email' : 'username', escapeLike(identifier))
        .maybeSingle();
      profile = data;
    }

    if (!profile) {
      list.push(now);
      await new Promise((r) => setTimeout(r, 400));
      return send(res, 401, { error: 'InvalidCredentials', message: 'Incorrect username or password.' });
    }

    const { data: authData, error: authErr } = await authClient.auth.signInWithPassword({
      email: profile.email,
      password,
    });

    if (authErr || !authData?.user) {
      list.push(now);
      await new Promise((r) => setTimeout(r, 400));
      return send(res, 401, { error: 'InvalidCredentials', message: 'Incorrect username or password.' });
    }

    if (profile.status === 'pending') {
      return send(res, 403, { error: 'PendingApproval', message: 'Your account is pending admin approval. Please contact the administrator.' });
    }
    if (profile.status === 'suspended') {
      return send(res, 403, { error: 'AccountSuspended', message: 'Your account has been suspended. Please contact the administrator.' });
    }

    fails.delete(ip);
    const user = {
      id: profile.id,
      email: profile.email,
      username: profile.username,
      name: profile.name,
      role: profile.role,
      status: profile.status,
      credits: profile.credits,
    };
    const s = issueSession(req, user);
    return send(res, 200, { user, expiresAt: s.expiresAt }, { 'Set-Cookie': s.setCookie });
  }

  // Fallback: env-var APP_USERS
  const user = checkCredentials(input.username, input.password);
  if (!user) {
    list.push(now);
    await new Promise((r) => setTimeout(r, 400)); // slows down guessing
    return send(res, 401, { error: 'InvalidCredentials', message: 'Incorrect username or password.' });
  }
  fails.delete(ip);
  const s = issueSession(req, user);
  send(res, 200, { user, expiresAt: s.expiresAt }, { 'Set-Cookie': s.setCookie });
}

export async function signupHandler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' }, { Allow: 'POST' });
  if (!supabaseConfigured()) {
    return send(res, 503, { error: 'NotConfigured', message: 'Client signup requires Supabase to be configured on the server.' });
  }
  const secret = getSecret();
  if (!secret) {
    return send(res, 503, { error: 'NotConfigured', message: 'SESSION_SECRET (32+ chars) is not set on the server.' });
  }

  const ip = clientIp(req);
  const now = Date.now();
  const list = recentFails(ip, now);
  if (list.length >= MAX_FAILS) {
    const wait = Math.ceil((FAIL_WINDOW_MS - (now - list[0])) / 60000);
    return send(res, 429, { error: 'TooManyAttempts', message: `Too many attempts. Try again in ${wait} minute(s).` }, { 'Retry-After': String(wait * 60) });
  }

  let input;
  try {
    input = JSON.parse((await readBody(req)).toString() || '{}');
  } catch (e) {
    return send(res, e.status === 413 ? 413 : 400, { error: 'BadRequest', message: 'Invalid request' });
  }

  const email = String(input.email ?? '').trim().toLowerCase();
  const username = String(input.username ?? '').trim();
  const name = String(input.name ?? '').trim() || username;
  const password = String(input.password ?? '');

  if (!EMAIL_RE.test(email)) {
    return send(res, 400, { error: 'ValidationError', message: 'Please enter a valid email address.' });
  }
  if (!USERNAME_RE.test(username)) {
    return send(res, 400, { error: 'ValidationError', message: 'Username must be 3–30 characters (letters, numbers, _, ., -).' });
  }
  if (password.length < 8) {
    return send(res, 400, { error: 'ValidationError', message: 'Password must be at least 8 characters.' });
  }

  const admin = getSupabaseAdmin();
  // Two parameterised lookups instead of a string-built .or() filter (avoids PostgREST filter injection).
  const [{ data: byEmail }, { data: byUsername }] = await Promise.all([
    admin.from('profiles').select('id').ilike('email', escapeLike(email)).limit(1).maybeSingle(),
    admin.from('profiles').select('id').ilike('username', escapeLike(username)).limit(1).maybeSingle(),
  ]);

  if (byEmail || byUsername) {
    return send(res, 409, { error: 'AlreadyExists', message: 'An account with this email or username already exists.' });
  }

  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role: 'client' },
    user_metadata: { name, username },
  });

  if (createErr || !created?.user) {
    console.error('[auth] signup createUser error:', createErr);
    return send(res, 400, { error: 'SignupFailed', message: createErr?.message || 'Could not create account.' });
  }

  const status = process.env.AUTO_APPROVE_SIGNUPS === 'true' ? 'active' : 'pending';
  const { data: profile, error: profErr } = await admin
    .from('profiles')
    .insert({
      id: created.user.id,
      email,
      username,
      name,
      role: 'client',
      status,
      credits: 0,
    })
    .select('id, email, username, name, role, status, credits')
    .single();

  if (profErr) {
    console.error('[auth] signup profile insert error:', profErr);
    await admin.auth.admin.deleteUser(created.user.id).catch(() => {});
    return send(res, 500, { error: 'DatabaseError', message: `Failed to initialize client profile: ${profErr.message}` });
  }

  if (status === 'active') {
    const user = { ...profile };
    const s = issueSession(req, user);
    return send(res, 201, { ok: true, pending: false, user, expiresAt: s.expiresAt }, { 'Set-Cookie': s.setCookie });
  }

  return send(res, 201, {
    ok: true,
    pending: true,
    message: 'Account created! An administrator will approve your account and assign credits before you can sign in.',
  });
}

export async function sessionHandler(req, res) {
  // "Not signed in" is a normal answer here, so it is a 200 (a 401 would show as a red error in the console).
  const user = await validateSessionFromReq(req);
  if (!user && parseCookies(req.headers.cookie)[COOKIE]) {
    return send(res, 200, { user: null }, { 'Set-Cookie': cookie(req, '', 0) });
  }
  // expiresAt lets the browser sign out at the right moment even when no API call is made.
  send(res, 200, user ? { user, expiresAt: sessionExpiresAt(req) } : { user: null });
}

export async function logoutHandler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' }, { Allow: 'POST' });
  send(res, 200, { ok: true }, { 'Set-Cookie': cookie(req, '', 0) });
}
