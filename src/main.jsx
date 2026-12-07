import React from 'react';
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
import App from './App.jsx';
import { AuthProvider } from './auth/context/AuthContext.jsx';
import AuthGate from './auth/components/AuthGate.jsx';
import { ThemeProvider } from './theme/ThemeContext.jsx';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider>
      <AuthProvider>
        <AuthGate>
          <App />
        </AuthGate>
      </AuthProvider>
    </ThemeProvider>
  </React.StrictMode>
);
