// Phones: the work, full screen, one project at a time. Swipe up for the next
// project, tap for the next piece (like Stories). Best Work leads, then every
// project, then a last screen with every way to reach Ken. It opens out of the
// iPhone's screen (`from`: the screen's rect, so it grows from the phone).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { BEST_WORK } from '../../data/bestWork.js';
import { BEST_WORK_ID, getProjectById, projects } from '../../data/projects.js';
import { CLOUDINARY_VIDEOS, MOTION_REEL_VIDEO_KEYS } from '../../data/cloudinaryVideos.js';
import ASSETS from '../../data/publicAssets.json';
import { EMAIL, WHATSAPP } from '../Brief/briefData.js';
import { track } from '../../utils/track.js';
import styles from './WorkFeed.module.css';

const HELLO = encodeURIComponent('Hey Ken, I saw your portfolio. Let’s talk.');
const WA = `https://wa.me/${WHATSAPP}?text=${HELLO}`;
const MAIL = `mailto:${EMAIL}?subject=${encodeURIComponent('Hello from your portfolio')}`;
const MAX = 8;

const img = (src, alt = '') => ({ type: 'img', src, alt });
const vid = (key) => (CLOUDINARY_VIDEOS[key] ? { type: 'video', src: CLOUDINARY_VIDEOS[key] } : null);

const IN_BEST = new Set(BEST_WORK.flatMap((b) => b.pieces.map((x) => x.src)));
const SKIP = /(brain|\/cover\.|\/thumb\.|\/logo\.|mood_board|grid)/i;

/** A project's own files (the real list, src/data/publicAssets.json), one from
 *  each of its folders in turn so a card shows its range, Best Work's aside. */
function filesOf(folder) {
  const root = `/assets/projects/${folder}/`;
  const groups = new Map();
  for (const a of ASSETS) {
    if (!a.startsWith(root) || SKIP.test(a) || IN_BEST.has(a) || !/\.(png|jpe?g|webp|mp4)$/i.test(a)) continue;
    const g = a.slice(root.length).split('/')[0];
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(a);
  }
  const lists = [...groups.values()];
  const out = [];
  for (let i = 0; out.length < MAX && lists.some((l) => l[i]); i += 1) lists.forEach((l) => l[i] && out.push(l[i]));
  return out.slice(0, MAX);
}

/** The pieces shown for a project (not Best Work, which has its own). */
function piecesFor(p) {
  if (p.campaignIds) {
    // The studio projects: the campaigns' pieces in turn, the opening film first.
    const lists = p.campaignIds.map((id) => filesOf(`02-studio/${id}`));
    const out = p.reel ? [vid('opening-film')].filter(Boolean) : p.loop ? [{ type: 'video', src: p.loop }] : [];
    for (let i = 0; out.length < MAX && lists.some((l) => l[i]); i += 1) lists.forEach((l) => l[i] && out.push(img(l[i], p.name)));
    return out.slice(0, MAX);
  }
  if (p.folder === '04-lebron-nike') return [vid('lebron-nike-concept'), img(p.cover, p.name)].filter(Boolean);
  if (p.folder === '09-motion') return MOTION_REEL_VIDEO_KEYS.slice(0, 6).map(vid).filter(Boolean);
  const files = filesOf(p.folder);
  return (files.length ? files : [p.cover]).map((x) => (/\.mp4$/i.test(x) ? { type: 'video', src: x } : img(x, p.name)));
}

function buildCards() {
  const best = BEST_WORK.map((b, i) => ({
    key: `best-${i}`,
    title: b.title,
    meta: `${b.kind} · ${b.client}`,
    line: b.line,
    pieces: b.pieces.map((x) => img(x.src, x.alt)),
    slug: getProjectById(b.projectId)?.slug,
  }));
  const rest = projects
    .filter((p) => p.id !== BEST_WORK_ID)
    .map((p) => ({
      key: p.slug,
      title: p.name,
      meta: `${p.category} · ${p.year}`,
      line: p.description && p.description !== '[ placeholder ]' ? p.description : '',
      pieces: piecesFor(p),
      slug: p.slug,
    }))
    .filter((c) => c.pieces.length);
  return [...best, ...rest];
}

function Piece({ piece, live, near }) {
  const ref = useRef(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (live) v.play?.().catch(() => {});
    else v.pause?.();
  }, [live]);
  if (!near) return <div className={styles.piece} />;
  if (piece.type === 'video') {
    return (
      <div className={styles.piece}>
        <video ref={ref} className={styles.media} src={piece.src} poster={piece.src.startsWith('/assets/videos/') ? piece.src.replace(/\.mp4$/, '.jpg') : undefined} muted loop playsInline preload="metadata" aria-label="Video" />
      </div>
    );
  }
  return (
    <div className={styles.piece}>
      <img className={styles.backdrop} src={piece.src} alt="" aria-hidden draggable={false} />
      <img className={styles.media} src={piece.src} alt={piece.alt} draggable={false} decoding="async" />
    </div>
  );
}

function Card({ card, index, active, near, onNextCard, first }) {
  const strip = useRef(null);
  const [at, setAt] = useState(0);
  const n = card.pieces.length;
  const go = (i) => {
    const s = strip.current;
    if (!s) return;
    s.scrollTo({ left: i * s.clientWidth, behavior: 'smooth' });
  };
  const onTap = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const back = e.clientX - r.left < r.width * 0.3;
    if (back) go(Math.max(0, at - 1));
    else if (at < n - 1) go(at + 1);
    else onNextCard(index);
  };
  return (
    <section className={styles.card} data-index={index} aria-label={card.title}>
      <div
        ref={strip}
        className={styles.strip}
        onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        onClick={onTap}
      >
        {card.pieces.map((p, i) => (
          <Piece key={p.src + i} piece={p} live={active && i === at} near={near && Math.abs(i - at) <= 1} />
        ))}
      </div>
      {n > 1 && (
        <div className={styles.segs} aria-hidden>
          {card.pieces.map((p, i) => (
            <i key={p.src + i} className={i <= at ? styles.segOn : ''} />
          ))}
        </div>
      )}
      <div className={styles.caption}>
        <p className={styles.meta}>{card.meta}</p>
        <h2 className={styles.title}>{card.title}</h2>
        {card.line && <p className={styles.line}>{card.line}</p>}
        {n > 1 && <p className={styles.count}>{at + 1} / {n} · tap for more</p>}
      </div>
      {first && <SwipeHint />}
    </section>
  );
}

