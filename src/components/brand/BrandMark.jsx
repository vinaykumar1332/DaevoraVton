/* Drapevue mark: a dress silhouette (fashion) with a draped neckline, and an AI sparkle beside it.
   Drawn with currentColor, so it follows whatever surface it sits on. */
export const BRAND = Object.freeze({
  name: 'Drapevue',
  tagline: "See it on before it's made.",
  description: 'AI virtual try-on studio',
});

/* Shared geometry (32×32 grid), also used by the favicon and the touch icon. */
export const MARK_PATHS = Object.freeze({
  dress: 'M11.5 4.5 11.8 9 9.4 13.2 5.5 27.5h17l-3.9-14.3L16.2 9l.3-4.5',
  drape: 'M11.8 9c1.4 1.3 3 1.3 4.4 0M9.4 13.2c3 1.1 6.2 1.1 9.2 0',
  sparkle: 'M25.5 3.5c.4 2.4 1.6 3.6 4 4-2.4.4-3.6 1.6-4 4-.4-2.4-1.6-3.6-4-4 2.4-.4 3.6-1.6 4-4Z',
});

export function BrandMark({ className, strokeWidth = 1.8 }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <path d={MARK_PATHS.dress} />
      <path d={MARK_PATHS.drape} />
      <path d={MARK_PATHS.sparkle} fill="currentColor" stroke="none" />
    </svg>
  );
}
