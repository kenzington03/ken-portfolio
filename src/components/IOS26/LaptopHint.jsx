import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { track } from '../../utils/track.js';

/* "Better on a laptop", in Ken's words, at most twice (council, Dec 4 2026:
   docs/council/2026-12-04-laptop-nudge-verdict.md).

   1. On arrival: a card. Scrolling on does not throw it away: it folds into a
      small pill at the top and stays there until it is answered.
   2. Only if the first was dismissed ("Keep going here" or the ×): once more,
      when the iPhone has landed and its notification is up, before the work.
   Sending the link answers both. Never two at once, never a third time. */

const KEY = 'ken-laptop-nudge'; // '' | 'dismissed' | 'done'
const OLD_KEY = 'ken-laptop-hint';
const URL_TO_SEND = () => `${window.location.origin}/`;

const read = () => {
  try {
    return window.localStorage.getItem(KEY) || (window.localStorage.getItem(OLD_KEY) === '1' ? 'dismissed' : '');
  } catch {
    return '';
  }
};
const write = (v) => {
  try {
    window.localStorage.setItem(KEY, v);
  } catch {
    /* private mode: it just asks again next time */
  }
};

const COPY = {
  first: {
    title: 'Best on a laptop',
    line: "Hey, it's Ken. This site is built like a Mac, so it looks way better on a laptop. Want the link for later?",
    no: 'Keep going here',
  },
  second: {
    title: 'One more thing',
    line: 'On a laptop, this whole site opens up as a Mac. Want the link for later?',
    no: 'See the work here',
  },
};

const FONT = "-apple-system, 'SF Pro', system-ui, sans-serif";

