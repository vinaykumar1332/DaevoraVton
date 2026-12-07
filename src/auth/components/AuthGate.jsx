import { useEffect } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import LoginPage from './LoginPage.jsx';
import PageLoader from '@/components/common/PageLoader.jsx';

/** The app is shown only to a signed-in user. Everyone else sees the sign-in page. */
export default function AuthGate({ children }) {
  const { user, ready } = useAuth();
  // Lets the pre-paint theme script (public/theme-init.js) pick light for the sign-in page.
  useEffect(() => {
    if (!ready) return;
    try {
      if (user) localStorage.setItem('fr.signedIn', '1');
      else localStorage.removeItem('fr.signedIn');
    } catch {
      /* storage blocked */
    }
  }, [ready, user]);
  if (!ready) return <PageLoader />;
  return user ? children : <LoginPage />;
}
