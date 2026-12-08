import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { getOriginFromEvent } from '../../utils/animationOrigin.js';
import { PORTFOLIO_ICON_SRC } from '../../data/funZone.jsx';
import { useOS } from '../../context/OSContext.jsx';
import { useSystemSettings } from '../../hooks/useSystemSettings.js';
import { useMenuExit } from '../../hooks/useMenuExit.js';
import DockIcon from './DockIcon.jsx';
import IllustratorIcon from './IllustratorIcon.jsx';
import PhotoshopIcon from './PhotoshopIcon.jsx';
import AdobeSplashOverlay from './AdobeSplashOverlay.jsx';
import styles from './Dock.module.css';

const NUDGE_TEXT = "Explore more after you've seen the work 👀";

const SPLASH_SCREENS = {
  illustrator: '/assets/splash-screens/illustrator-splashscreen.png',
  photoshop: '/assets/splash-screens/photoshop-splashscreen.png',
};

const DOCK_PRIMARY = [
  {
    id: 'finder',
    label: 'Portfolio',
    appId: 'finder',
    src: PORTFOLIO_ICON_SRC,
    action: 'app',
    pulse: true,
    tourId: 'dock-portfolio',
  },
  {
    id: 'contact',
    label: 'Contacts',
    appId: 'contact',
    src: '/assets/macos26/contacts.webp',
    action: 'app',
  },  {
    id: 'photos',
    label: 'Photos',
    appId: 'photos',
    src: '/assets/icons/dock-photos.webp',
    action: 'app',
  },
];

const DOCK_SECONDARY = [
  {
    id: 'illustrator',
    label: 'Illustrator',
    // Read aloud with the letters on the icon (a name must hold what it shows).
    a11y: 'Ai, Adobe Illustrator',
    appId: 'illustrator',
    action: 'splash',
    splashId: 'illustrator',
    customIcon: 'illustrator',
    bleed: true,
  },
  {
    id: 'photoshop',
    label: 'Photoshop',
    a11y: 'Ps, Adobe Photoshop',
    appId: 'photoshop',
    action: 'splash',
    splashId: 'photoshop',
    customIcon: 'photoshop',
    bleed: true,
  },
  {
    id: 'instagram',
    label: 'Instagram',
    src: '/assets/icons/dock-Instagram.webp',
    action: 'url',
    url: 'https://instagram.com/nathanaelkenneth',
    bleed: true,
  },
  { id: 'claude', label: 'Claude', appId: 'claude', src: '/assets/icons/dock-claude-logo.webp', action: 'app', bleed: true },
  { id: 'resume', label: 'Resume', appId: 'pdfviewer', src: '/assets/icons/desktop-print.webp', action: 'app' },
  {
    id: 'settings',
    label: 'Settings',
    appId: 'systempreferences',
    src: '/assets/macos26/settings.webp',
    action: 'app',
  },
];

const DOCK_TRASH = {
  id: 'trash',
  label: 'Trash',
  appId: 'trash',
  src: '/assets/macos26/trash-full.webp',
  action: 'app',
};

const SPRING = { stiffness: 300, damping: 30, mass: 0.1 };

// Apple's own icons (macOS 26.7, public/assets/macos26) carry the icon
// grid's margin; `bleed` marks art drawn edge to edge, which is inset to match.
const BASE_SIZE = 48;
const MAX_SIZE = 76;
// How far the pointer's pull reaches, either side of an icon's centre.
const MAGNIFY_RANGE = 150;
const BOUNCE_MS = 640;

/** The Dock's magnification: a smooth hill under the pointer (a raised
 *  cosine), not straight ramps, so icons swell and settle without a kink. */
function magnifiedSize(distance) {
  const t = Math.min(Math.abs(distance) / MAGNIFY_RANGE, 1);
  return BASE_SIZE + (MAX_SIZE - BASE_SIZE) * 0.5 * (1 + Math.cos(Math.PI * t));
}

