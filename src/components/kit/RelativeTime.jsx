import { useSyncExternalStore } from 'react';
import { formatRelative } from '@/lib/format.js';

// One shared 30 s clock for every <RelativeTime>: a single timer, and only these tiny
// components re-render when it ticks (not the whole page).
const listeners = new Set();
let now = Date.now();
let timer = null;

function subscribe(cb) {
  listeners.add(cb);
  if (!timer) {
    timer = setInterval(() => {
      now = Date.now();
      listeners.forEach((l) => l());
    }, 30000);
  }
  return () => {
    listeners.delete(cb);
    if (!listeners.size) {
      clearInterval(timer);
      timer = null;
    }
  };
}
const getNow = () => now;

/** "3 minutes ago", kept fresh; full date on hover. */
export function RelativeTime({ value, prefix = '', className }) {
  useSyncExternalStore(subscribe, getNow, getNow);
  if (!value) return <span className={className}>{prefix}never</span>;
  const date = new Date(value);
  return (
    <time className={className} dateTime={date.toISOString()} title={date.toLocaleString()}>
      {prefix}
      {formatRelative(value)}
    </time>
  );
}
