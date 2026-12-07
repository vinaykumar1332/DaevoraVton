import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Collapse } from './Collapse.jsx';
import { cx } from './utils.js';

/** Glass card with a header button that expands and collapses its body. */
export function Section({ icon, title, description, defaultOpen = true, children, className, style }) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();
  return (
    <section className={cx('ui-section ui-glass ui-rise', className)} style={style}>
      <button type="button" className="ui-section-head" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((o) => !o)}>
        {icon && <span className="ui-section-icon">{icon}</span>}
        <span className="ui-section-title">
          <strong>{title}</strong>
          {description && <small>{description}</small>}
        </span>
        <ChevronDown className="ui-chev" width={18} height={18} aria-hidden="true" />
      </button>
      <Collapse open={open} id={bodyId}>
        <div className="ui-section-body">{children}</div>
      </Collapse>
    </section>
  );
}
