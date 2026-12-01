import { useEffect, useRef, useState } from 'react';
import { useOS } from '../../context/OSContext.jsx';
import { useMenuExit } from '../../hooks/useMenuExit.js';
import { catStore, useCatSettings } from '../Cat2D/catStore.js';
import styles from './ToothlessCat.module.css';

const MET = 'toothless-met'; // he's been introduced (once per browser)

// Toothless, the desktop cat (after the desktop pets of the early 2000s, like
// MyFelix). He is a painted black cat animated frame by frame, drawn and moved
// by Cat2D/spriteCat.js (loaded once the desktop is idle); this places his
// layer, the invisible handle you pick him up by, his speech and his menu.
export default function ToothlessCat() {
  const { petVisible, togglePet, helloDismissed, launchApp } = useOS();
  const settings = useCatSettings();
  const layerRef = useRef(null);
  const hitRef = useRef(null);
  const engine = useRef(null);
  const [say, setSay] = useState('');
  const [menu, setMenu] = useState(null);
  // His menu fades out when it closes (macOS), keeping its place while it does.
  const menuFade = useMenuExit(menu, menu);
  const shownMenu = menuFade.value;
  const [laser, setLaser] = useState(0);   // how long the dot stays out, ms (0: off)
  const sayTimer = useRef(0);
  const lastTip = useRef(0);
  const hintRef = useRef(null);
  const [hint, setHint] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const holdRef = useRef(false);

  useEffect(() => {
    if (!petVisible || !layerRef.current) return undefined;
    let cat = null;
    let gone = false;
    // After the desktop has painted and the browser is idle: he must never
    // compete with the windows for the first seconds.
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1200));
    const whenIdle = () => new Promise((res) => idle(res, { timeout: 4000 }));
    whenIdle()
      .then(() => (gone ? null : import('../Cat2D/spriteCat.js')))
      .then((mod) => mod || Promise.reject(new Error('gone')))
      .then(({ createSpriteCat }) => {
        if (gone || !layerRef.current) return;
        cat = createSpriteCat({
          layer: layerRef.current,
          onSay: (text) => {
            setSay(text);
            clearTimeout(sayTimer.current);
            sayTimer.current = setTimeout(() => setSay(''), 1800);
          },
        });
        cat.setHitbox(hitRef.current);
        cat.hold(holdRef.current);
        engine.current = cat;
        catStore.engine = cat;
        setLoaded(true);
      })
      .catch(() => {
        // (no WebGL, or the chunk didn't load: the desktop works without him)
      });
    return () => {
      gone = true;
      cat?.destroy();
      if (catStore.engine === cat) catStore.engine = null;
      engine.current = null;
      setLoaded(false);
    };
  }, [petVisible]);

  // He waits on the Dock until you're on the desktop.
  holdRef.current = !helloDismissed;
  useEffect(() => {
    engine.current?.hold(!helloDismissed);
  }, [helloDismissed, petVisible, loaded]);

  // The first time you're on the Mac, a word about him, over his head.
  useEffect(() => {
    if (!petVisible || !helloDismissed) return undefined;
    try {
      if (localStorage.getItem(MET)) return undefined;
      // A first visit's tour introduces him; his own bubble would double it.
      if (localStorage.getItem('kenos:seen:onboarding-tour-v3') !== '1') return undefined;
    } catch {
      return undefined;
    }
    const t = setTimeout(() => setHint(true), 1800);
    return () => clearTimeout(t);
  }, [petVisible, helloDismissed]);
  useEffect(() => {
    engine.current?.setFollower(hint ? hintRef.current : null);
    if (!hint) return undefined;
    const t = setTimeout(() => met(), 15000);
    return () => clearTimeout(t);
  }, [hint, loaded]);
  const met = () => {
    setHint(false);
    try {
      localStorage.setItem(MET, '1');
    } catch {
      // (private mode: he'll say hello again next time)
    }
  };

  // The laser pointer: a while chasing the dot (ten seconds from his menu, a game's length
  // from his app), then he gives up.
  useEffect(() => {
    catStore.laser = (ms) => setLaser(ms);
    return () => { catStore.laser = null; };
  }, []);
  useEffect(() => {
    engine.current?.laser(!!laser);
    document.body.classList.toggle(styles.laserBody, !!laser);
    if (!laser) return undefined;
    const t = setTimeout(() => setLaser(0), laser);
    return () => {
      clearTimeout(t);
      document.body.classList.remove(styles.laserBody);
    };
  }, [laser, loaded]);

  useEffect(() => {
    if (!menu) return undefined;
    const close = () => setMenu(null);
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      e.preventDefault();
      setMenu(null);
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [menu]);

  // Anywhere on him (head, ears, tail, paws, within a few px) is him: tested against what is
  // actually drawn, so the space around him stays clickable for the desktop.
  const menuRef = useRef(menu);
  menuRef.current = menu;
  const sayRef = useRef(say);
  sayRef.current = say;
  useEffect(() => {
    if (!petVisible) return undefined;
    let lastT = 0;
    let over = false;
    const onCat = (e) => !!engine.current?.hitTest(e.clientX, e.clientY);
    const inOwnUi = (e) => e.target.closest?.('[role="menu"], [aria-label="Meet Toothless"]');
    const down = (e) => {
      if (e.button !== 0 || inOwnUi(e) || !onCat(e)) return;
      e.preventDefault();
      e.stopPropagation();
      engine.current.grab(e);
    };
    const context = (e) => {
      if (inOwnUi(e) || !onCat(e)) return;
      e.preventDefault();
      e.stopPropagation();
      setMenu({ x: Math.min(e.clientX, window.innerWidth - 220), y: Math.max(40, e.clientY - 200) });
    };
    const move = (e) => {
      if (e.pointerType !== 'mouse') return;
      const t = performance.now();
      if (t - lastT < 60) return;
      lastT = t;
      const h = onCat(e);
      if (h === over) return;
      over = h;
      document.body.classList.toggle(styles.catHover, h);
      // now and then, a reminder of what a right-click does
      if (!h || sayRef.current || menuRef.current || Date.now() - lastTip.current < 45000) return;
      lastTip.current = Date.now();
      setSay('Right-click for tricks');
      clearTimeout(sayTimer.current);
      sayTimer.current = setTimeout(() => setSay(''), 2200);
    };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('contextmenu', context, true);
    window.addEventListener('pointermove', move, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('contextmenu', context, true);
      window.removeEventListener('pointermove', move, { capture: true });
      document.body.classList.remove(styles.catHover);
    };
  }, [petVisible, loaded]);

  if (!petVisible) return null;
  const pick = (fn) => () => {
    setMenu(null);
    fn();
  };
  return (
    <>
      <div ref={layerRef} className={styles.canvas} aria-hidden />
      <div
        ref={hitRef}
        className={styles.hit}
        data-tour="cat"
        role="button"
        tabIndex={0}
        aria-label="Toothless, the desktop cat. Click to stroke him, drag to pick him up and throw him, right-click for more."
        onKeyDown={(e) => e.key === 'Enter' && engine.current?.stroke()}
      >
        {say && <span className={styles.say}>{say}</span>}
      </div>
      {hint && (
        <div ref={hintRef} className={styles.hint} role="dialog" aria-label="Meet Toothless">
          <div className={styles.hintBubble}>
            <p className={styles.hintText}>
              <b>Hey, this is Toothless.</b> He lives on this Mac. Right-click him for tricks.
            </p>
            <div className={styles.hintActions}>
              <button
                type="button"
                className={styles.hintHide}
                onClick={() => {
                  met();
                  togglePet();
                }}
              >
                Hide him
              </button>
              <button type="button" className={styles.hintOk} onClick={met}>
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
      {menuFade.shown && shownMenu && (
        <div
          className={`${styles.menu} ${menuFade.leaving ? styles.menuLeaving : ''}`}
          style={{ left: shownMenu.x, top: shownMenu.y }}
          onPointerDown={(e) => e.stopPropagation()}
          role="menu"
          aria-hidden={menuFade.leaving || undefined}
        >
          <b className={styles.menuHead}>Toothless</b>
          <button type="button" role="menuitem" onClick={pick(() => engine.current?.stroke())}>
            Stroke him
          </button>
          <button type="button" role="menuitem" onClick={pick(() => setLaser(10000))}>
            Laser pointer
          </button>
          <button type="button" role="menuitem" onClick={pick(() => engine.current?.play())}>
            Play
          </button>
          <button type="button" role="menuitem" onClick={pick(() => engine.current?.zoomies())}>
            Zoomies
          </button>
          <button type="button" role="menuitem" onClick={pick(() => engine.current?.nap())}>
            Nap time
          </button>
          <i className={styles.sep} />
          <button type="button" role="menuitem" onClick={pick(() => launchApp('toothless'))}>
            Open Toothless…
          </button>
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={settings.sound}
            onClick={pick(() => (engine.current ? engine.current.sound(!settings.sound) : catStore.set({ sound: !settings.sound })))}
          >
            {settings.sound ? 'Mute his meows' : 'Let him meow'}
          </button>
          <button type="button" role="menuitem" onClick={pick(togglePet)}>
            Hide Toothless
          </button>
        </div>
      )}
    </>
  );
}
