import { BEST_WORK } from './bestWork.js';
import { getProjectById, getProjectCoverUrl, projects } from './projects.js';

/* The Photos app (iPhone and Mac): Ken himself, and the work.

   Ken's own photos and videos live in public/assets/me/photos/, made small
   from the originals in Photos/ (kept out of git): a square thumbnail for the
   grid (-t.webp), the photo at 1600px for the viewer, a 720p clip for a video.
   No metadata (no GPS) survives the conversion. Newest first. Nothing is
   written on them in the app (Ken's call): `alt` is for screen readers. */
export const KEN_PHOTOS = [
  { src: '/assets/me/photos/ken-33.webp', thumb: '/assets/me/photos/ken-33-t.webp', alt: 'Dressed up for the night' },
  { src: '/assets/me/photos/ken-12.webp', thumb: '/assets/me/photos/ken-12-t.webp', alt: 'Late night with a friend' },
  { src: '/assets/me/photos/v-kandura.webp', thumb: '/assets/me/photos/v-kandura-t.webp', video: '/assets/me/photos/v-kandura.mp4', alt: 'Kandura, car door, a little dance' },
  { src: '/assets/me/photos/ken-04.webp', thumb: '/assets/me/photos/ken-04-t.webp', alt: 'The whole squad, after a night game', court: true },
  { src: '/assets/me/photos/ken-25.webp', thumb: '/assets/me/photos/ken-25-t.webp', alt: 'We won the cup', court: true },
  { src: '/assets/me/photos/ken-11.webp', thumb: '/assets/me/photos/ken-11-t.webp', alt: 'Medals on, ball in hand', court: true },
  { src: '/assets/me/photos/ken-10.webp', thumb: '/assets/me/photos/ken-10-t.webp', alt: 'Thumbs up, thumbs down' },
  { src: '/assets/me/photos/ken-09.webp', thumb: '/assets/me/photos/ken-09-t.webp', alt: 'Hoodie season' },
  { src: '/assets/me/photos/ken-17.webp', thumb: '/assets/me/photos/ken-17-t.webp', alt: 'Wandering old streets' },
  { src: '/assets/me/photos/ken-21.webp', thumb: '/assets/me/photos/ken-21-t.webp', alt: 'Desert sunset' },
  { src: '/assets/me/photos/ken-16.webp', thumb: '/assets/me/photos/ken-16-t.webp', alt: 'Three friends, one selfie' },
  { src: '/assets/me/photos/ken-06.webp', thumb: '/assets/me/photos/ken-06-t.webp', alt: 'Suited up for an event' },
  { src: '/assets/me/photos/ken-13.webp', thumb: '/assets/me/photos/ken-13-t.webp', alt: 'Golden hour' },
  { src: '/assets/me/photos/ken-07.webp', thumb: '/assets/me/photos/ken-07-t.webp', alt: 'Night out' },
  { src: '/assets/me/photos/ken-29.webp', thumb: '/assets/me/photos/ken-29-t.webp', alt: 'Court, ball, me', court: true },
  { src: '/assets/me/photos/ken-26.webp', thumb: '/assets/me/photos/ken-26-t.webp', alt: 'By the sea' },
  { src: '/assets/me/photos/ken-02.webp', thumb: '/assets/me/photos/ken-02-t.webp', alt: 'Family, all in white' },
  { src: '/assets/me/photos/ken-03.webp', thumb: '/assets/me/photos/ken-03-t.webp', alt: 'Family day, balloons included' },
  { src: '/assets/me/photos/ken-22.webp', thumb: '/assets/me/photos/ken-22-t.webp', alt: 'Canopy walk' },
  { src: '/assets/me/photos/ken-08.webp', thumb: '/assets/me/photos/ken-08-t.webp', alt: 'Gym check-in' },
  { src: '/assets/me/photos/ken-05.webp', thumb: '/assets/me/photos/ken-05-t.webp', alt: 'Sunday ball with the crew', court: true },
  { src: '/assets/me/photos/ken-30.webp', thumb: '/assets/me/photos/ken-30-t.webp', alt: 'Glasses on' },
  { src: '/assets/me/photos/ken-27.webp', thumb: '/assets/me/photos/ken-27-t.webp', alt: 'A good handshake' },
  { src: '/assets/me/photos/v-nerf.webp', thumb: '/assets/me/photos/v-nerf-t.webp', video: '/assets/me/photos/v-nerf.mp4', alt: 'Nerf war at home' },
  { src: '/assets/me/photos/ken-23.webp', thumb: '/assets/me/photos/ken-23-t.webp', alt: 'Handstand at sunset' },
  { src: '/assets/me/photos/ken-20.webp', thumb: '/assets/me/photos/ken-20-t.webp', alt: 'Airborne' },
  { src: '/assets/me/photos/v-court-night.webp', thumb: '/assets/me/photos/v-court-night-t.webp', video: '/assets/me/photos/v-court-night.mp4', alt: 'Post-game, still breathing', court: true },
  { src: '/assets/me/photos/ken-01.webp', thumb: '/assets/me/photos/ken-01-t.webp', alt: 'Me, as a vector' },
  { src: '/assets/me/photos/ken-18.webp', thumb: '/assets/me/photos/ken-18-t.webp', alt: 'Suit, city lights' },
  { src: '/assets/me/photos/ken-14.webp', thumb: '/assets/me/photos/ken-14-t.webp', alt: 'Arms crossed, as one does' },
  { src: '/assets/me/photos/ken-31.webp', thumb: '/assets/me/photos/ken-31-t.webp', alt: 'Team games, with rope' },
];

const kenItems = KEN_PHOTOS.map((p, i) => ({
  id: `ken-${i}`,
  src: p.src,
  thumb: p.thumb,
  video: p.video,
  alt: p.alt, // read by screen readers only: no captions, no dates on screen
  caption: '',
  sub: '',
  share: p.video || p.src,
  court: !!p.court,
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
  { id: 'court', label: 'On court', items: kenItems.filter((p) => p.court) },
  { id: 'work', label: 'Work', items: workItems },
];
