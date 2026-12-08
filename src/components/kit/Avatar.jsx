import { cx } from './utils.js';

/** First letter of a name, upper-cased; '?' when there is none. */
export const initialOf = (name) => (String(name ?? '').trim().charAt(0) || '?').toUpperCase();

/**
 * The user's picture: their initial on a solid tile. Used wherever the signed-in user appears
 * (sidebar profile, chat messages), so it always looks the same.
 */
export function Avatar({ name, className, title = name, ...props }) {
  return (
    <span className={cx('ui-avatar', className)} title={title || undefined} aria-hidden="true" {...props}>
      {initialOf(name)}
    </span>
  );
}
