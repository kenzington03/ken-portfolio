# Framed question: how should Kenneth's portfolio work on a phone?

Kenneth is a brand/motion/UI designer (10+ yrs, Design Lead at Milestone Technologies, clients incl. Marriott, Salesforce/ServiceNow events, Fluid AI). His site kennethnathanael.com is a macOS desktop on laptops (loved, keep as is). Most visitors will open it on a PHONE: he meets someone (bar, event), says "I'm a designer, check out my work", hands them the link. Goal: a distracted, slightly drunk stranger or a 10-year-old must feel "whoa" and actually SEE HIS WORK, then know how to reach him.

## Current phone journey (live)
1. Loader (KEN 0-100%) -> poster hero -> About -> basketball hoop shot -> scroll-driven career timeline -> the chrome ball becomes a chrome Apple logo (scroll stops; no cue appears if the user pauses).
2. A 3D iPhone 17 Pro (silver) rises to the logo, the logo lands on its back, the phone turns over, the lock screen wakes.
3. Then an iOS 26 simulator: a phone drawn inside the visitor's phone (bezel takes ~15% of the screen). Lock screen with notifications; swipe up to unlock.
4. Home screen: 13 icons on page 1 (About, Resume, Get a Design, Contact, Work folder, Play folder, Calendar, Messages, Camera, Claude, Instagram, LinkedIn, WhatsApp), 7 more on page 2, dock of 4 (Phone, Safari, Photos, Spotify). First visit: a "Welcome" card with 4 paragraphs on gestures.
5. Work = a folder among ~24 icons; inside, 10 tiny icons. A project opens as a white iOS-settings-style page: title, "Client/Year", tags as chips, then masonry thumbnails with gaps and some blank tiles.

## User testing (5-6 people, Kenneth watched)
- Nobody read the Welcome card. They tapped "Got it" and then: "okay... what now?"
- Work was not where people went; it is visually the least important thing on the home screen.
- Swiping from the left edge to go back often "reloaded the page" (restarted the story with the loader) or dumped them on the home screen. Root cause found: a site-level Back handler restarts the story on every in-phone back; project sub-pages are not in history.
- Kenneth calls the work section "extremely bad".

## Kenneth's asks
- Chrome ball -> chrome Apple logo must be one continuous motion; if it pauses, a "scroll" cue must appear (same on laptop).
- The logo must land exactly on the back of a DARK (space black / dark grey) iPhone 17 Pro, seamless, "whoa", then the phone opens up.
- Fix the back gesture. Fix "what now". Make people open the work.
- He explicitly invites pushback: "it does not have to be the same as the laptop; push back on my idea".

## My (Claude's) draft audit / proposal
- Keep the iPhone as the REVEAL, not the navigation. The home-screen metaphor hides work behind a folder among ~24 decoys and needs a manual; phone-in-phone shrinks everything.
- After the phone turns, the camera pushes into its screen so the screen becomes the visitor's screen edge to edge (no inner bezel).
- Lock screen: one big notification "Ken sent you 10 projects. Tap to open" (plus swipe up).
- Unlock lands straight in a full-screen WORK FEED, Stories/Reels style: one project per screen, full-bleed images/video, tap right/left for next/prev image, swipe up for next project, one honest line per project, a progress bar. A fixed bottom bar: WhatsApp / Email / Resume.
- The home screen with games/apps becomes an optional easter egg ("there's more on this phone"), not the landing.
- Kill the Welcome card; teach by one animated hint at the moment it is needed.
- Back gesture: every view is a history entry; Back always goes one step back, never restarts the story.
- Story before the phone: consider shortening on phones (it is long before any work is shown).

Question to the council: Is this the right direction for the phone? What would make a random stranger actually look at the work and be impressed? What is wrong, missing, or should be cut?
