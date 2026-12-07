import { cx } from './utils.js';

/** Fluid expand/collapse (grid rows 0fr -> 1fr). Closed content is inert: not focusable, not read out. */
export function Collapse({ open, id, className, children }) {
  return (
    <div id={id} className={cx('ui-collapse', className)} data-open={open} inert={open ? undefined : ''} aria-hidden={!open}>
      <div>{children}</div>
    </div>
  );
}
