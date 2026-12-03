// The few numbers the journey needs from the phone ending, kept apart from
// PhoneEnding.jsx so the laptop's journey does not download the iPhone with them.
import { deviceFit } from '../../IOS26/geometry.js';

// Where the journey rests: the phone is up, its back to us, the logo on it.
export const PHONE_STOPS = [0.47];
export const LOGO_VH = 0.12; // the Apple logo's height, a share of the viewport
export const LOGO_AT = 0.63; // where Apple puts it on the back, a share of the phone's heightn the back, a share of the phone's height

/** Where the journey's Apple logo rests: the middle of the phone's back. */
export function phoneLogoPoint() {
  const g = deviceFit();
  return { x: g.vw / 2, y: g.top + g.h * LOGO_AT };
}
