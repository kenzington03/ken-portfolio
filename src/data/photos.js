import { BEST_WORK } from './bestWork.js';
import { getProjectById, getProjectCoverUrl, projects } from './projects.js';

/* The Photos app (iPhone and Mac): Ken himself, and the work.

   Ken's own photos go in public/assets/me/photos/ and are listed here, newest
   first: { src, caption, place, date }. Captions are short, in his voice. */
export const KEN_PHOTOS = [
  { src: '/assets/profile/ken.jpg', caption: 'Hi, I’m Ken', place: 'Hyderabad', date: '2026' },
  // (drawn, cut out: a warm paper behind them, the head in the square)
  { src: '/assets/hero/art/ken-dribble.webp', caption: 'Me, drawn for this site, on court', place: 'Ken’s OS', date: '2026', pos: '50% 8%', bg: '#efe8da' },
  { src: '/assets/hero/art/ken.webp', caption: 'Me again, laptop under one arm', place: 'Ken’s OS', date: '2026', pos: '50% 6%', bg: '#e6ecf2' },
];

const kenItems = KEN_PHOTOS.map((p, i) => ({
  id: `ken-${i}`,
  src: p.src,
  alt: p.caption,
  caption: p.caption,
  sub: [p.place, p.date].filter(Boolean).join(' · '),
  share: p.src,
  pos: p.pos,
  bg: p.bg,
}));

const workItems = (() => {
  const out = [];
  BEST_WORK.forEach((b) => {
    const p = getProjectById(b.projectId);
    b.pieces.forEach((pc) => out.push({ src: pc.src, alt: pc.alt, project: p }));
  });
  projects.forEach((p) => out.push({ src: getProjectCoverUrl(p), alt: p.name, project: p }));
  const seen = new Set();
  return out
    .filter((i) => i.src && (seen.has(i.src) ? false : seen.add(i.src)))
    .map((i, n) => ({
      id: `work-${n}`,
      src: i.src,
      alt: i.alt,
      caption: i.project?.name || 'Ken’s work',
      sub: i.project ? [i.project.client, i.project.year].filter(Boolean).join(' · ') : '',
      project: i.project ? { id: i.project.id, slug: i.project.slug, name: i.project.name } : null,
      share: i.project ? `/work/${i.project.slug}` : i.src,
    }));
})();

/** The albums, in the order the app shows them. */
export const PHOTO_ALBUMS = [
  { id: 'ken', label: 'Ken', items: kenItems },
  { id: 'work', label: 'Work', items: workItems },
];
