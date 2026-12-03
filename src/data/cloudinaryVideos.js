/** Cloudinary-hosted portfolio videos (keys → full URLs). */
export const CLOUDINARY_VIDEOS = {
  // Trimmed copies (Dec 2026): the intro and end cards that carried the
  // company's logo are cut. Films with the logo all the way through are off
  // the site.
  'opening-film': '/assets/videos/opening-film.mp4',
  'github-copilot': '/assets/videos/github-copilot.mp4',
  'github-copilot-2': '/assets/videos/github-copilot-2.mp4',
  'payments-demo': '/assets/videos/payments-demo.mp4',
  kayak:
    'https://res.cloudinary.com/dr3fkzgm5/video/upload/q_auto/f_auto/v1780842154/kayak_kpxuu6.mp4',
  'fluid-animation-study':
    'https://res.cloudinary.com/dr3fkzgm5/video/upload/q_auto/f_auto/v1780842116/fluid-animation-study_zx25xd.mp4',
  'lebron-nike-concept':
    'https://res.cloudinary.com/dr3fkzgm5/video/upload/q_auto/f_auto/v1780841893/lebron-nike-website-concept_xcoubq.mp4',
};

const LOCAL_POSTERS = {
  'opening-film': '/assets/videos/opening-film.jpg',
  'github-copilot': '/assets/videos/github-copilot.jpg',
  'github-copilot-2': '/assets/videos/github-copilot-2.jpg',
  'payments-demo': '/assets/videos/payments-demo.jpg',
};

export const FEATURED_VIDEO_KEYS = ['opening-film', 'kayak'];

/** The kickoff event's opening film. */
export const MILESTONE_MOMENTUM_VIDEO_KEYS = ['opening-film'];

export const MILESTONE_SERVICENOW_VIDEO_KEYS = [];

/** Studio video reel: product and campaign films. */
export const MILESTONE_REEL_VIDEO_KEYS = ['kayak', 'github-copilot', 'payments-demo', 'github-copilot-2'];

/** 09-motion project, full reel, featured first. */
export const MOTION_REEL_VIDEO_KEYS = [
  'opening-film',
  'kayak',
  'github-copilot',
  'payments-demo',
  'github-copilot-2',
  'fluid-animation-study',
  'lebron-nike-concept',
];

export const FLUID_AI_VIDEO_KEYS = ['fluid-animation-study'];
export const LEBRON_VIDEO_KEYS = ['lebron-nike-concept'];

/** Generate Cloudinary first-frame poster from a video URL. */
export function getCloudinaryPoster(videoUrl) {
  if (!videoUrl?.includes('res.cloudinary.com') || !videoUrl.includes('/video/upload/')) {
    return null;
  }
  return videoUrl
    .replace('/video/upload/', '/video/upload/so_0,')
    .replace(/f_auto/, 'f_jpg')
    .replace(/\.mp4(\?.*)?$/, '.jpg');
}

export function isVideoKey(value) {
  return typeof value === 'string' && Object.hasOwn(CLOUDINARY_VIDEOS, value);
}

export function buildVideoEntry(key, overrides = {}) {
  const src = CLOUDINARY_VIDEOS[key];
  if (!src) return null;
  return {
    key,
    src,
    poster: overrides.poster ?? LOCAL_POSTERS[key] ?? getCloudinaryPoster(src) ?? null,
    featured: overrides.featured ?? FEATURED_VIDEO_KEYS.includes(key),
  };
}

/** Resolve an array of Cloudinary keys (or raw URLs) into video objects. */
export function resolveVideoKeys(keys = []) {
  return keys
    .map((entry) => {
      if (typeof entry === 'string') {
        if (isVideoKey(entry)) return buildVideoEntry(entry);
        if (entry.startsWith('http') || entry.startsWith('/')) {
          return {
            src: entry,
            poster: getCloudinaryPoster(entry),
            featured: false,
            key: null,
          };
        }
        return null;
      }
      if (entry?.key) return buildVideoEntry(entry.key, entry);
      if (entry?.src) {
        return {
          src: entry.src,
          poster: entry.poster ?? getCloudinaryPoster(entry.src) ?? null,
          featured: Boolean(entry.featured),
          key: entry.key ?? null,
        };
      }
      return null;
    })
    .filter(Boolean);
}
