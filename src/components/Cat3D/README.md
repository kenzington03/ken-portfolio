# 3D black cat

A rigged, animated black cat (20 animations) that lives inside a box on the page. It wanders along the bottom edge, sits, grooms, stretches, lies down, loafs and naps. Click it and it reacts.

## Files

| File | What it is |
|---|---|
| `public/cat3d/black_cat.glb` | The model and all 20 animations (1.4 MB). |
| `src/components/Cat3D/catEngine3d.js` | Plain three.js engine: loading, behaviour, clicks, pausing. Has no React dependency. |
| `src/components/Cat3D/catFur.js` | Pitch-black satin coat, short shell fur and whiskers. |
| `src/components/Cat3D/BlackCat3D.jsx` | React wrapper (cat inside a box). |
| `src/components/Cat3D/desktopCat3d.js` | The desktop pet engine. |
| `src/components/Cat3D/surfaces.js` | Reads the surfaces he can stand on from the page. |
| `cat3d.html` + `src/cat3d/main.js` | Test page: the cat in a mock Work window, with buttons for every animation. It is dev-only and not part of the build. |
| `Cat/black-cat-3d/` | Blender source (`black_cat_animated.blend`) and the Python scripts that build the animations. |

## On the desktop (live)

`desktopCat3d.js` is Toothless, the desktop pet: the same model roaming the page's real surfaces
(`surfaces.js`: floor, Dock, window title bars, desktop icons, ledges inside windows). He walks,
runs, jumps between ledges, rides a dragged window, falls when his ledge goes, and can be picked up
and thrown. `Desktop/ToothlessCat.jsx` mounts him (lazy-loaded with three.js) and owns his menu.
Walk and run speeds are tied to the measured paw travel of the clips so the paws do not slide.
In dev, `window.__cat3d` exposes `api`, `state()` and `force(steps)`.

## Use (inside a box)

```jsx
import BlackCat3D from './components/Cat3D/BlackCat3D.jsx';

// inside the Work window body (the parent must be position: relative)
<div style={{ position: 'relative' }}>
  {/* window content */}
  <BlackCat3D />
</div>
```

**Props:**
- `clip`: lock the cat to one animation, e.g. `"Sleep_Curl"`.
- `catWidth`: the cat's length as a share of the box width. Default `0.34`.
- `maxCatPx`: the largest the cat can be, in pixels. Default `260`.
- `fur`: default `true`.
- `style` / `className`: applied to the cat's layer.

**Behaviour:**
- The canvas never blocks clicks on the content underneath.
- Rendering pauses when the box is off screen or the tab is hidden.
- If the visitor prefers reduced motion, the cat only sits or lies still.

## Animations

Idle, Walk, Run, Jump, Play, Fall, Reach, Stretch, Arch, Sit_Down, Sit_Idle, Groom, Sit_To_Stand, Lie_Down, Lie_Idle, Loaf, Sleep, Sleep_Curl, Sleep_Side, Lie_To_Sit.

## Test page

Run `npm run dev`, then open `/cat3d.html`.
