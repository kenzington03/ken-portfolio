import { useEffect, useRef, useState } from 'react';

// macOS menus appear at once and fade out quickly when they close. This keeps
// a menu mounted for that fade: `shown` is whether to render it, `leaving`
// whether it is fading out (give it pointer-events: none and the fade-out
// animation, var(--mac-dur-menu-out) in src/styles/macos26.css). `value` is the
// last open value, so a menu built from state (which item it was opened over)
// still has its content while it fades.
export const MENU_OUT_MS = 180;

export function useMenuExit(open, value = open, ms = MENU_OUT_MS) {
  const [mounted, setMounted] = useState(Boolean(open));
  const last = useRef(value);
  if (open) last.current = value;

  useEffect(() => {
    if (open) {
      setMounted(true);
      return undefined;
    }
    const id = setTimeout(() => setMounted(false), ms);
    return () => clearTimeout(id);
  }, [open, ms]);

  const isOpen = Boolean(open);
  return { shown: isOpen || mounted, leaving: !isOpen && mounted, value: last.current };
}
