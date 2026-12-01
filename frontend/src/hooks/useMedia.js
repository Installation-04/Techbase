import { useEffect, useState } from 'react';
import { NAV_PREFS_KEY, parseNavPrefs } from '../lib/nav.mjs';
import { isVirtualKeyboardTarget } from '../lib/shortcuts.mjs';

export function useMediaQuery(query) {
  const get = () => {
    try {
      return window.matchMedia(query).matches;
    } catch {
      return false;
    }
  };
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    let media;
    try {
      media = window.matchMedia(query);
    } catch {
      return undefined;
    }
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

export function useWindowWidth() {
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 1280 : window.innerWidth));
  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return width;
}

// Sidebar preferences (collapsed or automatic, « Récents » open or not), kept in localStorage.
export function useNavPrefs() {
  const [prefs, setPrefs] = useState(() => {
    try {
      return parseNavPrefs(localStorage.getItem(NAV_PREFS_KEY));
    } catch {
      return parseNavPrefs(null);
    }
  });
  const update = (patch) => {
    setPrefs((current) => {
      const next = { ...current, ...patch };
      try {
        localStorage.setItem(NAV_PREFS_KEY, JSON.stringify(next));
      } catch {
        /* blocked storage: the choice lasts until reload */
      }
      return next;
    });
  };
  return [prefs, update];
}

// True while the on-screen keyboard is probably open: a text field has the focus on a phone.
// The bottom bar hides itself then (it would sit on top of the keyboard and eat the screen).
export function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let timer;
    const check = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        let small = false;
        try {
          small = window.matchMedia('(max-width: 767px)').matches;
        } catch { /* no matchMedia */ }
        setOpen(small && isVirtualKeyboardTarget(document.activeElement));
      }, 50);
    };
    document.addEventListener('focusin', check);
    document.addEventListener('focusout', check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('focusin', check);
      document.removeEventListener('focusout', check);
    };
  }, []);
  return open;
}
