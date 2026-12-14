import { useEffect, useRef, useState } from 'react';

/**
 * Maps what the assistant is doing to an <AiAvatar> mood.
 *   (angles | upscale | cutout | creating) > thinking > (brief proud / happy / stopped / error after a run) > listening > idle
 */
export function useAiMood({ typing = false, working = false, creating = false, kind = null, failed = false, stopped = false, holdMs = 2600 }) {
  const [flash, setFlash] = useState(null);
  const failedRef = useRef(failed);
  failedRef.current = failed;
  const stoppedRef = useRef(stopped);
  stoppedRef.current = stopped;
  const wasWorking = useRef(working);
  const lastKind = useRef(kind);
  if (working && kind) lastKind.current = kind;

  useEffect(() => {
    const ended = wasWorking.current && !working;
    wasWorking.current = working;
    if (!ended) {
      if (working) setFlash(null);
      return undefined;
    }
    if (stoppedRef.current) setFlash('stopped');
    else if (failedRef.current) setFlash('error');
    else if (lastKind.current) setFlash('proud');
    else setFlash('happy');
    lastKind.current = null;
    const t = setTimeout(() => setFlash(null), holdMs);
    return () => clearTimeout(t);
  }, [working, holdMs]);

  if (creating) {
    if (kind === 'angles') return 'angles';
    if (kind === 'upscale') return 'upscale';
    if (kind === 'cutout') return 'cutout';
    return 'creating';
  }
  if (working) return 'thinking';
  if (flash) return flash;
  if (typing) return 'listening';
  return 'idle';
}
