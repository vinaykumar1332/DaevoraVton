/**
 * Core Web Vitals without a dependency: LCP, CLS, INP, plus FCP and TTFB, read with PerformanceObserver.
 *
 * - Development: a rated table is logged when the tab is hidden (switch tabs to see it).
 * - Always: the latest values are on window.__webVitals, for a quick check in the console.
 * Pass onReport to send them somewhere instead (for example navigator.sendBeacon to an analytics endpoint).
 *
 * INP here is the slowest interaction seen, which matches the official value (the 98th percentile)
 * for sessions with fewer than 50 interactions, i.e. almost all of them.
 */

// [good up to, poor from], as published on web.dev.
export const THRESHOLDS = {
  LCP: [2500, 4000],
  INP: [200, 500],
  CLS: [0.1, 0.25],
  FCP: [1800, 3000],
  TTFB: [800, 1800],
};

export function rate(name, value) {
  const t = THRESHOLDS[name];
  if (!t || value == null) return 'n/a';
  return value <= t[0] ? 'good' : value <= t[1] ? 'needs improvement' : 'poor';
}

/** A short description of an element, to know which one was the LCP or moved. */
function describe(el) {
  if (!el?.tagName) return null;
  const id = el.id ? `#${el.id}` : '';
  const cls = typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : '';
  return `${el.tagName.toLowerCase()}${id}${cls}`;
}

function logReport(vitals) {
  const rows = Object.keys(THRESHOLDS)
    .filter((k) => vitals[k] != null)
    .map((k) => ({ metric: k, value: vitals[k], rating: rate(k, vitals[k]) }));
  if (!rows.length) return;
  console.groupCollapsed('[web-vitals]', rows.map((r) => `${r.metric} ${r.value} (${r.rating})`).join(' · '));
  console.table(rows);
  if (vitals.lcpElement) console.log('LCP element:', vitals.lcpElement);
  if (vitals.clsSource) console.log('Largest layout shift from:', vitals.clsSource);
  console.groupEnd();
}

export function reportWebVitals(onReport = import.meta.env?.DEV ? logReport : null) {
  if (typeof window === 'undefined' || typeof PerformanceObserver === 'undefined') return null;
  const vitals = {};
  window.__webVitals = vitals;

  const observe = (type, onEntry, extra = {}) => {
    try {
      const po = new PerformanceObserver((list) => list.getEntries().forEach(onEntry));
      po.observe({ type, buffered: true, ...extra });
      return po;
    } catch {
      return null; // entry type not supported by this browser
    }
  };

  const nav = performance.getEntriesByType?.('navigation')?.[0];
  if (nav) vitals.TTFB = Math.round(nav.responseStart);

  observe('paint', (e) => {
    if (e.name === 'first-contentful-paint') vitals.FCP = Math.round(e.startTime);
  });

  observe('largest-contentful-paint', (e) => {
    vitals.LCP = Math.round(e.startTime);
    vitals.lcpElement = describe(e.element) ?? e.url ?? null;
  });

  // CLS: the worst "session window" of shifts (gaps under 1 s, at most 5 s long), as the spec defines it.
  let windowValue = 0;
  let windowStart = 0;
  let lastShift = 0;
  let worst = 0;
  observe('layout-shift', (e) => {
    if (e.hadRecentInput) return;
    if (windowValue && e.startTime - lastShift < 1000 && e.startTime - windowStart < 5000) windowValue += e.value;
    else {
      windowValue = e.value;
      windowStart = e.startTime;
    }
    lastShift = e.startTime;
    if (windowValue > worst) {
      worst = windowValue;
      vitals.clsSource = describe(e.sources?.[0]?.node) ?? vitals.clsSource ?? null;
    }
    vitals.CLS = Math.round(worst * 1000) / 1000;
  });

  observe(
    'event',
    (e) => {
      if (!e.interactionId) return;
      if (e.duration > (vitals.INP ?? 0)) vitals.INP = Math.round(e.duration);
    },
    { durationThreshold: 40 }
  );

  const flush = () => document.visibilityState === 'hidden' && onReport?.({ ...vitals });
  document.addEventListener('visibilitychange', flush);
  return vitals;
}
