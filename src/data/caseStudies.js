// Each project, told as a short case study: the brief, Ken's role, what he
// did, and what came of it. Only what is on his resume (public/cv.pdf) or in
// the project files; a field that is not known yet is left out, never made
// up. Keyed by the project's folder (src/data/projects.js).

export const CASE_STUDIES = {
  '02-studio': {
    brief:
      'The company had just rebranded. Every global team needed to use the new guidelines, and marketing wanted its design done in-house.',
    role: 'Design Lead, Creative Studio. Brand custodian for the company.',
    lead: [
      'Helped build the in-house creative studio inside marketing',
      'Lead its creative direction, design reviews, vendors and operations',
      'Mentor the studio’s designers',
    ],
    did: [
      'Rolled the new brand guidelines out across all global teams',
      'Rebuilt the LinkedIn creative after the rebrand',
      'Art directed 15+ client and partner events, with Salesforce, ServiceNow, Netflix and Amgen',
      'Designed collateral for US events such as Dreamforce',
      'Branded four offices in India and the US, client experience centres included',
      'Built AI into the studio’s workflow, from brief to voiceover',
    ],
    results: [
      { value: '~8x', label: 'average LinkedIn post engagement after the overhaul' },
      { value: '72 hrs', label: 'to deliver the SKO25 keynote decks, videos and event visuals' },
      { value: 'CRO', label: 'Certificate of Appreciation for SKO25' },
    ],
    // From the kudos he was sent (public/assets/projects/10-kudos).
    quote: { text: 'Kenneth is our superhero. He stayed up and took this to the finish line.', name: 'Nicole Bailey', role: 'Senior Marketing Manager' },
  },
  '01-fluidai': {
    brief:
      'Fluid AI, a Web3 liquidity platform, needed one brand across its product, its social channels and its merch.',
    role: 'Dedicated designer on the account for two years, at Tandem Digital, the agency I co-founded.',
    lead: [
      'Ran the account while running the rest of the agency’s client roster',
      'Built and mentored the agency’s design team',
    ],
    did: [
      'Brand identity: logo, type, colour and the rules for using them',
      'UI screens and infographics for the product',
      'Motion studies and social posts',
      'Merchandise',
    ],
    results: [{ value: '2 yrs', label: 'as the account’s designer, from identity to product' }],
  },
  '03-marriott-aloft': {
    brief: 'Marriott, Sheraton and Aloft properties needed artwork and environmental graphics for their spaces.',
    role: 'Designer: artwork and environmental branding.',
    did: ['Artwork for the properties', 'Environmental graphics and supporting print'],
  },
  '11-afterglow': {
    brief: 'A self-set brief, to play: six posters, and each one has to glow a different way.',
    role: 'Concept, type and colour, on my own.',
    did: [
      'Soft Power: a grainy mesh of peach, lilac and sky behind a tall italic serif',
      'Chrome Dreams: Y2K liquid metal type inside a holographic ring',
      'Riso Club: two inks, pink over blue, printed a little off register',
      'Breathe: an aura that glows like a breathing exercise',
      'Loud Hours Only: acid stripes run through a violet to orange sunset',
      'HYD After Dark: Hyderabad at night, in synthwave',
    ],
    results: [{ value: '6', label: 'posters, six styles' }],
  },
  '13-literaly-animals': {
    brief: 'A self-set brief: take animal sayings literally and make people smile, in a cut-and-paste zine style.',
    role: 'Concept, art direction and layout, on my own.',
    did: [
      'Cut animals out of photos and printed them as halftone dots',
      'Pasted them on crumpled paper with white scissor-cut edges',
      'Get Your Ducks In A Row: rubber ducks and ducklings, numbered, on riso blue',
      'Curiosity Didn’t Kill The Cat: black cats, hissing and flopping, on red',
      'Every Dog Has Its Day: a terrier, tongue out, on yellow',
      'Wild Goose Chase: honking geese, wings out, on green',
    ],
    results: [{ value: '4', label: 'posters, four sayings' }],
  },
  '12-kens-os': {
    brief: 'A portfolio people remember: one you play with, not one you scroll past.',
    role: 'Design, motion and build, on my own.',
    did: [
      'A poster that becomes a story: my name inks in, then flies into the hero',
      'A 3D MacBook you scroll, click or pull open, into a working macOS desktop',
      'Hello on black, then Welcome to Ken’s OS, as a real Mac does it',
      'An iOS 26 iPhone on phones: Today view, the work, apps and the App Library',
      'Toothless, a painted cat who walks, sleeps and chases butterflies over the windows',
    ],
    results: [{ value: '2', label: 'whole operating systems, one portfolio' }],
  },
  '04-lebron-nike': {
    brief:
      'A personal project, not client work and not affiliated with Nike: what if the Nike app and site were built around one athlete’s story?',
    role: 'Concept, UX and visual design, on my own.',
    did: [
      'Put LeBron James’ story across the top of the page',
      'Put the product where the eye lands, in the middle of the screen',
      'Designed it for both the app and the website',
    ],
    results: [{ value: 'Practice', label: 'self-initiated' }],
  },
  '05-social-media': {
    brief: 'Food, retail and lifestyle brands posting on social every week.',
    role: 'Designer: posts, reels, ads and launch campaigns.',
    clients: ['Big Mamas', 'Devils Row Gin', 'Liberty Ladders', 'Mistins', 'QMart'],
    did: ['Post and carousel systems each brand can keep using', 'Launch and campaign creatives', 'Ads and reels'],
  },
  '06-branding': {
    brief: 'Consumer brands that needed a new or refreshed identity, packaging and campaign visuals.',
    role: 'Designer: identity, packaging and campaigns.',
    clients: ['Sampoorna Supermarket', 'Step-Set-Go', 'Truearte'],
    did: ['Identity systems: logo, colour, type', 'Packaging', 'Campaign visuals, in store and online'],
  },
  '07-web-ui': {
    brief: 'E-commerce and service brands that needed websites and app screens.',
    role: 'Designer: web and product UI.',
    clients: ['Big Mamas', 'Cancelled Plans', 'Liberty Ladders', 'Tahini', 'TrueHerb'],
    did: ['Websites, from structure to visual design', 'Product and app screens'],
  },
  '08-print-info': {
    brief: 'Safety notices, infographics and print for hotels.',
    role: 'Designer: print and information graphics.',
    clients: ['Marriott'],
    did: ['Covid safety graphics', 'Infographics', 'Print collateral'],
  },
  '09-motion': {
    brief: 'Explainers, launch films and social videos for campaigns.',
    role: 'Designer and editor: motion graphics and video.',
    did: ['Motion graphics for campaigns and social', 'Editing, from the idea to the final cut', 'AI in concepting, motion and voiceover'],
  },
};

export function getCaseStudy(folder) {
  return CASE_STUDIES[folder] ?? null;
}
