# Toothless, the 2D desktop cat

A painted black cat (green eyes) animated frame by frame, like the Flash desktop pets
(MyFelix). Each action is a sprite sheet of whole-cat frames; nothing is a puppet of parts.

| File | What it is |
|---|---|
| `public/cat2d/<action>.webp` | Sprite sheets: idle, walk, run, turn, jump, stretch, play, sitdown, sitidle, groom, standup, liedown, sleep, wake. |
| `public/cat2d/cat.json` | Per action: frame size, columns, fps, where his feet are in the frame, loop range, per-frame paw speed (walk, run), airborne frames (jump). |
| `src/components/Cat2D/spriteCat.js` | The engine: behaviour, surfaces, jumps, drag and throw, laser, zoomies, nap. |
| `src/components/Cat2D/surfaces.js` | Reads the ledges he can stand on from the page. |
| `src/components/Desktop/ToothlessCat.jsx` | Mounts him (lazy, when the desktop is idle), his handle and his menu. |

## How the frames were made

One painted base cat (side profile, from Ken's reference painting), then every action
generated as a short video that starts and ends on the same pose (standing, sitting or
curled asleep), all from one locked camera, cut out with a matting model and resampled to
10–20 fps. Because all clips share one camera, the feet anchor is the same in every sheet,
so actions chain with no jump between them. Walk and run carry a per-frame speed measured
from the planted paws, so the body moves exactly as far as the feet push (no sliding).

Source clips: Magnific project "Toothless 2D desktop cat". The processing scripts live
outside the repo (frame extraction in Chrome, `process.py` for sheets and metadata).

In dev, `window.__cat2d` exposes `api`, `state()` and `force(steps, posture)`.
