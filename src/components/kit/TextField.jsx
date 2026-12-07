import { useId } from 'react';
import { cx } from './utils.js';

/**
 * Labelled input with an optional leading icon, trailing action (e.g. show password) and hint.
 * Every text field shares this one look: same height, border, focus ring and spacing.
 */
export function TextField({ label, icon, trailing, hint, invalid, className, id, ...input }) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  return (
    <div className={cx('ui-tf', className)}>
      <label className="ui-tf-label" htmlFor={fieldId}>
        {label}
      </label>
      <div className={cx('ui-tf-box', icon && 'has-icon', trailing && 'has-trailing')} data-invalid={invalid || undefined}>
        {icon && <span className="ui-tf-icon" aria-hidden="true">{icon}</span>}
        <input id={fieldId} className="ui-tf-input" aria-invalid={invalid || undefined} aria-describedby={hintId} {...input} />
        {trailing && <span className="ui-tf-trailing">{trailing}</span>}
      </div>
      {hint && (
        <p id={hintId} className="ui-tf-hint" role="status">
          {hint}
        </p>
      )}
    </div>
  );
}