export default function LaptopHint({ phase, onSeeWork }) {
  const [state, setState] = useState(read);
  // which: null | 'first' | 'second'; folded: the first one, scrolled past
  const [which, setWhich] = useState(null);
  const [folded, setFolded] = useState(false);

  // 1. On arrival, after the loader.
  useEffect(() => {
    if (state || phase !== 'intro') return undefined;
    let id;
    const arm = () => {
      // Not over the loader or the name landing: once the hero has had a
      // moment, and only if they are still on it.
      id = setTimeout(() => {
        if (window.scrollY < window.innerHeight * 0.5) setWhich((w) => w || 'first');
      }, 7500);
    };
    if (document.readyState === 'complete') arm();
    else window.addEventListener('load', arm, { once: true });
    return () => {
      clearTimeout(id);
      window.removeEventListener('load', arm);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Scrolled on with the card up: fold it to the pill, keep it.
  useEffect(() => {
    if (which !== 'first' || folded) return undefined;
    const from = window.scrollY;
    const on = () => {
      // (Dec 2026: no pill any more; it sat on the headlines. Moving on
      // is a no, for now: the iPhone asks once more.)
      if (Math.abs(window.scrollY - from) > window.innerHeight * 0.75) quietNo();
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [which, folded]);

  // Past the story with the card still up: fold it, so it never sits on the phone.
  useEffect(() => {
    if (which === 'first' && phase !== 'intro') quietNo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, which]);

  // 2. The iPhone is up and its notification has landed: ask once more, only
  // if the first was turned down and nothing is on screen.
  useEffect(() => {
    if (phase !== 'phone' || state !== 'dismissed' || which) return undefined;
    const id = setTimeout(() => setWhich('second'), 1800);
    return () => clearTimeout(id);
  }, [phase, state, which]);

  // The work is open: the second ask has had its moment.
  useEffect(() => {
    if (which === 'second' && phase !== 'phone') {
      setWhich(null);
      write('done');
      setState('done');
    }
  }, [phase, which]);

  // Scrolled past, unanswered: put away, counted as a first no.
  function quietNo() {
    write('dismissed');
    setState('dismissed');
    setWhich(null);
    setFolded(false);
  }

  const dismiss = () => {
    track('laptop_nudge_dismiss', { which });
    const next = which === 'first' ? 'dismissed' : 'done';
    write(next);
    setState(next);
    const was = which;
    setWhich(null);
    setFolded(false);
    if (was === 'second') onSeeWork?.();
  };

  const send = async () => {
    track('laptop_link_send', { which });
    const url = URL_TO_SEND();
    const text = "Ken's portfolio. Open it on a laptop: there it's a whole Mac.";
    const finish = () => {
      write('done');
      setState('done');
      setWhich(null);
      setFolded(false);
    };
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Kenneth Nathanael, Designer', text, url });
        finish();
        return;
      }
    } catch {
      return; // they closed the share sheet: leave it up
    }
    window.location.href = `mailto:?subject=${encodeURIComponent("Ken's portfolio, for my laptop")}&body=${encodeURIComponent(`${text}\n\n${url}`)}`;
    finish();
  };

  const copy = which ? COPY[which] : null;
  const pill = which === 'first' && folded;
  const top = which === 'second';

  return (
    <AnimatePresence>
      {copy && !pill && (
        <motion.div
          key={which}
          role="dialog"
          aria-label={copy.title}
          initial={{ y: top ? -40 : 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: top ? -40 : 40, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
          style={{
            position: 'fixed',
            left: 12,
            right: 12,
            // The second one sits over the clock, never on the phone's notification.
            ...(top ? { top: 'calc(env(safe-area-inset-top, 0px) + 12px)' } : { bottom: 'calc(env(safe-area-inset-bottom, 0px) + 84px)' }),
            zIndex: 9000,
            padding: '16px 16px 14px',
            borderRadius: 24,
            background: 'rgba(20,20,22,0.94)',
            color: '#f4f4f2',
            boxShadow: '0 18px 50px rgba(0,0,0,0.35), inset 0 0 0 0.5px rgba(255,255,255,0.14)',
            backdropFilter: 'blur(18px)',
            WebkitBackdropFilter: 'blur(18px)',
            font: `400 15px/20px ${FONT}`,
          }}
        >
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close"
            style={{ position: 'absolute', top: 8, right: 8, width: 32, height: 32, border: 0, borderRadius: 16, background: 'rgba(255,255,255,0.1)', color: 'inherit', font: `500 17px/32px ${FONT}`, cursor: 'pointer', padding: 0 }}
          >
            ×
          </button>
          <div style={{ font: `600 17px/22px ${FONT}`, marginBottom: 4, paddingRight: 36 }}>{copy.title}</div>
          <div style={{ color: 'rgba(244,244,242,0.72)', marginBottom: 14 }}>{copy.line}</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={send} style={{ flex: 1, minHeight: 44, border: 0, borderRadius: 14, background: '#f4f4f2', color: '#111', font: 'inherit', fontWeight: 600, cursor: 'pointer' }}>
              Send me the link
            </button>
            <button type="button" onClick={dismiss} style={{ flex: 1, minHeight: 44, border: 0, borderRadius: 14, background: 'rgba(255,255,255,0.12)', color: 'inherit', font: 'inherit', fontWeight: 500, cursor: 'pointer' }}>
              {copy.no}
            </button>
          </div>
        </motion.div>
      )}
      {pill && (
        <motion.div
          key="pill"
          role="dialog"
          aria-label="Better on a laptop"
          initial={{ y: -30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -30, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
          style={{
            position: 'fixed',
            // Never over the story's top bar (See the work, Work with me).
            ...(phase === 'phone' ? { bottom: 'calc(env(safe-area-inset-bottom, 0px) + 6px)', left: '50%', translate: '-50% 0' } : { top: 'calc(env(safe-area-inset-top, 0px) + 70px)', right: 10 }),
            zIndex: 9000,
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            padding: 3,
            borderRadius: 20,
            background: 'rgba(20,20,22,0.9)',
            color: '#f4f4f2',
            boxShadow: '0 8px 24px rgba(0,0,0,0.25), inset 0 0 0 0.5px rgba(255,255,255,0.14)',
            backdropFilter: 'blur(14px)',
            WebkitBackdropFilter: 'blur(14px)',
            font: `500 13px/16px ${FONT}`,
            whiteSpace: 'nowrap',
          }}
        >
          <button type="button" onClick={send} style={{ border: 0, background: 'none', color: 'inherit', font: 'inherit', minHeight: 40, padding: '8px 4px 8px 12px', cursor: 'pointer' }}>
            Better on a laptop · <b style={{ fontWeight: 650 }}>Send link</b>
          </button>
          <button type="button" onClick={dismiss} aria-label="Close" style={{ width: 40, height: 40, border: 0, borderRadius: 20, background: 'rgba(255,255,255,0.12)', color: 'inherit', font: `500 16px/40px ${FONT}`, padding: 0, cursor: 'pointer' }}>
            ×
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