function SwipeHint() {
  return (
    <div className={styles.hint} aria-hidden>
      <span className={styles.hintArrow} />
      Swipe up for the next one
    </div>
  );
}

function End({ onMore, onStory }) {
  const share = async () => {
    const url = `${window.location.origin}/`;
    track('send_link', { from: 'feed' });
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Kenneth Nathanael, Designer', url });
        return;
      }
    } catch {
      return;
    }
    window.location.href = `mailto:?subject=${encodeURIComponent('Kenneth Nathanael, Designer')}&body=${encodeURIComponent(url)}`;
  };
  return (
    <section className={`${styles.card} ${styles.end}`} aria-label="Get in touch">
      <div className={styles.endInner}>
        <p className={styles.meta}>Kenneth Nathanael · Designer</p>
        <h2 className={styles.endTitle}>Like what you saw?</h2>
        <p className={styles.endLine}>I'm a design lead with 10+ years in brand, campaigns, motion and UI. Message me and I'll reply.</p>
        <a className={styles.primary} href={WA} target="_blank" rel="noreferrer">
          Message me on WhatsApp
        </a>
        <div className={styles.row}>
          <a className={styles.secondary} href={MAIL}>
            Email
          </a>
          <a className={styles.secondary} href="/Kenneth-Nathanael-Resume.pdf" target="_blank" rel="noreferrer">
            Resume
          </a>
          <button type="button" className={styles.secondary} onClick={share}>
            Send to my laptop
          </button>
        </div>
        <div className={styles.row}>
          <button type="button" className={styles.ghost} onClick={onMore}>
            Play with the iPhone
          </button>
          <button type="button" className={styles.ghost} onClick={onStory}>
            Watch the story again
          </button>
        </div>
      </div>
    </section>
  );
}

let lastCard = 0; // survives the feed unmounting (a visit to the iPhone)

export default function WorkFeed({ from, onMore, onStory }) {
  const cards = useMemo(buildCards, []);
  const scroller = useRef(null);
  const [active, setActive] = useState(0);
  const [menu, setMenu] = useState(false);
  const total = cards.length;
  // Back to the feed (from the iPhone, say): where they were, not card one.
  useEffect(() => {
    const s = scroller.current;
    if (s && !from && lastCard > 0) s.scrollTop = lastCard * s.clientHeight;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onScroll = useCallback(() => {
    const s = scroller.current;
    if (!s) return;
    const i = Math.round(s.scrollTop / s.clientHeight);
    lastCard = i;
    setActive((cur) => (cur === i ? cur : i));
  }, []);
  useEffect(() => {
    const c = cards[active];
    if (c) track('feed_view', { card: c.key, index: active });
    else if (active === total) track('feed_end');
  }, [active, cards, total]);

  const next = (i) => scroller.current?.scrollTo({ top: (i + 1) * scroller.current.clientHeight, behavior: 'smooth' });

  // Grows out of the phone's screen: a clip from its rect to the whole screen.
  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
  const clipFrom = from
    ? `inset(${from.top}px ${vw - from.left - from.width}px ${vh - from.top - from.height}px ${from.left}px round ${from.radius}px)`
    : 'inset(0px 0px 0px 0px round 0px)';

  return (
    <motion.div
      className={styles.feed}
      initial={{ clipPath: clipFrom, opacity: from ? 1 : 0 }}
      animate={{ clipPath: 'inset(0px 0px 0px 0px round 0px)', opacity: 1 }}
      transition={{ duration: from ? 0.75 : 0.35, ease: [0.32, 0.72, 0, 1] }}
    >
      <div ref={scroller} className={styles.scroller} onScroll={onScroll}>
        {cards.map((c, i) => (
          <Card key={c.key} card={c} index={i} active={i === active} near={Math.abs(i - active) <= 1} onNextCard={next} first={i === 0 && active === 0} />
        ))}
        <End onMore={onMore} onStory={onStory} />
      </div>
      <header className={styles.top}>
        <span className={styles.who}>
          <b>Kenneth Nathanael</b>
          <span>Designer · brands, campaigns, events</span>
        </span>
        {/* Every way to reach Ken, from any card (not only the last). */}
        <button type="button" className={styles.hi} aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
          <i aria-hidden />
          Say hi
        </button>
      </header>
      {menu && (
        <>
          <button type="button" className={styles.menuScrim} aria-label="Close" onClick={() => setMenu(false)} />
          <nav className={styles.menu} aria-label="Contact">
            <a href={WA} target="_blank" rel="noreferrer" onClick={() => setMenu(false)}>WhatsApp</a>
            <a href={MAIL} onClick={() => setMenu(false)}>Email</a>
            <a href="/Kenneth-Nathanael-Resume.pdf" target="_blank" rel="noreferrer" onClick={() => setMenu(false)}>Resume</a>
          </nav>
        </>
      )}
      <div className={styles.progress} aria-hidden>
        <i style={{ transform: `scaleY(${Math.min(1, (active + 1) / (total + 1))})` }} />
      </div>
    </motion.div>
  );
}
