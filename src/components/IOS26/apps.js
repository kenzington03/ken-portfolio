import { projects, getProjectCoverUrl } from '../../data/projects.js';
import { HOME_APPS } from '../IPhoneHome/appData.jsx';
import { BOOKING_URL, EMAIL, WHATSAPP } from '../Brief/briefData.js';
import { INSTAGRAM, LINKEDIN } from '../../data/links.js';

/* iOS 26 home screen content: pages you swipe between, and a dock.
   Apple's own icons for the standard apps (from the Figma kit,
   public/assets/ios26/icons), our own tiles for the rest (icons.jsx).

   What a tap does:
     appKey  → opens that app (AppSheet knows the content for each key)
     action  → 'book' opens the booking page, 'tel' dials
     folder  → 'work' | 'play' opens that folder */

export const ICON = (name) => `/assets/ios26/icons/${name}.webp`;

/* The pages, left to right, as on an iPhone: the Today view (widgets), the
   work (every project, the page it opens on), the apps (games, camera,
   settings and the rest), then the App Library (every app, in a list). */
export const PROJECT_APPS = projects.map((p) => ({
  id: `project-${p.id}`,
  label: p.short || p.name,
  name: p.name,
  appKey: `project-${p.slug}`,
  cover: getProjectCoverUrl(p),
  project: true,
}));

export const HOME_PAGES = [
  PROJECT_APPS,
  [
    { id: 'about', label: 'About', custom: 'contacts', appKey: 'about' },
    { id: 'resume', label: 'Resume', icon: 'notes', appKey: 'resume' },
    { id: 'design', label: 'Get a Design', custom: 'design', appKey: 'brief' },
    { id: 'contact', label: 'Contact', icon: 'mail', appKey: 'contact', badge: 1 },
    { id: 'play', label: 'Games', folder: 'play' },
    { id: 'hoops', label: 'Hoops', custom: 'hoops', appKey: 'hoops' },
    { id: 'camera', label: 'Camera', icon: 'camera', appKey: 'camera' },
    { id: 'settings', label: 'Settings', icon: 'settings', appKey: 'settings' },
    { id: 'calendar', label: 'Calendar', live: 'calendar', appKey: 'calendar' },
    { id: 'messages', label: 'Messages', icon: 'messages', appKey: 'imessage' },
    { id: 'claude', label: 'Claude', custom: 'claude', appKey: 'claude' },
    { id: 'instagram', label: 'Instagram', custom: 'instagram', appKey: 'link-instagram' },
    { id: 'linkedin', label: 'LinkedIn', custom: 'linkedin', appKey: 'link-linkedin' },
    { id: 'whatsapp', label: 'WhatsApp', custom: 'whatsapp', appKey: 'link-whatsapp' },
    { id: 'facetime', label: 'FaceTime', icon: 'facetime', appKey: 'link-facetime' },
    { id: 'reminders', label: 'Reminders', icon: 'reminders', appKey: 'reminders' },
    { id: 'wallet', label: 'Wallet', icon: 'wallet', appKey: 'wallet' },
    { id: 'clock', label: 'Clock', icon: 'clock', appKey: 'clock' },
    { id: 'maps', label: 'Maps', icon: 'maps', appKey: 'link-maps' },
    { id: 'tips', label: 'Tips', custom: 'tips', appKey: 'tips' },
  ],
];
/** Where the home screen opens: the work (page 0 of HOME_PAGES), which sits
 *  one page in, past the Today view. */
export const HOME_INDEX = 1;
export const HOME_PAGE_1 = HOME_PAGES[0];

export const DOCK = [
  { id: 'phone', label: 'Phone', icon: 'phone', action: 'tel' },
  { id: 'safari', label: 'Safari', icon: 'safari', appKey: 'safari' },
  { id: 'photos', label: 'Photos', icon: 'photos', appKey: 'photos' },
  { id: 'spotify', label: 'Spotify', custom: 'spotify', appKey: 'spotify' },
];

/** What is inside each folder. Work: every project, with its own cover. */
export const FOLDERS = {
  work: {
    title: 'Work',
    apps: PROJECT_APPS,
  },
  play: {
    title: 'Play',
    apps: (HOME_APPS.find((a) => a.id === 'games')?.apps || []).map((a) => ({
      id: a.id,
      label: a.label,
      appKey: a.appKey,
      imgSrc: a.imgSrc,
      style: a.style,
      glyph: a.icon,
    })),
  },
};

/** The first nine tiles show on the folder's face, as on iOS. */
export const folderFace = (key) => FOLDERS[key].apps.slice(0, 9);

export const TEL = `tel:+${WHATSAPP}`;
export { BOOKING_URL };

/* Apps that are really a link out (a profile, a chat, a place): a small
   in-phone screen with a clear way through. */
export const LINK_APPS = {
  'link-instagram': { name: 'Instagram', custom: 'instagram', handle: '@nathanaelkenneth', url: INSTAGRAM, cta: 'Open Instagram', line: 'Follow along: the work, and the odd basketball.' },
  'link-linkedin': { name: 'LinkedIn', custom: 'linkedin', handle: 'Kenneth Nathanael', url: LINKEDIN, cta: 'Open LinkedIn', line: 'Ten-plus years, role by role.' },
  'link-whatsapp': { name: 'WhatsApp', custom: 'whatsapp', handle: `+${WHATSAPP.replace(/^(\d{2})(\d{5})(\d+)$/, '$1 $2 $3')}`, url: `https://wa.me/${WHATSAPP}`, cta: 'Message on WhatsApp', line: 'The quickest way to reach Ken.' },
  'link-facetime': { name: 'FaceTime', icon: 'facetime', handle: `+${WHATSAPP.replace(/^(\d{2})(\d{5})(\d+)$/, '$1 $2 $3')}`, url: `facetime:+${WHATSAPP}`, cta: 'Start a FaceTime call', line: 'Rather talk face to face? Call Ken.' },
  'link-maps': { name: 'Maps', icon: 'maps', handle: 'Hyderabad, India', url: 'https://www.google.com/maps/search/?api=1&query=Hyderabad%2C+India', cta: 'Open in Maps', line: 'Where Ken is based.' },
};

export { EMAIL, INSTAGRAM, LINKEDIN };

/* Lock screen notifications. They are the site talking: tap one and it opens
   the app it came from. */
export const NOTIFICATIONS = [
  { id: 'n1', title: 'Photos', body: 'Ken shared his work with you. Tap to look.', time: 'now', icon: 'photos', appKey: 'photos', label: 'Photos', focus: 'work' },
  { id: 'n3', title: 'Hoops', body: 'Ken left the ball out. Take a shot.', time: '1m ago', custom: 'hoops', appKey: 'hoops', label: 'Hoops' },
  { id: 'n2', title: 'Messages', body: 'Ken: Thanks for stopping by.', time: '2m ago', icon: 'messages', appKey: 'imessage', stack: true },
];

/** Every app, for Search: the grid, the dock, the games and each project. */
export const ALL_APPS = [
  ...HOME_PAGES.flat().filter((a) => !a.folder),
  ...DOCK.filter((a) => a.appKey || a.action), // Phone too: Search finds it
  ...FOLDERS.play.apps,
];
