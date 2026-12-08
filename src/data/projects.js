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
    short: 'Best Work', // its label as an app on the phone
    name: 'Best Work',
    category: 'Selected work',
    client: 'Picked from every project',
    year: '2026',
    folder: '00-best-work',
    logo: '/assets/projects/13-literaly-animals/01.jpg',
    cover: '/assets/projects/13-literaly-animals/01.jpg',
    tags: ['branding', 'campaign', 'print', 'illustration'],
    description: 'The ideas I would show you first: an event identity, animal sayings taken literally, as cut-and-paste posters, music artwork for hotels, a poster, invitations, a series of glowing posters and an illustration system. Each one opens the project it comes from.',
    dateModified: '2026-11-11',
  },
  // The fun side (Dec 2026: the work read as too corporate): the site
  // itself, and a poster series in gradients. Both self-initiated.
  {
    id: 15,
    slug: 'kens-os',
    short: "Ken's OS", // its label as an app on the phone
    name: "Ken's OS",
    category: 'Website + Interaction Design',
    client: 'Personal project',
    year: '2026',
    folder: '12-kens-os',
    logo: '/assets/projects/12-kens-os/cover.jpg',
    cover: '/assets/projects/12-kens-os/cover.jpg',
    tags: ['ui-ux', 'motion', 'illustration'],
    description:
      'This website. A portfolio you play with: a poster that turns into a story, a 3D MacBook that opens into a working desktop, an iPhone on phones, and Toothless, a painted cat who wanders over the windows.',
    dateModified: '2026-12-04',
  },

  {
    id: 16,
    slug: 'literaly-animals',
    aliases: ['paper-zoo', 'animal-idioms'],
    short: 'Literaly', // its label as an app on the phone
    name: 'Literaly Animals',
    category: 'Poster Series',
    client: 'Personal project',
    year: '2026',
    folder: '13-literaly-animals',
    logo: '/assets/projects/13-literaly-animals/cover.jpg',
    cover: '/assets/projects/13-literaly-animals/cover.jpg',
    tags: ['illustration', 'print'],
    description:
      'Four animal sayings, taken literally. Animals clipped out of photos, printed as dots and pasted onto crumpled paper: Get your ducks in a row, Curiosity didn’t kill the cat, Every dog has its day and Wild goose chase.',
    dateModified: '2026-12-04',
  },
  {
    id: 1,
    slug: 'fluid-ai',
    short: 'Fluid AI', // its label as an app on the phone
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
  // Ken's in-house studio work (Dec 2023 - now): one project, in sections by
  // kind of work (milestoneCampaigns.js, GROUPS). The company is never named:
  // Ken still works there, and every logo in these files is blurred.
  {
    id: 2,
    slug: 'studio',
    short: 'Studio', // its label as an app on the phone
    // Old addresses, from when the studio work was four projects.
    aliases: ['brand-work', 'creative-work', 'ad-campaigns', 'social-campaigns'],
    name: 'In-house Studio',
    category: 'Branding, Campaigns + Events',
    client: 'In-house, global IT services company',
    year: '2026',
    folder: '02-studio',
    campaignIds: ['11-branding', '08-amgen-partnership', '01-momentum-2026', '10-events', '12-internal-social', '13-others', '03-it-disruption', '06-digital-workplace', '07-genai', '05-agentforce', '02-servicenow', '04-salesforce-dreamforce', '09-orbie-awards'],
    reel: true,
    loop: '/assets/videos/brand-work-loop.mp4', // the first frame in the phone's feed
    logo: '/assets/projects/02-studio/01-momentum-2026/02.jpg',
    cover: '/assets/projects/02-studio/01-momentum-2026/02.jpg',
    tags: ['branding', 'campaign', 'social', 'events', 'print', 'motion'],
    description:
      'Two-plus years running design in-house for a global IT services company: the brand rollout after its rebrand, event identities and the films that opened them, paid campaigns, and social around partner events.',
    dateModified: '2026-03-25',
  },
  {
    id: 3,
    slug: 'marriott',
    short: 'Marriott', // its label as an app on the phone
    name: 'Marriott, Aloft + Sheraton',
    category: 'Environmental Branding',
    client: 'Marriott, Aloft and Sheraton, Bangalore',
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
    short: 'LeBron', // its label as an app on the phone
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
    short: 'Social', // its label as an app on the phone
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
    short: 'Branding', // its label as an app on the phone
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
    short: 'Web + UI', // its label as an app on the phone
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
    short: 'Print', // its label as an app on the phone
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
    short: 'Motion', // its label as an app on the phone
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
  {
    id: 14,
    slug: 'afterglow',
    aliases: ['gradient-club'],
    short: 'Afterglow', // its label as an app on the phone
    name: 'Afterglow',
    category: 'Poster Series',
    client: 'Personal project',
    year: '2026',
    folder: '11-afterglow',
    logo: '/assets/projects/11-afterglow/cover.jpg',
    cover: '/assets/projects/11-afterglow/cover.jpg',
    tags: ['illustration', 'print'],
    description:
      'Six posters, each one a different kind of glow: a soft mesh, liquid chrome, two-ink riso, an aura, loud stripes, and a Hyderabad sunset in synthwave.',
    dateModified: '2026-12-04',
  },];

export function getProjectById(id) {
  return projects.find((p) => p.id === id || p.id === Number(id));
}

export function getProjectBySlug(slug) {
  return projects.find((p) => p.slug === slug) || projects.find((p) => p.aliases?.includes(slug));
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
