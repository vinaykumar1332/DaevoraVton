import { cx } from './utils.js';

/**
 * Button. variant: solid | ghost | ok | danger (default: glass). size: sm. icon: square icon-only.
 */
export function Button({ variant, size, icon, block, className, type = 'button', ...props }) {
  return (
    <button
      type={type}
      className={cx('ui-btn', variant && `ui-btn--${variant}`, size && `ui-btn--${size}`, icon && 'ui-btn--icon', block && 'ui-btn--block', className)}
      {...props}
    />
  );
}
