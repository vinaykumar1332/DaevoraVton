import { lazy, Suspense } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import PageLoader from '@/components/common/PageLoader.jsx';

/** Loads the sign-in screen's code. main.jsx starts it early for a browser that was signed out. */
export const loadLoginPage = () => import('./LoginPage.jsx');
const LoginPage = lazy(loadLoginPage);

/**
 * The app is shown only to a signed-in user. Everyone else sees the sign-in page.
 *
 * While the first session check runs:
 * - a browser that was signed in last time sees the loader (no sign-in flash before the app);
 * - everyone else gets the sign-in page straight away, without waiting for the server round trip,
 *   so its content (the LCP) paints as early as possible. If the check finds a session, the app replaces it.
 */
export default function AuthGate({ children }) {
  const { user, ready, likelySignedIn } = useAuth();
  if (user) return children;
  if (!ready && likelySignedIn) return <PageLoader />;
  return (
    <Suspense fallback={<PageLoader />}>
      <LoginPage />
    </Suspense>
  );
}
