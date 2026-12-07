/** Join class names, skipping falsy parts. */
export const cx = (...parts) => parts.filter(Boolean).join(' ');

/** True when the OS asks for reduced motion or the in-app "Reduce motion" setting is on. */
export const motionReduced = () =>
  typeof window !== 'undefined' &&
  (document.documentElement.dataset.motion === 'reduce' || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches));
