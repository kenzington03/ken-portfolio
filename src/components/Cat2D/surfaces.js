// The desktop as the cat sees it: every top edge he can stand on, read from the page.
// The floor is the bottom of the screen with the Dock ([data-cat-dock]) as a step up in it.
// Window title bars ([data-window-titlebar]), anything marked [data-cat-surface], the ledges
// inside windows (toolbars, cards, headings, images) and each window's bottom edge count too.
// [data-cat-skip] opts something out. A surface behind a window in front of it is `hidden`.

/** The open windows, front to back, as screen rectangles with their stacking order. */
export function readWindows() {
  const out = [];
  document.querySelectorAll('[data-window-titlebar]').forEach((tb) => {
    const el = tb.closest('[role="dialog"]') || tb.parentElement;
    if (/windowClosing|windowMinimizing/.test(el.className)) return;
    const r = el.getBoundingClientRect();
    if (r.width < 40 || r.height < 30) return;
    out.push({ el, r, z: Number(el.style.zIndex) || 0 });
  });
  return out.sort((a, b) => b.z - a.z);
}

const coveredAt = (wins, layer, x, y) =>
  wins.some((w) => w.z > layer && x > w.r.left && x < w.r.right && y > w.r.top && y < w.r.bottom);

/** How high a surface is under x: the floor steps up over the Dock. */
export const yAt = (s, x) => (s.step && x > s.step.x0 && x < s.step.x1 ? s.step.y : s.y);

const LEDGES = [
  'nav', 'header', 'h1', 'h2', 'h3', 'figure', 'img',
  '[class*="toolbar"]', '[class*="Toolbar"]', '[class*="navBar"]',
  '[class*="ivider"]', '[class*="sidebarSection"]', '[class*="card"]', '[class*="Card"]',
].map((q) => `[role="dialog"] ${q}`).join(', ');

const clipOf = new WeakMap();
function clipFor(el, win) {
  if (clipOf.has(el)) return clipOf.get(el);
  let box = null;
  for (let p = el.parentElement; p && p !== win; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if (o === 'auto' || o === 'scroll' || o === 'hidden') { box = p; break; }
  }
  clipOf.set(el, box);
  return box;
}

/** minWidth: the narrowest ledge worth standing on, in px. */
export function readSurfaces(wins, minWidth = 40) {
  const dock = document.querySelector('[data-cat-dock]')?.getBoundingClientRect();
  const step = dock && dock.height > 0 ? { x0: dock.left + 8, x1: dock.right - 8, y: dock.top } : null;
  const out = [{ key: 'floor', el: null, x0: 0, x1: window.innerWidth, y: window.innerHeight - 1, layer: -1, step }];
  const seen = new Set();
  const add = (el, r, host, thin) => {
    if (r.width < minWidth || (!thin && r.height < 8) || r.bottom < 0 || r.top > window.innerHeight) return;
    let x0 = r.left;
    let x1 = r.right;
    // data-cat-y: where he stands, as a fraction of the height (a bed's cushion, not its rim);
    // data-cat-inset: how much of each end is not standable (a bed's sides)
    const fy = el?.dataset?.catY !== undefined ? Number(el.dataset.catY) : undefined;
    const y = fy !== undefined ? r.top + r.height * fy : r.top;
    const ins = el?.dataset?.catInset ? Number(el.dataset.catInset) * r.width : 0;
    x0 += ins; x1 -= ins;
    if (host) {
      if (y < host.r.top - 1 || y > host.r.bottom - 8) return;
      x0 = Math.max(x0, host.r.left);
      x1 = Math.min(x1, host.r.right);
      const clip = el && clipFor(el, host.el);
      if (clip) {
        const c = clip.getBoundingClientRect();
        if (y < c.top - 1 || y > c.bottom - 8) return;
        x0 = Math.max(x0, c.left);
        x1 = Math.min(x1, c.right);
      }
      if (x1 - x0 < minWidth) return;
      const k = `${host.z}:${Math.round(y)}:${Math.round(x0)}`;
      if (seen.has(k)) return;
      seen.add(k);
    }
    // only the part on screen (a window dragged half off the edge), and nothing
    // up under the menu bar
    x0 = Math.max(x0, 4);
    x1 = Math.min(x1, window.innerWidth - 4);
    if (x1 - x0 < minWidth || y < 34) return;
    const layer = host ? host.z : -1;
    const hidden = coveredAt(wins, layer, (x0 + x1) / 2, y);
    out.push({ key: el, el, x0, x1, y, layer, hidden, bed: el.dataset.catSurface === 'bed', fy });
  };
  document.querySelectorAll('[data-cat-surface], [data-window-titlebar]').forEach((el) => {
    const inWindow = el.closest('[role="dialog"]');
    const host = inWindow && wins.find((w) => w.el === inWindow);
    if (inWindow && !host) return;
    add(el, el.getBoundingClientRect(), host, false);
  });
  document.querySelectorAll(LEDGES).forEach((el) => {
    if (el.hasAttribute('data-cat-surface') || el.closest('[data-cat-skip]')) return;
    const host = wins.find((w) => w.el === el.closest('[role="dialog"]'));
    if (!host) return;
    add(el, el.getBoundingClientRect(), host, /ivider/.test(el.className));
  });
  wins.forEach((w) => {
    const y = w.r.bottom;
    if (y > window.innerHeight - 4) return;
    const x0 = Math.max(w.r.left + 6, 4);
    const x1 = Math.min(w.r.right - 6, window.innerWidth - 4);
    if (x1 - x0 < minWidth) return;
    out.push({ key: w.el, el: w.el, foot: true, x0, x1, y, layer: w.z, hidden: coveredAt(wins, w.z, (x0 + x1) / 2, y), bed: false });
  });
  return out;
}
