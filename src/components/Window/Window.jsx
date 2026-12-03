import { Suspense, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { applyScaleOrigin } from '../../utils/animationOrigin.js';
import { getNextProject, getProjectById } from '../../data/projects.js';
import { useOS } from '../../context/OSContext.jsx';
import styles from './Window.module.css';

const MIN_WIDTH = 480;
const MIN_HEIGHT = 300;

// Apps with a sidebar or a toolbar of their own: macOS 26 gives these the
// larger corners and a 52 pt bar the app draws under (the lights sit over
// its sidebar). Every other window has the plain 32 pt title bar.
const UNIFIED_APPS = new Set(['finder', 'systempreferences', 'about', 'contact', 'claude']);
const BAR_HEIGHT = { plain: 32, unified: 52 };
// A window can leave the screen, but never so far that it cannot be caught.
const KEEP_ON_SCREEN = 96;

/** Where a window may be dragged to: under the menu bar, with part of its
 *  title bar always in reach (coordinates are inside the windows layer,
 *  which starts below the menu bar). */
function clampPosition({ x, y }, width) {
  if (typeof window === 'undefined') return { x, y };
  const layerHeight = window.innerHeight - 24;
  return {
    x: Math.min(Math.max(x, KEEP_ON_SCREEN - width), window.innerWidth - KEEP_ON_SCREEN),
    y: Math.min(Math.max(y, 0), layerHeight - 80 - BAR_HEIGHT.plain),
  };
}

const TRAFFIC_GLYPHS = {
  close: 'M4.4 4.4l5.2 5.2M9.6 4.4L4.4 9.6',
  minimize: 'M3.8 7h6.4',
  maximize: 'M4.1 4.1h4.3L4.1 8.4zM9.9 9.9H5.6l4.3-4.3z',
};

function TrafficGlyph({ name }) {
  return (
    <svg className={styles.trafficSymbol} viewBox="0 0 14 14" aria-hidden>
      <path d={TRAFFIC_GLYPHS[name]} style={name === 'maximize' ? { strokeWidth: 0 } : { fill: 'none' }} />
    </svg>
  );
}

export default function Window({ win }) {
  const {
    activeWindowId,
    focusWindow,
    closeWindow,
    minimizeWindow,
    toggleMaximize,
    updateWindowPosition,
    updateWindowSize,
    updateWindowContent,
    windows,
    launchApp,
  } = useOS();

  const windowRef = useRef(null);
  const [scaleReady, setScaleReady] = useState(!win.opening);
  const isActive = activeWindowId === win.id;
  const Component = win.component;
  const unified = UNIFIED_APPS.has(win.appId);
  // A window opened smaller than the usual minimum (Get Info, a game) may
  // not be sized below how it opened.
  const minSize = useRef({ width: Math.min(MIN_WIDTH, win.size.width), height: Math.min(MIN_HEIGHT, win.size.height) }).current;

  const syncOrigin = useCallback(() => {
    if (windowRef.current && win.animationOrigin) {
      applyScaleOrigin(windowRef.current, win.animationOrigin);
    }
  }, [win.animationOrigin]);

  useLayoutEffect(() => {
    const el = windowRef.current;
    if (!el) return;

    if (win.animationOrigin) {
      applyScaleOrigin(el, win.animationOrigin);
    }

    if (win.opening) {
      setScaleReady(false);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setScaleReady(true));
      });
    }

    if (win.closing) {
      syncOrigin();
    }

    // Minimising: the window shrinks into its own icon in the Dock (or the
    // middle of the Dock, for an app that has no icon there).
    if (win.minimizing) {
      const target =
        document.querySelector(`[data-dock-app="${win.appId}"]`) ?? document.querySelector('[data-cat-dock]');
      const to = target?.getBoundingClientRect();
      const from = el.getBoundingClientRect();
      if (to) {
        el.style.setProperty('--min-tx', `${to.left + to.width / 2 - (from.left + from.width / 2)}px`);
        el.style.setProperty('--min-ty', `${to.top + to.height / 2 - (from.top + from.height / 2)}px`);
      }
    }
  }, [win.minimizing, win.appId, win.opening, win.closing, win.animationOrigin, win.position, win.size, win.maximized, syncOrigin]);

  // A new window takes the keyboard (Tab goes through it, not the desk behind).
  useLayoutEffect(() => {
    const id = setTimeout(() => {
      const el = windowRef.current;
      if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
    }, 60);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The browser got smaller: a window it left out of reach comes back.
  useLayoutEffect(() => {
    const fit = () => {
      if (win.maximized) return;
      const next = clampPosition(win.position, win.size.width);
      if (next.x !== win.position.x || next.y !== win.position.y) updateWindowPosition(win.id, next);
    };
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [win.id, win.maximized, win.position, win.size.width, updateWindowPosition]);

  const setWindowRef = useCallback(
    (node) => {
      windowRef.current = node;
      if (node && win.animationOrigin) {
        applyScaleOrigin(node, win.animationOrigin);
      }
    },
    [win.animationOrigin]
  );

  const onTitleMouseDown = useCallback(
    (e) => {
      if (win.maximized || e.button !== 0 || e.defaultPrevented) return;
      // The bar is dragged; what sits in it (lights, toolbar buttons, a
      // search field) is used.
      if (e.target.closest('button, a, input, select, textarea, label, [role="button"], [data-no-drag]')) return;
      const bar = windowRef.current?.getBoundingClientRect();
      if (!bar || e.clientY - bar.top > BAR_HEIGHT[unified ? 'unified' : 'plain']) return;
      e.preventDefault();
      focusWindow(win.id);

      const startX = e.clientX;
      const startY = e.clientY;
      const { x, y } = win.position;

      const onMove = (ev) => {
        updateWindowPosition(win.id, clampPosition({ x: x + ev.clientX - startX, y: y + ev.clientY - startY }, win.size.width));
      };

      const onUp = () => {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
      };

      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
    },
    [win, unified, focusWindow, updateWindowPosition]
  );

  const onResizeMouseDown = useCallback(
    (direction) => (e) => {
      if (win.maximized || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      focusWindow(win.id);

      const startX = e.clientX;
      const startY = e.clientY;
      const { x, y } = win.position;
      const { width, height } = win.size;

      const onMove = (ev) => {
        // An edge cannot be pulled past the screen's left side or the menu bar.
        const dx = direction.includes('w') ? Math.max(ev.clientX - startX, -x) : ev.clientX - startX;
        const dy = direction.includes('n') ? Math.max(ev.clientY - startY, -y) : ev.clientY - startY;

        let newX = x;
        let newY = y;
        let newW = width;
        let newH = height;

        if (direction.includes('e')) {
          newW = Math.max(minSize.width, width + dx);
        }
        if (direction.includes('w')) {
          const w = Math.max(minSize.width, width - dx);
          newX = x + (width - w);
          newW = w;
        }
        if (direction.includes('s')) {
          newH = Math.max(minSize.height, height + dy);
        }
        if (direction.includes('n')) {
          const h = Math.max(minSize.height, height - dy);
          newY = y + (height - h);
          newH = h;
        }

        updateWindowPosition(win.id, { x: newX, y: Math.max(0, newY) });
        updateWindowSize(win.id, { width: newW, height: newH });
      };

      const onUp = () => {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
      };

      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
    },
    [win, minSize, focusWindow, updateWindowPosition, updateWindowSize]
  );

  const onClose = useCallback(
    (e) => {
      e.stopPropagation();
      syncOrigin();
      closeWindow(win.id);
    },
    [syncOrigin, win.id, closeWindow]
  );

  const onBackToPortfolio = useCallback(
    (e) => {
      e.stopPropagation();
      closeWindow(win.id);
      const finderWindow = windows.find((w) => w.appId === 'finder');
      if (finderWindow) {
        focusWindow(finderWindow.id);
      } else {
        launchApp('finder');
      }
    },
    [win.id, windows, closeWindow, focusWindow, launchApp]
  );

  // Project windows get a Finder-style nav bar (back + next, like a browser's
  // back/forward pair) instead of cramming a back link into the titlebar
  // alongside the traffic lights.
  const project =
    win.appId === 'projectviewer' && win.data?.projectId
      ? getProjectById(win.data.projectId)
      : null;
  const nextProject = project ? getNextProject(project.id) : null;

  const onOpenNext = useCallback(
    (e) => {
      e.stopPropagation();
      if (!nextProject) return;
      // Navigate to the next project in THIS window (like Finder moving
      // between folders), instead of stacking a new window per click.
      updateWindowContent(win.id, { title: nextProject.name, data: { projectId: nextProject.id } });
    },
    [win.id, nextProject, updateWindowContent]
  );

  const style = win.maximized
    ? { zIndex: win.zIndex }
    : {
        left: win.position.x,
        top: win.position.y,
        width: win.size.width,
        height: win.size.height,
        zIndex: win.zIndex,
      };

  const resizeDirs = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

  const animClass = win.closing
    ? styles.windowClosing
    : win.minimizing
      ? styles.windowMinimizing
      : win.opening && scaleReady
        ? styles.windowOpening
        : win.opening
          ? styles.windowPreOpen
          : '';

  return (
    <div
      ref={setWindowRef}
      className={`${styles.window} ${unified ? styles.unified : ''} ${win.maximized ? styles.windowMaximized : ''} ${isActive ? styles.focused : styles.unfocused} ${animClass}`}
      style={style}
      data-window-chrome={unified ? 'unified' : 'plain'}
      tabIndex={-1}
      onPointerDown={(e) => {
        focusWindow(win.id);
        onTitleMouseDown(e);
      }}
      onDoubleClick={(e) => {
        // A double-click on the bar zooms the window, as on the Mac.
        const bar = windowRef.current?.getBoundingClientRect();
        if (!bar || e.clientY - bar.top > BAR_HEIGHT[unified ? 'unified' : 'plain']) return;
        if (e.target.closest('button, a, input, select, textarea, label, [role="button"], [data-no-drag]')) return;
        toggleMaximize(win.id);
      }}
      role="dialog"
      aria-label={win.title}
    >
      <div className={styles.titlebar} data-window-titlebar>
        <div className={styles.trafficLights}>
          <button
            type="button"
            className={`${styles.trafficBtn} ${styles.close}`}
            aria-label="Close"
            onClick={onClose}
          >
            <TrafficGlyph name="close" />
          </button>
          <button
            type="button"
            className={`${styles.trafficBtn} ${styles.minimize}`}
            aria-label="Minimize"
            onClick={(e) => {
              e.stopPropagation();
              minimizeWindow(win.id);
            }}
          >
            <TrafficGlyph name="minimize" />
          </button>
          <button
            type="button"
            className={`${styles.trafficBtn} ${styles.maximize}`}
            aria-label="Maximize"
            onClick={(e) => {
              e.stopPropagation();
              toggleMaximize(win.id);
            }}
          >
            <TrafficGlyph name="maximize" />
          </button>
        </div>
        <span className={styles.title}>{win.title}</span>
      </div>
      {project && (
        <div className={styles.navBar}>
          <button type="button" className={styles.navBtn} onClick={onBackToPortfolio}>
            <svg width="8" height="12" viewBox="0 0 8 12" fill="none" aria-hidden>
              <path
                d="M7 1L2 6L7 11"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Portfolio
          </button>
          {nextProject && (
            <button
              type="button"
              className={`${styles.navBtn} ${styles.navBtnNext}`}
              onClick={onOpenNext}
            >
              {nextProject.name}
              <svg width="8" height="12" viewBox="0 0 8 12" fill="none" aria-hidden>
                <path
                  d="M1 1L6 6L1 11"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          )}
        </div>
      )}
      <div className={styles.content}>
        {/* Keyed by project so navigating in place (Next/Back) remounts the
            viewer fresh, scroll position and active tab reset like a real
            folder change, instead of carrying over from the last project. */}
        {/* The games and the smaller apps load when opened (see useAppLauncher). */}
        <Suspense fallback={null}>
          <Component
            key={win.data?.projectId ?? win.id}
            windowId={win.id}
            data={win.data}
            isActive={isActive}
          />
        </Suspense>
      </div>
      {!win.maximized &&
        resizeDirs.map((dir) => (
          <div
            key={dir}
            className={`${styles.resizeHandle} ${styles[`resize${dir.toUpperCase()}`]}`}
            onPointerDown={onResizeMouseDown(dir)}
            style={{ touchAction: 'none' }}
            aria-hidden
          />
        ))}
    </div>
  );
}
