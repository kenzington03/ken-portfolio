/* Where the iPhone sits on a phone's screen. One function, used by both the
   journey's ending and the live phone, so the hand-off between them is the
   same picture: the phone never jumps.

   The phone is shown whole, bezel, Dynamic Island and all, as big as the
   screen allows: this is a phone inside a phone, and it should read as one. */

export const BODY_W = 450; // the iPhone 17 Pro bezel art
export const BODY_H = 920;
export const INSET_X = 24; // the display, in from the bezel's edge
export const INSET_Y = 23;
export const SCREEN_W = 402;
export const SCREEN_H = 874;
export const ROOM = '#08080a'; // the dark room it sits in (the ending's background)

/* The visitor's own safe areas (notch, Dynamic Island, home indicator): they
   matter when the page runs edge to edge (opened from the Home Screen, or in
   landscape). Read from CSS env() through a hidden probe; re-read on resize. */
let probe = null;
let insets = null;
function safeArea() {
  if (insets) return insets;
  try {
    if (!probe) {
      probe = document.createElement('div');
      probe.style.cssText =
        'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
      document.documentElement.appendChild(probe);
      window.addEventListener('resize', () => {
        insets = null;
      });
    }
    const c = window.getComputedStyle(probe);
    const n = (v) => parseFloat(v) || 0;
    insets = { top: n(c.paddingTop), right: n(c.paddingRight), bottom: n(c.paddingBottom), left: n(c.paddingLeft) };
  } catch {
    insets = { top: 0, right: 0, bottom: 0, left: 0 };
  }
  return insets;
}

/* Room kept under the phone for its way out ("Replay the story", App.jsx): the
   phone sits a little smaller and higher, the button in the space below it. */
export const EXIT_ROOM = 56;

export function deviceFit(vw = window.innerWidth, vh = window.innerHeight) {
  const pad = 4;
  const sa = safeArea();
  const aw = vw - sa.left - sa.right;
  const ah = vh - sa.top - sa.bottom - EXIT_ROOM;
  const k = Math.min((ah - pad * 2) / BODY_H, (aw - pad * 2) / BODY_W);
  const w = BODY_W * k;
  const h = BODY_H * k;
  return { k, w, h, left: sa.left + (aw - w) / 2, top: sa.top + (ah - h) / 2, vw, vh };
}
