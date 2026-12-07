import { act, renderHook } from '@testing-library/react';
import { useAiMood } from '@/hooks/useAiMood.js';

describe('useAiMood', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('follows typing, thinking and creating in priority order', () => {
    const { result, rerender } = renderHook((p) => useAiMood(p), { initialProps: {} });
    expect(result.current).toBe('idle');
    rerender({ typing: true });
    expect(result.current).toBe('listening');
    rerender({ typing: true, working: true });
    expect(result.current).toBe('thinking');
    rerender({ working: true, creating: true });
    expect(result.current).toBe('creating');
  });

  it('smiles briefly after a run, then returns to idle', () => {
    const { result, rerender } = renderHook((p) => useAiMood(p), { initialProps: { working: true } });
    rerender({ working: false });
    expect(result.current).toBe('happy');
    act(() => vi.advanceTimersByTime(3000));
    expect(result.current).toBe('idle');
  });

  it('shows the error face when the run failed', () => {
    const { result, rerender } = renderHook((p) => useAiMood(p), { initialProps: { working: true } });
    rerender({ working: false, failed: true });
    expect(result.current).toBe('error');
  });
});
