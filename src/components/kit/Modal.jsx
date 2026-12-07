import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Button } from './Button.jsx';
import { motionReduced } from './utils.js';

/**
 * Dialog rendered into <body>. Animates in and out (bottom sheet on phones),
 * closes on Escape or backdrop click (unless busy), locks page scroll and restores focus on close.
 */
export function Modal({ open, onClose, title, description, icon, busy, width, children }) {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const titleId = useId();
  const returnFocus = useRef(null);

  useEffect(() => {
    if (open) {
      returnFocus.current = document.activeElement;
      setMounted(true);
      setClosing(false);
      return undefined;
    }
    if (!mounted) return undefined;
    setClosing(true);
    const t = setTimeout(() => {
      setMounted(false);
      setClosing(false);
      returnFocus.current?.focus?.();
    }, motionReduced() ? 0 : 240);
    return () => clearTimeout(t);
  }, [open, mounted]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy) {
        e.stopPropagation();
        onClose();
      }
    };
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = overflow;
    };
  }, [open, onClose, busy]);

  if (!mounted) return null;
  return createPortal(
    <div className="ui-modal-root" data-closing={closing}>
      <div className="ui-modal-overlay" onClick={() => !busy && onClose()} aria-hidden="true" />
      <div className="ui-modal ui-glass" role="dialog" aria-modal="true" aria-labelledby={titleId} style={width ? { '--w': width } : undefined}>
        <Button variant="ghost" size="sm" icon className="ui-modal-x" onClick={onClose} disabled={busy} aria-label="Close">
          <X />
        </Button>
        <div className="ui-modal-head">
          {icon && <span className="ui-section-icon">{icon}</span>}
          <div>
            <h2 id={titleId}>{title}</h2>
            {description && <p>{description}</p>}
          </div>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}
