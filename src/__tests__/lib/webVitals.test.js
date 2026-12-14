import { rate, THRESHOLDS } from '@/lib/webVitals.js';

describe('web vitals ratings', () => {
  it.each([
    ['LCP', 2400, 'good'],
    ['LCP', 3000, 'needs improvement'],
    ['LCP', 4500, 'poor'],
    ['CLS', 0.05, 'good'],
    ['CLS', 0.3, 'poor'],
    ['INP', 200, 'good'],
    ['INP', 350, 'needs improvement'],
  ])('%s %s is %s', (name, value, expected) => {
    expect(rate(name, value)).toBe(expected);
  });

  it('covers the Core Web Vitals', () => {
    expect(Object.keys(THRESHOLDS)).toEqual(expect.arrayContaining(['LCP', 'INP', 'CLS']));
    expect(rate('LCP', null)).toBe('n/a');
  });
});
