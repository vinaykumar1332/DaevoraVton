import { useEffect, useRef, useState } from 'react';
import { motionReduced } from '@/components/kit/utils.js';

/** Animates a number towards its latest value (ease-out cubic). Instant when motion is reduced. */
export function useCountUp(value, duration = 650) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (value == null) return undefined;
    if (motionReduced() || from.current === value) {
      from.current = value;
      setShown(value);
      return undefined;
    }
    const start = performance.now();
    const origin = from.current;
    let raf;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const v = Math.round(origin + (value - origin) * (1 - (1 - t) ** 3));
      from.current = v;
      setShown(v);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return shown;
}
