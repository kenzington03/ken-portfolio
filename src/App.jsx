import { Suspense, lazy, startTransition, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { OSProvider } from './context/OSContext.jsx';
import { useTheme } from './components/IOS26/theme.js';
import LaptopHint from './components/IOS26/LaptopHint.jsx';
import useEdgeBack from './hooks/useEdgeBack.js';
import { deviceFit, INSET_X, INSET_Y, SCREEN_H, SCREEN_W } from './components/IOS26/geometry.js';
import WelcomeScreen from './components/WelcomeScreen/WelcomeScreen.jsx';
import { clearWork, workSlugFromUrl } from './utils/route.js';
import styles from './App.module.css';

/* The scroll intro (hero → hand over the lens → about → timeline → MacBook →
   welcome) plays for everyone. `?intro=0` goes straight to the desktop. */
const INTRO_ENABLED = (() => {
  try {
    return new URLSearchParams(window.location.search).get('intro') !== '0';
  } catch {
    return true;
  }
})();
// Its own chunk (with three.js), so the desktop never waits on it.
// A chunk that fails to load (a new deploy mid-visit, a flaky connection)
// is tried again, then the page reloads once with the new build.
const retry = (load) => () =>
  load().catch(
    () =>
      new Promise((resolve, reject) => {
        setTimeout(() => {
          load().then(resolve, () => {
            try {
              if (!sessionStorage.getItem('ken-chunk-reload')) {
                sessionStorage.setItem('ken-chunk-reload', '1');
                window.location.reload();
                return;
              }
            } catch {
              /* private mode */
            }
            reject(new Error('chunk'));
          });
        }, 800);
      }),
  );
const JourneyC = lazy(retry(() => import('./components/Journey/C/JourneyC.jsx')));
// Phones: the same story as the laptop, then an iPhone (iOS 26) in place of the Mac.
const IOS26Phone = lazy(retry(() => import('./components/IOS26/IOS26Phone.jsx')));
// Phones: the work, full screen (opens out of the iPhone's screen).
const WorkFeed = lazy(retry(() => import('./components/WorkFeed/WorkFeed.jsx')));
// A shared link to one project opens its page.
const PhonePage = lazy(retry(() => import('./components/PhonePage/PhonePage.jsx')));

// The Mac itself (menu bar, desktop, Dock, apps): its own chunk, so phones never
// download it. On a laptop it is fetched while the intro plays.
const loadDesktop = () => import('./DesktopShell.jsx');
const DesktopShell = lazy(retry(loadDesktop));

const BLACKOUT_MS = 380;

// Phone or laptop is decided once, at load: turning a phone sideways (wider
// than 768) must not swap the phone's site for the Mac mid-visit.
const startsOnPhone = () => {
  if (typeof window === 'undefined') return false;
  if (window.innerWidth < 768) return true;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  return !!coarse && Math.min(window.screen.width, window.screen.height) < 768;
};

function AppShell() {
  const [isMobile] = useState(startsOnPhone);
  if (isMobile) return <PhoneFlow />;
  return INTRO_ENABLED ? <IntroFlow /> : <Suspense fallback={null}><DesktopShell /></Suspense>;
}

/** Phones: the laptop's story (hero, About, the career, the logo), then, where
 *  the laptop opens, an iPhone. Its screen grows until it is the visitor's
 *  screen: the iOS 26 lock screen. Swipe up and it is the home screen: About,
 *  Brief, Resume, Contact, the Work folder, the games. A link to a project
 *  (/work/<slug>) goes straight to that project's page; `?intro=0` straight to
 *  the home screen. */
/** The phone's screen going off: black over its display, the bezel left lit. */
function ScreenOff({ on }) {
  const g = deviceFit();
  return (
    <div
      aria-hidden
      className={`${styles.screenOff} ${on ? styles.screenOffOn : ''}`}
      style={{ left: g.left + INSET_X * g.k, top: g.top + INSET_Y * g.k, width: SCREEN_W * g.k, height: SCREEN_H * g.k, borderRadius: 54 * g.k }}
    />
  );
}

function PhoneFlow() {
  // intro (the story) -> phone (the iPhone it ends on) -> feed (the work, full
  // screen). The home screen is still there for anyone who wants to play.
  const [phase, setPhase] = useState(() => (workSlugFromUrl() ? 'work' : INTRO_ENABLED ? 'intro' : 'phone'));
  const [screen, setScreen] = useState(() => (INTRO_ENABLED ? 'lock' : 'home'));
  const [theme, setTheme] = useTheme();
  const [feedFrom, setFeedFrom] = useState(null);
  const [skipLoader, setSkipLoader] = useState(false);
  const homeOk = useRef(false); // once they ask for the home screen, unlocking goes there
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  useLayoutEffect(() => {
    const root = document.documentElement;
    // The story scrolls the page; the phone and the feed are fixed surfaces.
    root.classList.toggle('intro-scroll', phase === 'intro');
    window.scrollTo(0, 0);
    root.style.overflow = phase === 'phone' || phase === 'feed' ? 'hidden' : '';
    return () => {
      root.classList.remove('intro-scroll');
      root.style.overflow = '';
    };
  }, [phase]);

  /* History: every step is an entry, so Back (the button, or Safari's swipe
     from the left edge) goes one step back: feed -> phone -> story. The phone's
     own layers (an app, a folder) push their own entries ({ ios }). Back never
     reloads the story's loader. */
  const mark = (state) => {
    try {
      window.history.pushState(state, '');
    } catch {
      /* sandboxed frame */
    }
  };
  // As a transition: the story's last frame (its phone, lit) stays up until the
  // real phone is ready to take its place, so there is no blank frame between.
  const toPhone = useCallback(() => {
    // (It can fire twice, and fires once as the story remounts at the top: the
    // phone is far down the page, so near the top it is not really reached.)
    if (phaseRef.current !== 'intro' || window.history.state?.kenPhone || window.scrollY < window.innerHeight * 2) return;
    phaseRef.current = 'phone';
    mark({ kenPhone: true });
    startTransition(() => {
      setScreen('lock');
      setPhase('phone');
    });
  }, []);
  const toFeed = useCallback((fromPhone) => {
    if (phaseRef.current === 'feed') return;
    if (fromPhone) {
      const g = deviceFit();
      setFeedFrom({ left: g.left + INSET_X * g.k, top: g.top + INSET_Y * g.k, width: SCREEN_W * g.k, height: SCREEN_H * g.k, radius: 54 * g.k });
    } else setFeedFrom(null);
    phaseRef.current = 'feed';
    mark({ kenFeed: true });
    setPhase('feed');
  }, []);
  const toHomeScreen = useCallback(() => {
    homeOk.current = true;
    mark({ kenPhone: true });
    setScreen('home');
    setPhase('phone');
  }, []);
  // Back to the story, from the top, without the loader.
  const replay = useCallback(() => {
    if (workSlugFromUrl()) clearWork();
    window.scrollTo(0, 0);
    setSkipLoader(true);
    setScreen('lock');
    setPhase('intro');
  }, []);
  // Asked for (the feed's "Watch the story again", the phone's way out): a
  // step of its own, so Back returns to where they asked from.
  const watchAgain = useCallback(() => {
    mark({ kenStory: true });
    replay();
  }, [replay]);
  // The way out of the phone, animated: its screen goes off, as a phone's does
  // when you press the side button, then the phone itself sinks away into the
  // dark, and the story starts again from its first frame.
  const [leaving, setLeaving] = useState(null); // null | 'off' | 'away'
  const leavingRef = useRef(false);
  const leave = useCallback(() => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    const done = () => {
      leavingRef.current = false;
      setLeaving(null);
      watchAgain();
    };
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return done();
    setLeaving('off');
    setTimeout(() => setLeaving('away'), 380);
    setTimeout(done, 380 + 560);
  }, [watchAgain]);
  // Straight onto the phone (?intro=0): the entry is the phone's, so Back
  // from an app comes back to it, not to a story never seen.
  useEffect(() => {
    if (phaseRef.current === 'phone' && !window.history.state) {
      try {
        window.history.replaceState({ kenPhone: true }, '');
      } catch {
        /* sandboxed */
      }
    }
  }, []);
  useEffect(() => {
    // Back must not restore the old scroll (deep in the story, at the phone).
    const prev = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    const on = (e) => {
      const st = e.state || {};
        const now = phaseRef.current;
      if (now === 'work' || st.ios || st.work) return;
      if (st.kenFeed) {
        setFeedFrom(null);
        setPhase('feed');
      } else if (st.kenPhone) setPhase('phone');
      else if (now !== 'intro') replay();
      // (st.kenStory, or the first entry: the story, from the top.)
    };
    window.addEventListener('popstate', on);
    return () => {
      window.removeEventListener('popstate', on);
      window.history.scrollRestoration = prev;
    };
  }, [replay]);
  // A swipe in from the left edge is the site's own Back (one step), never
  // Safari's: in the story there is nothing behind, so it does nothing.
  const edgeBack = useCallback(() => {
    if (phaseRef.current === 'phone' || phaseRef.current === 'feed') window.history.back();
  }, []);
  useEdgeBack({ enabled: phase !== 'work', onBack: edgeBack });
  // Unlocking the phone opens its home screen: the work is its first page.
  const onScreen = useCallback((s) => setScreen(s), []);
  // One boundary for the story and the phone (see toPhone). The phone's room colour
  // (ROOM in IOS26/geometry.js) if it is ever the first thing loading.
  const fallback = <div style={{ minHeight: '100svh', background: phase === 'intro' ? '#ededea' : '#08080a' }} />;
  return (
    <>
      {phase !== 'work' && (
        <Suspense fallback={fallback}>
          {phase === 'intro' && <JourneyC phone skipLoader={skipLoader} onReachScreen={toPhone} onSkip={toHomeScreen} />}
          {phase === 'phone' && (
            <div className={`${styles.phoneStage} ${leaving === 'away' ? styles.phoneAway : ''}`}>
              <IOS26Phone device theme={theme} onThemeChange={setTheme} screen={screen} onScreenChange={onScreen} autoNotifs onExit={leave} />
              <ScreenOff on={!!leaving} />
            </div>
          )}
          {phase === 'phone' && (
            <button type="button" className={`${styles.replay} ${leaving ? styles.replayGone : ''}`} onClick={leave}>
              <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden>
                <path d="M3 8a5 5 0 1 0 1.5-3.6M3 2.5V5h2.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Replay the story
            </button>
          )}
          {phase === 'feed' && <WorkFeed from={feedFrom} onMore={toHomeScreen} onStory={watchAgain} />}
        </Suspense>
      )}
      {phase !== 'work' && <LaptopHint phase={phase} onSeeWork={toHomeScreen} />}
      {phase === 'work' && (
        <Suspense fallback={<div style={{ minHeight: '100svh', background: '#ededea' }} />}>
          <PhonePage onReplay={() => {
            if (workSlugFromUrl()) clearWork();
            window.scrollTo(0, 0);
            setPhase('intro');
          }} />
        </Suspense>
      )}
    </>
  );
}

