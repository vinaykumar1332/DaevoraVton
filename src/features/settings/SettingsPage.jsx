import { Keyboard, Monitor, Moon, Palette, Sun, User, Zap } from 'lucide-react';
import { Pill, Section, Switch } from '@/components/kit';
import { useAuth } from '@/auth/context/AuthContext.jsx';
import { useTheme } from '@/theme/ThemeContext.jsx';
import { formatNumber } from '@/lib/format.js';
import './settings.css';

const THEMES = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

const SHORTCUTS = [
  ['Ctrl', 'B', 'Collapse or expand the sidebar'],
  ['Esc', null, 'Close dialogs and the mobile menu'],
];

export default function SettingsPage({ credits }) {
  const { user } = useAuth();
  const { preference, setPreference, theme, reduceMotion, setReduceMotion } = useTheme();

  return (
    <div className="set">
      <header className="set-head ui-rise">
        <h1>Settings</h1>
        <p>Appearance and account preferences for this browser.</p>
      </header>

      <Section icon={<Palette />} title="Appearance" description={`Currently ${theme} theme`} style={{ '--d': '60ms' }}>
        <div className="set-themes" role="radiogroup" aria-label="Theme">
          {THEMES.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={preference === value}
              className="set-theme"
              data-preview={value}
              onClick={() => setPreference(value)}
            >
              <span className="set-preview" aria-hidden="true">
                <i className="set-preview-side" />
                <span className="set-preview-main">
                  <i />
                  <i />
                  <i />
                </span>
              </span>
              <span className="set-theme-label">
                <Icon aria-hidden="true" /> {label}
              </span>
            </button>
          ))}
        </div>
        <div className="ui-row">
          <div className="ui-row-text">
            <strong>Reduce motion</strong>
            <small>Turn off animations and transitions across the app.</small>
          </div>
          <Switch checked={reduceMotion} onChange={setReduceMotion} label="Reduce motion" />
        </div>
      </Section>

      <Section icon={<User />} title="Account" description="Your sign-in details" style={{ '--d': '120ms' }}>
        <dl className="set-list">
          <div>
            <dt>Name</dt>
            <dd>{user?.name || '—'}</dd>
          </div>
          <div>
            <dt>Username</dt>
            <dd>@{user?.username || '—'}</dd>
          </div>
          {user?.email && (
            <div>
              <dt>Email</dt>
              <dd>{user.email}</dd>
            </div>
          )}
          <div>
            <dt>Role</dt>
            <dd>
              <Pill variant={user?.role === 'admin' ? 'solid' : undefined}>{user?.role || 'client'}</Pill>
            </dd>
          </div>
          <div>
            <dt>Credits</dt>
            <dd className="set-num">
              <Zap aria-hidden="true" /> {credits?.total != null ? formatNumber(credits.total) : '—'}
            </dd>
          </div>
        </dl>
      </Section>

      <Section icon={<Keyboard />} title="Keyboard shortcuts" description="Work faster without the mouse" defaultOpen={false} style={{ '--d': '180ms' }}>
        <ul className="set-keys">
          {SHORTCUTS.map(([a, b, text]) => (
            <li key={text}>
              <span>
                <kbd>{a}</kbd>
                {b && (
                  <>
                    + <kbd>{b}</kbd>
                  </>
                )}
              </span>
              {text}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
