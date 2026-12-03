import { assetExists } from '../utils/publicAssets.js';
import { SIDEBAR_TAG_MAP } from './tags.js';
import { filterProjects } from '../utils/projectFilters.js';

// The first three are Ken's three (src/data/services.js), as everywhere else.
export const FINDER_CATEGORIES = [
  { id: 'all', label: 'All Projects' },
  { id: 'brand-identity', label: 'Brand' },
  { id: 'campaigns', label: 'Campaigns' },
  { id: 'motion', label: 'Motion' },
  { id: 'ui-ux', label: 'UI/UX' },
  { id: 'print-packaging', label: 'Print & Packaging' },
  { id: 'concept', label: 'Concept Work' },
];

export const BEST_WORK_ID = 10;

export const projects = [
  {
    // Not a client: the pieces to see first, from every project (bestWork.js).
    // It leads the Portfolio and opens with it.
    id: BEST_WORK_ID,
    slug: 'best-work',
    name: 'Best Work',
    category: 'Selected work',
    client: 'Picked from every project',
    year: '2026',
    folder: '00-best-work',
    logo: '/assets/projects/02-studio/01-momentum-2026/02.jpg',
    cover: '/assets/projects/02-studio/01-momentum-2026/02.jpg',
    tags: ['branding', 'campaign', 'print', 'illustration'],
    description: 'Five ideas I would show you first: an event identity, an illustration system, a series for Aloft, a poster and a set of invitations. Each one opens the project it comes from.',
    dateModified: '2026-11-11',
  },
  {
    id: 1,
    slug: 'fluid-ai',
    name: 'Fluid AI',
    category: 'Brand Identity + UI',
    client: 'Tandem Digital',
    year: '2023',
    folder: '01-fluidai',
    logo: '/assets/projects/01-fluidai/cover.jpg',
    cover: '/assets/projects/01-fluidai/thumb.jpg',
    tags: ['branding', 'ui-ux', 'motion', 'campaign'],
    description:
      'Two years as the designer on Fluid AI, a Web3 liquidity platform, through Tandem Digital. Logo, type and colour first, then the product screens, infographics, social posts and merch.',
    dateModified: '2023-09-15',
  },
  // Ken's in-house studio work (Dec 2023 - now), split by kind of work.
  // The company is never named (Dec 2026): Ken still works there. Every logo
  // and web address in these files is blurred or set as a LOGO placeholder.
  {
    id: 2,
    slug: 'brand-work',
    name: 'Brand Work',
    category: 'Brand Identity',
    client: 'In-house, global IT services company',
    year: '2025',
    folder: '02-studio-brand',
    campaignIds: ['11-branding', '08-amgen-partnership'],
    loop: '/assets/videos/brand-work-loop.mp4', // the first frame in the phone's feed
    logo: '/assets/projects/02-studio/11-branding/cover.jpg',
    cover: '/assets/projects/02-studio/11-branding/cover.jpg',
    tags: ['branding', 'print', 'events'],
    description:
      'Brand rollout for a global IT services company after its rebrand: stationery, office walls and signage in India and the US, and partner lockups.',
    dateModified: '2025-06-01',
  },
  {
    id: 11,
    slug: 'creative-work',
    name: 'Creative Work',
    category: 'Events + Invitations',
    client: 'In-house, global IT services company',
    year: '2026',
    folder: '02-studio-creative',
    campaignIds: ['01-momentum-2026', '10-events', '12-internal-social', '13-others'],
    reel: true,
    logo: '/assets/projects/02-studio/01-momentum-2026/02.jpg',
    cover: '/assets/projects/02-studio/01-momentum-2026/02.jpg',
    tags: ['events', 'campaign', 'print', 'motion'],
    description:
      'An event identity for a three-day company kickoff in Miami, the films that opened it, invitations for client evenings, and event schedules and flyers.',
    dateModified: '2026-03-25',
  },
  {
    id: 12,
    slug: 'ad-campaigns',
    name: 'Ad Campaigns',
    category: 'Digital Ads',
    client: 'In-house, global IT services company',
    year: '2025',
    folder: '02-studio-ads',
    campaignIds: ['03-it-disruption', '06-digital-workplace', '07-genai', '05-agentforce'],
    loop: '/assets/videos/ad-campaigns-loop.mp4',
    logo: '/assets/projects/02-studio/03-it-disruption/01.jpg',
    cover: '/assets/projects/02-studio/03-it-disruption/01.jpg',
    tags: ['campaign', 'social', 'print'],
    description:
      'Paid campaigns for cloud, workplace and AI services: one idea per campaign, carried across LinkedIn ads, display banners, emailers and posters.',
    dateModified: '2025-09-01',
  },
  {
    id: 13,
    slug: 'social-campaigns',
    name: 'Social Campaigns',
    category: 'Social + Partner Events',
    client: 'In-house, global IT services company',
    year: '2025',
    folder: '02-studio-social',
    campaignIds: ['02-servicenow', '04-salesforce-dreamforce', '09-orbie-awards'],
    loop: '/assets/videos/social-campaigns-loop.mp4',
    logo: '/assets/projects/02-studio/02-servicenow/cover.jpg',
    cover: '/assets/projects/02-studio/02-servicenow/cover.jpg',
    tags: ['social', 'campaign', 'events'],
    description:
      'Social campaigns around partner events: ServiceNow Knowledge and its sales kickoff, Salesforce Dreamforce, and the CIO ORBIE awards.',
    dateModified: '2025-10-01',
  },
  {
    id: 3,
    slug: 'marriott',
    name: 'Marriott Hotels',
    category: 'Environmental Branding',
    client: 'Marriott / Sheraton / Aloft',
    year: '2022',
    folder: '03-marriott-aloft',
    logo: '/assets/projects/03-marriott-aloft/cover.jpg',
    cover: '/assets/projects/hero%20images/hero-mariott.jpeg',
    tags: ['branding', 'print', 'illustration', 'events'],
    description:
      'Artwork and environmental graphics for Marriott, Sheraton and Aloft properties, and the print that went with them.',
    dateModified: '2022-06-10',
  },
  {
    id: 4,
    slug: 'lebron-nike',
    // A personal concept, not client work: Ken has not worked for Nike, so
    // the name must not say Nike (the slug and folder are file names only).
    name: 'LeBron James',
    category: 'Concept Design',
    client: 'Personal Project',
    year: '2023',
    folder: '04-lebron-nike',
    logo: '/assets/projects/04-lebron-nike/cover.jpg',
    cover: '/assets/projects/hero%20images/hero-lebron-nike.jpg',
    tags: ['concept', 'ui-ux', 'branding'],
    // Ken's own words on it (Oct 2026): a practice piece, not client work.
    description:
      'A personal project, not client work and not affiliated with Nike. I redesigned the Nike app and website the way I think they could feel, built around LeBron James: his story across the top, the product in the middle of the screen where your eye lands. Made for practice, and to push how far a product page can go.',
    dateModified: '2023-04-22',
  },
  {
    id: 5,
    slug: 'social-media',
    name: 'Social Media',
    category: 'Social Media Design',
    client: 'Various',
    year: '2024',
    folder: '05-social-media',
    logo: '/assets/projects/05-social-media/cover.jpg',
    cover: '/assets/projects/hero%20images/hero-social-media.jpeg',
    tags: ['social', 'campaign', 'motion'],
    description:
      'Weekly posts, reels, ads and launch creatives for Big Mamas, Devils Row Gin, Liberty Ladders, Mistins and QMart.',
    dateModified: '2024-03-08',
  },
  {
    id: 6,
    slug: 'branding',
    // Named for the work, not the folder (audit): the brands it holds.
    name: 'Truearte, Sampoorna + Step-Set-Go',
    category: 'Brand Identity',
    client: 'Consumer brands',
    year: '2023',
    folder: '06-branding',
    logo: '/assets/projects/06-branding/cover.jpg',
    cover: '/assets/projects/hero%20images/hero-branding.jpg',
    tags: ['branding', 'print', 'illustration'],
    description:
      'Logos, packaging and campaign visuals for Sampoorna Supermarket, Step-Set-Go and Truearte.',
    dateModified: '2023-07-14',
  },
  {
    id: 7,
    slug: 'web-ui',
    name: 'TrueHerb, Big Mamas + more',
    category: 'Websites and UI',
    client: 'E-commerce and service brands',
    year: '2023',
    folder: '07-web-ui',
    logo: '/assets/projects/07-web-ui/cover.jpg',
    cover: '/assets/projects/hero%20images/hero-web-ui.jpg',
    tags: ['ui-ux', 'branding'],
    description:
      'Websites and app screens for Big Mamas, Cancelled Plans, Liberty Ladders, Tahini and TrueHerb.',
    dateModified: '2023-05-30',
  },
  {
    id: 8,
    slug: 'print-info',
    name: 'Print + Info',
    category: 'Print Design',
    client: 'Various',
    year: '2023',
    folder: '08-print-info',
    logo: '/assets/projects/08-print-info/cover.jpg',
    cover: '/assets/projects/hero%20images/hero-print-info.jpg',
    tags: ['print', 'illustration', 'branding'],
    description:
      'Covid safety graphics, infographics and print collateral for Marriott.',
    dateModified: '2023-02-18',
  },
  {
    id: 9,
    slug: 'motion',
    name: 'Motion',
    category: 'Motion Graphics',
    client: 'Various',
    year: '2023',
    folder: '09-motion',
    logo: '/assets/projects/09-motion/cover.jpg',
    cover: '/assets/projects/hero%20images/hero-motion.jpg',
    tags: ['motion', 'campaign', 'social'],
    description:
      'Motion graphics and video edits for campaigns and social, from the first idea to the final cut.',
    dateModified: '2023-10-05',
  },
];

export function getProjectById(id) {
  return projects.find((p) => p.id === id || p.id === Number(id));
}

export function getProjectBySlug(slug) {
  return projects.find((p) => p.slug === slug);
}

export function getProjectsByCategory(categoryId) {
  if (categoryId === 'all') return projects;
  const tag = SIDEBAR_TAG_MAP[categoryId];
  if (!tag) return projects;
  return filterProjects(projects, { categoryTags: [tag] });
}

export function getNextProject(currentId) {
  const idx = projects.findIndex((p) => p.id === currentId || p.id === Number(currentId));
  if (idx === -1) return projects[0];
  return projects[(idx + 1) % projects.length];
}

export function getProjectCoverUrl(project) {
  return project.cover ?? `/assets/projects/${project.folder}/cover.jpg`;
}

export function getProjectLogoUrl(project) {
  // A listed logo that is not in the repo falls back to the cover.
  return project.logo && assetExists(project.logo) !== false ? project.logo : getProjectCoverUrl(project);
}
