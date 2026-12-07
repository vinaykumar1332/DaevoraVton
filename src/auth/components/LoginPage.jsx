import { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Loader2, Lock, LogIn, Mail, TriangleAlert, User, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useForcedTheme } from '@/theme/ThemeContext.jsx';
import { BRAND, BrandMark } from '@/components/brand/BrandMark.jsx';
import { Alert, Button, Segmented, TextField } from '@/components/kit';
import LoginHero from './LoginHero.jsx';
import './login.css';

const MODES = [
  { value: 'login', label: 'Sign in' },
  { value: 'signup', label: 'Create account' },
];
const COPY = {
  login: { title: 'Welcome back', sub: 'Sign in to continue to your studio.', cta: 'Sign in', busy: 'Signing in…' },
  signup: { title: 'Create your account', sub: 'An admin approves new accounts and assigns credits.', cta: 'Create account', busy: 'Creating account…' },
};

export default function LoginPage() {
  useForcedTheme('light'); // sign-in is always the white theme, whatever the saved preference
  const { login, signup, error, clearError, loading } = useAuth();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [signupSuccess, setSignupSuccess] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [capsOn, setCapsOn] = useState(false);

  const isSignup = mode === 'signup';
  const copy = COPY[mode];
  const canSubmit = !loading && username && password && (!isSignup || (email && fullName));
  const caps = (e) => setCapsOn(e.getModifierState?.('CapsLock') ?? false);

  function switchMode(next) {
    setMode(next);
    setSignupSuccess('');
    clearError?.();
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!canSubmit) return;
    setSignupSuccess('');
    if (isSignup) {
      const res = await signup({ email, username, name: fullName, password });
      if (res?.ok && res?.pending) {
        setSignupSuccess(res.message);
        setPassword('');
      }
      return;
    }
    await login(username, password);
  }

  return (
    <div className="lg">
      <LoginHero />

      <main className="lg-main">
        <div className="lg-panel">
          <div className="lg-brand lg-brand--form">
            <span className="lg-logo">
              <BrandMark />
            </span>
            <div>
              <strong>{BRAND.name}</strong>
              <small>{BRAND.description}</small>
            </div>
          </div>

          <header key={mode} className="lg-head">
            <h1>{copy.title}</h1>
            <p>{copy.sub}</p>
          </header>

          <Segmented value={mode} options={MODES} onChange={switchMode} label="Account" block />

          <form className="lg-form" onSubmit={handleSubmit} noValidate>
            <div className="lg-extra" data-open={isSignup} inert={isSignup ? undefined : ''} aria-hidden={!isSignup}>
              <div className="lg-extra-inner">
                <TextField
                  label="Full name"
                  icon={<User />}
                  placeholder="Your full name"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={loading}
                />
                <TextField
                  label="Email"
                  icon={<Mail />}
                  type="email"
                  placeholder="you@company.com"
                  autoComplete="email"
                  autoCapitalize="none"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loading}
                />
              </div>
            </div>

            <TextField
              id="login-username"
              label={isSignup ? 'Username' : 'Username or email'}
              icon={<User />}
              placeholder={isSignup ? '3–30 characters' : 'Enter your username or email'}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoFocus
              invalid={!!error}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={loading}
            />

            <TextField
              id="login-password"
              label="Password"
              icon={<Lock />}
              type={showPwd ? 'text' : 'password'}
              placeholder={isSignup ? 'Choose a password' : 'Enter your password'}
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              invalid={!!error}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={caps}
              onKeyUp={caps}
              onBlur={() => setCapsOn(false)}
              disabled={loading}
              hint={capsOn ? 'Caps Lock is on.' : undefined}
              trailing={
                <button type="button" onClick={() => setShowPwd((v) => !v)} aria-label={showPwd ? 'Hide password' : 'Show password'} aria-pressed={showPwd}>
                  {showPwd ? <EyeOff /> : <Eye />}
                </button>
              }
            />

            {signupSuccess && (
              <Alert tone="ok" icon={<CheckCircle2 />}>
                {signupSuccess}
              </Alert>
            )}
            {error && (
              <Alert tone="danger" icon={<TriangleAlert />}>
                {error}
              </Alert>
            )}

            <Button type="submit" variant="solid" block className="lg-submit" disabled={!canSubmit}>
              {loading ? <Loader2 className="lg-spin" /> : isSignup ? <UserPlus /> : <LogIn />}
              {loading ? copy.busy : copy.cta}
            </Button>
          </form>

          <p className="lg-foot">
            {isSignup ? 'Already have an account? ' : 'Need a client account? '}
            <button type="button" onClick={() => switchMode(isSignup ? 'login' : 'signup')}>
              {isSignup ? 'Sign in' : 'Create one'}
            </button>
          </p>
        </div>
      </main>
    </div>
  );
}
