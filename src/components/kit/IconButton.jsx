import { forwardRef } from 'react';
import { cx } from './utils.js';

/**
 * Bordered square icon button with an optional count badge and tooltip.
 * Forwards its ref so it can be a Radix trigger (`<PopoverTrigger asChild>`).
 */
export const IconButton = forwardRef(function IconButton({ label, tip = label, badge, className, children, type = 'button', ...props }, ref) {
  const count = typeof badge === 'number' ? (badge > 99 ? '99+' : badge) : badge;
  const showBadge = count != null && count !== 0 && count !== false && count !== '';
  return (
    <button ref={ref} type={type} className={cx('ui-icon-btn', className)} aria-label={label} data-tip={tip || undefined} {...props}>
      {children}
      {showBadge && (
        <span className="ui-icon-badge" aria-hidden="true">
          {count}
        </span>
      )}
    </button>
  );
});
