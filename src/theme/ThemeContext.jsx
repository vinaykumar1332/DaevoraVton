import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useStoredState } from '@/hooks/useStoredState.js';

// App-wide appearance: theme preference ('light' | 'dark' | 'system') and a reduce-motion switch.
// The resolved theme is written to <html data-theme>, so every stylesheet (and portals) follow it.

const ThemeContext = createContext(null);
const DARK_QUERY = '(prefers-color-scheme: dark)';
const systemDark = () => typeof window !== 'undefined' && window.matchMedia?.(DARK_QUERY).matches;

export function ThemeProvider({ children }) {
  const [preference, setPreference] = useStoredState('fr.theme', 'system');
  const [reduceMotion, setReduceMotion] = useStoredState('fr.reduceMotion', false);
  const [osDark, setOsDark] = useState(systemDark);
  // A page can pin the palette (the sign-in page is always light), without touching the saved preference.
  const [forced, setForced] = useState(null);

  useEffect(() => {
    const mq = window.matchMedia?.(DARK_QUERY);
    if (!mq) return undefined;
    const onChange = (e) => setOsDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const theme = forced ?? (preference === 'system' ? (osDark ? 'dark' : 'light') : preference);

  useEffect(() => {
    const root = document.documentElement;
    if (root.dataset.theme === theme) return undefined;
    root.classList.add('theme-anim');
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0a0a0b' : '#eceef1');
    const t = setTimeout(() => root.classList.remove('theme-anim'), 480);
    return () => clearTimeout(t);
  }, [theme]);

  useEffect(() => {
    if (reduceMotion) document.documentElement.dataset.motion = 'reduce';
    else delete document.documentElement.dataset.motion;
  }, [reduceMotion]);

  const toggle = useCallback(() => setPreference(theme === 'dark' ? 'light' : 'dark'), [theme, setPreference]);

  const value = useMemo(
    () => ({ theme, preference, setPreference, toggle, reduceMotion, setReduceMotion, setForced }),
    [theme, preference, setPreference, toggle, reduceMotion, setReduceMotion]
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}

/* Pins the palette while the calling component is mounted (no-op outside a ThemeProvider). */
export function useForcedTheme(theme) {
  const setForced = useContext(ThemeContext)?.setForced;
  useEffect(() => {
    if (!setForced) return undefined;
    setForced(theme);
    return () => setForced(null);
  }, [setForced, theme]);
}