/** intro (scroll hero + 3D MacBook) → welcome → desktop; Shut Down plays it back. */
function IntroFlow() {
  // A link to a project (/work/<slug>) goes straight to the Mac, the project open.
  const [phase, setPhase] = useState(() => (workSlugFromUrl() ? 'desktop' : 'intro'));
  const [introMode, setIntroMode] = useState('open');
  const [blackout, setBlackout] = useState(false);

  // Only the intro scrolls the page; the OS is a fixed, full-viewport surface.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('intro-scroll', phase === 'intro');
    if (phase === 'desktop') window.scrollTo(0, 0);
    return () => root.classList.remove('intro-scroll');
  }, [phase]);

  // Fetch the Mac while the story plays, so it is there when the lid opens.
  useEffect(() => {
    const t = setTimeout(() => loadDesktop().catch(() => {}), 2500);
    return () => clearTimeout(t);
  }, []);

  const skipToWork = useCallback(() => setPhase('desktop'), []);

  // "Replay story" on the desktop: the screen goes dark and the lid closes (the
  // Shut Down replay), then, from the closed Mac, a fade to the story's first
  // frame. With reduced motion: straight there.
  const toTop = useRef(false);
  useEffect(() => {
    const back = () => {
      // Back at the start, the address is the site's, not the linked project's.
      if (workSlugFromUrl()) clearWork();
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        window.scrollTo(0, 0);
        setIntroMode('open');
        setPhase('intro');
        return;
      }
      toTop.current = true;
      setBlackout(true);
      setTimeout(() => {
        setIntroMode('close');
        setPhase('intro');
        setTimeout(() => setBlackout(false), 250);
      }, BLACKOUT_MS);
    };
    window.addEventListener('ken:back-to-start', back);
    return () => window.removeEventListener('ken:back-to-start', back);
  }, []);
  const showWelcome = useCallback(() => setPhase('welcome'), []);

  const shutDown = useCallback(() => {
    setBlackout(true);
    setTimeout(() => {
      setIntroMode('close');
      setPhase('intro');
      setTimeout(() => setBlackout(false), 250);
    }, BLACKOUT_MS);
  }, []);

  return (
    <>
      {phase !== 'desktop' && (
        <Suspense fallback={<div style={{ height: '100vh', background: '#07070a' }} />}>
          <JourneyC
            mode={introMode}
            active={phase === 'intro'}
            onReachScreen={showWelcome}
            onSkip={skipToWork}
            onClosed={() => {
              if (!toTop.current) return setIntroMode('open');
              // the lid is shut: a beat on the closed Mac, then the story from the top
              toTop.current = false;
              setTimeout(() => {
                setBlackout(true);
                setTimeout(() => {
                  window.scrollTo(0, 0);
                  setIntroMode('open');
                  setTimeout(() => setBlackout(false), 300);
                }, BLACKOUT_MS + 120);
              }, 450);
            }}
          />
        </Suspense>
      )}
      {phase !== 'intro' && (
        <div className={styles.osLayer}>
          <Suspense fallback={null}>
            <DesktopShell unlocked={phase === 'desktop'} onShutDown={shutDown} />
          </Suspense>
        </div>
      )}
      {phase === 'welcome' && <WelcomeScreen onDone={() => setPhase('desktop')} />}
      <div className={`${styles.blackout} ${blackout ? styles.blackoutOn : ''}`} aria-hidden />
    </>
  );
}

export default function App() {
  return (
    <OSProvider skipHello={INTRO_ENABLED}>
      <AppShell />
    </OSProvider>
  );
}
