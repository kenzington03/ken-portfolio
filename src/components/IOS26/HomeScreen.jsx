import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import StatusBar from './StatusBar.jsx';
import AppTile from './AppTile.jsx';
import TodayView from './TodayView.jsx';
import AppLibraryList from './AppLibraryList.jsx';
import { HOME_PAGES, HOME_INDEX, DOCK, folderFace } from './apps.js';
import styles from './ios26.module.css';

/* Home screen, Figma "Examples/Home Screen": 4 columns of 72px cells, 64px
   icons, 5px to the label, row pitch ≈100px, glass dock 103px tall. Swiped
   between (a finger, or a mouse drag), as on an iPhone: the Today view on the
   far left, then the home pages (the work first, where it opens), then the
   App Library. Page dots above the dock, for the home pages. */
const PAGE_COUNT = HOME_PAGES.length + 2; // Today, the home pages, the Library
const LIBRARY = PAGE_COUNT - 1;

function Cell({ app, onOpen, hideLabel }) {
  return (
    <button
      type="button"
      className={styles.cell}
      onClick={(e) => onOpen?.(app, e.currentTarget.querySelector('[data-icon]'))}
      aria-label={app.label}
    >
      <div data-icon className={styles.iconBox}>
        {app.folder ? (
          <div className={styles.folder}>
            {folderFace(app.folder).map((a) => (
              <div key={a.id} className={styles.mini}>
                <AppTile app={a} />
              </div>
            ))}
          </div>
        ) : (
          <AppTile app={app} />
        )}
        {app.badge ? <span className={styles.badge}>{app.badge}</span> : null}
      </div>
      {!hideLabel && <span className={styles.label}>{app.label}</span>}
    </button>
  );
}

export default function HomeScreen({ locked = false, under = false, reveal = 0, time, onOpen, onStatusTap, pagerRef, onPage, scale = 1 }) {
  const own = useRef(null);
  const pager = pagerRef || own;
  const [page, setPage] = useState(HOME_INDEX);
  const drag = useRef(null);
  const dragged = useRef(false);
  const veil = useRef(null);

  // The Today view and the App Library sit on a dimmed wallpaper, and it dims
  // with the finger, as on an iPhone: half way across, half dimmed. (Set
  // straight on the element: no re-render per frame.)
  const dim = useCallback((el) => {
    if (!veil.current || !el?.clientWidth) return;
    const f = el.scrollLeft / el.clientWidth;
    const k = Math.max(Math.min(1, Math.max(0, f - (LIBRARY - 1))), Math.min(1, Math.max(0, HOME_INDEX - f)));
    veil.current.style.opacity = k.toFixed(3);
  }, []);

  const onScroll = useCallback(() => {
    const el = pager.current;
    if (!el) return;
    dim(el);
    const p = Math.round(el.scrollLeft / el.clientWidth);
    setPage((cur) => {
      if (cur !== p) onPage?.(p);
      return p;
    });
  }, [pager, onPage, dim]);

  // A mouse can't swipe, so the lab and desktop drag the page (a finger scrolls
  // natively). Only a mostly-horizontal drag counts (a pull down is Search), and
  // the drag always ends, wherever the pointer is let go.
  const endDrag = useCallback(() => {
    const el = pager.current;
    window.removeEventListener('pointerup', endDrag);
    window.removeEventListener('pointercancel', endDrag);
    if (!drag.current || !el) {
      drag.current = null;
      return;
    }
    const moved = dragged.current;
    drag.current = null;
    el.style.scrollSnapType = '';
    if (moved) el.scrollTo({ left: Math.round(el.scrollLeft / el.clientWidth) * el.clientWidth, behavior: 'smooth' });
  }, [pager]);
  const onDown = (e) => {
    if (e.pointerType !== 'mouse') return;
    drag.current = { x: e.clientX, y: e.clientY, left: pager.current.scrollLeft };
    dragged.current = false;
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
  };
  const onMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!dragged.current && !(Math.abs(dx) > 5 && Math.abs(dx) > Math.abs(dy))) return;
    dragged.current = true;
    pager.current.style.scrollSnapType = 'none';
    pager.current.scrollLeft = d.left - dx / scale;
  };

  // It opens on the work (one page in, past the Today view), and goes back
  // there whenever the phone locks.
  useLayoutEffect(() => {
    const el = pager.current;
    if (!el || (!locked && el.__placed)) return;
    el.__placed = true;
    el.style.scrollSnapType = 'none';
    el.scrollLeft = HOME_INDEX * el.clientWidth;
    el.style.scrollSnapType = '';
    dim(el);
  }, [locked, pager, dim]);
  const homeAt = page >= HOME_INDEX && page < LIBRARY;

  // While the lock screen is being dragged up, the icons fade and scale in
  // under the finger (0 = hidden, 1 = fully there), as on iOS.
  const revealing = locked && reveal > 0;
  return (
    <div
      className={`${styles.home} ${locked ? styles.homeLocked : ''} ${under ? styles.under : ''}`}
      style={revealing ? { opacity: reveal, transform: `scale(${0.94 + 0.06 * reveal})`, transition: 'none' } : undefined}
    >
      <div ref={veil} className={styles.pageVeil} aria-hidden />
      <div
        ref={pager}
        className={styles.pager}
        onScroll={onScroll}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onClickCapture={(e) => {
          if (dragged.current) {
            e.stopPropagation();
            e.preventDefault();
            dragged.current = false;
          }
        }}
      >
        <section className={`${styles.page} ${styles.pageScroll}`} aria-label="Today" data-vscroll>
          <TodayView onOpen={onOpen} />
        </section>
        {HOME_PAGES.map((apps, i) => (
          <section key={i} className={styles.page} aria-label={i === 0 ? 'Work' : `Home screen ${i + 1} of ${HOME_PAGES.length}`}>
            <div className={styles.grid}>
              {apps.map((a) => (
                <Cell key={a.id} app={a} onOpen={onOpen} />
              ))}
              {Array.from({ length: (4 - (apps.length % 4)) % 4 }, (_, j) => (
                <div key={`e${j}`} className={`${styles.cell} ${styles.cellEmpty}`} />
              ))}
            </div>
          </section>
        ))}
        <section className={`${styles.page} ${styles.pageScroll}`} aria-label="App Library" data-vscroll>
          <AppLibraryList onOpen={onOpen} />
        </section>
      </div>

      <StatusBar time={time} onTap={onStatusTap} />

      <div className={`${styles.dots} ${homeAt ? '' : styles.offHome}`} role="tablist" aria-label="Home screen pages">
        {HOME_PAGES.map((_, i) => (
          <button
            key={i}
            type="button"
            role="tab"
            aria-selected={page === i + HOME_INDEX}
            aria-label={i === 0 ? 'Work' : `Page ${i + 1}`}
            className={`${styles.dot} ${page === i + HOME_INDEX ? styles.dotOn : ''}`}
            onClick={() => pager.current?.scrollTo({ left: (i + HOME_INDEX) * pager.current.clientWidth, behavior: 'smooth' })}
          />
        ))}
      </div>

      <div className={`${styles.dock} ${styles.glass} ${styles.glassBlur} ${homeAt ? '' : styles.offHome}`}>
        {DOCK.map((a) => (
          <Cell key={a.id} app={a} onOpen={onOpen} hideLabel />
        ))}
      </div>
    </div>
  );
}
