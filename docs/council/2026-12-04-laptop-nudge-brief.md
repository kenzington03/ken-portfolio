# Council brief: two "best on a laptop" nudges on the phone site (Dec 4, 2026)

## Context
- kennethnathanael.com is a designer's portfolio (Ken, Design Lead, about 10 years in brand, campaign and web work). The visitors are recruiters, hiring managers, friends and people sent a link, usually on a phone first.
- On a laptop the site is a full fake macOS desktop (apps, windows, a dock). Ken calls the laptop version the best part.
- On a phone the visit runs like this: a loader, a scroll-driven story (hero, career timeline), then a chrome Apple logo lands on the back of a 3D iPhone, the phone turns, and its lock screen shows a notification, "Ken shared his work with you". A tap (or "See the work") opens a full-screen Stories-style work feed. The feed ends on contact buttons (WhatsApp, email, resume, "Send me the link").
- Testing with 5 or 6 real people found that nobody read the earlier welcome popup. It was cut.
- Today: one card, 3.2 s after load: "Best viewed on a laptop. This portfolio is built like a Mac. The phone version is a good taste, but the full thing is on a laptop. Send yourself the link?" It has two buttons, "Send me the link" (the share sheet, or mailto) and "Continue here". It hides itself once the visitor scrolls 75% of a screen and never comes back (localStorage).

## Ken's proposal
1. Nudge 1, on arrival. Ken's wording, roughly: "Hey, this is best viewed on a laptop. Let me know if I can send you a link you can open on your laptop." It should sound like Ken talking.
2. If they ignore it and keep scrolling, it stays put (no auto-hide) until they deal with it.
3. If they dismiss it, nudge 2 comes later: right after the career story ends, at the iPhone notification moment, before the work opens. Ken's wording, roughly: "Hey, this looks much better on a laptop. There it opens up as a whole Mac (macOS)."
4. If they never dismissed nudge 1, it is still on screen, so there is no nudge 2. Never two at once.

## Questions for the council
- Do two nudges make sense, or does it nag? Is the timing right (arrival, then just before the work)?
- Should an ignored nudge 1 really stay on screen through the whole story? It is a card over the bottom of a scroll-driven story.
- Is "opens up like a Mac / macOS" the right hook? Will a recruiter on a phone act on it?
- Give the exact wording for both (short, human, in Ken's own voice, no marketing tone). Give the buttons too.

What's at stake: a phone visitor who is annoyed leaves before the work. A visitor who never sees the laptop version misses Ken's strongest piece.
