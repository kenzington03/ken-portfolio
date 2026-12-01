// Toothless, the desktop cat: a painted black cat animated frame by frame, the way the
// Flash desktop pets were (MyFelix). Every action is a sequence of drawn frames
// (public/cat2d/<action>.webp sprite sheets at 24 fps, cat.json describes them), all drawn
// from one camera, so every action starts and ends on the same pose in the same place:
// standing, sitting or asleep. Nothing here is a puppet of parts; each frame is the whole cat.
// Between two drawn frames the engine cross-fades (exact, in premultiplied alpha), so the
// motion stays fluid at any speed on any display.
//
// He lives on the page's real surfaces (surfaces.js): the floor, the Dock, window title
// bars, desktop icons, ledges inside windows. He walks and runs (the body moves exactly as
// far as the planted paws push, so they don't slide), turns round, jumps between ledges on a
// real-gravity arc, rides a window you drag, falls when his ledge goes, chases a laser dot
// and pounces on it. Pick him up anywhere: he hangs from that point and swings like a body
// on a pivot (by the scruff he dangles; by the rump his head goes down), and when you let go
// he twists round in the air to land on his feet.
import { readWindows, readSurfaces } from './surfaces.js';

const BASE = '/cat2d/';
const VER = 2;                                  // sheets are cached for a week: bump with them
const CORE = ['idle', 'walk', 'turn', 'sitdown', 'sitidle', 'standup', 'jump', 'held'];
const AFTER = { sitdown: 'sit', standup: 'stand', liedown: 'sleep', wake: 'stand' };
const G_LEN = 20;            // gravity in cat lengths per s² (a cat is ~0.45 m: 9.8 m/s² ≈ 21)
const SWING_G = 15;          // gravity for the swing when held (a touch softer reads better)
const BOOST = { walk: 1, run: 1.3 };
const BUDGET = 260e6;        // decoded sheet bytes kept in memory at once

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createSpriteCat({ layer, onSay, onReady } = {}) {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const canvas = document.createElement('canvas');
  Object.assign(canvas.style, { position: 'absolute', left: '0', top: '0', pointerEvents: 'none',
    willChange: 'transform', opacity: '0', transition: 'opacity .35s' });
  canvas.setAttribute('aria-hidden', 'true');
  layer.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const gc = document.createElement('canvas'), gx = gc.getContext('2d');   // the glow, drawn apart
  const dot = document.createElement('i');
  Object.assign(dot.style, { position: 'absolute', left: '-6px', top: '-6px', width: '12px', height: '12px', borderRadius: '50%',
    background: 'radial-gradient(circle, #fff 0 18%, #ff3b30 40%, rgba(255,59,48,0) 72%)', boxShadow: '0 0 14px 4px rgba(255,59,48,.55)',
    pointerEvents: 'none', display: 'none', willChange: 'transform' });
  layer.appendChild(dot);

  let M = null;                       // cat.json
  const blobs = {}, bitmaps = {}, pending = {}, lastUse = {};
  let destroyed = false, ready = false;
  let D = 0.16, k = 0.5;              // screen px per video px; screen px per sheet px
  let CW = 300, CH = 200, OX = 150, OY = 150;   // canvas size and where the anchor goes in it
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  const pos = { x: 0, y: 0 };
  let facing = 1, posture = 'stand', on = null, placed = false;
  let surfaces = [], scanT = 0, knownWins = null, goal = null;
  let queue = [], step = null;
  let air = null, drag = null, held = false, laser = false, pointer = null;
  // zoomies: a burst of energy for a while; his back lights up blue and he leaps far and high
  let zoomUntil = 0, zoomOn = false, glow = 0;
  const zooming = () => performance.now() < zoomUntil;
  let hitbox = null, follower = null, tilt = 0, tiltTo = 0;
  const visited = [];
  let lastPlan = '';
  // what is on screen. pivot: where the drawing hangs from (held), relative to the anchor
  const anim = { clip: 'idle', f: 0, mirror: false, wrap: false, pivot: null };

  const L = () => M.baseLen * D;                       // his length on screen, px
  // his paws reach about a third of a length either side of the anchor: keep them on the ledge
  const inset = () => 0.36 * L();
  const usable = (s) => !s.hidden && s.x1 - s.x0 >= 44;
  const range = (s) => (s.x1 - s.x0 >= 2 * inset() + 30 ? [s.x0 + inset(), s.x1 - inset()] : [(s.x0 + s.x1) / 2, (s.x0 + s.x1) / 2]);
  const say = (t) => onSay?.(t);
  const C = (name) => M.clips[name];
  const has = (name) => !!(M && M.clips[name]);
  const fast = () => (zooming() ? 1.3 : laser ? 1.2 : 1);

  // ---- sheets: fetched once, decoded off the main thread, the least used let go ----------
  const bytesOf = (n) => { const c = C(n); return c.cols * c.w * Math.ceil(c.n / c.cols) * c.h * 4; };
  const clipsOf = (s) => (s.clip ? [s.clip] : s.walk !== undefined ? [s.run ? 'run' : 'walk', 'turn'] : s.jump || s.pounce ? ['jump', 'turn'] : []);
  const wanted = () => [...(step ? clipsOf(step.pending || step) : []), ...queue.flatMap(clipsOf)];
  function evict() {
    const keep = new Set([anim.clip, 'held', 'idle', ...wanted()]);
    let total = Object.keys(bitmaps).reduce((s, n) => s + bytesOf(n), 0);
    const order = Object.keys(bitmaps).filter((n) => !keep.has(n)).sort((a, b) => lastUse[a] - lastUse[b]);
    for (const n of order) {
      if (total <= BUDGET) break;
      bitmaps[n].close?.(); delete bitmaps[n]; total -= bytesOf(n);
    }
  }
  function ensure(name) {
    if (!has(name)) return Promise.resolve(false);
    if (bitmaps[name]) { lastUse[name] = performance.now(); return Promise.resolve(true); }
    if (pending[name]) return pending[name];
    const src = blobs[name]
      ? Promise.resolve(blobs[name])
      : fetch(`${BASE}${name}.webp?v=${VER}`).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then((b) => (blobs[name] = b));
    pending[name] = src.then((b) => createImageBitmap(b)).then((bm) => {
      delete pending[name];
      if (destroyed) { bm.close?.(); return false; }
      bitmaps[name] = bm; lastUse[name] = performance.now(); evict();
      return true;
    }).catch(() => { delete pending[name]; return false; });
    return pending[name];
  }
  const loaded = (name) => !!bitmaps[name];

  function size() {
    if (!M) return;
    const lenPx = clamp(window.innerWidth * 0.1, 118, 160);
    D = lenPx / M.baseLen;
    k = D / M.scale;
    let left = 0, right = 0, up = 0, down = 0, R = 0;
    for (const [name, c] of Object.entries(M.clips)) {
      if (name === 'held') { R = Math.hypot(c.w, c.h); continue; }
      left = Math.max(left, c.ax); right = Math.max(right, c.w - c.ax);
      up = Math.max(up, c.ay); down = Math.max(down, c.h - c.ay);
      R = Math.max(R, Math.hypot(Math.max(c.ax, c.w - c.ax), c.ay));   // turned round his middle in the air
    }
    R *= k;
    const half = Math.max(left * k, right * k, R);
    CW = Math.ceil(half * 2); OX = CW / 2;
    OY = Math.ceil(Math.max(up * k, R)); CH = Math.ceil(OY + Math.max(down * k, R));
    canvas.width = gc.width = Math.round(CW * dpr); canvas.height = gc.height = Math.round(CH * dpr);
    canvas.style.width = `${CW}px`; canvas.style.height = `${CH}px`;
    scanT = 0;
  }

  // ---- drawing ----------------------------------------------------------------
  let lastF = 0;
  function draw() {
    const c = C(anim.clip), im = bitmaps[anim.clip];
    if (!c || !im) return;                  // (a sheet still decoding: keep the last picture)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, CW, CH);
    const f0 = clamp(Math.floor(anim.f), 0, c.n - 1);
    let t = clamp(anim.f - f0, 0, 1);
    let f1 = f0 + 1;
    if (anim.wrap && c.loop && f0 === c.loop[1] - 1) f1 = c.loop[0];
    if (f1 >= c.n) { f1 = f0; t = 0; }
    let ax = c.ax * k, ay = c.ay * k;
    if (anim.pivot) { ax += anim.pivot.x; ay += anim.pivot.y; }
    ctx.save();
    if (anim.mirror) { ctx.translate(OX, 0); ctx.scale(-1, 1); ctx.translate(-OX, 0); }
    ctx.imageSmoothingQuality = 'high';
    const put = (f, a) => {
      ctx.globalAlpha = a;
      ctx.drawImage(im, (f % c.cols) * c.w, Math.floor(f / c.cols) * c.h, c.w, c.h, OX - ax, OY - ay, c.w * k, c.h * k);
    };
    // the in-between: an exact cross-fade (adding premultiplied pixels), not a double exposure
    // Only while the drawing moves slowly (under a frame per screen refresh): fast, the two
    // frames differ too much and a blend would show as a grey double. Kept to the middle of
    // the step, so each drawn frame is still seen whole most of the time.
    const df = Math.abs(anim.f - lastF); lastF = anim.f;
    t = df > 0.75 ? Math.round(t) : clamp((t - 0.25) / 0.5, 0, 1);
    if (t < 0.04 || f1 === f0) put(f0, 1);
    else if (t > 0.96) put(f1, 1);
    else { ctx.globalCompositeOperation = 'lighter'; put(f0, 1 - t); put(f1, t); }
    ctx.restore();
    if (glow > 0.01 && !anim.pivot) spine(c, im, t > 0.5 ? f1 : f0, ax, ay);
    // a soft contact shadow under him, behind him (not in the air or held)
    if (!air && !drag?.moved && on && !(step?.jump && step.phase === 1)) {
      const w = (posture === 'sit' ? 0.3 : posture === 'sleep' ? 0.46 : 0.5) * L();
      const g = ctx.createRadialGradient(OX, OY, 0, OX, OY, w / 2);
      g.addColorStop(0, 'rgba(0,0,0,0.22)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save(); ctx.globalCompositeOperation = 'destination-over';
      ctx.translate(OX, OY); ctx.scale(1, 0.12); ctx.translate(-OX, -OY);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(OX, OY, w / 2, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
  }

  // Zoomies: a row of blue light along his back, from the root of the tail to the shoulders.
  // It is the top edge of the drawing itself (the frame minus the frame moved down a little),
  // cut into plates, so it rides every pose and every frame exactly.
  function spine(c, im, f, ax, ay) {
    const len = L(), sx = (f % c.cols) * c.w, sy = Math.floor(f / c.cols) * c.h;
    const at = (dy) => gx.drawImage(im, sx, sy, c.w, c.h, OX - ax, OY - ay + dy, c.w * k, c.h * k);
    gx.setTransform(1, 0, 0, 1, 0, 0); gx.globalCompositeOperation = 'source-over'; gx.globalAlpha = 1;
    gx.clearRect(0, 0, gc.width, gc.height);
    gx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (anim.mirror) { gx.translate(OX, 0); gx.scale(-1, 1); gx.translate(-OX, 0); }
    at(0);
    gx.globalCompositeOperation = 'source-in'; gx.fillStyle = '#5cc2ff'; gx.fillRect(0, 0, CW, CH);
    gx.globalCompositeOperation = 'destination-out'; at(0.05 * len);
    gx.globalCompositeOperation = 'destination-in';
    const x0 = OX - 0.28 * len, x1 = OX + 0.2 * len, pw = 0.042 * len, gap = 0.02 * len;
    gx.beginPath();
    // only the height of his back (not the tail curling over it, not his toes)
    const yTop = OY - 0.7 * len, yH = 0.42 * len;
    for (let x = x0; x < x1; x += pw + gap) gx.rect(x, yTop, pw, yH);
    gx.fillStyle = '#000'; gx.fill();
    const g = gx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.2, '#000'); g.addColorStop(0.85, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
    gx.fillStyle = g; gx.fillRect(0, 0, CW, CH);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, glow);
    ctx.shadowColor = 'rgba(40,150,255,0.95)'; ctx.shadowBlur = 9 * dpr;
    ctx.drawImage(gc, 0, 0);
    ctx.shadowBlur = 0; ctx.drawImage(gc, 0, 0);
    ctx.restore();
  }

  function show(clip, f = 0) {
    if (!has(clip)) return false;
    ensure(clip);
    anim.clip = clip; anim.f = f; anim.mirror = facing < 0; anim.wrap = false;
    return true;
  }

  // ---- the world ----------------------------------------------------------------
  function scan() {
    const wins = readWindows();
    const out = [];
    for (const s of readSurfaces(wins, 40)) {
      if (s.key !== 'floor') { out.push(s); continue; }
      const dockEl = s.step && document.querySelector('[data-cat-dock]');
      if (!dockEl) { out.push({ ...s, x0: 6, x1: window.innerWidth - 6 }); continue; }
      // the floor runs right up to the Dock on both sides: no gap to fall into
      out.push({ ...s, key: 'floorL', step: null, x0: 6, x1: s.step.x0 - 8 });
      out.push({ key: dockEl, el: dockEl, x0: s.step.x0, x1: s.step.x1, y: s.step.y, layer: -1, hidden: false, dock: true });
      out.push({ ...s, key: 'floorR', step: null, x0: s.step.x1 + 8, x1: window.innerWidth - 6 });
    }
    surfaces = out;
    if (knownWins) for (const w of wins) if (!knownWins.has(w.el)) goal = { win: w.el, at: performance.now() + 900 };
    knownWins = new Set(wins.map((w) => w.el));
    if (on && !drag && !air) {
      const same = surfaces.find((s) => s.key === on.key && !!s.foot === !!on.foot);
      if (!same || same.hidden) fall();
      else { same.rl = same.el ? same.el.getBoundingClientRect().left : 0; on = same; }
    }
  }

  function ride() {
    if (!on) return;
    if (on.el) {
      if (!on.el.isConnected) return fall();
      const r = on.el.getBoundingClientRect();
      if (r.width === 0) return fall();
      if (on.rl === undefined) on.rl = r.left;
      const dx = r.left - on.rl;
      if (dx) {
        pos.x += dx; on.rl = r.left;
        on.x0 = Math.max(on.x0 + dx, 4); on.x1 = Math.min(on.x1 + dx, window.innerWidth - 4);
      }
      on.y = on.foot ? r.bottom : r.top;
    } else on.y = window.innerHeight - 1;
    pos.y = on.y;
    if (pos.x < on.x0 - 4 || pos.x > on.x1 + 4) fall();
  }

  function link(a, b, fromX = pos.x) {
    const [a0, a1] = range(a), [b0, b1] = range(b);
    if (a1 < a0 || b1 < b0) return null;
    let tx, lx;
    const lo = Math.max(a0, b0), hi = Math.min(a1, b1);
    if (lo <= hi) { tx = clamp(fromX, lo, hi); lx = tx; }
    else if (b0 > a1) { tx = a1; lx = b0; }
    else { tx = a0; lx = b1; }
    const rise = a.y - b.y, dx = Math.abs(lx - tx);
    if (Math.abs(rise) < 6) return null;
    // a cat jumps about one and a half lengths up; with the zoomies, far higher and further
    const up = zooming() ? 5 : 1.5, across = zooming() ? 6 : 2.6;
    if (rise > up * L() || dx > across * L() || rise < -5 * L()) return null;
    return { tx, lx };
  }
  const reachable = () => surfaces.filter((b) => b !== on && usable(b) && link(on, b));

  function routeTo(target) {
    if (!on || target === on) return null;
    const list = surfaces.filter(usable);
    const prev = new Map([[on, null]]);
    let frontier = [on];
    for (let depth = 0; depth < 5 && frontier.length && !prev.has(target); depth++) {
      const nextF = [];
      for (const a of frontier) for (const b of list) {
        if (prev.has(b) || !link(a, b, (a.x0 + a.x1) / 2)) continue;
        prev.set(b, a); nextF.push(b);
      }
      frontier = nextF;
    }
    if (!prev.has(target)) return null;
    const path = [];
    for (let s = target; s && s !== on; s = prev.get(s)) path.unshift(s);
    const steps = []; let a = on, x = pos.x;
    for (const b of path) {
      const l = link(a, b, x); if (!l) return null;
      steps.push({ walk: l.tx, run: zooming() || laser, surface: a.key }, { jump: { key: b.key, foot: !!b.foot, lx: l.lx } });
      a = b; x = l.lx;
    }
    return steps;
  }
  function hopSteps(b) {
    const r = routeTo(b);
    if (r) { visited.push(b.key); if (visited.length > 4) visited.shift(); }
    return r;
  }

  // ---- plans --------------------------------------------------------------------
  function toPosture(want) {
    if (posture === want) return [];
    if (want === 'stand') return posture === 'sit' ? [{ clip: 'standup' }] : [{ clip: 'wake' }];
    if (want === 'sit') return posture === 'stand' ? [{ clip: 'sitdown' }] : [{ clip: 'wake' }, { clip: 'sitdown' }];
    return posture === 'sit' ? [{ clip: 'liedown' }] : [{ clip: 'sitdown' }, { clip: 'liedown' }];
  }
  const canSleep = () => has('liedown') && has('sleep') && has('wake');
  const act = (steps, want = 'stand') => { queue = [...toPosture(want), ...steps]; step = null; queue.flatMap(clipsOf).forEach(ensure); };

  function plan() {
    if (!on) return [{ wait: 0.2 }];
    if (reduced || held) return [...toPosture('sit'), { clip: 'sitidle', dur: held ? 1.2 : 1e9 }];
    const stand = toPosture('stand');
    const [x0, x1] = range(on);
    // off the safe part of a ledge (he landed near its end): step back from the edge first
    if (posture === 'stand' && x1 > x0 && (pos.x < x0 - 2 || pos.x > x1 + 2)) return [{ walk: clamp(pos.x, x0, x1), nudge: true }];
    const roomy = x1 - x0 > 0.4 * L();
    const reach = reachable();
    if (laser && pointer) return chase(reach, stand);
    if (zooming()) {
      // up, up: the higher the ledge the better, and far ones too
      const far = surfaces.filter((s) => s !== on && usable(s) && link(on, s));
      const high = far.filter((s) => s.y < on.y - 0.5 * L()).sort((a, b) => a.y - b.y);
      const target = high.length && Math.random() < 0.65 ? pick(high.slice(0, 3)) : far.length ? pick(far) : null;
      const r = target && Math.random() < 0.85 ? hopSteps(target) : null;
      if (r) return [...stand, ...r];
      if (roomy) return [...stand, { walk: pos.x - x0 > x1 - pos.x ? x0 : x1, run: true }];
      return [...stand, { clip: 'play' }];
    }
    if (zoomOn) {   // the burst is over: he sits, tail wrapped, catching his breath
      zoomOn = false;
      return [...stand, { clip: 'sitdown' }, { clip: 'sitidle', dur: rand(3, 5) }];
    }
    if (goal && performance.now() > goal.at) {
      const g = goal; goal = null;
      const s = surfaces.find((q) => q.el && !q.foot && usable(q) && q.el.matches('[data-window-titlebar]') && g.win.contains(q.el));
      const r = s && Math.random() < 0.7 && hopSteps(s);
      if (r) return [...stand, ...r, { clip: 'idle', dur: rand(1.5, 3) }];
    }
    if (!roomy) {   // a perch (an icon): sit a while, wash, then hop off
      const stay = usable(on) && Math.random() < 0.6;
      if (stay && posture !== 'sit') return [...toPosture('sit'), { clip: 'sitidle', dur: rand(4, 9) }];
      if (stay && Math.random() < 0.5) return [{ clip: 'groom' }, { clip: 'sitidle', dur: rand(2, 4) }];
      const r = reach.length && hopSteps(pick(reach));
      return r ? [...stand, ...r] : [...toPosture('sit'), { clip: 'sitidle', dur: rand(4, 8) }];
    }
    const fresh = reach.filter((s) => !visited.includes(s.key));
    const choices = [
      ['walk', 6], ['run', 1.2], ['sit', 2.5], ['groom', 2], ['idle', 2], ['stretch', 1], ['play', 1],
      ['sleep', canSleep() ? 1.4 : 0], ['hop', reach.length ? 3.4 : 0], ['trip', surfaces.length > 4 ? 1.3 : 0],
    ];
    let r = Math.random() * choices.reduce((s, c) => s + c[1], 0);
    let what = 'idle';
    for (const [name, w] of choices) { if ((r -= w) <= 0) { what = name; break; } }
    const walkTo = (gait = 'walk') => {
      const m = minWalk(gait);
      const left = pos.x - x0, right = x1 - pos.x;
      if (Math.max(left, right) < m) return pos.x;               // no room to stroll: stay
      if (left >= m && (right < m || Math.random() < 0.5)) return rand(x0, pos.x - m);
      return rand(pos.x + m, x1);
    };
    switch (what) {
      case 'walk': return [...stand, { walk: walkTo() }, { clip: 'idle', dur: rand(1.5, 3.5) }];
      case 'run': { const t = walkTo('run'); return [...stand, { walk: t, run: true }, { clip: 'idle', dur: rand(1.5, 3) }]; }
      case 'idle': return [...stand, { clip: 'idle', dur: rand(3, 6) }];
      case 'stretch': return [...stand, { clip: 'stretch' }, { clip: 'idle', dur: 1.5 }];
      case 'play': return [...stand, { clip: 'play' }, { clip: 'idle', dur: 1.5 }];
      case 'groom': return [...toPosture('sit'), { clip: 'sitidle', dur: rand(1.5, 3) }, { clip: 'groom' }, { clip: 'sitidle', dur: rand(3, 5) }];
      case 'sit': return [...toPosture('sit'), { clip: 'sitidle', dur: rand(5, 10) }];
      case 'sleep': return [...toPosture('sleep'), { clip: 'sleep', dur: rand(14, 28) }];
      case 'hop': {
        const s = hopSteps(pick(fresh.length ? fresh : reach));
        return s ? [...stand, ...s, { clip: 'idle', dur: rand(1.5, 3) }] : [...stand, { clip: 'idle', dur: 3 }];
      }
      case 'trip': {
        const far = surfaces.filter((s) => s !== on && usable(s) && !visited.includes(s.key));
        const top = far.length ? (Math.random() < 0.5 ? far.reduce((a, b) => (b.y < a.y ? b : a)) : pick(far)) : null;
        const s = top && hopSteps(top);
        return s ? [...stand, ...s, { clip: 'idle', dur: rand(1.5, 3) }] : [...stand, { walk: walkTo() }];
      }
      default: return [...stand, { clip: 'idle', dur: 3 }];
    }
  }

  // The laser: he runs for the dot, steers as it moves, and pounces when it's in reach.
  function chase(reach, stand) {
    const [x0, x1] = range(on);
    const p = pointer;
    const dist = (s) => Math.hypot(clamp(p.x, s.x0, s.x1) - p.x, s.y - p.y);
    const here = dist(on);
    const better = reach.filter((s) => dist(s) < here - 0.6 * L()).sort((a, b) => dist(a) - dist(b))[0];
    if (better) { const r = routeTo(better); if (r) return [...stand, ...r]; }
    const dx = p.x - pos.x, up = on.y - p.y;
    if (Math.abs(dx) < 0.8 * L() && up > -0.2 * L() && up < 2.4 * L()) return [...stand, { pounce: true }, { clip: 'idle', dur: 0.25 }];
    const tx = clamp(p.x, x0, x1);
    if (Math.abs(tx - pos.x) > 0.25 * L()) return [...stand, { walk: tx, run: Math.abs(tx - pos.x) > 1.1 * L(), chase: true }];
    return [...stand, { clip: 'idle', dur: 0.25 }];
  }

  const find = (j) => surfaces.find((s) => s.key === j.key && !!s.foot === j.foot);

  // ---- locomotion: in, loop (as long as needed), out; the body moves as the paws push ----
  function carry(c, a, b) { let d = 0; for (let i = a; i < b; i++) d += c.v[i] || 0; return d * D; }
  const minWalk = (gait = 'walk') => { const c = C(gait); return c ? 0.55 * BOOST[gait] * (carry(c, 0, c.loop[0]) + carry(c, c.loop[1], c.n)) : 40; };
  const turnFirst = (s) => { queue.unshift(s); step = { clip: 'turn', turn: true }; show('turn'); };

  function startStep(s) {
    // wait for the sheets this step needs (normally already decoded ahead)
    const need = clipsOf(s).filter((n) => has(n) && !loaded(n));
    if (need.length) { need.forEach(ensure); step = { pending: s }; return; }
    step = s;
    if (s.walk !== undefined) {
      if (s.surface && on && s.surface !== on.key) { queue = []; step = null; return; }
      const dist = Math.abs(s.walk - pos.x), dir = Math.sign(s.walk - pos.x);
      let name = s.run && has('run') ? 'run' : 'walk';
      if (name === 'run' && dist < minWalk('run')) name = 'walk';
      if (dist < (s.nudge || s.chase ? 0.12 * L() : minWalk('walk'))) { step = null; return; }
      if (dir !== facing) return turnFirst(s);
      const c = C(name), [l0, l1] = c.loop, b = BOOST[name];
      const din = carry(c, 0, l0) * b, dout = carry(c, l1, c.n) * b;
      s.gait = name; s.left = dist; s.dir = dir;
      // a short walk: the setting-off and settling strides, shortened to fit
      s.scale = Math.min(1, dist / (din + dout));
      s.rate = c.fps * (name === 'run' || s.chase ? fast() : 1);
      show(name, 0);
      return;
    }
    if (s.pounce) {
      if (!on || !pointer) { step = null; return; }
      const dir = Math.sign(pointer.x - pos.x);
      if (dir && dir !== facing && Math.abs(pointer.x - pos.x) > 0.15 * L()) return turnFirst(s);
      const [x0, x1] = range(on);
      s.jump = { key: on.key, foot: !!on.foot, lx: clamp(pointer.x, x0, x1) };
      s.top = clamp(pointer.y, on.y - 2.3 * L(), on.y - 0.35 * L());
      s.quick = true;
    }
    if (s.jump) {
      const b = find(s.jump);
      if (!b || b.hidden) { queue = []; step = null; return; }
      const dir = Math.sign(s.jump.lx - pos.x);
      if (dir && dir !== facing && Math.abs(s.jump.lx - pos.x) > 8) return turnFirst(s);
      const j = C('jump'), a0 = j.air?.[0] ?? Math.floor(j.n * 0.4);
      s.phase = 0;
      if (laser || zooming()) s.quick = true;          // in a hurry: no long look before he leaps
      // a pounce skips the slow settle into the crouch: straight to the wiggle
      show('jump', s.quick ? Math.floor(a0 * 0.5) : 0);
      return;
    }
    if (s.clip) {
      if (!show(s.clip, 0)) { step = null; return; }
      s.rate = C(s.clip).fps * (s.turn || s.clip === 'turn' ? fast() : 1);
    }
  }

  function fall(vx = 0, vy = 0, thrown = false, rot = 0) {
    air = { vx, vy, thrown, rot, w: 0 };
    on = null; step = null; queue = []; posture = 'stand';
    anim.pivot = null;
    const c = C('jump');
    show('jump', c?.air?.length ? c.air[Math.floor(c.air.length * 0.45)] : 0);
  }

  // where he comes down when he reaches the bottom of the screen: the floor beside the Dock,
  // or the Dock itself if he is over it (never a gap, never behind it)
  function groundAt(x) {
    const low = surfaces.filter((s) => !s.hidden && (!s.el || s.dock));
    if (!low.length) return { key: 'floor', el: null, x0: 6, x1: window.innerWidth - 6, y: window.innerHeight - 1, layer: -1 };
    return low.reduce((best, s) => {
      const d = x < s.x0 ? s.x0 - x : x > s.x1 ? x - s.x1 : 0;
      return !best || d < best.d ? { s, d } : best;
    }, null).s;
  }

  function land(s) {
    const thrown = air.thrown;
    air = null; on = s; s.rl = s.el ? s.el.getBoundingClientRect().left : 0;
    pos.y = s.y; pos.x = clamp(pos.x, s.x0 + 4, s.x1 - 4);
    const c = C('jump'), last = c.air?.length ? c.air[c.air.length - 1] + 1 : c.n - 8;
    show('jump', last);
    step = { landing: true };
    queue = [{ clip: 'idle', dur: thrown ? 1.2 : 0.6 }];
    if (thrown) say(pick(['mrrp.', 'hey.', '!', 'hmph.']));
  }

  function update(dt) {
    scanT -= dt;
    if (scanT <= 0) { scan(); scanT = 0.25; }
    if (!placed) {
      const s = surfaces.find((q) => q.dock && usable(q)) || surfaces.find((q) => !q.el && usable(q)) || surfaces[0];
      if (!s) return;
      placed = true; on = s;
      pos.x = s.x0 + (s.x1 - s.x0) * (s.dock ? 0.8 : 0.7); pos.y = s.y; facing = -1;
      posture = 'sit'; show('sitidle', 0); step = { clip: 'sitidle', dur: rand(3, 5), rate: C('sitidle').fps };
    }
    const c = C(anim.clip);
    tiltTo = 0;

    // held: he hangs from where you took him and swings like a body on a pivot
    if (drag?.moved) {
      const a = Math.min(1, dt * 10);
      const vx = (drag.x - drag.px) / dt, vy = (drag.y - drag.py) / dt;
      const nvx = drag.vx + (vx - drag.vx) * a, nvy = drag.vy + (vy - drag.vy) * a;
      drag.ax += ((nvx - drag.vx) / dt - drag.ax) * a; drag.ay += ((nvy - drag.vy) / dt - drag.ay) * a;
      drag.vx = nvx; drag.vy = nvy; drag.px = drag.x; drag.py = drag.y;
      pos.x = drag.x; pos.y = drag.y;
      if (drag.r) {
        // a flick of the hand swings him, but never round and round
        const G = SWING_G * L(), ax = clamp(drag.ax, -1.6 * G, 1.6 * G), ay = clamp(drag.ay, -1.2 * G, 0.8 * G);
        const kg = (0.24 * L()) ** 2;
        let left = dt;
        while (left > 1e-6) {
          const h = Math.min(1 / 240, left); left -= h;
          const co = Math.cos(drag.th), si = Math.sin(drag.th);
          const rx = drag.r.x * co - drag.r.y * si, ry = drag.r.x * si + drag.r.y * co;
          const tau = rx * (G - ay) + ry * ax;
          drag.w = clamp(drag.w + (tau / (rx * rx + ry * ry + kg) - 2.8 * drag.w) * h, -11, 11);
          drag.th += drag.w * h;
        }
      }
      if (c) { anim.f += c.fps * dt; if (anim.f >= c.n) anim.f -= c.n; }
      return;
    }

    if (air) {
      const G = G_LEN * L(), py = pos.y;
      air.vy += G * dt;
      pos.x += air.vx * dt; pos.y += air.vy * dt;
      // the righting reflex: he twists round to land feet first
      air.w += (-180 * air.rot - 2 * Math.sqrt(180) * air.w) * dt; air.rot += air.w * dt;
      if (pos.x < 24) { pos.x = 24; air.vx = Math.abs(air.vx) * 0.4; }
      if (pos.x > window.innerWidth - 24) { pos.x = window.innerWidth - 24; air.vx = -Math.abs(air.vx) * 0.4; }
      const roof = 30 + 0.55 * L();
      if (pos.y < roof && air.vy < 0) { pos.y = roof; air.vy = Math.abs(air.vy) * 0.25; }
      if (Math.abs(air.vx) > 60 && Math.sign(air.vx) !== facing && Math.abs(air.rot) < 0.6) { facing = Math.sign(air.vx); anim.mirror = facing < 0; }
      if (air.vy > 0) {
        let hit = null;
        for (const s of surfaces) {
          if (s.hidden || pos.x < s.x0 - 2 || pos.x > s.x1 + 2) continue;
          if (py <= s.y + 1 && pos.y >= s.y && (!hit || s.y < hit.y)) hit = s;
        }
        if (!hit && pos.y >= window.innerHeight - 1) hit = groundAt(pos.x);
        if (hit) land(hit);
      }
      return;
    }

    ride();
    if (air) return;
    if (!step) {
      if (!queue.length) { queue = plan(); lastPlan = queue.map((q) => Object.keys(q).join('+')).join(','); }
      queue.flatMap(clipsOf).forEach(ensure);
      if (queue.length) startStep(queue.shift());
      return;
    }
    if (step.pending) {
      if (clipsOf(step.pending).every((n) => !has(n) || loaded(n))) { const s = step.pending; step = null; startStep(s); }
      return;
    }

    // walking / running
    if (step.walk !== undefined && step.gait) {
      const g = C(step.gait), [l0, l1] = g.loop, b = BOOST[step.gait];
      // the laser moved: steer for it (or stop and turn when it went behind him)
      if (step.chase && laser && pointer && on) {
        const [x0, x1] = range(on);
        const ahead = (clamp(pointer.x, x0, x1) - pos.x) * step.dir;
        step.left = ahead > 0 ? Math.max(ahead, Math.min(step.left, 0.2 * L())) : Math.min(step.left, 0.5);
        if (ahead > 0 && step.gait === 'run') step.scale = 1;
      }
      const f = Math.floor(anim.f);
      const seg = f < l0 ? 0 : f < l1 ? 1 : 2;
      let move = (g.v[f] || 0) * D * b * step.rate * dt * step.scale;
      if (seg === 2) move *= step.outScale ?? 1;
      const d = Math.min(move, Math.max(0, step.left));
      pos.x += d * step.dir; step.left -= d;
      anim.f += step.rate * dt;
      anim.wrap = seg === 1;
      if (seg < 2 && anim.f >= l1) {
        const dout = carry(g, l1, g.n) * b, dloop = carry(g, l0, l1) * b;
        if (step.left > dout + 0.4 * dloop) anim.f -= l1 - l0;         // another stride
        else step.outScale = clamp(step.left / Math.max(1, dout * step.scale), 0.45, 1.6);   // settle onto the mark
      }
      if (anim.f >= g.n) { anim.f = g.n - 1; step = null; }
      return;
    }

    // jumping: crouch and wiggle, a real ballistic arc, land and settle
    if (step.jump) {
      const j = C('jump'); const a0 = j.air?.[0] ?? Math.floor(j.n * 0.4), a1 = j.air?.[j.air.length - 1] ?? Math.floor(j.n * 0.65);
      if (step.phase === 0) {
        anim.f += j.fps * (step.quick ? 3.4 : 2.3) * dt;
        if (anim.f < a0) return;
        const b = find(step.jump);
        if (!b || b.hidden) { step = null; queue = []; return; }
        const lx = clamp(step.jump.lx, b.x0 + 4, b.x1 - 4);
        let top = step.top ?? Math.min(pos.y, b.y) - (0.3 * L() + 0.12 * Math.abs(lx - pos.x));
        top = Math.min(Math.max(top, 34 + 0.75 * L()), Math.min(pos.y, b.y) - 4);   // never out the top of the screen
        const G = G_LEN * L();
        const tUp = Math.sqrt((2 * Math.max(1, pos.y - top)) / G), tDown = Math.sqrt((2 * Math.max(1, b.y - top)) / G);
        step.arc = { x0: pos.x, x1: lx, y0: pos.y, top, G, tUp, T: tUp + tDown, t: 0 };
        on = null; step.phase = 1; anim.f = a0;
        return;
      }
      if (step.phase === 1) {
        const r = step.arc; r.t += dt;
        const u = Math.min(1, r.t / r.T);
        pos.x = r.x0 + (r.x1 - r.x0) * u;
        const tt = r.t - r.tUp; pos.y = r.top + 0.5 * r.G * tt * tt;
        anim.f = a0 + (a1 - a0) * u;
        // nose up as he rises, down as he comes in
        const vx = Math.max(Math.abs(r.x1 - r.x0) / r.T, 0.6 * L()), vy = r.G * tt;
        tiltTo = clamp(facing * Math.atan2(vy, vx) * 0.45, -0.45, 0.45);
        if (u >= 1) {
          const b = find(step.jump);
          if (!b || b.hidden) return fall(0, 200);
          on = b; b.rl = b.el ? b.el.getBoundingClientRect().left : 0; pos.y = b.y; step.phase = 2; anim.f = a1 + 1;
        }
        return;
      }
      anim.f += j.fps * (step.quick ? 3.2 : 2.2) * dt;
      if (anim.f >= j.n - 1) { anim.f = j.n - 1; step = null; }
      return;
    }

    if (step.landing) {
      anim.f += c.fps * 2.2 * dt;
      if (anim.f >= c.n - 1) step = null;
      return;
    }
    if (step.wait !== undefined) { step.wait -= dt; if (step.wait <= 0) step = null; return; }

    // a clip: once through, or looped for `dur` seconds
    if (!c) { step = null; return; }
    anim.f += (step.rate || c.fps) * dt;
    if (step.dur !== undefined && c.loop) {
      step.dur -= dt;
      const [l0, l1] = c.loop;
      anim.wrap = true;
      if (anim.f >= l1) anim.f = l0 + ((anim.f - l0) % (l1 - l0));
      if (step.dur <= 0 && anim.f < l0 + 1) step = null;   // end on the loop's start: the rest pose
      // (don't wait out a long loop for its start: chasing, he can't; idle, not for long)
      if (step && step.dur < (laser || zooming() ? 0 : -1.5)) step = null;
      return;
    }
    if (anim.f >= c.n - 1) {
      anim.f = c.n - 1;
      if (step.turn || anim.clip === 'turn') { pos.x += c.dx * D * facing; facing = -facing; anim.mirror = facing < 0; show('idle', 0); }
      if (AFTER[anim.clip]) posture = AFTER[anim.clip];
      step = null;
    }
  }

  function place() {
    tilt += (tiltTo - tilt) * Math.min(1, (1 / 60) * 14);
    let rot = 0, oy = OY;
    if (drag?.moved && drag.r) rot = drag.th;
    else if (air) { rot = air.rot; oy = OY - 0.3 * L(); }
    else if (Math.abs(tilt) > 0.002) { rot = tilt; oy = OY - 0.3 * L(); }
    canvas.style.transformOrigin = `${OX}px ${oy.toFixed(1)}px`;
    canvas.style.transform = `translate3d(${(pos.x - OX).toFixed(1)}px, ${(pos.y - OY).toFixed(1)}px, 0)${rot ? ` rotate(${rot.toFixed(4)}rad)` : ''}`;
    const len = L();
    const tall = posture === 'sleep' ? 0.3 : 0.64;
    const wide = posture === 'sit' ? 0.4 : posture === 'sleep' ? 0.46 : 0.8;
    let hx = pos.x - (wide * len) / 2, top = pos.y - tall * len;
    if (drag?.moved) { hx = pos.x - 0.25 * len; top = pos.y - 0.15 * len; }
    if (hitbox) {
      hitbox.style.width = `${(drag?.moved ? 0.5 : wide) * len | 0}px`; hitbox.style.height = `${(drag?.moved ? 0.8 : tall) * len | 0}px`;
      hitbox.style.transform = `translate3d(${hx.toFixed(1)}px, ${top.toFixed(1)}px, 0)`;
    }
    if (follower) follower.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${(top - 0.05 * len).toFixed(1)}px, 0)`;
    if (laser && pointer) dot.style.transform = `translate3d(${pointer.x}px, ${pointer.y}px, 0)`;
  }

  // ---- loop ---------------------------------------------------------------------
  let raf = 0, last = performance.now();
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    if (!ready || document.hidden) return;
    update(dt);
    glow += ((zooming() ? 1 : 0) - glow) * Math.min(1, dt * (zooming() ? 4 : 1.5));
    place();
    draw();
  };

  fetch(`${BASE}cat.json?v=${VER}`).then((r) => r.json()).then((meta) => {
    if (destroyed) return;
    M = meta;
    size();
    Promise.all(['sitidle', 'idle'].map(ensure)).then(() => {
      if (destroyed) return;
      ready = true;
      requestAnimationFrame(() => { canvas.style.opacity = '1'; });
      onReady?.(api);
    });
    CORE.forEach(ensure);
    // the rest, fetched (not decoded) a little later, so any action can start at once
    setTimeout(() => Object.keys(M.clips).forEach((n) => {
      if (!blobs[n] && !pending[n]) fetch(`${BASE}${n}.webp?v=${VER}`).then((r) => r.ok && r.blob()).then((b) => { if (b) blobs[n] = b; }).catch(() => {});
    }), 4000);
    raf = requestAnimationFrame(frame);
  }).catch((e) => console.warn('cat: could not load', e));

  const onMove = (e) => {
    pointer = { x: e.clientX, y: e.clientY };
    if (drag) { drag.x = e.clientX; drag.y = e.clientY; if (!drag.moved && Math.hypot(drag.x - drag.sx, drag.y - drag.sy) > 5) pickUp(); }
  };
  function pickUp() {
    drag.moved = true; drag.px = drag.x; drag.py = drag.y;
    air = null; on = null; step = null; queue = []; posture = 'stand'; tilt = 0;
    const h = has('held') && loaded('held') ? C('held') : null;
    if (!h) {
      const c = C('jump'); drag.r = null;
      show('jump', c?.air?.length ? c.air[Math.floor(c.air.length * 0.45)] : 0);
      return;
    }
    // where on him you took hold: 0 at his rump, 1 at his head. The hanging drawing's spine
    // runs from its rump (pts.butt) up to the scruff (its anchor); he hangs from that point.
    const u = clamp((drag.lx + 0.36) / 0.72, 0, 1);
    const w = clamp((u - 0.05) / 0.7, 0, 1);
    const [bx, by] = h.pts.butt, [cx, cy] = h.pts.com;
    const px = bx * (1 - w) * k, py = by * (1 - w) * k;
    anim.pivot = { x: px, y: py };
    drag.r = { x: (cx * k - px) * facing, y: cy * k - py };   // his weight, from the hand
    // he starts as he was, lying along the ground (head toward where he faced), then swings
    drag.th = facing * Math.PI / 2; drag.w = 0;
    show('held', 0); anim.wrap = true;
    if (Math.random() < 0.7) say(pick(['mrrow?', '?!', 'mew.', 'hey…', 'where to?']));
  }
  const onUp = () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (!d.moved) { api.stroke(); return; }
    const vx = clamp(d.vx, -1100, 1100), vy = clamp(d.vy, -1100, 700);
    if (!d.r) { fall(vx, vy, true); return; }
    // let go: his middle carries on from where it was, turned as it hung
    const co = Math.cos(d.th), si = Math.sin(d.th);
    const cxw = d.x + d.r.x * co - d.r.y * si, cyw = d.y + d.r.x * si + d.r.y * co;
    const rot = wrapA(d.th - facing * Math.PI / 2);
    fall(vx, vy, true, rot);
    air.w = d.w * 0.5;
    pos.x = cxw; pos.y = cyw + 0.3 * L();
  };
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  window.addEventListener('resize', size);

  const api = {
    setHitbox(el) { hitbox = el; },
    setFollower(el) { follower = el; },
    hold(v) { held = v; },
    grab(e) {
      if (!ready || reduced) return;
      drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, px: e.clientX, py: e.clientY, vx: 0, vy: 0, ax: 0, ay: 0, moved: false,
        lx: ((e.clientX - pos.x) * facing) / L(), ly: (pos.y - e.clientY) / L() };
    },
    stroke() {
      if (!ready) return;
      say(pick(['purrr.', 'mrrp.', '♥']));
      if (reduced || air || posture === 'sleep') return;
      act([{ clip: 'sitidle', dur: 1.5 }, { clip: 'groom' }, { clip: 'sitidle', dur: 3 }], 'sit');
    },
    play() { if (ready && !reduced && !air) act([{ clip: 'play' }, { clip: 'idle', dur: 1.5 }]); },
    nap() {
      if (!ready || air) return;
      zoomUntil = 0; zoomOn = false;
      if (canSleep()) act([{ clip: 'sleep', dur: 30 }], 'sleep');
      else act([{ clip: 'sitidle', dur: 20 }], 'sit');
    },
    zoomies() {
      if (!ready || reduced || air) return;
      zoomUntil = performance.now() + 18000; zoomOn = true;
      ['run', 'turn', 'jump'].forEach(ensure); act([]);
    },
    laser(v) {
      if (!ready || reduced) return;
      const was = laser; laser = v; dot.style.display = v ? 'block' : 'none';
      if (v) { ['run', 'turn', 'jump', 'walk'].forEach(ensure); act([]); }
      else if (was && !air) act([{ clip: 'sitidle', dur: 3 }], 'sit');
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('resize', size);
      Object.values(bitmaps).forEach((b) => b.close?.());
      canvas.remove(); dot.remove();
    },
  };
  if (import.meta.env?.DEV) {
    window.__cat2d = { api, state: () => ({ pos: { ...pos }, facing, posture, on: on?.key === 'floorL' || on?.key === 'floorR' ? on.key : on?.dock ? 'dock' : on?.el?.className?.slice?.(0, 30) || on?.key, clip: anim.clip, f: anim.f, step: step && Object.keys(step).join('+'), air: !!air, ready, L: M && L(), loaded: Object.keys(bitmaps), drag: drag && { th: drag.th, moved: drag.moved }, plan: lastPlan, pointer }),
      force: (steps, want) => act(steps, want) };
  }
  return api;
}
