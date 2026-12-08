import { BEST_WORK } from './bestWork.js';
import { getProjectById, getProjectCoverUrl, projects } from './projects.js';

/* The Photos app (iPhone and Mac): Ken himself, and the work.

   Ken's own photos and videos live in public/assets/me/photos/, made small
   from the originals in Photos/ (kept out of git): a square thumbnail for the
   grid (-t.webp), the photo at 1600px for the viewer, a 720p clip for a video.
   No metadata (no GPS) survives the conversion. Newest first. */
export const KEN_PHOTOS = [
  { src: '/assets/me/photos/ken-15.webp', thumb: '/assets/me/photos/ken-15-t.webp', caption: 'Lift selfie', date: '2026' },
  { src: '/assets/me/photos/ken-34.webp', thumb: '/assets/me/photos/ken-34-t.webp', caption: 'Caught on Instax', date: '2026' },
  { src: '/assets/me/photos/ken-33.webp', thumb: '/assets/me/photos/ken-33-t.webp', caption: 'Dressed up for the night', date: '2026' },
  { src: '/assets/me/photos/ken-12.webp', thumb: '/assets/me/photos/ken-12-t.webp', caption: 'Late night with a friend', date: '2026' },
  { src: '/assets/me/photos/v-kandura.webp', thumb: '/assets/me/photos/v-kandura-t.webp', video: '/assets/me/photos/v-kandura.mp4', caption: 'Kandura, car door, a little dance', date: '2026' },
  { src: '/assets/me/photos/ken-04.webp', thumb: '/assets/me/photos/ken-04-t.webp', caption: 'The whole squad, after a night game', date: '2026', court: true },
  { src: '/assets/me/photos/ken-25.webp', thumb: '/assets/me/photos/ken-25-t.webp', caption: 'We won the cup', date: '2026', court: true },
  { src: '/assets/me/photos/ken-11.webp', thumb: '/assets/me/photos/ken-11-t.webp', caption: 'Medals on, ball in hand', date: '2026', court: true },
  { src: '/assets/me/photos/ken-10.webp', thumb: '/assets/me/photos/ken-10-t.webp', caption: 'Thumbs up, thumbs down', date: '2026' },
  { src: '/assets/me/photos/ken-09.webp', thumb: '/assets/me/photos/ken-09-t.webp', caption: 'Hoodie season', date: '2025' },
  { src: '/assets/me/photos/ken-17.webp', thumb: '/assets/me/photos/ken-17-t.webp', caption: 'Wandering old streets', date: '2025' },
  { src: '/assets/me/photos/ken-21.webp', thumb: '/assets/me/photos/ken-21-t.webp', caption: 'Desert sunset', date: '2025' },
  { src: '/assets/me/photos/ken-16.webp', thumb: '/assets/me/photos/ken-16-t.webp', caption: 'Three friends, one selfie', date: '2025' },
  { src: '/assets/me/photos/ken-06.webp', thumb: '/assets/me/photos/ken-06-t.webp', caption: 'Suited up for an event', date: '2023' },
  { src: '/assets/me/photos/ken-13.webp', thumb: '/assets/me/photos/ken-13-t.webp', caption: 'Golden hour', date: '2023' },
  { src: '/assets/me/photos/ken-07.webp', thumb: '/assets/me/photos/ken-07-t.webp', caption: 'Night out', date: '2023' },
  { src: '/assets/me/photos/ken-29.webp', thumb: '/assets/me/photos/ken-29-t.webp', caption: 'Court, ball, me', date: '2023', court: true },
  { src: '/assets/me/photos/ken-28.webp', thumb: '/assets/me/photos/ken-28-t.webp', caption: 'Coffee in the dark', date: '2023' },
  { src: '/assets/me/photos/ken-26.webp', thumb: '/assets/me/photos/ken-26-t.webp', caption: 'By the sea', date: '2023' },
  { src: '/assets/me/photos/ken-02.webp', thumb: '/assets/me/photos/ken-02-t.webp', caption: 'Family, all in white', date: '2023' },
  { src: '/assets/me/photos/ken-03.webp', thumb: '/assets/me/photos/ken-03-t.webp', caption: 'Family day, balloons included', date: '2023' },
  { src: '/assets/me/photos/ken-24.webp', thumb: '/assets/me/photos/ken-24-t.webp', caption: 'Hotel mirror', date: '2023' },
  { src: '/assets/me/photos/ken-22.webp', thumb: '/assets/me/photos/ken-22-t.webp', caption: 'Canopy walk', date: '2023' },
  { src: '/assets/me/photos/ken-19.webp', thumb: '/assets/me/photos/ken-19-t.webp', caption: 'Party mode', date: '2023' },
  { src: '/assets/me/photos/ken-08.webp', thumb: '/assets/me/photos/ken-08-t.webp', caption: 'Gym check-in', date: '2023' },
  { src: '/assets/me/photos/ken-05.webp', thumb: '/assets/me/photos/ken-05-t.webp', caption: 'Sunday ball with the crew', date: '2022', court: true },
  { src: '/assets/me/photos/ken-30.webp', thumb: '/assets/me/photos/ken-30-t.webp', caption: 'Glasses on', date: '2022' },
  { src: '/assets/me/photos/ken-27.webp', thumb: '/assets/me/photos/ken-27-t.webp', caption: 'A good handshake', date: '2022' },
  { src: '/assets/me/photos/v-nerf.webp', thumb: '/assets/me/photos/v-nerf-t.webp', video: '/assets/me/photos/v-nerf.mp4', caption: 'Nerf war at home', date: '2022' },
  { src: '/assets/me/photos/ken-32.webp', thumb: '/assets/me/photos/ken-32-t.webp', caption: 'Couple of beers', date: '2022' },
  { src: '/assets/me/photos/ken-23.webp', thumb: '/assets/me/photos/ken-23-t.webp', caption: 'Handstand at sunset', date: '2022' },
  { src: '/assets/me/photos/ken-20.webp', thumb: '/assets/me/photos/ken-20-t.webp', caption: 'Airborne', date: '2022' },
  { src: '/assets/me/photos/v-court-night.webp', thumb: '/assets/me/photos/v-court-night-t.webp', video: '/assets/me/photos/v-court-night.mp4', caption: 'Post-game, still breathing', date: '2021', court: true },
  { src: '/assets/me/photos/ken-01.webp', thumb: '/assets/me/photos/ken-01-t.webp', caption: 'Me, as a vector', date: '2021' },
  { src: '/assets/me/photos/ken-18.webp', thumb: '/assets/me/photos/ken-18-t.webp', caption: 'Suit, city lights', date: '2020' },
  { src: '/assets/me/photos/ken-14.webp', thumb: '/assets/me/photos/ken-14-t.webp', caption: 'Arms crossed, as one does', date: '2020' },
  { src: '/assets/me/photos/ken-31.webp', thumb: '/assets/me/photos/ken-31-t.webp', caption: 'Team games, with rope', date: '2019' },
];

const kenItems = KEN_PHOTOS.map((p, i) => ({
  id: `ken-${i}`,
  src: p.src,
  thumb: p.thumb,
  video: p.video,
  alt: p.caption,
  caption: p.caption,
  sub: p.date,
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
