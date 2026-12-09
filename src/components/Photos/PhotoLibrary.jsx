import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import styles from './PhotoLibrary.module.css';

/* Photos, as the iPhone has it, for the phone and the Mac alike.

   The grid: square thumbnails; pinch (or ⌘/Ctrl + scroll, or − / +) to make
   them bigger or smaller. Tap one and it grows out of its square into the
   viewer: swipe left and right through the album, pinch or double tap to zoom
   (drag to look around), swipe down to put it back, tap to hide the bars.
   Share sends the photo (or the project it is from) through the device's own
   share sheet, or copies the link where there is none. Arrow keys and Esc work
   on the Mac.

   It fills its parent (the phone's screen, a Mac window), so everything is
   placed inside it, never on the page. `step` ties the viewer into a host's
   Back: step.push(undo) when it opens, step.pop() when it closes itself. */

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const EASE = [0.32, 0.72, 0, 1];
const MAX_ZOOM = 4;

const Icon = ({ d, size = 20, fill = 'none', sw = 2 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);
const SHARE = 'M12 15V3M7.5 7.5L12 3l4.5 4.5M5 11v8.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V11';
const HEART = 'M12 20s-7-4.4-9.2-8.6C1.2 8.3 3 4.5 6.6 4.5c2.1 0 3.6 1.2 5.4 3.1 1.8-1.9 3.3-3.1 5.4-3.1 3.6 0 5.4 3.8 3.8 6.9C19 15.6 12 20 12 20z';
const CHEV_L = 'M15 4l-8 8 8 8';
const CHEV_R = 'M9 4l8 8-8 8';

export default function PhotoLibrary({ albums, defaultCols = 3, colSteps = [1, 3, 5, 8], onOpenProject, toast, step, title = 'Library', header = null, startAlbum = 'all', startOpen = false, onViewerGone }) {
  const reduced = useReducedMotion();
  const [albumId, setAlbumId] = useState(() => (albums.some((a) => a.id === startAlbum) ? startAlbum : 'all'));
  const list = useMemo(() => {
    if (albumId === 'all') return albums.flatMap((a) => a.items);
    return albums.find((a) => a.id === albumId)?.items || [];
  }, [albums, albumId]);

  /* ───── the grid, and its zoom ───── */
  const [ci, setCi] = useState(() => Math.max(0, colSteps.indexOf(defaultCols)));
  const cols = colSteps[ci];
  const [zoomKey, setZoomKey] = useState(0);
  const zoomFrom = useRef({ k: 1, ox: '50%', oy: '50%' });
  const rootRef = useRef(null);
  const gridRef = useRef(null);
  const setCols = useCallback(
    (dir, at) => {
      setCi((i) => {
        const n = clamp(i + dir, 0, colSteps.length - 1);
        if (n === i) return i;
        const g = gridRef.current?.getBoundingClientRect();
        zoomFrom.current = {
          k: colSteps[n] / colSteps[i],
          ox: g && at ? `${(((at.x - g.left) / g.width) * 100).toFixed(1)}%` : '50%',
          oy: g && at ? `${at.y - g.top}px` : '0px',
        };
        setZoomKey((z) => z + 1);
        return n;
      });
    },
    [colSteps],
  );
  // ⌘/Ctrl + wheel (and a trackpad's pinch, which arrives as one) on the grid.
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return undefined;
    let acc = 0;
    const on = (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      acc += e.deltaY;
      if (Math.abs(acc) > 40) {
        setCols(acc > 0 ? 1 : -1, { x: e.clientX, y: e.clientY });
        acc = 0;
      }
    };
    el.addEventListener('wheel', on, { passive: false });
    return () => el.removeEventListener('wheel', on);
  }, [setCols]);
  // Two fingers on the grid: apart = bigger, together = smaller.
  const gp = useRef(new Map());
  const pinch0 = useRef(null);
  const gridDown = (e) => {
    if (e.pointerType !== 'touch') return;
    gp.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gp.current.size === 2) {
      const [a, b] = [...gp.current.values()];
      pinch0.current = { d: Math.hypot(a.x - b.x, a.y - b.y), at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, done: false };
    }
  };
  const gridMove = (e) => {
    if (!gp.current.has(e.pointerId)) return;
    gp.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = pinch0.current;
    if (!p || p.done || gp.current.size !== 2) return;
    const [a, b] = [...gp.current.values()];
    const r = Math.hypot(a.x - b.x, a.y - b.y) / p.d;
    if (r > 1.3 || r < 0.77) {
      p.done = true;
      setCols(r > 1 ? -1 : 1, p.at);
    }
  };
  const gridUp = (e) => {
    gp.current.delete(e.pointerId);
    if (gp.current.size < 2) pinch0.current = null;
  };

  /* ───── the viewer ───── */
  const [open, setOpen] = useState(() => (startOpen && list.length ? { index: 0, from: null } : null)); // { index, from: rect in root px }
  const [chrome, setChrome] = useState(true);
  const [faves, setFaves] = useState(() => new Set());
  const stepOpen = useRef(false);

  const localRect = (el) => {
    const root = rootRef.current;
    if (!el || !root) return null;
    const r = el.getBoundingClientRect();
    const o = root.getBoundingClientRect();
    const k = o.width / root.offsetWidth || 1; // the phone is drawn scaled
    return { x: (r.left - o.left) / k, y: (r.top - o.top) / k, w: r.width / k, h: r.height / k };
  };
  const thumbRect = (i) => localRect(gridRef.current?.querySelector(`[data-i="${i}"]`));

  const openAt = (i, el) => {
    setChrome(true);
    setOpen({ index: i, from: localRect(el) });
    if (step && !stepOpen.current) {
      stepOpen.current = true;
      step.push(() => {
        stepOpen.current = false;
        setOpen((o) => (o ? { ...o, closing: true } : o));
      });
    }
  };
  // Closing from the viewer itself (swipe down, ✕, Esc): through the host's
  // Back when there is one, so the two never disagree.
  const close = useCallback(() => {
    if (step && stepOpen.current) {
      stepOpen.current = false;
      step.pop();
    }
    setOpen((o) => (o ? { ...o, closing: true } : o));
  }, [step]);

  const share = async (item) => {
    // A photo or video taken here lives only in this tab: share the file
    // itself, or save it, never a link (there is none).
    if (item.local) {
      const media = item.video || item.src;
      try {
        const blob = await (await fetch(media)).blob();
        const ext = blob.type.includes('mp4') ? 'mp4' : blob.type.includes('webm') ? 'webm' : 'jpg';
        const file = new File([blob], `ken-camera-${Date.now()}.${ext}`, { type: blob.type || 'image/jpeg' });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file] });
          return;
        }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(file);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        toast?.('Saved to your downloads');
      } catch (e) {
        if (e?.name !== 'AbortError') toast?.("Couldn't share this one");
      }
      return;
    }
    const url = new URL(item.share || item.src, window.location.origin).href;
    const data = { title: item.project ? item.project.name : 'Ken', text: item.project ? `${item.project.name}, by Ken` : 'From Ken’s portfolio', url };
    try {
      if (navigator.share) {
        await navigator.share(data);
        return;
      }
    } catch (e) {
      if (e?.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast?.('Link copied');
    } catch {
      toast?.(url);
    }
  };

  const toggleFave = (id) =>
    setFaves((f) => {
      const n = new Set(f);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const shownAlbums = [{ id: 'all', label: 'All' }, ...albums.map((a) => ({ id: a.id, label: a.label }))];

  return (
    <div ref={rootRef} className={styles.root}>
      <div className={styles.scroll} data-vscroll>
        {header}
        <div className={styles.head}>
          <h2 className={styles.title}>{title}</h2>
          <div className={styles.zoomBtns}>
            <button type="button" onClick={() => setCols(1)} disabled={ci === colSteps.length - 1} aria-label="Smaller photos">
              −
            </button>
            <button type="button" onClick={() => setCols(-1)} disabled={ci === 0} aria-label="Bigger photos">
              +
            </button>
          </div>
        </div>
        <div className={styles.albums} role="tablist" aria-label="Albums">
          {shownAlbums.map((a) => (
            <button key={a.id} type="button" role="tab" aria-selected={albumId === a.id} className={`${styles.album} ${albumId === a.id ? styles.albumOn : ''}`} onClick={() => setAlbumId(a.id)}>
              {a.label}
            </button>
          ))}
        </div>
        <motion.div
          key={`${zoomKey}-${albumId}`}
          ref={gridRef}
          className={styles.grid}
          style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, transformOrigin: `${zoomFrom.current.ox} ${zoomFrom.current.oy}` }}
          initial={reduced || !zoomKey ? false : { scale: zoomFrom.current.k, opacity: 0.4 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.38, ease: EASE }}
          onPointerDown={gridDown}
          onPointerMove={gridMove}
          onPointerUp={gridUp}
          onPointerCancel={gridUp}
        >
          {list.map((it, i) => (
            <button
              key={it.id}
              type="button"
              data-i={i}
              className={`${styles.cell} ${cols === 1 ? styles.cellWide : ''}`}
              style={{ visibility: open && !open.closing && open.index === i ? 'hidden' : undefined }}
              onClick={(e) => openAt(i, e.currentTarget)}
              aria-label={it.alt || it.caption}
            >
              <img src={it.thumb || it.src} alt="" loading={i < 24 ? 'eager' : 'lazy'} decoding="async" draggable={false} style={it.pos || it.bg ? { objectPosition: it.pos, background: it.bg } : undefined} />
              {it.video && (
                <span className={styles.vidMark} aria-hidden>
                  <svg width="10" height="10" viewBox="0 0 10 10"><path d="M2 1l7 4-7 4z" fill="currentColor" /></svg>
                </span>
              )}
              {faves.has(it.id) && <span className={styles.faveMark}>♥</span>}
            </button>
          ))}
        </motion.div>
        <p className={styles.count}>
          {list.length} {list.length === 1 ? 'Photo' : 'Photos'}
          <small>Pinch, or use − and +, to change the size</small>
        </p>
      </div>

      {open && (
        <Viewer
          list={list}
          open={open}
          setIndex={(index) => setOpen((o) => ({ ...o, index }))}
          thumbRect={thumbRect}
          onGone={() => {
            setOpen(null);
            onViewerGone?.();
          }}
          close={close}
          chrome={chrome}
          setChrome={setChrome}
          share={share}
          faves={faves}
          toggleFave={toggleFave}
          onOpenProject={onOpenProject}
          reduced={reduced}
        />
      )}
    </div>
  );
}

