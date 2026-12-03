import { Suspense, lazy, startTransition, useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { OSProvider } from './context/OSContext.jsx';
import { useWindowSize } from './hooks/useWindowSize.js';
import { useTheme } from './components/IOS26/theme.js';
import LaptopHint from './components/IOS26/LaptopHint.jsx';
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
const JourneyC = lazy(() => import('./components/Journey/C/JourneyC.jsx'));
// Phones: the same story as the laptop, then an iPhone (iOS 26) in place of the Mac.
const IOS26Phone = lazy(() => import('./components/IOS26/IOS26Phone.jsx'));
// A shared link to one project opens its page.
const PhonePage = lazy(() => import('./components/PhonePage/PhonePage.jsx'));

// The Mac itself (menu bar, desktop, Dock, apps): its own chunk, so phones never
// download it. On a laptop it is fetched while the intro plays.
const loadDesktop = () => import('./DesktopShell.jsx');
const DesktopShell = lazy(loadDesktop);

const BLACKOUT_MS = 380;

function AppShell() {
  const { isMobile } = useWindowSize();
  if (isMobile) return <PhoneFlow />;
  return INTRO_ENABLED ? <IntroFlow /> : <Suspense fallback={null}><DesktopShell /></Suspense>;
}

/** Phones: the laptop's story (hero, About, the career, the logo), then, where
 *  the laptop opens, an iPhone. Its screen grows until it is the visitor's
 *  screen: the iOS 26 lock screen. Swipe up and it is the home screen: About,
 *  Brief, Resume, Contact, the Work folder, the games. A link to a project
 *  (/work/<slug>) goes straight to that project's page; `?intro=0` straight to
 *  the home screen. */
function PhoneFlow() {
  const [phase, setPhase] = useState(() => (workSlugFromUrl() ? 'work' : INTRO_ENABLED ? 'intro' : 'phone'));
  const [screen, setScreen] = useState(() => (INTRO_ENABLED ? 'lock' : 'home'));
  const [theme, setTheme] = useTheme();
  useLayoutEffect(() => {
    const root = document.documentElement;
    // The story scrolls the page; the phone is a fixed surface that does not.
    root.classList.toggle('intro-scroll', phase !== 'work');
    if (phase !== 'intro') window.scrollTo(0, 0);
    root.style.overflow = phase === 'phone' ? 'hidden' : '';
    return () => {
      root.classList.remove('intro-scroll');
      root.style.overflow = '';
    };
  }, [phase]);
  // As a transition: the story's last frame (its phone, lit) stays up until the
  // real phone is ready to take its place, so there is no blank frame between.
  const toPhone = useCallback(() => {
    startTransition(() => {
      setScreen('lock');
      setPhase('phone');
    });
  }, []);
  const toHome = useCallback(() => {
    setScreen('home');
    setPhase('phone');
  }, []);
  // "Back to the story" (Control Center, Settings): the journey from the top.
  const replay = useCallback(() => {
    if (workSlugFromUrl()) clearWork();
    window.scrollTo(0, 0);
    setScreen('lock');
    setPhase('intro');
  }, []);
  // The browser's own Back (or Safari's edge swipe) also leaves the phone for
  // the story, instead of leaving the site.
  useEffect(() => {
    if (phase !== 'phone') return undefined;
    if (!window.history.state?.kenPhone) window.history.pushState({ kenPhone: true }, '');
    window.addEventListener('popstate', replay);
    return () => window.removeEventListener('popstate', replay);
  }, [phase, replay]);
  // One boundary for the story and the phone (see toPhone). The phone's room colour
  // (ROOM in IOS26/geometry.js) if it is ever the first thing loading.
  const fallback = <div style={{ minHeight: '100svh', background: phase === 'phone' ? '#08080a' : '#ededea' }} />;
  return (
    <>
      {phase !== 'work' && (
        <Suspense fallback={fallback}>
          {phase === 'intro' && <JourneyC phone onReachScreen={toPhone} onSkip={toHome} />}
          {phase === 'phone' && (
            <IOS26Phone device theme={theme} onThemeChange={setTheme} screen={screen} onScreenChange={setScreen} autoNotifs onExit={replay} />
          )}
        </Suspense>
      )}
      {phase === 'intro' && <LaptopHint />}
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

  // "Back to start" on the desktop: straight to the hero, no replay.
  useEffect(() => {
    const back = () => {
      // Back at the start, the address is the site's, not the linked project's.
      if (workSlugFromUrl()) clearWork();
      window.scrollTo(0, 0);
      setIntroMode('open');
      setPhase('intro');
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
            onClosed={() => setIntroMode('open')}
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
