// Small presentational primitives: Switch, Pill, Meter, Field, Empty, Alert.
import { cx } from './utils.js';

/** On/off toggle (role="switch"). */
export function Switch({ checked, onChange, label, ...props }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className="ui-switch" onClick={() => onChange(!checked)} {...props} />;
}

/** Status / label pill. variant: solid | muted | ok | warn | danger. */
export function Pill({ variant, dot, pulse, children, className }) {
  return (
    <span className={cx('ui-pill', variant && `ui-pill--${variant}`, className)}>
      {dot && <i className={cx('ui-dot', pulse && 'ui-dot--pulse')} aria-hidden="true" />}
      {children}
    </span>
  );
}

/** Thin progress bar, value 0–100. */
export function Meter({ value, label }) {
  const pct = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  return (
    <div className="ui-meter" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Labelled text input; extra props go to the <input>. */
export function Field({ label, className, ...input }) {
  return (
    <label className={cx('ui-field', className)}>
      <span>{label}</span>
      <input className="ui-input" {...input} />
    </label>
  );
}

/** Empty state with an icon, title, text and optional action. */
export function Empty({ icon, title, children, action }) {
  return (
    <div className="ui-empty ui-fade">
      {icon && <span className="ui-section-icon">{icon}</span>}
      <strong>{title}</strong>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

/** Inline banner. tone: danger | warn | ok. */
export function Alert({ tone = 'danger', icon, children, action }) {
  return (
    <div className={cx('ui-alert ui-fade', `ui-alert--${tone}`)} role={tone === 'danger' ? 'alert' : 'status'}>
      {icon}
      <span>{children}</span>
      {action}
    </div>
  );
}
