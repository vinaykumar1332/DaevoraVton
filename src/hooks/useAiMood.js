import { useEffect, useRef, useState } from 'react';

/**
 * Maps what the assistant is doing to an <AiAvatar> mood.
 *   creating > thinking > (brief happy / error after a run) > listening > idle
 *
 * typing   the user has text in the composer
 * working  a reply or job is running
 * creating the running job renders an image
 * failed   the run that just ended failed (read when the run ends)
 */
export function useAiMood({ typing = false, working = false, creating = false, failed = false, holdMs = 2600 }) {
  const [flash, setFlash] = useState(null);
  const failedRef = useRef(failed);
  failedRef.current = failed;
  const wasWorking = useRef(working);

  useEffect(() => {
    const ended = wasWorking.current && !working;
    wasWorking.current = working;
    if (!ended) {
      if (working) setFlash(null);
      return undefined;
    }
    setFlash(failedRef.current ? 'error' : 'happy');
    const t = setTimeout(() => setFlash(null), holdMs);
    return () => clearTimeout(t);
  }, [working, holdMs]);

  if (creating) return 'creating';
  if (working) return 'thinking';
  if (flash) return flash;
  if (typing) return 'listening';
  return 'idle';
}