function DockMagnifyItem({ mouseX, item, isRunning, onLaunch, onMenu, showPulse, showNudge, magnify = true }) {
  const ref = useRef(null);
  const hold = useRef(0);
  const held = useRef(false);

  const distance = useTransform(mouseX, (val) => {
    const bounds = ref.current?.getBoundingClientRect();
    if (!bounds || val === Infinity) return 1000;
    return val - bounds.x - bounds.width / 2;
  });

  // Animate real box size (not just a visual scale transform) so the flex
  // layout actually reflows and neighboring icons are pushed apart , 
  // matching real macOS dock magnification instead of overlapping in place.
  const sizeSync = useTransform(distance, (d) => (magnify ? magnifiedSize(d) : BASE_SIZE));
  const size = useSpring(sizeSync, SPRING);
  const radius = useTransform(size, (v) => v * 0.225);
  // One hop when the app is opened (not when it is already open).
  const [bouncing, setBouncing] = useState(false);
  const bounceTimer = useRef(0);
  useEffect(() => () => clearTimeout(bounceTimer.current), []);
  const bounce = () => {
    if (isRunning || item.action !== 'app') return;
    setBouncing(true);
    clearTimeout(bounceTimer.current);
    bounceTimer.current = setTimeout(() => setBouncing(false), BOUNCE_MS);
  };

  const renderIcon = () => {
    if (item.customIcon === 'illustrator') return <IllustratorIcon />;
    if (item.customIcon === 'photoshop') return <PhotoshopIcon />;
    return <DockIcon src={item.src} label={item.label} />;
  };

  return (
    <div ref={ref} className={styles.item}>
      {showNudge && <span className={styles.nudgeTooltip}>{NUDGE_TEXT}</span>}
      <motion.button
        type="button"
        className={`${styles.itemBtn} ${showPulse ? styles.pulse : ''}`}
        style={{ width: size, height: size, borderRadius: radius }}
        onClick={(e) => {
          if (held.current) {
            held.current = false;
            return;
          }
          bounce();
          onLaunch(e);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          onMenu(e);
        }}
        // Click and hold: the menu, as on the Mac.
        onPointerDown={(e) => {
          const target = e.currentTarget;
          clearTimeout(hold.current);
          hold.current = setTimeout(() => {
            held.current = true;
            onMenu({ currentTarget: target });
          }, 550);
        }}
        onPointerUp={() => clearTimeout(hold.current)}
        onPointerLeave={() => clearTimeout(hold.current)}
        aria-label={item.a11y ?? item.label}
        data-animation-origin
        data-dock-app={item.appId}
        data-tour={item.tourId}
      >
        <span className={`${styles.icon} ${item.bleed ? styles.bleed : ''} ${bouncing ? styles.bounce : ''}`}>{renderIcon()}</span>
      </motion.button>
      <span className={styles.label} aria-hidden>{item.label}</span>
      {isRunning && <span className={styles.running} aria-hidden />}
    </div>
  );
}

