import React, { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
// Cascade order matters: foundation (tokens, then shadcn/Tailwind), legacy, then theme last.
import './styles/foundation/tokens.css';
import './styles/foundation/tailwind.css';
import './styles/legacy/styles.css';
import './styles/legacy/ui.css';
import './styles/theme/studio.css';
// Reusable component kit, then the monochrome palette bridge (must load last).
import './components/kit/kit.css';
import './styles/theme/mono.css';
import { AuthProvider, readSignedInHint } from './auth/context/AuthContext.jsx';
import AuthGate, { loadLoginPage } from './auth/components/AuthGate.jsx';
import PageLoader from './components/common/PageLoader.jsx';
import { ThemeProvider } from './theme/ThemeContext.jsx';
import { reportWebVitals } from './lib/webVitals.js';

// The app shell and the sign-in page are separate chunks: a visitor downloads only the one they need.
// Start the likely one now, in parallel with the session check, instead of after it.
const loadApp = () => import('./App.jsx');
const App = lazy(loadApp);
if (readSignedInHint()) loadApp();
else loadLoginPage();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider>
      <AuthProvider>
        <AuthGate>
          <Suspense fallback={<PageLoader />}>
            <App />
          </Suspense>
        </AuthGate>
      </AuthProvider>
    </ThemeProvider>
  </React.StrictMode>
);

reportWebVitals();
