import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import styles from './ShutdownPrompt.module.css';

const SWIPES_TO_SHUT_DOWN = 2;
/** A trackpad flick fires dozens of wheel events; a pause this long ends one swipe. */
const GESTURE_GAP_MS = 220;
const IDLE_RESET_MS = 2600;
const NOTCHES_PER_SWIPE = 5;

const RING_R = 30;
const RING_C = 2 * Math.PI * RING_R;

/** True if something under the pointer can still scroll up, that scroll is the user's, not ours. */
function scrollableAbove(target) {
  let el = target instanceof Element ? target : null;
  while (el && el !== document.body && el !== document.documentElement) {
    if (el.scrollTop > 0) {
      const { overflowY } = getComputedStyle(el);
      if (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') return true;
    }
    el = el.parentElement;
  }
  return false;
}

/** True if the pointer is over an app window (Portfolio, About...): scrolling
 *  there is reading, never a request to shut down, even at the top. */
function overWindow(target) {
  return target instanceof Element && !!target.closest('[role="dialog"]');
}

/**
 * Scrolling up on the desktop itself (not over a window, and past anything
 * scrollable) asks to shut down. Each swipe fills part of the ring; the last
 * one shuts down. A swipe counts when it starts after a pause or as a fresh
 * push on top of the last one's coasting, so two quick swipes do it. Any
 * downward scroll or a few idle seconds drains it, so a stray flick never
 * surprises anyone.
 */
export default function ShutdownPrompt({ onShutDown, disabled = false }) {
  const [count, setCount] = useState(0);
  const reduceMotion = useReducedMotion();
  const lastEventRef = useRef(0);
  const magRef = useRef(0);
  const countedAtRef = useRef(0);
  const countRef = useRef(0);
  const idleRef = useRef(0);
  const notchRef = useRef(0);

  useEffect(() => {
    if (disabled) return undefined;
    const set = (n) => {
      countRef.current = n;
      setCount(n);
    };
    const onWheel = (e) => {
      if (Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
      if (e.deltaY > 0) {
        if (countRef.current) set(0);
        return;
      }
      if (e.deltaY === 0 || overWindow(e.target) || scrollableAbove(e.target)) return;

      const now = e.timeStamp || performance.now();
      const mag = Math.abs(e.deltaY);
      // A mouse wheel sends one big event per click, each far apart: every
      // click would count as a swipe, and two clicks shut the Mac down. For a
      // wheel, a "swipe" is NOTCHES_PER_SWIPE clicks in a row.
      const notch = e.deltaMode === 1 || (mag >= 50 && Number.isInteger(e.deltaY) && now - lastEventRef.current > 40);
      if (notch) {
        notchRef.current = now - lastEventRef.current > 900 ? 1 : notchRef.current + 1;
        lastEventRef.current = now;
        magRef.current = mag;
        window.clearTimeout(idleRef.current);
        idleRef.current = window.setTimeout(() => set(0), IDLE_RESET_MS);
        if (notchRef.current % NOTCHES_PER_SWIPE !== 0) return;
        countedAtRef.current = now;
        const n = countRef.current + 1;
        set(n);
        if (n >= SWIPES_TO_SHUT_DOWN) {
          window.clearTimeout(idleRef.current);
          onShutDown?.();
        }
        return;
      }
      const surge = mag >= 12 && mag > magRef.current * 1.5 + 4 && now - countedAtRef.current > 350;
      const newSwipe = now - lastEventRef.current > GESTURE_GAP_MS || surge;
      lastEventRef.current = now;
      magRef.current = mag;
      window.clearTimeout(idleRef.current);
      idleRef.current = window.setTimeout(() => set(0), IDLE_RESET_MS);
      if (!newSwipe) return;

      countedAtRef.current = now;
      const next = countRef.current + 1;
      set(next);
      if (next >= SWIPES_TO_SHUT_DOWN) {
        window.clearTimeout(idleRef.current);
        onShutDown?.();
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape' && countRef.current) set(0);
    };
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(idleRef.current);
    };
  }, [disabled, onShutDown]);

  const visible = !disabled && count > 0 && count < SWIPES_TO_SHUT_DOWN;
  const left = SWIPES_TO_SHUT_DOWN - count;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className={styles.scrim}
          initial={{ backgroundColor: 'rgba(0, 0, 0, 0)' }}
          animate={{ backgroundColor: 'rgba(0, 0, 0, 0.28)' }}
          exit={{ backgroundColor: 'rgba(0, 0, 0, 0)' }}
          transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
          role="status"
        >
          {/* macOS-style HUD: big, centred, impossible to miss. */}
          <motion.button
            type="button"
            className={styles.hud}
            onClick={() => onShutDown?.()}
            initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.86 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: reduceMotion ? 1 : 0.92 }}
            transition={reduceMotion ? { duration: 0.2 } : { type: 'spring', stiffness: 420, damping: 30, mass: 0.9 }}
          >
            <span className={styles.ring} aria-hidden>
              <svg viewBox="0 0 72 72">
                <circle cx="36" cy="36" r={RING_R} className={styles.track} />
                <circle
                  cx="36"
                  cy="36"
                  r={RING_R}
                  className={styles.fill}
                  strokeDasharray={RING_C}
                  strokeDashoffset={RING_C * (1 - count / SWIPES_TO_SHUT_DOWN)}
                />
                <path className={styles.power} d="M36 22v13M27.5 27a12.5 12.5 0 1 0 17 0" />
              </svg>
            </span>
            <span className={styles.title}>Shut Down</span>
            <span className={styles.sub}>
              Scroll up {left === 1 ? 'once more' : `${left} more times`} to close the Mac
            </span>
            <span className={styles.hint}>or click here. Scroll down to cancel.</span>
          </motion.button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
