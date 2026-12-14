import { render, screen } from '@testing-library/react';
import AuthGate from '@/auth/components/AuthGate.jsx';

const auth = { user: null, ready: true, likelySignedIn: false, login: vi.fn(), error: null, loading: false };
vi.mock('@/auth/context/AuthContext.jsx', () => ({ useAuth: () => auth }));

const at = (path) => window.history.replaceState(null, '', path);

describe('AuthGate', () => {
  afterEach(() => {
    Object.assign(auth, { user: null, ready: true, likelySignedIn: false });
    at('/');
  });

  it.each(['/', '/pricing', '/about', '/ai-studio'])('shows the sign-in page on %s for a signed-out visitor', async (path) => {
    at(path);
    render(<AuthGate><p>app</p></AuthGate>);
    expect(await screen.findByText('Welcome back')).toBeInTheDocument();
    expect(screen.queryByText('app')).toBeNull();
  });

  it('renders the app for a signed-in user', () => {
    auth.user = { username: 'admin' };
    at('/ai-studio');
    render(<AuthGate><p>app</p></AuthGate>);
    expect(screen.getByText('app')).toBeInTheDocument();
  });

  it('shows the sign-in page without waiting for the session check when the browser was signed out', async () => {
    Object.assign(auth, { ready: false, likelySignedIn: false });
    render(<AuthGate><p>app</p></AuthGate>);
    expect(await screen.findByText('Welcome back')).toBeInTheDocument();
  });

  it('shows the loader, not a sign-in flash, while checking a browser that was signed in', () => {
    Object.assign(auth, { ready: false, likelySignedIn: true });
    render(<AuthGate><p>app</p></AuthGate>);
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(screen.queryByText('Welcome back')).toBeNull();
  });
});
