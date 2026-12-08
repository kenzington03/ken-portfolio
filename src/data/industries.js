import { projects } from './projects.js';

/* The work by industry: the Portfolio's filter (Mac) and the App Library's
   boxes (iPhone). A project can sit in more than one; Best Work sits in none
   (it is a pick from all of them). */
export const INDUSTRIES = [
  { id: 'food', label: 'Food & Drink' },
  { id: 'hotels', label: 'Hotels' },
  { id: 'tech', label: 'Corporate & Tech' },
  { id: 'fun', label: 'Just for Fun' },
];

const OF = {
  'social-media': ['food'], // Big Mamas, Qmart, Mistins, Devil's Row gin...
  branding: ['food'], // Sampoorna Supermarket (and Truearte, Step-Set-Go)
  'web-ui': ['food'], // TrueHerb spices, Big Mamas
  marriott: ['hotels'],
  'print-info': ['hotels', 'tech'], // Marriott infographics; Paladion
  studio: ['tech'],
  'fluid-ai': ['tech'],
  motion: ['tech'],
  'kens-os': ['fun'],
  aminals: ['fun'],
  afterglow: ['fun'],
  'lebron-nike': ['fun'],
};

export const industriesOf = (project) => OF[project?.slug] || [];
export const inIndustry = (project, id) => id === 'all' || industriesOf(project).includes(id);
export const projectsIn = (id) => projects.filter((p) => inIndustry(p, id));
