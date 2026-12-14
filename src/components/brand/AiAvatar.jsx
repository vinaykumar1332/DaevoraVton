import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { cx } from '@/components/kit/utils.js';
import './ai-avatar.css';

/**
 * The assistant's face: a little stylist (hanger-hook head = fashion, sparkle = AI) whose expression follows what is happening.
 *
 * mood:
 *  - idle       breathes, blinks, subtle cursor gaze
 *  - listening  the user is typing: looks down at the composer, sparkle twinkles
 *  - thinking   processing reply: asymmetric "hmm" brows, glancing eyes, sparkle orbits, dots in mouth
 *  - creating   processing image: focused knit brows & eyes, scan beam sweeps, sparkle spins
 *  - happy      just finished: smiling eyes, cheek blush, a small bounce
 *  - error      something failed: worried brows, flat mouth, a small shake
 *  - wink       playful reaction when clicked/tapped
 *
 * `still` turns off animations and interactivity (for avatars repeated down the chat log).
 */
export const AI_MOODS = Object.freeze(['idle', 'listening', 'thinking', 'creating', 'angles', 'upscale', 'cutout', 'proud', 'happy', 'stopped', 'error', 'wink']);

function AiAvatar({ mood = 'idle', still = false, interactive = !still, className, label }) {
  const ref = useRef(null);
  const [winking, setWinking] = useState(false);
  const winkTimer = useRef(null);

  useEffect(() => () => clearTimeout(winkTimer.current), []);

  // Compositor-only cursor gaze tracking via CSS variables (zero React re-renders).
  useEffect(() => {
    if (still || !interactive || typeof window === 'undefined') return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;

    let raf = 0;
    const onMove = (e) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const el = ref.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const dx = (e.clientX - (r.left + r.width / 2)) / Math.max(window.innerWidth * 0.45, 200);
        const dy = (e.clientY - (r.top + r.height / 2)) / Math.max(window.innerHeight * 0.45, 200);
        const clamp = (v) => Math.max(-1, Math.min(1, v));
        el.style.setProperty('--gx', `${(clamp(dx) * 1.5).toFixed(2)}px`);
        el.style.setProperty('--gy', `${(clamp(dy) * 1.2).toFixed(2)}px`);
      });
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [still, interactive]);

  const handleInteract = useCallback(() => {
    if (still || !interactive) return;
    setWinking(true);
    clearTimeout(winkTimer.current);
    winkTimer.current = setTimeout(() => setWinking(false), 900);
  }, [still, interactive]);

  const activeMood = winking ? 'wink' : mood;

  return (
    <span
      ref={ref}
      className={cx('ai-av', interactive && !still && 'ai-av--interactive', className)}
      data-mood={activeMood}
      data-still={still || undefined}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      onClick={interactive && !still ? handleInteract : undefined}
    >
      <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" focusable="false">
        <g className="ai-av-body">
          {/* hanger hook on top of the head */}
          <path className="ai-av-hook" d="M20 12V9.6c0-1.5 1-2.6 2.4-2.6s2.4 1 2.4 2.3" />
          <circle cx="20" cy="22.5" r="10" />

          {/* subtle cheek blush (happy / wink) */}
          <g className="ai-av-blush" fill="currentColor" stroke="none">
            <ellipse cx="14.2" cy="24.5" rx="1.45" ry="0.8" />
            <ellipse cx="25.8" cy="24.5" rx="1.45" ry="0.8" />
          </g>

          {/* expressive eyebrows (animated during processing / happy / error) */}
          <g className="ai-av-brows" strokeWidth="1.4">
            <path className="ai-av-brow ai-av-brow-l" d="M14.5 18.2c.8-.45 1.9-.45 2.7-.1" />
            <path className="ai-av-brow ai-av-brow-r" d="M22.8 18.1c.8-.35 1.9-.35 2.7.1" />
          </g>

          <g className="ai-av-eyes">
            <ellipse className="ai-av-eye ai-av-eye-l" cx="16.2" cy="21.5" rx="1.55" ry="2.1" fill="currentColor" stroke="none" />
            <ellipse className="ai-av-eye ai-av-eye-r" cx="23.8" cy="21.5" rx="1.55" ry="2.1" fill="currentColor" stroke="none" />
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
