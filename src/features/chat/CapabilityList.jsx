import { memo } from 'react';
import { Camera, FileText, Footprints, Image, PersonStanding, Repeat, RotateCw, Scissors, Shirt, Sparkles, ZoomIn } from 'lucide-react';
import { CAPABILITIES } from '@/lib/capabilities.js';
import './capability-list.css';

const ICONS = { Camera, FileText, Footprints, Image, PersonStanding, Repeat, RotateCw, Scissors, Shirt, Sparkles, ZoomIn };

/** The feature list shown for "what can you do?". "Try" puts the example request in the composer. */
function CapabilityList({ onPick }) {
  return (
    <ul className="cap" aria-label="What Daevora can do">
      {CAPABILITIES.map((c, i) => {
        const Icon = ICONS[c.icon] ?? Sparkles;
        return (
          <li key={c.id} className="cap-item" style={{ '--i': i }}>
            <span className="cap-icon">
              <Icon aria-hidden="true" />
            </span>
            <span className="cap-text">
              <b>{c.title}</b>
              <span>{c.text}</span>
              <small>{c.needs}</small>
            </span>
            {onPick && (
              <button type="button" className="cap-try" onClick={() => onPick(c.example)} aria-label={`Try ${c.title}: ${c.example}`}>
                Try
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default memo(CapabilityList);