export default function Dock() {
  const { windows, launchFromDock, launchApp, closeWindow, minimizeWindow, focusWindow, portfolioPulseActive, showEasterEggNudge } = useOS();
  const [activeSplash, setActiveSplash] = useState(null);
  const sys = useSystemSettings();
  // The right-click (or long-press) menu over an icon, as on the Mac.
  const [menu, setMenu] = useState(null);
  const menuFade = useMenuExit(menu, menu);
  const shownMenu = menuFade.value;
  useEffect(() => {
    if (!menu) return undefined;
    const close = () => setMenu(null);
    const onKey = (e) => e.key === 'Escape' && close();
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu]);
  const openMenu = (item, e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setMenu({ item, x: r.left + r.width / 2, y: r.top - 10 });
  };
  const menuItems = (item) => {
    const wins = windows.filter((w) => w.appId === item.appId);
    const running = wins.length > 0;
    const run = (fn) => () => {
      setMenu(null);
      fn();
    };
    const list = [];
    if (item.appId === 'finder' || item.appId === 'pdfviewer') list.push(['Show in Finder', run(() => launchFromDock('finder'))]);
    if (list.length) list.push(null);
    if (running) {
      list.push([`Show All Windows`, run(() => wins.forEach((w) => focusWindow(w.id)))]);
      list.push(['Hide', run(() => wins.forEach((w) => minimizeWindow(w.id)))]);
      list.push(null);
      list.push(['Quit', run(() => wins.forEach((w) => closeWindow(w.id)))]);
      list.push(['Force Quit', run(() => wins.forEach((w) => closeWindow(w.id)))]);
    } else {
      list.push(['Open', run(() => handleLaunch(item))]);
    }
    list.push(null);
    list.push(['Get Info', run(() => launchApp('getinfo', { title: `${item.label} Info`, data: { id: item.appId ?? item.id, label: item.label, src: item.src } }))]);
    return list;
  };
  const mouseX = useMotionValue(Infinity);
  const runningApps = new Set(windows.map((w) => w.appId));

  const handleMouseMove = useCallback(
    (e) => {
      mouseX.set(e.clientX);
    },
    [mouseX]
  );

  const handleMouseLeave = useCallback(() => {
    mouseX.set(Infinity);
  }, [mouseX]);

  const handleLaunch = useCallback(
    (item, event) => {
      if (item.action === 'splash') {
        // Already open: straight to it. Otherwise the splash, then the app.
        const src = SPLASH_SCREENS[item.splashId];
        if (src && !windows.some((w) => w.appId === item.appId)) setActiveSplash({ label: item.label, imageSrc: src, appId: item.appId });
        else launchFromDock(item.appId);
        return;
      }
      if (item.action === 'url' && item.url) {
        window.open(item.url, '_blank', 'noopener,noreferrer');
        return;
      }
      if (item.appId) {
        launchFromDock(item.appId, { animationOrigin: getOriginFromEvent(event) });
      }
    },
    [launchFromDock, windows]
  );

  const renderItem = (item) => (
    <DockMagnifyItem
      key={item.id}
      mouseX={mouseX}
      item={item}
      isRunning={item.appId ? runningApps.has(item.appId) : false}
      onLaunch={(e) => handleLaunch(item, e)}
      onMenu={(e) => openMenu(item, e)}
      magnify={sys.dockMagnify}
      showPulse={Boolean(item.pulse && portfolioPulseActive)}
      showNudge={Boolean(item.nudge && showEasterEggNudge)}
    />
  );

  return (
    <>
      <div className={styles.dockWrap}>
        <div className={styles.dock} data-cat-dock onMouseMove={handleMouseMove} onMouseLeave={handleMouseLeave}>
          {DOCK_PRIMARY.map(renderItem)}
          <div className={styles.divider} aria-hidden />
          {DOCK_SECONDARY.map(renderItem)}
          <div className={styles.divider} aria-hidden />
          {renderItem(DOCK_TRASH)}
        </div>
      </div>
      {menuFade.shown && shownMenu && (
        <div
          className={`${styles.menu} ${menuFade.leaving ? styles.menuLeaving : ''}`}
          style={{ left: shownMenu.x, top: shownMenu.y }}
          role="menu"
          aria-hidden={menuFade.leaving || undefined}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <span className={styles.menuTitle}>{shownMenu.item.label}</span>
          {menuItems(shownMenu.item).map((m, i) =>
            m ? (
              <button key={m[0]} type="button" role="menuitem" onClick={m[1]}>
                {m[0]}
              </button>
            ) : (
              <i key={`s${i}`} className={styles.menuSep} />
            )
          )}
        </div>
      )}
      {activeSplash && (
        <AdobeSplashOverlay
          label={activeSplash.label}
          imageSrc={activeSplash.imageSrc}
          onClose={() => setActiveSplash(null)}
          onOpen={() => {
            launchFromDock(activeSplash.appId);
            setActiveSplash(null);
          }}
        />
      )}
    </>
  );
}
