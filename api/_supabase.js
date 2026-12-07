// Server-only Supabase client helpers.
// Never import this file in src/ (browser code). Only SUPABASE_SERVICE_ROLE_KEY is used here.
import { createClient } from '@supabase/supabase-js';
import dns from 'node:dns';
import ws from 'ws';

// Prefer IPv4 on Windows / Node 20 to avoid undici "fetch failed" on broken IPv6 routes.
dns.setDefaultResultOrder?.('ipv4first');

// Node 20 lacks global WebSocket, which @supabase/supabase-js checks during client init.
if (typeof globalThis.WebSocket === 'undefined') {
  globalThis.WebSocket = ws;
}

const CLIENT_OPTS = {
  auth: { autoRefreshToken: false, persistSession: false },
  realtime: { transport: ws },
};

let _adminClient = null;
let _adminKeySig = '';

export function supabaseConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function supabaseProblem() {
  if (!process.env.SUPABASE_URL) return 'SUPABASE_URL is not set';
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return 'SUPABASE_SERVICE_ROLE_KEY is not set';
  return null;
}

/** Admin client using service_role (bypasses RLS for server-validated operations). */
export function getSupabaseAdmin() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const sig = `${url}|${key}`;
  if (!_adminClient || _adminKeySig !== sig) {
    _adminClient = createClient(url, key, CLIENT_OPTS);
    _adminKeySig = sig;
  }
  return _adminClient;
}

/**
 * Ephemeral auth client for verifying user passwords via signInWithPassword.
 * Uses SUPABASE_ANON_KEY if set, otherwise falls back to SUPABASE_SERVICE_ROLE_KEY on the server.
 */
export function getSupabaseAuthClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, CLIENT_OPTS);
}
