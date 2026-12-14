import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import { AuthProvider, SIGNED_IN_KEY, useAuth } from '@/auth/context/AuthContext.jsx';

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

function Probe() {
  const { user, ready, error, likelySignedIn } = useAuth();
  return (
    <p>
      ready:{String(ready)} user:{user?.username ?? 'none'} hint:{String(likelySignedIn)} error:{error || 'none'}
    </p>
  );
}
const renderAuth = () => render(<AuthProvider><Probe /></AuthProvider>);
const text = () => screen.getByText(/ready:/).textContent;

const realFetch = global.fetch;
afterEach(() => {
  global.fetch = realFetch;
  localStorage.clear();
  vi.useRealTimers();
});

describe('useAuth', () => {
  it('throws when used outside AuthProvider', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useAuth())).toThrow(/AuthProvider/);
    spy.mockRestore();
  });
});

describe('AuthProvider session', () => {
  it('restores a signed-in session and remembers it for the next load', async () => {
    global.fetch = vi.fn(async () => json({ user: { username: 'ana' } }));
    renderAuth();
    await waitFor(() => expect(text()).toContain('user:ana'));
    expect(text()).toContain('ready:true');
    expect(localStorage.getItem(SIGNED_IN_KEY)).toBe('1');
  });

  it('forgets the hint when the server says nobody is signed in', async () => {
    localStorage.setItem(SIGNED_IN_KEY, '1');
    global.fetch = vi.fn(async () => json({ user: null }));
    renderAuth();
    expect(text()).toContain('hint:true');
    await waitFor(() => expect(text()).toContain('ready:true'));
    expect(text()).toContain('user:none');
    expect(localStorage.getItem(SIGNED_IN_KEY)).toBeNull();
  });

  it('treats an unreachable server as offline, not as a sign-out (keeps the hint other tabs follow)', async () => {
    localStorage.setItem(SIGNED_IN_KEY, '1');
    const mock = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    global.fetch = mock;
    renderAuth();
    await waitFor(() => expect(text()).toContain('ready:true'), { timeout: 3000 });
    expect(text()).toContain('Could not reach the server');
    expect(mock).toHaveBeenCalledTimes(2); // one retry
    expect(localStorage.getItem(SIGNED_IN_KEY)).toBe('1');
  });

  it('retries a server error before giving up', async () => {
    global.fetch = vi.fn().mockResolvedValueOnce(json({}, 503)).mockResolvedValueOnce(json({ user: { username: 'ana' } }));
    renderAuth();
    await waitFor(() => expect(text()).toContain('user:ana'), { timeout: 3000 });
  });

  it('signs out when an API call reports the session expired', async () => {
    global.fetch = vi.fn(async (url) => (String(url).includes('session') ? json({ user: { username: 'ana' } }) : json({}, 401, { 'X-Session-Expired': '1' })));
    renderAuth();
    await waitFor(() => expect(text()).toContain('user:ana'));
    await act(() => window.fetch('/api/chat/turn'));
    expect(text()).toContain('user:none');
    expect(text()).toContain('Your session ended');
    expect(localStorage.getItem(SIGNED_IN_KEY)).toBeNull();
  });

  it('signs out when the session time runs out, even with no API calls', async () => {
    let calls = 0;
    global.fetch = vi.fn(async () => {
      calls += 1;
      // First check: signed in, ending in 150 ms. At the end the server no longer accepts the cookie.
      return calls === 1 ? json({ user: { username: 'ana' }, expiresAt: Date.now() + 150 }) : json({ user: null });
    });
    renderAuth();
    await waitFor(() => expect(text()).toContain('user:ana'));
    await waitFor(() => expect(text()).toContain('user:none'), { timeout: 2000 });
    expect(text()).toContain('30-minute session has ended');
    expect(localStorage.getItem(SIGNED_IN_KEY)).toBeNull();
  });

  it('stays signed in at the old expiry if another tab signed in again (new cookie, new expiry)', async () => {
    let calls = 0;
    const later = Date.now() + 60 * 60 * 1000;
    global.fetch = vi.fn(async () => {
      calls += 1;
      return json({ user: { username: 'ana' }, expiresAt: calls === 1 ? Date.now() + 150 : later });
    });
    renderAuth();
    await waitFor(() => expect(calls).toBeGreaterThanOrEqual(2), { timeout: 2000 });
    expect(text()).toContain('user:ana');
    expect(text()).toContain('error:none');
  });

  it('follows a sign-out in another tab', async () => {
    global.fetch = vi.fn(async () => json({ user: { username: 'ana' } }));
    renderAuth();
    await waitFor(() => expect(text()).toContain('user:ana'));
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: SIGNED_IN_KEY, oldValue: '1', newValue: null }));
    });
    expect(text()).toContain('user:none');
  });
});
