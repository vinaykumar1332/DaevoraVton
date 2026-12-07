import { memo } from 'react';
import { cx } from '@/components/kit/utils.js';
import './ai-avatar.css';

/**
 * The assistant's face: a little stylist (hanger-hook head = fashion, sparkle = AI) whose expression follows what is happening.
 *
 * mood:
 *  - idle       breathes and blinks now and then
 *  - listening  the user is typing: looks down at the composer, sparkle twinkles
 *  - thinking   working on a reply: eyes glance up, sparkle orbits, dots in the mouth
 *  - creating   generating an image: focused eyes, scan line sweeps, sparkle spins
 *  - happy      just finished: smiling eyes, a small bounce
 *  - error      something failed: flat eyes, a small shake
 *
 * `still` turns the idle motion off (for avatars repeated down the chat log).
 * Size and the tile background come from the className (e.g. .avatar); the drawing uses currentColor.
 */
export const AI_MOODS = Object.freeze(['idle', 'listening', 'thinking', 'creating', 'happy', 'error']);

function AiAvatar({ mood = 'idle', still = false, className, label }) {
  return (
    <span
      className={cx('ai-av', className)}
      data-mood={mood}
      data-still={still || undefined}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" focusable="false">
        <g className="ai-av-body">
          {/* hanger hook on top of the head */}
          <path className="ai-av-hook" d="M20 12V9.6c0-1.5 1-2.6 2.4-2.6s2.4 1 2.4 2.3" />
          <circle cx="20" cy="22.5" r="10" />
          <g className="ai-av-eyes">
            <ellipse className="ai-av-eye" cx="16.2" cy="21.5" rx="1.55" ry="2.1" fill="currentColor" stroke="none" />
            <ellipse className="ai-av-eye" cx="23.8" cy="21.5" rx="1.55" ry="2.1" fill="currentColor" stroke="none" />
          </g>
          <path className="ai-av-joy" d="M14.6 22.2c.9-1.6 2.3-1.6 3.2 0M22.2 22.2c.9-1.6 2.3-1.6 3.2 0" />
          <path className="ai-av-smile" d="M17.6 26.4c1.5 1.1 3.3 1.1 4.8 0" />
          <path className="ai-av-flat" d="M17.8 27h4.4" />
          <g className="ai-av-dots" fill="currentColor" stroke="none">
            <circle cx="17.4" cy="26.9" r=".9" />
            <circle cx="20" cy="26.9" r=".9" />
            <circle cx="22.6" cy="26.9" r=".9" />
          </g>
          <rect className="ai-av-scan" x="11" y="12.5" width="18" height="1.6" rx=".8" fill="currentColor" stroke="none" />
        </g>
        <path
          className="ai-av-spark"
          d="M33 4.5c.35 2 1.3 2.95 3.3 3.3-2 .35-2.95 1.3-3.3 3.3-.35-2-1.3-2.95-3.3-3.3 2-.35 2.95-1.3 3.3-3.3Z"
          fill="currentColor"
          stroke="none"
        />
      </svg>
    </span>
  );
}

export default memo(AiAvatar);
