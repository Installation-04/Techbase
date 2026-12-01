import { useEffect, useRef, useState } from 'react';

// navigator.onLine, kept in sync. A hint, not a guarantee: a request that fails still shows its own error.
export function useOnline() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  return online;
}

// A clock that re-renders once a minute (for « 14 h 30 »).
export function useMinuteClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);
  return now;
}

const THRESHOLD = 70;
const MAX_PULL = 110;

// Simple pull-to-refresh on the app's scroll container (`#main-content`): pull down from the very top.
// Returns { pull, refreshing } so the page can draw a small indicator; the button stays as the fallback.
export function usePullToRefresh(onRefresh, { enabled = true } = {}) {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(onRefresh);
  latest.current = onRefresh;

  useEffect(() => {
    const el = document.getElementById('main-content');
    if (!enabled || !el) return undefined;
    let startY = null;
    let current = 0;

    const onStart = (e) => { startY = el.scrollTop <= 0 && e.touches.length === 1 ? e.touches[0].clientY : null; current = 0; };
    const onMove = (e) => {
      if (startY === null) return;
      const delta = e.touches[0].clientY - startY;
      if (delta <= 0) { current = 0; setPull(0); return; }
      current = Math.min(MAX_PULL, delta * 0.5);
      setPull(current);
    };
    const onEnd = async () => {
      if (startY === null) return;
      const fire = current >= THRESHOLD * 0.5 + 10 && el.scrollTop <= 0;
      startY = null;
      current = 0;
      setPull(0);
      if (fire) {
        setRefreshing(true);
        try { await latest.current(); } finally { setRefreshing(false); }
      }
    };
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: true });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
    };
  }, [enabled]);

  return { pull, refreshing };
}

export function useMediaQuery(query) {
  const get = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false);
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [query]);
  return matches;
}
