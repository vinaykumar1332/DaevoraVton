// Locale-aware number and date formatting. Uses the viewer's browser language, so a German
// or French user sees 1.234 / 1 234 and their own date order. Falls back to plain text if Intl fails.

/** Whole numbers with the viewer's grouping, e.g. 1234 → "1,234" (en) or "1.234" (de). */
export function formatNumber(n, options = {}) {
  if (n == null || Number.isNaN(Number(n))) return '—';
  try {
    return new Intl.NumberFormat(undefined, options).format(Number(n));
  } catch {
    return String(n);
  }
}

/** Short compact number, e.g. 12400 → "12.4K". */
export const formatCompact = (n) => formatNumber(n ?? 0, { notation: 'compact', maximumFractionDigits: 1 });

const RTF = typeof Intl !== 'undefined' && Intl.RelativeTimeFormat ? new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }) : null;
const REL_UNITS = [
  [60, 'second', 1],
  [3600, 'minute', 60],
  [86400, 'hour', 3600],
  [604800, 'day', 86400],
  [2629800, 'week', 604800],
  [31557600, 'month', 2629800],
  [Infinity, 'year', 31557600],
];
/** Relative time in the viewer's language, e.g. "3 minutes ago", "yesterday". */
export function formatRelative(ts) {
  if (!ts) return 'never';
  const diff = (new Date(ts).getTime() - Date.now()) / 1000;
  if (Math.abs(diff) < 45) return 'just now';
  const [, unit, div] = REL_UNITS.find(([limit]) => Math.abs(diff) < limit);
  return RTF ? RTF.format(Math.round(diff / div), unit) : new Date(ts).toLocaleString();
}

/** A calendar date in the viewer's own format, e.g. "22 Nov 2026" (en-GB) or "22.11.2026" (de). */
export function formatDay(ts) {
  try {
    return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(ts));
  } catch {
    return new Date(ts).toDateString();
  }
}