function Viewer({ list, open, setIndex, thumbRect, onGone, close, chrome, setChrome, share, faves, toggleFave, onOpenProject, reduced }) {
  const box = useRef(null);
  const [size, setSize] = useState({ w: 390, h: 844 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const on = () => setSize({ w: el.offsetWidth, h: el.offsetHeight });
    on();
    const ro = new ResizeObserver(on);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { index } = open;
  const item = list[index];
  // A video: plays (muted, as a phone does) once it is the one in view; a tap
  // plays or pauses it; the speaker button turns the sound on.
  const vid = useRef(null);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  useEffect(() => {
    setPaused(false);
  }, [index]);

  // The track (swipe between photos), the dismiss (swipe down), the zoom.
  const tx = useMotionValue(0);
  const dy = useMotionValue(0);
  const z = useMotionValue(1);
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const bg = useTransform(dy, (v) => 1 - clamp(Math.abs(v) / 400, 0, 0.75));
  const shrink = useTransform(dy, (v) => 1 - clamp(Math.abs(v) / 1600, 0, 0.3));

  // In from the thumbnail, out to it.
  const intro = useMotionValue(reduced ? 1 : 0);
  const fromRect = (r) => {
    if (!r) return { x: 0, y: 0, s: 0.85 };
    const s = Math.max(r.w / size.w, r.h / size.h);
    return { x: r.x + r.w / 2 - size.w / 2, y: r.y + r.h / 2 - size.h / 2, s };
  };
  const [from, setFrom] = useState(() => fromRect(open.from));
  useLayoutEffect(() => setFrom(fromRect(open.from)), [size.w, size.h]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const a = animate(intro, 1, { duration: reduced ? 0 : 0.42, ease: EASE });
    return () => a.stop();
  }, [intro, reduced]);
  const gone = useRef(false);
  useEffect(() => {
    if (!open.closing || gone.current) return undefined;
    gone.current = true;
    setFrom(fromRect(thumbRect(index)));
    // dy and zoom go back as the photo flies home
    animate(z, 1, { duration: 0.3, ease: EASE });
    animate(px, 0, { duration: 0.3 });
    animate(py, 0, { duration: 0.3 });
    const a = animate(intro, 0, { duration: reduced ? 0 : 0.36, ease: EASE, onComplete: onGone });
    return () => a.stop();
  }, [open.closing]); // eslint-disable-line react-hooks/exhaustive-deps

  const fx = useTransform(intro, (k) => from.x * (1 - k));
  const fy = useTransform([intro, dy], ([k, d]) => from.y * (1 - k) + d * k);
  const fs = useTransform([intro, shrink], ([k, s]) => (from.s + (1 - from.s) * k) * s);
  const fade = useTransform([intro, bg], ([k, b]) => k * b);

  const go = useCallback(
    (dir) => {
      const n = index + dir;
      if (n < 0 || n >= list.length) {
        animate(tx, 0, { type: 'spring', stiffness: 420, damping: 38 });
        return;
      }
      animate(z, 1, { duration: 0.2 });
      px.set(0);
      py.set(0);
      animate(tx, -dir * (size.w + 16), {
        duration: reduced ? 0 : 0.3,
        ease: EASE,
        onComplete: () => {
          setIndex(n);
          tx.set(0);
        },
      });
    },
    [index, list.length, size.w, setIndex, tx, z, px, py, reduced],
  );

  useEffect(() => {
    const on = (e) => {
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'Escape') close();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', on, true);
    return () => window.removeEventListener('keydown', on, true);
  }, [go, close]);

  /* ───── fingers (and the mouse) ───── */
  const pts = useRef(new Map());
  const g = useRef(null);
  const lastTap = useRef(0);
  const local = (e) => {
    const r = box.current.getBoundingClientRect();
    const k = r.width / box.current.offsetWidth || 1;
    return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k, k };
  };
  const clampPan = (s) => {
    const mx = ((s - 1) * size.w) / 2;
    const my = ((s - 1) * size.h) / 2;
    px.set(clamp(px.get(), -mx, mx));
    py.set(clamp(py.get(), -my, my));
  };
  const zoomTo = (s, at) => {
    const s0 = z.get();
    const cx = at ? at.x - size.w / 2 : 0;
    const cy = at ? at.y - size.h / 2 : 0;
    // keep the point under the finger where it is
    const nx = cx - ((cx - px.get()) * s) / s0;
    const ny = cy - ((cy - py.get()) * s) / s0;
    const mx = ((s - 1) * size.w) / 2;
    const my = ((s - 1) * size.h) / 2;
    animate(z, s, { duration: 0.3, ease: EASE });
    animate(px, s === 1 ? 0 : clamp(nx, -mx, mx), { duration: 0.3, ease: EASE });
    animate(py, s === 1 ? 0 : clamp(ny, -my, my), { duration: 0.3, ease: EASE });
  };

  const down = (e) => {
    if (e.button > 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const p = local(e);
    pts.current.set(e.pointerId, p);
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()];
      g.current = { mode: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), s: z.get(), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, px: px.get(), py: py.get() };
      return;
    }
    g.current = { mode: null, x: p.x, y: p.y, t: performance.now(), px: px.get(), py: py.get(), lx: p.x, lt: performance.now(), v: 0 };
  };
  const move = (e) => {
    if (!pts.current.has(e.pointerId)) return;
    const p = local(e);
    pts.current.set(e.pointerId, p);
    const s = g.current;
    if (!s) return;
    if (s.mode === 'pinch' && pts.current.size === 2) {
      const [a, b] = [...pts.current.values()];
      const nz = clamp((s.s * Math.hypot(a.x - b.x, a.y - b.y)) / s.d, 0.85, MAX_ZOOM);
      const cx = s.mid.x - size.w / 2;
      const cy = s.mid.y - size.h / 2;
      z.set(nz);
      px.set(cx - ((cx - s.px) * nz) / s.s);
      py.set(cy - ((cy - s.py) * nz) / s.s);
      return;
    }
    const ddx = p.x - s.x;
    const ddy = p.y - s.y;
    const now = performance.now();
    s.v = (p.x - s.lx) / Math.max(1, now - s.lt);
    s.lx = p.x;
    s.lt = now;
    if (!s.mode) {
      if (Math.hypot(ddx, ddy) < 8) return;
      s.mode = z.get() > 1.02 ? 'pan' : Math.abs(ddx) > Math.abs(ddy) ? 'swipe' : ddy > 0 ? 'dismiss' : 'none';
    }
    if (s.mode === 'pan') {
      px.set(s.px + ddx);
      py.set(s.py + ddy);
      clampPan(z.get());
    } else if (s.mode === 'swipe') {
      const edge = (index === 0 && ddx > 0) || (index === list.length - 1 && ddx < 0);
      tx.set(edge ? ddx * 0.3 : ddx);
    } else if (s.mode === 'dismiss') dy.set(ddy);
  };
  const up = (e) => {
    pts.current.delete(e.pointerId);
    const s = g.current;
    if (!s) return;
    if (s.mode === 'pinch') {
      if (pts.current.size === 0) {
        g.current = null;
        if (z.get() < 1.05) zoomTo(1);
        else clampPan(z.get());
      }
      return;
    }
    g.current = null;
    if (!s.mode) {
      // a tap: two quick ones zoom, one shows or hides the bars
      const now = performance.now();
      if (now - lastTap.current < 280) {
        lastTap.current = 0;
        zoomTo(z.get() > 1.02 ? 1 : 2.5, local(e));
      } else {
        lastTap.current = now;
        setTimeout(() => {
          if (lastTap.current !== now) return;
          const v = vid.current;
          if (v && item?.video) {
            if (v.paused) v.play().catch(() => {});
            else v.pause();
          } else setChrome((c) => !c);
        }, 290);
      }
      return;
    }
    if (s.mode === 'swipe') {
      const d = tx.get();
      if (d < -size.w * 0.22 || s.v < -0.5) go(1);
      else if (d > size.w * 0.22 || s.v > 0.5) go(-1);
      else animate(tx, 0, { type: 'spring', stiffness: 420, damping: 38 });
    } else if (s.mode === 'dismiss') {
      if (dy.get() > 110) close();
      else animate(dy, 0, { type: 'spring', stiffness: 420, damping: 36 });
    }
  };
  const wheel = (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const nz = clamp(z.get() * Math.exp(-e.deltaY / 200), 1, MAX_ZOOM);
    zoomTo(nz, local(e));
  };
  useEffect(() => {
    const el = box.current;
    el?.addEventListener('wheel', wheel, { passive: false });
    return () => el?.removeEventListener('wheel', wheel);
  });

  const slides = [-1, 0, 1].map((o) => ({ o, it: list[index + o] })).filter((s) => s.it);
  const fave = item && faves.has(item.id);

  return (
    <div ref={box} className={styles.viewer} role="dialog" aria-modal="true" aria-label={item?.caption || item?.alt || 'Photo'}>
      <motion.div className={styles.viewerBg} style={{ opacity: fade }} />
      <div className={styles.stage} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDoubleClick={(e) => e.preventDefault()}>
        <motion.div className={styles.track} style={{ x: tx }}>
          {slides.map(({ o, it }) => (
            <motion.div
              key={it.id}
              className={styles.slide}
              style={o === 0 ? { left: 0, x: fx, y: fy, scale: fs } : { left: o * (size.w + 16) }}
            >
              {it.video && o === 0 ? (
                <motion.video
                  ref={vid}
                  src={it.video}
                  poster={it.src}
                  className={styles.photoImg}
                  style={{ scale: z, x: px, y: py }}
                  playsInline
                  autoPlay
                  loop
                  muted={muted}
                  preload="metadata"
                  onPlay={() => setPaused(false)}
                  onPause={() => setPaused(true)}
                  aria-label={it.alt || it.caption}
                />
              ) : (
                <motion.img
                  src={it.src}
                  alt={it.alt || it.caption || ''}
                  draggable={false}
                  className={styles.photoImg}
                  style={o === 0 ? { scale: z, x: px, y: py } : undefined}
                />
              )}
              {it.video && o === 0 && paused && (
                <span className={styles.playBig} aria-hidden>
                  <svg width="30" height="30" viewBox="0 0 10 10"><path d="M2.5 1.2l6.3 3.8-6.3 3.8z" fill="currentColor" /></svg>
                </span>
              )}
            </motion.div>
          ))}
        </motion.div>
      </div>

      <motion.div className={`${styles.bar} ${styles.barTop} ${chrome ? '' : styles.barOff}`} style={{ opacity: fade }}>
        <button type="button" className={styles.round} onClick={close} aria-label="Close">
          <Icon d={CHEV_L} />
        </button>
        <div className={styles.caption}>
          {item?.caption && (item.project && onOpenProject ? <strong role="button" tabIndex={0} style={{ cursor: 'pointer' }} onClick={() => onOpenProject(item.project)}>{item.caption} ›</strong> : <strong>{item.caption}</strong>)}
          {item?.sub && <span>{item.sub}</span>}
        </div>
        <span className={styles.counter}>
          {index + 1} / {list.length}
        </span>
      </motion.div>

      {/* the Mac: arrows at the sides */}
      <button type="button" className={`${styles.side} ${styles.sideL} ${chrome ? '' : styles.barOff}`} onClick={() => go(-1)} disabled={index === 0} aria-label="Previous photo">
        <Icon d={CHEV_L} size={22} />
      </button>
      <button type="button" className={`${styles.side} ${styles.sideR} ${chrome ? '' : styles.barOff}`} onClick={() => go(1)} disabled={index === list.length - 1} aria-label="Next photo">
        <Icon d={CHEV_R} size={22} />
      </button>

      <motion.div className={`${styles.bar} ${styles.barBottom} ${chrome ? '' : styles.barOff}`} style={{ opacity: fade }}>
        <div className={styles.strip}>
          {list.map((it, i) =>
            Math.abs(i - index) > 12 ? null : (
              <button key={it.id} type="button" className={`${styles.stripCell} ${i === index ? styles.stripOn : ''}`} onClick={() => i !== index && setIndex(i)} aria-label={`Photo ${i + 1}`}>
                <img src={it.thumb || it.src} alt="" draggable={false} loading="lazy" />
              </button>
            ),
          )}
        </div>
        <div className={styles.tools}>
          <button type="button" className={styles.round} onClick={() => item && share(item)} aria-label="Share">
            <Icon d={SHARE} />
          </button>
          {item?.video && (
            <button type="button" className={styles.round} onClick={() => setMuted((m) => !m)} aria-label={muted ? 'Sound on' : 'Sound off'} aria-pressed={!muted}>
              <Icon d={muted ? 'M4 9h4l5-4v14l-5-4H4zM17 9l4 6M21 9l-4 6' : 'M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12'} />
            </button>
          )}
          <button type="button" className={`${styles.round} ${fave ? styles.faveOn : ''}`} onClick={() => item && toggleFave(item.id)} aria-label={fave ? 'Unfavourite' : 'Favourite'} aria-pressed={!!fave}>
            <Icon d={HEART} fill={fave ? 'currentColor' : 'none'} />
          </button>
          {item?.project && onOpenProject ? (
            <button type="button" className={styles.pill} onClick={() => onOpenProject(item.project)}>
              Open project
            </button>
          ) : (
            <span className={styles.pillGhost} />
          )}
        </div>
      </motion.div>
    </div>
  );
}
