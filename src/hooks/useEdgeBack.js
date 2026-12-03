import { useEffect } from 'react';

/* A swipe in from the left edge, the way an iPhone does it: one step back
   inside the site (a page inside an app -> the app's list -> the home screen,
   the work -> the phone -> the story), never Safari's own Back, which slides
   in a stale snapshot of the page and can leave the site.

   Safari's edge gesture starts in the first ~20px: a touch that starts there is
   claimed (preventDefault on touchstart), so Safari never sees it. A swipe that
   starts a little further in (up to EDGE px) counts too, as soon as it is
   clearly sideways. A tap in the claimed strip is passed on as a click. */

const CLAIM = 24;
const EDGE = 44;
const GO = 64; // px across to count as Back

export default function useEdgeBack({ enabled, onBack }) {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return undefined;
    // Only iOS Safari puts its own Back on the left edge in the page's way.
    // Android's system Back takes edge swipes before the page sees them (and
    // its Back already steps through the site), so there the strip is left
    // to scroll.
    const ua = navigator.userAgent;
    const ios = /iP(hone|od|ad)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    if (!ios) return undefined;
    let t = null; // { x0, y0, x, y, claimed, decided, back }
    let cue = null;

    const showCue = (dx) => {
      if (!cue) {
        cue = document.createElement('div');
        cue.setAttribute('aria-hidden', 'true');
        cue.style.cssText =
          'position:fixed;left:0;top:50%;width:40px;height:40px;margin-top:-20px;border-radius:20px;' +
          'background:rgba(20,20,22,.82);color:#fff;z-index:99999;display:flex;align-items:center;justify-content:center;' +
          'pointer-events:none;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);' +
          'font:600 22px/1 -apple-system,system-ui,sans-serif;transition:opacity .15s';
        cue.textContent = '‹';
        document.body.appendChild(cue);
      }
      const p = Math.min(1, dx / GO);
      cue.style.opacity = String(0.25 + p * 0.75);
      cue.style.transform = `translateX(${Math.min(dx, GO) * 0.5 - 10}px) scale(${0.8 + p * 0.2})`;
    };
    const hideCue = () => {
      cue?.remove();
      cue = null;
    };

    const start = (e) => {
      if (e.touches.length !== 1) {
        t = null;
        return;
      }
      const { clientX: x, clientY: y } = e.touches[0];
      if (x > EDGE) {
        t = null;
        return;
      }
      const claimed = x <= CLAIM;
      if (claimed && e.cancelable) e.preventDefault();
      // The phone draws its own left edge (with its own Back): only keep Safari off it.
      if (e.target?.closest?.('[data-own-edge]')) {
        t = null;
        return;
      }
      t = { x0: x, y0: y, x, y, claimed, decided: null, back: false };
    };
    const move = (e) => {
      if (!t) return;
      const { clientX: x, clientY: y } = e.touches[0];
      t.x = x;
      t.y = y;
      const dx = x - t.x0;
      const dy = y - t.y0;
      if (t.decided === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
        t.decided = dx > 0 && dx > Math.abs(dy) * 1.2;
      }
      if (t.decided) {
        if (e.cancelable) e.preventDefault();
        showCue(Math.max(0, dx));
      } else if (t.decided === false && !t.claimed) {
        t = null;
      }
    };
    const end = () => {
      if (!t) return;
      const { decided, claimed, x, y, x0 } = t;
      t = null;
      hideCue();
      if (decided && x - x0 >= GO) {
        onBack();
        return;
      }
      // A tap in the claimed strip: its click was swallowed, so pass it on.
      if (claimed && decided === null) {
        const el = document.elementFromPoint(x, y);
        el?.click?.();
      }
    };
    const cancel = () => {
      t = null;
      hideCue();
    };

    const opts = { passive: false, capture: true };
    window.addEventListener('touchstart', start, opts);
    window.addEventListener('touchmove', move, opts);
    window.addEventListener('touchend', end, true);
    window.addEventListener('touchcancel', cancel, true);
    return () => {
      window.removeEventListener('touchstart', start, opts);
      window.removeEventListener('touchmove', move, opts);
      window.removeEventListener('touchend', end, true);
      window.removeEventListener('touchcancel', cancel, true);
      hideCue();
    };
  }, [enabled, onBack]);
}
