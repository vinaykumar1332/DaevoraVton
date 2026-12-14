import { createContext, useContext, useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { AUTH_LOGIN, AUTH_SIGNUP, AUTH_SESSION, AUTH_LOGOUT } from '@/api/endpoints.js';

// Sign-in is checked on the server (api/_auth.js). The browser only holds an HttpOnly cookie it
// cannot read, so there are no passwords in the JavaScript and nothing to forge in sessionStorage.

const AuthContext = createContext(null);

/** Set while this browser has a signed-in user. Read before first paint (public/theme-init.js) and across tabs. */
export const SIGNED_IN_KEY = 'fr.signedIn';
const SESSION_TIMEOUT_MS = 8000;
const RECHECK_AFTER_HIDDEN_MS = 5 * 60 * 1000;
/** How long before the 30-minute session ends the user is warned. */
export const EXPIRY_WARNING_MS = 2 * 60 * 1000;
const OFFLINE_MESSAGE = 'Could not reach the server. Check your connection and try again.';
const ENDED_MESSAGE = 'Your session ended. Please sign in again.';
export const TIMED_OUT_MESSAGE = 'Your 30-minute session has ended. Please sign in again.';
/** A usable expiry time from the server, or null. */
const asExpiry = (v) => (Number.isFinite(v) && v > 0 ? v : null);

/** True when this browser was signed in last time: lets the app skip the sign-in page flash and preload the right screen. */
export function readSignedInHint() {
  try {
    return localStorage.getItem(SIGNED_IN_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Records a sign-in state the server confirmed. Never called on a network failure: other tabs follow
 * this key, and a flaky connection in one tab must not sign the others out.
 */
function rememberSignedIn(on) {
  try {
    if (on) localStorage.setItem(SIGNED_IN_KEY, '1');
    else localStorage.removeItem(SIGNED_IN_KEY);
  } catch {
    /* storage blocked */
  }
}

async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => null);
  return { res, data };
}

/**
 * Asks the server who is signed in.
 * Returns { user, expiresAt } (user is null when signed out), or { offline: true } when the server could not be reached
 * (network error, timeout or a 5xx), so a flaky connection is not mistaken for a sign-out.
 */
async function fetchSession({ retries = 1 } = {}) {
  for (let attempt = 0; ; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), SESSION_TIMEOUT_MS);
    try {
      const r = await fetch(AUTH_SESSION, { credentials: 'same-origin', cache: 'no-store', signal: ctrl.signal });
      if (r.status < 500) {
        const d = r.ok ? await r.json().catch(() => null) : null;
        return { user: d?.user ?? null, expiresAt: d?.user ? asExpiry(d?.expiresAt) : null };
      }
    } catch {
      /* network error or timeout: retry below */
    } finally {
      clearTimeout(timer);
    }
    if (attempt >= retries) return { offline: true };
    await new Promise((ok) => setTimeout(ok, 600 * (attempt + 1)));
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false); // false until the first session check finished
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [expiresAt, setExpiresAt] = useState(null); // when the server ends this session (ms), from the server
  const likelySignedIn = useMemo(readSignedInHint, []);
  const userRef = useRef(user);
  userRef.current = user;
  const expiresRef = useRef(expiresAt);
  expiresRef.current = expiresAt;

  /** A session the server confirmed (user may be null: signed out). */
  const applySession = useCallback((nextUser, nextExpiry) => {
    rememberSignedIn(!!nextUser);
    setUser(nextUser ?? null);
    setExpiresAt(nextUser ? asExpiry(nextExpiry) : null);
  }, []);

  /** Signs out locally with a reason shown on the sign-in page (the server already ended or refused the session). */
  const endSession = useCallback((message) => {
    rememberSignedIn(false);
    setUser(null);
    setExpiresAt(null);
    setError(message);
  }, []);

  /** Re-reads the session from the server. Keeps the current user if the server cannot be reached. */
  const recheck = useCallback(
    async ({ retries = 1, endedMessage = ENDED_MESSAGE } = {}) => {
      const s = await fetchSession({ retries });
      if (s.offline) return s;
      const was = userRef.current;
      if (was && !s.user) endSession(endedMessage);
      else applySession(s.user, s.expiresAt);
      return s;
    },
    [applySession, endSession]
  );

  // Restore the session after a page load or refresh.
  useEffect(() => {
    let alive = true;
    fetchSession().then((s) => {
      if (!alive) return;
      if (s.offline) setError(OFFLINE_MESSAGE);
      else applySession(s.user, s.expiresAt);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  // If any API call is refused because the session ended, go back to the login page.
  useEffect(() => {
    const original = window.fetch;
    window.fetch = async (...args) => {
      const res = await original(...args);
      if (res.status === 401 && res.headers.get('X-Session-Expired') && userRef.current) {
        const timedOut = expiresRef.current != null && Date.now() >= expiresRef.current - 5000;
        endSession(timedOut ? TIMED_OUT_MESSAGE : ENDED_MESSAGE);
      }
      return res;
    };
    return () => {
      window.fetch = original;
    };
  }, [endSession]);

  // The 30-minute limit: warn shortly before, then sign out at the moment the server stops accepting the cookie,
  // even if the user is idle and no API call would notice. At the end the server is asked first, so a fresh
  // sign-in from another tab (a new cookie) keeps this tab signed in with the new expiry.
  useEffect(() => {
    if (!user || !expiresAt) return undefined;
    const now = Date.now();
    const timers = [];
    const warnIn = expiresAt - EXPIRY_WARNING_MS - now;
    if (warnIn > 0) {
      timers.push(
        setTimeout(async () => {
          // Loaded here, not at the top: the toast library belongs to the app chunk, not the first download.
          const { notify } = await import('@/lib/notify.js');
          notify({
            severity: 'warn',
            summary: 'Your session ends in 2 minutes',
            detail: 'Download any images you want to keep. You will need to sign in again.',
            life: 15000,
          });
        }, warnIn)
      );
    }
    const expire = async () => {
      const s = await recheck({ retries: 0, endedMessage: TIMED_OUT_MESSAGE });
      // Offline at the end of the session: the server will refuse the cookie anyway, so sign out here too.
      if (s.offline && expiresRef.current != null && Date.now() >= expiresRef.current) endSession(TIMED_OUT_MESSAGE);
    };
    timers.push(setTimeout(expire, Math.max(0, expiresAt - now)));
    return () => timers.forEach(clearTimeout);
  }, [user, expiresAt, recheck, endSession]);

  // Another tab signed in or out: follow it, so two tabs never disagree about who is signed in.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== SIGNED_IN_KEY) return;
      if (e.newValue === '1' && !userRef.current) recheck({ retries: 0 });
      if (e.newValue == null && userRef.current) {
        setUser(null);
        setExpiresAt(null);
        setError('');
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [recheck]);

  // Back to a tab that was hidden for a while: check the session is still valid before the user types a long request.
  useEffect(() => {
    let hiddenAt = null;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        return;
      }
      if (!userRef.current) return;
      // Browsers slow down timers in background tabs, so the expiry timer may not have fired yet.
      if (expiresRef.current != null && Date.now() >= expiresRef.current) {
        hiddenAt = null;
        recheck({ retries: 0, endedMessage: TIMED_OUT_MESSAGE });
      } else if (hiddenAt && Date.now() - hiddenAt >= RECHECK_AFTER_HIDDEN_MS) {
        hiddenAt = null;
        recheck({ retries: 0 });
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [recheck]);

  const login = useCallback(async (username, password) => {
    setLoading(true);
    setError('');
    try {
      const { res, data } = await postJson(AUTH_LOGIN, { username: String(username ?? '').trim(), password });
      if (res.ok && data?.user) {
        // Every sign-in starts on AI Studio. Past chats are under "History" in the chat header.
        window.history.replaceState(null, '', '/ai-studio');
        applySession(data.user, data.expiresAt);
        setReady(true);
        return true;
      }
      setError(data?.message || (res.status === 401 ? 'Incorrect username or password.' : 'Sign-in failed. Please try again.'));
      return false;
    } catch {
      setError(OFFLINE_MESSAGE);
      return false;
    } finally {
      setLoading(false);
    }
  }, [applySession]);

  const clearError = useCallback(() => setError(''), []);

  const signup = useCallback(async ({ email, username, name, password }) => {
    setLoading(true);
    setError('');
    try {
      const { res, data } = await postJson(AUTH_SIGNUP, {
        email: String(email ?? '').trim(),
        username: String(username ?? '').trim(),
        name: String(name ?? '').trim(),
        password,
      });
      if (res.ok) {
        if (data?.user && !data?.pending) {
          window.history.replaceState(null, '', '/ai-studio');
          applySession(data.user, data.expiresAt);
          setReady(true);
        }
        return { ok: true, pending: Boolean(data?.pending), message: data?.message || 'Account created!' };
      }
      const msg = data?.message || 'Sign-up failed. Please check your details and try again.';
      setError(msg);
      return { ok: false, message: msg };
    } catch {
      setError(OFFLINE_MESSAGE);
      return { ok: false, message: OFFLINE_MESSAGE };
    } finally {
      setLoading(false);
    }
  }, [applySession]);

  const logout = useCallback(async () => {
    rememberSignedIn(false);
    setUser(null);
    setExpiresAt(null);
    setError('');
    try {
      await postJson(AUTH_LOGOUT);
    } catch {
      /* the cookie expires on its own */
    }
  }, []);

  const value = useMemo(
    () => ({ user, ready, expiresAt, likelySignedIn, login, signup, logout, recheck, error, clearError, loading }),
    [user, ready, expiresAt, likelySignedIn, login, signup, logout, recheck, error, clearError, loading]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
