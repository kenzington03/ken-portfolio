import { MILESTONE_MOMENTUM_VIDEO_KEYS } from './cloudinaryVideos.js';

export const MILESTONE_BASE = '/assets/projects/02-studio';
export const MILESTONE_LOGO = null;

/** The studio's work, by kind, in this order on the page. */
export const MILESTONE_GROUPS = [
  { id: 'branding', label: 'Branding' },
  { id: 'creatives', label: 'Creatives + Events' },
  { id: 'ads', label: 'Ad Campaigns' },
  { id: 'socials', label: 'Socials' },
];

/** Campaign folders in display order, grouped (see MILESTONE_GROUPS). */
export const MILESTONE_CAMPAIGNS = [
  {
    id: '11-branding',
    group: 'branding',
    slug: '11-branding',
    label: 'Offices and stationery',
    maxImages: 13,
    maxVideos: 0,
    tags: ['branding', 'print', 'illustration'],
  },
  {
    id: '08-amgen-partnership',
    group: 'branding',
    slug: '08-amgen-partnership',
    label: 'Amgen, 35 years',
    maxImages: 2,
    maxVideos: 0,
    tags: ['campaign', 'branding', 'events'],
  },
  {
    id: '01-momentum-2026',
    group: 'creatives',
    slug: '01-momentum-2026',
    label: 'Momentum 2026, the kickoff',
    maxImages: 4,
    videoKeys: MILESTONE_MOMENTUM_VIDEO_KEYS,
    tags: ['campaign', 'events', 'motion', 'print'],
  },
  {
    id: '10-events',
    group: 'creatives',
    slug: '10-events',
    label: 'Event schedules and booths',
    maxImages: 3,
    maxVideos: 0,
    tags: ['events', 'print', 'branding'],
  },
  {
    id: '12-internal-social',
    group: 'creatives',
    slug: '12-internal-social',
    label: 'Invitations',
    maxImages: 6,
    maxVideos: 0,
    tags: ['social', 'campaign', 'branding'],
  },
  {
    id: '13-others',
    group: 'creatives',
    slug: '13-others',
    label: 'Flyers and posters',
    maxImages: 5,
    maxVideos: 0,
    tags: ['campaign', 'print', 'social'],
  },
  {
    id: '03-it-disruption',
    group: 'ads',
    slug: '03-it-disruption',
    label: 'Downtime, redefined',
    maxImages: 7,
    maxVideos: 0,
    tags: ['campaign', 'social', 'print'],
  },
  {
    id: '06-digital-workplace',
    group: 'ads',
    slug: '06-digital-workplace',
    label: 'Digital Workplace',
    maxImages: 4,
    maxVideos: 0,
    tags: ['campaign', 'print', 'social'],
  },
  {
    id: '07-genai',
    group: 'ads',
    slug: '07-genai',
    label: 'GenAI emailers',
    maxImages: 2,
    maxVideos: 0,
    tags: ['campaign', 'social', 'motion'],
  },
  {
    id: '05-agentforce',
    group: 'ads',
    slug: '05-agentforce',
    label: 'Agentforce',
    maxImages: 2,
    maxVideos: 0,
    tags: ['campaign', 'social'],
  },
  {
    id: '02-servicenow',
    group: 'socials',
    slug: '02-servicenow',
    label: 'ServiceNow events',
    maxImages: 16,
    tags: ['campaign', 'social', 'motion', 'print'],
  },
  {
    id: '04-salesforce-dreamforce',
    group: 'socials',
    slug: '04-salesforce-dreamforce',
    label: 'Salesforce Dreamforce',
    maxImages: 5,
    maxVideos: 0,
    tags: ['campaign', 'events', 'social'],
  },
  {
    id: '09-orbie-awards',
    group: 'socials',
    slug: '09-orbie-awards',
    label: 'CIO ORBIE awards',
    maxImages: 8,
    maxVideos: 0,
    tags: ['campaign', 'events', 'branding'],
  },
];

export const MILESTONE_VIDEO_REEL = {
  id: 'video-reel',
  label: 'Videos',
  path: 'videos',
  flatMax: 30,
};

/** Nav: one tab per kind of work (it lands on that kind's first campaign),
 *  then the films. */
export function getMilestoneNavSections(campaigns, videoReelGroups) {
  const sections = [];
  MILESTONE_GROUPS.forEach((g) => {
    const first = campaigns.find((c) => c.group === g.id);
    if (first) sections.push({ id: first.id, label: g.label });
  });
  if (videoReelGroups.some((x) => x.videos.length > 0)) sections.push({ id: MILESTONE_VIDEO_REEL.id, label: MILESTONE_VIDEO_REEL.label });
  return sections;
}

/** The label of the group a campaign opens, or null if it is not the first. */
export function groupStartingAt(campaigns, i) {
  const g = campaigns[i]?.group;
  if (!g || campaigns[i - 1]?.group === g) return null;
  return MILESTONE_GROUPS.find((x) => x.id === g)?.label ?? null;
}
