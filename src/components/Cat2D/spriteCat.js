// Toothless, the desktop cat: a painted black cat animated frame by frame, the way the
// Flash desktop pets were (MyFelix). Every action is a sequence of drawn frames
// (public/cat2d/<action>.webp sprite sheets at 24 fps, cat.json describes them), all drawn
// from one camera, so every action starts and ends on the same pose in the same place:
// standing, sitting or asleep. Nothing here is a puppet of parts; each frame is the whole cat.
// Between two drawn frames the engine cross-fades (exact, in premultiplied alpha) while the
// drawing moves slowly, so the motion stays fluid at any speed on any display.
//
// He lives on the page's real surfaces (surfaces.js): the floor, the Dock, window title
// bars, desktop icons, ledges inside windows, his bed. He walks and runs (the body moves
// exactly as far as the planted paws push), turns round, jumps between ledges on a
// real-gravity arc, rides a window you drag, falls when his ledge goes, chases a laser dot,
// a ball of yarn or a butterfly and pounces on them, scratches the wallpaper (the marks fade
// in a few minutes), eats from his bowls and sleeps in his bed. Pick him up by the scruff
// and he dangles; anywhere else and you carry him under the belly; let go and he twists
// round in the air to land on his feet. With the zoomies he tears all over the screen at a
// run, leaps far and high and scrambles up the wallpaper.
import { readWindows, readSurfaces } from './surfaces.js';
import { catStore } from './catStore.js';

const BASE = '/cat2d/';
const VER = 4;                                  // assets are cached for a week: bump with them
const CORE = ['idle', 'walk', 'turn', 'sitdown', 'sitidle', 'standup', 'jump', 'held', 'carry'];
const AFTER = { sitdown: 'sit', standup: 'stand', liedown: 'sleep', settle: 'sleep', wake: 'stand' };
const G_LEN = 20;            // gravity in cat lengths per s² (a cat is ~0.45 m: 9.8 m/s² ≈ 21)
const SWING_G = 15;          // gravity for the swing when held (a touch softer reads better)
const BOOST = { walk: 1, run: 1.3 };
// how much faster than drawn each gait plays: paws and body speed up together, so nothing slides
const TEMPO = { walk: 1.4, run: 1.1 };
const BLEND = 0.12;           // seconds two clips overlap where one hands over to the next
const BUDGET = 260e6;        // decoded sheet bytes kept in memory at once
const ZOOM_MS = 18000;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const now = () => performance.now();

export function createSpriteCat({ layer, onSay, onReady } = {}) {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const el = (tag, style) => { const e = document.createElement(tag); Object.assign(e.style, { position: 'absolute', left: '0', top: '0', pointerEvents: 'none' }, style); e.setAttribute('aria-hidden', 'true'); return e; };
  const marks = el('div', {});                       // scratch marks sit behind everything of his
  layer.appendChild(marks);
  const props = el('div', {});                       // bowls, yarn
  layer.appendChild(props);
  const canvas = el('canvas', { willChange: 'transform', opacity: '0', transition: 'opacity .35s' });
  layer.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const dot = el('i', { left: '-6px', top: '-6px', width: '12px', height: '12px', borderRadius: '50%',
    background: 'radial-gradient(circle, #fff 0 18%, #ff3b30 40%, rgba(255,59,48,0) 72%)', boxShadow: '0 0 14px 4px rgba(255,59,48,.55)',
    display: 'none', willChange: 'transform' });
  layer.appendChild(dot);

  let M = null;                       // cat.json
  const blobs = {}, bitmaps = {}, pending = {}, lastUse = {};
  let destroyed = false, ready = false;
  let D = 0.16, k = 0.5;              // screen px per video px; screen px per sheet px
  let CW = 300, CH = 200, OX = 150, OY = 150;   // canvas size and where the anchor goes in it
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  const pos = { x: 0, y: 0 };
  let facing = 1, posture = 'stand', on = null, placed = false;
  let surfaces = [], scanT = 0, knownWins = null, goal = null, wins = [];
  let queue = [], step = null;
  let air = null, drag = null, held = false, laser = false, pointer = null;
  let zoomUntil = 0, zoomOn = false;
  const zooming = () => now() < zoomUntil;
  let yarn = null, playUntil = 0, fly = null, flyNext = now() + rand(25000, 45000), bowls = null;
  const playing = () => now() < playUntil;
  let meows = 0, lastMeow = 0;
  const sound = () => catStore.get().sound;
  let hitbox = null, follower = null, tilt = 0, tiltTo = 0, lastRot = 0, lastOy = 0;
  let probe = null, probeCtx = null;
  const visited = [];
  let lastPlan = '';
  // what is on screen. pivot: where the drawing hangs from (held), relative to the anchor
  const anim = { clip: 'idle', f: 0, mirror: false, wrap: false, pivot: null };
  // the last picture of the clip before, fading out under the new one for a moment
  let prev = null;

  const L = () => M.baseLen * D;                       // his length on screen, px
  // his paws reach about a third of a length either side of the anchor: keep them on the ledge
  const inset = () => 0.36 * L();
  // a ledge too close under the menu bar would put his head out of the screen
  const usable = (s) => !s.hidden && s.x1 - s.x0 >= 44 && s.y > 40 + 0.72 * L();
  const range = (s) => {
    const x0 = Math.max(s.x0, 0.5 * L()), x1 = Math.min(s.x1, window.innerWidth - 0.5 * L());
    return x1 - x0 >= 2 * inset() + 30 ? [x0 + inset(), x1 - inset()] : [(x0 + x1) / 2, (x0 + x1) / 2];
  };
  const say = (t) => onSay?.(t);
  const C = (name) => M.clips[name];
  const has = (name) => !!(M && M.clips[name]);
  const fast = () => (zooming() ? 1.35 : laser || fly?.chase || playing() ? 1.2 : 1);
  const hurry = () => zooming() || laser || !!fly?.chase || playing();

  // ---- sound: off unless the visitor turns it on; rare, quiet, never from a background tab ----
  function meow(p = 1) {
    if (!sound() || meows >= 3 || now() - lastMeow < 60000 || Math.random() > p) return;
    if (document.visibilityState !== 'visible' || !document.hasFocus()) return;
    meows += 1; lastMeow = now();
    const a = new Audio(`${BASE}${Math.random() < 0.5 ? 'meow' : 'meow2'}.m4a?v=${VER}`);
    a.volume = 0.18;
    a.play().catch(() => {});
  }

  // ---- sheets: fetched once, decoded off the main thread, the least used let go ----------
  const bytesOf = (n) => { const c = C(n); return c.cols * c.w * Math.ceil(c.n / c.cols) * c.h * 4; };
  const clipsOf = (s) => (s.clip ? [s.clip]
    : s.walk !== undefined ? [s.run ? 'run' : 'walk', 'turn']
      : s.jump || s.pounce ? ['jump', 'turn']
        : s.climb ? ['jump', 'climb'] : s.eat ? ['eat', 'turn'] : []);
  const wanted = () => [...(step ? clipsOf(step.pending || step) : []), ...queue.flatMap(clipsOf)];
  function evict() {
    const keep = new Set([anim.clip, 'held', 'carry', 'idle', 'jump', ...wanted()]);
    let total = Object.keys(bitmaps).reduce((s, n) => s + bytesOf(n), 0);
    const order = Object.keys(bitmaps).filter((n) => !keep.has(n)).sort((a, b) => lastUse[a] - lastUse[b]);
    for (const n of order) {
      if (total <= BUDGET) break;
      bitmaps[n].close?.(); delete bitmaps[n]; total -= bytesOf(n);
    }
  }
  function ensure(name) {
    if (!has(name)) return Promise.resolve(false);
    if (bitmaps[name]) { lastUse[name] = now(); return Promise.resolve(true); }
    if (pending[name]) return pending[name];
    const src = blobs[name]
      ? Promise.resolve(blobs[name])
      : fetch(`${BASE}${name}.webp?v=${VER}`).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then((b) => (blobs[name] = b));
    pending[name] = src.then((b) => createImageBitmap(b)).then((bm) => {
      delete pending[name];
      if (destroyed) { bm.close?.(); return false; }
      bitmaps[name] = bm; lastUse[name] = now(); evict();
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
      if (name === 'held' || name === 'carry' || name === 'climb') { R = Math.max(R, Math.hypot(c.w, c.h)); continue; }
      left = Math.max(left, c.ax); right = Math.max(right, c.w - c.ax);
      up = Math.max(up, c.ay); down = Math.max(down, c.h - c.ay);
      R = Math.max(R, Math.hypot(Math.max(c.ax, c.w - c.ax), c.ay));   // turned round his middle in the air
    }
    R *= k;
    const half = Math.max(left * k, right * k, R);
    CW = Math.ceil(half * 2); OX = CW / 2;
    OY = Math.ceil(Math.max(up * k, R)); CH = Math.ceil(OY + Math.max(down * k, R));
    canvas.width = Math.round(CW * dpr); canvas.height = Math.round(CH * dpr);
    canvas.style.width = `${CW}px`; canvas.style.height = `${CH}px`;
    scanT = 0;
    if (bowls || bedEls) placeBowls();
  }

  // ---- drawing ----------------------------------------------------------------
  let lastF = 0;
  function draw(dt = 0) {
    const c = C(anim.clip), im = bitmaps[anim.clip];
    if (!c || !im) return;                  // (a sheet still decoding: keep the last picture)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, CW, CH);
    if (prev) { prev.t += dt; if (prev.t >= BLEND || air || drag?.moved || !bitmaps[prev.clip]) prev = null; }
    const w = prev ? prev.t / BLEND : 1;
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
      ctx.globalAlpha = a * w;
      ctx.drawImage(im, (f % c.cols) * c.w, Math.floor(f / c.cols) * c.h, c.w, c.h, OX - ax, OY - ay, c.w * k, c.h * k);
    };
    // The in-between: an exact cross-fade (adding premultiplied pixels), only while the drawing
    // moves slowly (under a frame per screen refresh) and only in the middle of the step: fast,
    // two frames differ too much and a blend would show as a grey double.
    const df = Math.abs(anim.f - lastF); lastF = anim.f;
    t = df > 0.75 ? Math.round(t) : clamp((t - 0.25) / 0.5, 0, 1);
    if (t < 0.04 || f1 === f0) put(f0, 1);
    else if (t > 0.96) put(f1, 1);
    else { ctx.globalCompositeOperation = 'lighter'; put(f0, 1 - t); put(f1, t); }
    ctx.restore();
    if (prev) {
      // added in premultiplied alpha, like the in-betweens: the two pictures sum to one cat
      const pc = C(prev.clip), pf = clamp(prev.f, 0, pc.n - 1);
      ctx.save();
      if (prev.mirror) { ctx.translate(OX, 0); ctx.scale(-1, 1); ctx.translate(-OX, 0); }
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - w;
      ctx.drawImage(bitmaps[prev.clip], (pf % pc.cols) * pc.w, Math.floor(pf / pc.cols) * pc.h, pc.w, pc.h, OX - pc.ax * k, OY - pc.ay * k, pc.w * k, pc.h * k);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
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

  function show(clip, f = 0, blend = true) {
    if (!has(clip)) return false;
    ensure(clip);
    const same = clip === anim.clip && Math.abs(f - anim.f) < 1.5;
    prev = blend && !same && !anim.pivot && !air && !drag?.moved && bitmaps[anim.clip]
      ? { clip: anim.clip, f: Math.round(anim.f), mirror: anim.mirror, t: 0 } : null;
    anim.clip = clip; anim.f = f; anim.mirror = facing < 0; anim.wrap = false;
    return true;
  }

  // ---- props: bowls, yarn, butterflies, scratch marks -------------------------------
  function img(name, w) {
    const i = el('img', { width: `${w}px`, height: 'auto', willChange: 'transform' });
    i.src = `${BASE}${name}.webp?v=${VER}`; i.alt = ''; i.decoding = 'async';
    return i;
  }
  // His corner, on the floor beside the Dock (the left side, or the right if there's no room):
  // the two bowls nearest the Dock, his bed beyond them. All drawn side on, like him, and
  // sized like the real things: a bowl about a third of his length, the bed about his length.
  const PROP = { food: 80 / 120, water: 64 / 120, bed: 135 / 320 };   // height / width of each picture
  const BED_W = 0.95, BOWL_W = 0.3, BED_Y = 0.468;                     // (BED_Y: the cushion, from the top)
  let bedEls = null;
  function placeBowls() {
    const { food: wantFood, water: wantWater, bed: wantBed } = catStore.get();
    const wantBowls = wantFood || wantWater;
    if (!wantBowls && bowls) { bowls.els.forEach((e) => e.remove()); bowls = null; }
    if (!wantBed && bedEls) { bedEls.forEach((e) => e.remove()); bedEls = null; }
    if (!wantBowls && !wantBed) return;
    const need = (wantBowls ? 1.2 : 0) + (wantBed ? BED_W + 0.5 : 0);
    const s = surfaces.find((q) => q.key === 'floorL' && q.x1 - q.x0 > need * L()) || surfaces.find((q) => q.key === 'floorR' && q.x1 - q.x0 > need * L());
    if (!s) { [...(bowls?.els || []), ...(bedEls || [])].forEach((e) => { e.style.display = 'none'; }); return; }
    const left = s.key === 'floorL', out = left ? -1 : 1;            // away from the Dock
    const edge = left ? s.x1 : s.x0;
    const w = BOWL_W * L();
    let x = edge + out * 0.35 * L();
    if (wantBowls) {
      if (!bowls) { bowls = { els: [img('food', w), img('water', w)] }; bowls.els.forEach((e) => props.appendChild(e)); }
      const water = x, food = water + out * 0.42 * L();
      bowls.s = s.key; bowls.x = [food, water]; bowls.on = [wantFood, wantWater];
      bowls.els.forEach((e, i) => {
        const h = w * (i ? PROP.water : PROP.food);
        e.style.display = bowls.on[i] ? '' : 'none'; e.style.width = `${w}px`;
        e.style.transform = `translate3d(${(bowls.x[i] - w / 2).toFixed(0)}px, ${(s.y - h + 1).toFixed(0)}px, 0)`;
      });
      x = food + out * 0.5 * L();
    }
    if (wantBed) {
      const bw = BED_W * L(), bh = bw * PROP.bed, cx = x + out * bw / 2;
      if (!bedEls) {
        // the bed, and its front wall drawn again over him, so he lies down in it, not on it
        const back = img('bed', bw), front = img('bedfront', bw);
        Object.assign(back.dataset, { catSurface: 'bed', catY: String(BED_Y), catInset: '0.14' });
        front.style.opacity = '0'; front.style.transition = 'opacity .15s';
        props.appendChild(back); layer.insertBefore(front, dot);
        bedEls = [back, front];
      }
      bedEls.forEach((e) => {
        e.style.display = ''; e.style.width = `${bw}px`;
        e.style.transform = `translate3d(${(cx - bw / 2).toFixed(0)}px, ${(s.y - bh + 1).toFixed(0)}px, 0)`;
      });
    }
  }
  // a ball of yarn: rolls, slows, and the cat bats it about
  function spawnYarn() {
    const r = 0.13 * L();
    if (!yarn) { yarn = { el: img('yarn', 2 * r) }; props.appendChild(yarn.el); }
    const [x0, x1] = on ? [on.x0 + r, on.x1 - r] : [r, window.innerWidth - r];
    yarn.s = on; yarn.r = r; yarn.vx = 0; yarn.rot = 0; yarn.fade = 0;
    yarn.x = clamp(pos.x + facing * 1.3 * L(), x0, x1); yarn.y = on ? on.y : window.innerHeight - 1;
    yarn.el.style.opacity = '1'; yarn.el.style.transition = 'opacity .6s';
  }
  function kickYarn() {
    if (!yarn) return;
    yarn.vx = facing * rand(1.6, 3.2) * L() * (Math.random() < 0.2 ? -1 : 1);
    say(pick(['!', 'mrrp!', '']));
  }
  function stepYarn(dt) {
    if (!yarn) return;
    const s = yarn.s && surfaces.find((q) => q.key === yarn.s.key && !!q.foot === !!yarn.s.foot);
    if (s) { yarn.y = s.y; yarn.s = s; }
    const x0 = (s ? s.x0 : 0) + yarn.r, x1 = (s ? s.x1 : window.innerWidth) - yarn.r;
    yarn.x += yarn.vx * dt; yarn.vx *= Math.exp(-1.8 * dt);
    if (yarn.x < x0) { yarn.x = x0; yarn.vx = Math.abs(yarn.vx) * 0.5; }
    if (yarn.x > x1) { yarn.x = x1; yarn.vx = -Math.abs(yarn.vx) * 0.5; }
    yarn.rot += (yarn.vx / yarn.r) * dt;
    yarn.el.style.transform = `translate3d(${(yarn.x - yarn.r).toFixed(1)}px, ${(yarn.y - 2 * yarn.r + 2).toFixed(1)}px, 0) rotate(${yarn.rot.toFixed(3)}rad)`;
    if (!playing() && !yarn.fade) { yarn.fade = now() + 20000; }
    if (yarn.fade && now() > yarn.fade) { yarn.el.style.opacity = '0'; if (now() > yarn.fade + 700) { yarn.el.remove(); yarn = null; } }
  }
  // a butterfly: drifts in from an edge, flutters about for a while, flies off
  function spawnFly() {
    const w = 0.24 * L(), W = window.innerWidth, H = window.innerHeight;
    const fromLeft = Math.random() < 0.5;
    fly = { el: img('fly', w), w, x: fromLeft ? -w : W + w, y: rand(0.35, 0.75) * H, vx: 0, vy: 0, t: 0, life: rand(18, 26), chase: posture !== 'sleep', dodge: 0 };
    fly.visit = posture === 'sleep';
    fly.tx = rand(0.15, 0.85) * W; fly.ty = rand(0.3, 0.85) * H;
    props.appendChild(fly.el);
  }
  function stepFly(dt) {
    if (!fly) return;
    const W = window.innerWidth, H = window.innerHeight;
    fly.t += dt;
    if (fly.visit && !restFly(dt)) return;
    const leaving = fly.t > fly.life;
    if (leaving) { fly.chase = false; fly.tx = fly.x < W / 2 ? -3 * fly.w : W + 3 * fly.w; fly.ty = fly.y - 200; }
    else if (Math.hypot(fly.tx - fly.x, fly.ty - fly.y) < 40 || Math.random() < dt * 0.4) {
      // the next spot: often low, where he can nearly reach it
      fly.tx = clamp(fly.x + rand(-0.4, 0.4) * W, 0.06 * W, 0.94 * W);
      const below = on ? on.y : H;
      fly.ty = clamp(Math.random() < 0.8 ? below - rand(0.7, 2.2) * L() : rand(0.3, 0.8) * H, 60, H - 40);
      fly.tx = clamp(Math.random() < 0.6 ? pos.x + rand(-3, 3) * L() : fly.tx, 0.06 * W, 0.94 * W);
    }
    const sp = (fly.dodge > 0 ? 4 : 1.2) * L();
    fly.dodge -= dt;
    const dx = fly.tx - fly.x, dy = fly.ty - fly.y, d = Math.hypot(dx, dy) || 1;
    fly.vx += ((dx / d) * sp - fly.vx) * Math.min(1, dt * 2.5);
    fly.vy += ((dy / d) * sp - fly.vy) * Math.min(1, dt * 2.5);
    fly.x += fly.vx * dt; fly.y += (fly.vy + Math.sin(fly.t * 7) * 0.6 * L()) * dt;
    const flap = 0.25 + 0.75 * Math.abs(Math.sin(fly.t * 24));
    const ang = Math.atan2(fly.vy, fly.vx) + Math.PI / 2;
    fly.el.style.transform = `translate3d(${(fly.x - fly.w / 2).toFixed(1)}px, ${(fly.y - fly.w / 3).toFixed(1)}px, 0) rotate(${ang.toFixed(2)}rad) scaleX(${flap.toFixed(2)})`;
    if (leaving && (fly.x < -2 * fly.w || fly.x > W + 2 * fly.w)) { fly.el.remove(); fly = null; flyNext = now() + rand(50000, 110000); }
  }
  // While he sleeps a butterfly may come and settle on him (or on the rim of his bed), fan its
  // wings slowly for a while, and drift off. It leaves at once if he stirs.
  function restFly(dt) {
    const asleep = posture === 'sleep' && on && !drag && !air;
    if (!asleep) { fly.visit = false; fly.chase = false; fly.life = 0; fly.dodge = 0.8; return true; }
    if (!fly.spot) {
      const b = on.bed && on.el ? on.el.getBoundingClientRect() : null;
      fly.spot = b && Math.random() < 0.35
        ? () => [b.right - b.width * 0.18, b.top + b.height * 0.22]           // the rim of his bed
        : ((u) => () => {                                                         // on top of him, curled up
          const c = C('sleep'), mid = (c.w / 2 - c.ax) * k * (anim.mirror ? -1 : 1);
          return [pos.x + mid + u * c.w * k, pos.y - c.ay * k + 0.06 * L()];
        })(rand(-0.15, 0.15));
      fly.rest = rand(9, 16);
    }
    const [sx, sy] = fly.spot();
    if (!fly.resting) {
      const dx = sx - fly.x, dy = sy - fly.y, d = Math.hypot(dx, dy);
      if (d < 4) { fly.resting = true; fly.rt = 0; }
      else {
        const sp = Math.min(1.3 * L(), d * 2.2);       // slows as it comes in to land
        fly.vx += ((dx / d) * sp - fly.vx) * Math.min(1, dt * 3);
        fly.vy += ((dy / d) * sp - fly.vy) * Math.min(1, dt * 3);
        fly.x += fly.vx * dt; fly.y += fly.vy * dt + Math.sin(fly.t * 7) * 0.25 * L() * dt * Math.min(1, d / L());
        const flap = 0.25 + 0.75 * Math.abs(Math.sin(fly.t * (d < L() ? 12 : 24)));
        const ang = Math.atan2(fly.vy, fly.vx) + Math.PI / 2;
        fly.el.style.transform = `translate3d(${(fly.x - fly.w / 2).toFixed(1)}px, ${(fly.y - fly.w / 3).toFixed(1)}px, 0) rotate(${ang.toFixed(2)}rad) scaleX(${flap.toFixed(2)})`;
        return false;
      }
    }
    // settled: wings fold and open, slowly
    fly.rt += dt; fly.x = sx; fly.y = sy; fly.vx = 0; fly.vy = 0;
    const fan = 0.3 + 0.7 * (0.5 + 0.5 * Math.cos(fly.rt * 1.4));
    fly.el.style.transform = `translate3d(${(sx - fly.w / 2).toFixed(1)}px, ${(sy - fly.w / 2).toFixed(1)}px, 0) rotate(${(facing * 0.25).toFixed(2)}rad) scaleX(${fan.toFixed(2)})`;
    if (fly.rt > fly.rest) { fly.visit = false; fly.resting = false; fly.chase = false; fly.life = 0; }
    return false;
  }
  // claw marks on the wallpaper where he scratched; they fade over a few minutes
  function wallpaperAt(x, y) {
    const e = document.elementFromPoint(x, y);
    return !!e && !e.closest('[role="dialog"], [data-window-titlebar], [data-cat-dock], button, a, img');
  }
  function addMarks(x, y) {
    if (!wallpaperAt(x, y)) return;
    const h = 0.32 * L(), w = 0.2 * L();
    const m = el('div', { width: `${w}px`, height: `${h}px`, transform: `translate3d(${(x - w / 2).toFixed(0)}px, ${(y - h / 2).toFixed(0)}px, 0) rotate(${(facing * 8).toFixed(0)}deg)`,
      opacity: '0.75', transition: 'opacity 180s linear', mixBlendMode: 'soft-light' });
    m.innerHTML = `<svg width="${w}" height="${h}" viewBox="0 0 20 32"><g fill="none" stroke="#fff" stroke-linecap="round">${
      [3, 8, 13, 17].map((x0, i) => `<path d="M${x0} ${2 + i % 2} Q${x0 + 1.4} 16 ${x0 + 0.4} ${28 - (i % 3)}" stroke-width="${i === 1 || i === 2 ? 1.6 : 1.1}"/>`).join('')}</g></svg>`;
    marks.appendChild(m);
    while (marks.childElementCount > 6) marks.firstChild.remove();
    requestAnimationFrame(() => requestAnimationFrame(() => { m.style.opacity = '0'; }));
    setTimeout(() => m.remove(), 182000);
  }

  // what he is chasing, if anything: the laser dot, a butterfly, his yarn
  function lure() {
    if (laser && pointer) return { x: pointer.x, y: pointer.y, kind: 'laser' };
    if (fly?.chase) return { x: fly.x, y: fly.y, kind: 'fly' };
    if (yarn && playing()) return { x: yarn.x, y: yarn.y - yarn.r, kind: 'yarn' };
    return null;
  }

  // ---- the world ----------------------------------------------------------------
  function scan() {
    wins = readWindows();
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
    if (knownWins) for (const w of wins) if (!knownWins.has(w.el)) goal = { win: w.el, at: now() + 900 };
    knownWins = new Set(wins.map((w) => w.el));
    if (on && !drag && !air) {
      const same = surfaces.find((s) => s.key === on.key && !!s.foot === !!on.foot);
      if (!same || same.hidden) fall();
      else { same.rl = same.el ? same.el.getBoundingClientRect().left : 0; on = same; }
    }
    placeBowls();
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
      on.y = on.foot ? r.bottom : on.fy !== undefined ? r.top + r.height * on.fy : r.top;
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
    const up = zooming() ? 5 : 1.5, across = zooming() ? 7 : 2.6;
    if (rise > up * L() || dx > across * L() || rise < -6 * L()) return null;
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
      steps.push({ walk: l.tx, run: hurry(), surface: a.key }, { jump: { key: b.key, foot: !!b.foot, lx: l.lx } });
      a = b; x = l.lx;
    }
    return steps;
  }
  function hopSteps(b) {
    const r = routeTo(b);
    if (r) { visited.push(b.key); if (visited.length > 5) visited.shift(); }
    return r;
  }
  // the wallpaper is clear straight up from here (no window in the way)
  function wallClear(x, yTop, yBot) {
    const w = 0.3 * L();
    return !wins.some((q) => x + w > q.r.left && x - w < q.r.right && yTop < q.r.bottom && yBot > q.r.top);
  }

  // ---- plans --------------------------------------------------------------------
  function toPosture(want) {
    if (posture === want) return [];
    if (want === 'stand') return posture === 'sit' ? [{ clip: 'standup' }] : wakeUp();
    if (want === 'sit') return posture === 'stand' ? [{ clip: 'sitdown' }] : [...wakeUp(), { clip: 'sitdown' }];
    return posture === 'sit' ? lieDown() : [{ clip: 'sitdown' }, ...lieDown()];
  }
  // lying down, then the head going down onto the paws; and the head coming up before he rises
  const lieDown = () => [{ clip: 'liedown' }, ...(has('settle') ? [{ clip: 'settle' }] : [])];
  const wakeUp = () => [...(has('stir') ? [{ clip: 'stir' }] : []), { clip: 'wake' }];
  const canSleep = () => has('liedown') && has('sleep') && has('wake');
  const act = (steps, want = 'stand') => { queue = [...toPosture(want), ...steps]; step = null; queue.flatMap(clipsOf).forEach(ensure); };
  const bed = () => surfaces.find((s) => s.bed && usable(s));

  function sleepPlan() {
    const b = bed();
    if (b && on !== b && on?.bed !== true) {
      const r = hopSteps(b);
      if (r) return [...toPosture('stand'), ...r, { walk: (b.x0 + b.x1) / 2, nudge: true }, { clip: 'sitdown' }, ...lieDown(), { clip: 'sleep', dur: rand(20, 40) }];
    }
    return [...toPosture('sleep'), { clip: 'sleep', dur: rand(14, 28) }];
  }

  function eatPlan() {
    if (!bowls || !has('eat')) return null;
    const s = surfaces.find((q) => q.key === bowls.s);
    if (!s) return null;
    const steps = [];
    if (on !== s) { const r = hopSteps(s); if (!r) return null; steps.push(...r); }
    const out = [0, 1].filter((j) => bowls.on[j]);
    if (!out.length) return null;
    const i = pick(out), bx = bowls.x[i];
    const side = (on === s ? pos.x : (s.x0 + s.x1) / 2) < bx ? 1 : -1;
    // stand with his head over the bowl, facing it
    steps.push({ walk: bx - side * 0.46 * L(), nudge: true }, { eat: side }, { clip: 'idle', dur: rand(1.5, 3) });
    if (out.length === 2 && Math.random() < 0.5) {
      const bx2 = bowls.x[1 - i], side2 = bx2 > bx ? 1 : -1;
      steps.push({ walk: bx2 - side2 * 0.46 * L(), nudge: true }, { eat: side2 }, { clip: 'idle', dur: 1.5 });
    }
    return [...toPosture('stand'), ...steps];
  }

  function zoomPlan(stand) {
    const W = window.innerWidth, H = window.innerHeight;
    const [x0, x1] = range(on);
    const mid = (s) => (s.x0 + s.x1) / 2;
    // all over the screen: the far ones first, the recent ones least
    const cands = surfaces.filter((s) => s !== on && usable(s) && link(on, s));
    const score = (s) => Math.hypot(mid(s) - pos.x, s.y - pos.y) * (visited.includes(s.key) ? 0.2 : 1) * rand(0.5, 1.6);
    const r = Math.random();
    const climbTop = () => clamp(pos.y - rand(0.3, 0.65) * H, 60 + 1.1 * L(), pos.y - 2.5 * L());
    const canClimb = pos.y > 0.45 * H && (!on.el || on.dock || !on.el.closest?.('[role="dialog"]'));
    if (r < 0.3 && x1 - x0 > 2.5 * L()) return [...stand, { walk: pos.x - x0 > x1 - pos.x ? x0 : x1, run: true }];
    if (r < 0.45 && canClimb) {
      const top = climbTop();
      if (wallClear(pos.x, top - L(), pos.y)) return [...stand, { climb: true, top }];
    }
    if (cands.length) {
      const best = cands.sort((a, b) => score(b) - score(a))[0];
      const rr = hopSteps(best);
      if (rr) return [...stand, ...rr];
    }
    if (canClimb) { const top = climbTop(); if (wallClear(pos.x, top - L(), pos.y)) return [...stand, { climb: true, top }]; }
    if (x1 - x0 > minWalk('run')) return [...stand, { walk: pos.x - x0 > x1 - pos.x ? x0 : x1, run: true }];
    const any = surfaces.filter((s) => s !== on && usable(s) && link(on, s));
    const rr = any.length && hopSteps(pick(any));
    return rr ? [...stand, ...rr] : [...stand, { pounce: true, spot: true }];
  }

  function plan() {
    if (!on) return [{ wait: 0.2 }];
    // Reduced motion: he doesn't wander about on his own, but what the visitor asks for still happens
    if (held || (reduced && !zooming() && !laser && !playing() && !fly?.chase)) return [...toPosture('sit'), { clip: 'sitidle', dur: held ? 1.2 : reduced ? 4 : 1e9 }];
    const stand = toPosture('stand');
    const [x0, x1] = range(on);
    // off the safe part of a ledge (he landed near its end): step back from the edge first
    if (posture === 'stand' && x1 > x0 && (pos.x < x0 - 2 || pos.x > x1 + 2)) return [{ walk: clamp(pos.x, x0, x1), nudge: true }];
    const roomy = x1 - x0 > 0.4 * L();
    const reach = reachable();
    const lu = lure();
    if (lu && (lu.kind !== 'fly' || posture !== 'sleep')) return chase(reach, stand, lu);
    if (zooming()) return zoomPlan(stand);
    if (zoomOn) {   // the burst is over: he sits, tail wrapped, catching his breath
      zoomOn = false; meow(0.5);
      return [...stand, { clip: 'sitdown' }, { clip: 'sitidle', dur: rand(3, 5) }];
    }
    if (goal && now() > goal.at) {
      const g = goal; goal = null;
      const s = surfaces.find((q) => q.el && !q.foot && usable(q) && q.el.matches('[data-window-titlebar]') && g.win.contains(q.el));
      const r = s && Math.random() < 0.7 && hopSteps(s);
      if (r) return [...stand, ...r, { clip: 'idle', dur: rand(1.5, 3) }];
    }
    if (on.bed && posture !== 'sleep' && canSleep() && Math.random() < 0.5) return [...toPosture('sleep'), { clip: 'sleep', dur: rand(20, 40) }];
    if (!roomy) {   // a perch (an icon): sit a while, wash, pat at it, then hop off
      const fav = !!on.el?.hasAttribute?.('data-cat-favorite');
      const stay = usable(on) && Math.random() < (fav ? 0.75 : 0.6);
      if (stay && posture !== 'sit') return [...toPosture('sit'), { clip: 'sitidle', dur: rand(4, 9) }];
      // his favourite (Back to start): he paws at it, as if to press it
      if (stay && has('tap') && Math.random() < (fav ? 0.6 : 0.25)) return [{ clip: 'tap' }, { clip: 'sitidle', dur: rand(2, 4) }];
      if (stay && Math.random() < 0.5) return [{ clip: 'groom' }, { clip: 'sitidle', dur: rand(2, 4) }];
      const r = reach.length && hopSteps(pick(reach));
      return r ? [...stand, ...r] : [...toPosture('sit'), { clip: 'sitidle', dur: rand(4, 8) }];
    }
    const fresh = reach.filter((s) => !visited.includes(s.key));
    const scratchX = pos.x + facing * 0.45 * L(), scratchY = pos.y - 0.75 * L();
    const canScratch = has('scratch') && (!on.el || on.dock) && wallpaperAt(scratchX, scratchY);
    const choices = [
      ['walk', 6], ['run', 1.2], ['sit', 2.5], ['groom', 2], ['idle', 2], ['stretch', 1], ['play', 1], ['tap', has('tap') ? 0.8 : 0],
      ['scratch', canScratch ? 1.1 : 0], ['eat', bowls && has('eat') ? 1.3 : 0],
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
      case 'scratch': return [...stand, { clip: 'scratch', marks: true }, { clip: 'idle', dur: 1.5 }];
      case 'eat': return eatPlan() || [...stand, { clip: 'idle', dur: 2 }];
      case 'groom': return [...toPosture('sit'), { clip: 'sitidle', dur: rand(1.5, 3) }, { clip: 'groom' }, { clip: 'sitidle', dur: rand(3, 5) }];
      case 'sit': return [...toPosture('sit'), { clip: 'sitidle', dur: rand(5, 10) }];
      case 'tap': return [...toPosture('sit'), { clip: 'sitidle', dur: rand(1, 2.5) }, { clip: 'tap' }, { clip: 'sitidle', dur: rand(2, 4) }];
      case 'sleep': return sleepPlan();
      case 'hop': {
        // now and then, up to his favourite perch (Back to start) to sit on it and pat it
        const fav = reach.find((q) => q.el?.hasAttribute?.('data-cat-favorite'));
        const s = hopSteps(fav && Math.random() < 0.35 ? fav : pick(fresh.length ? fresh : reach));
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

  // Chasing: he runs for it, steers as it moves, and pounces when it's in reach (a yarn ball
  // on the ground he sometimes bats instead).
  function chase(reach, stand, p) {
    const [x0, x1] = range(on);
    const dist = (s) => Math.hypot(clamp(p.x, s.x0, s.x1) - p.x, s.y - p.y);
    const here = dist(on);
    const better = reach.filter((s) => dist(s) < here - 0.6 * L()).sort((a, b) => dist(a) - dist(b))[0];
    if (better) { const r = routeTo(better); if (r) return [...stand, ...r]; }
    const dx = p.x - pos.x, up = on.y - p.y;
    // it went behind him: he swings round to keep his eyes on it
    if (Math.sign(dx) !== facing && Math.abs(dx) > 0.3 * L() && posture === 'stand') return [{ clip: 'turn', turn: true }];
    if (Math.abs(dx) < 0.9 * L() && up > -0.2 * L() && up < 2.8 * L()) {
      if (p.kind === 'yarn' && Math.random() < 0.4 && Math.sign(dx || facing) === facing) return [...stand, { clip: 'play', kick: true }, { clip: 'idle', dur: 0.2 }];
      return [...stand, { pounce: true }, { clip: 'idle', dur: 0.25 }];
    }
    const tx = clamp(p.x, x0, x1);
    if (Math.abs(tx - pos.x) > 0.2 * L()) return [...stand, { walk: tx, run: Math.abs(tx - pos.x) > 0.5 * L(), chase: true }];
    return [...stand, { clip: 'idle', dur: 0.15 }];
  }

  const find = (j) => surfaces.find((s) => s.key === j.key && !!s.foot === j.foot);

  // ---- locomotion: in, loop (as long as needed), out; the body moves as the paws push ----
  function carry(c, a, b) { let d = 0; for (let i = a; i < b; i++) d += c.v[i] || 0; return d * D; }
  const minWalk = (gait = 'walk') => { const c = C(gait); return c ? 0.55 * BOOST[gait] * (carry(c, 0, c.loop[0]) + carry(c, c.loop[1], c.n)) : 40; };
  const turnFirst = (s) => { queue.unshift(s); step = { clip: 'turn', turn: true, rate: C('turn').fps * fast() }; show('turn'); };

  function arcTo(b, lx, top) {
    const G = G_LEN * L();
    top = Math.min(Math.max(top, 34 + 0.85 * L()), Math.min(pos.y, b.y) - 4);   // never out the top of the screen
    const tUp = Math.sqrt((2 * Math.max(1, pos.y - top)) / G), tDown = Math.sqrt((2 * Math.max(1, b.y - top)) / G);
    return { x0: pos.x, x1: lx, y0: pos.y, top, G, tUp, T: tUp + tDown, t: 0 };
  }

  function startStep(s) {
    // wait for the sheets this step needs (normally already decoded ahead)
    const need = clipsOf(s).filter((n) => has(n) && !loaded(n));
    if (need.length) { need.forEach(ensure); step = { pending: s }; return; }
    step = s;
    if (s.walk !== undefined) {
      if (s.surface && on && s.surface !== on.key) { queue = []; step = null; return; }
      const dist = Math.abs(s.walk - pos.x), dir = Math.sign(s.walk - pos.x);
      let name = (s.run || zooming()) && has('run') ? 'run' : 'walk';
      // with the zoomies he never walks: too short for a run, he leaps from where he is
      // (but stepping back from a ledge's end, or after prey, is never skipped: plan() would ask for it again, forever)
      if (zooming() && dist < minWalk('run') && !s.nudge && !s.chase) { step = null; return; }
      // chasing or in a hurry he runs even a short way (the strides shorten to fit)
      if (name === 'run' && dist < minWalk('run') && !s.chase && !hurry()) name = 'walk';
      if (dist < (s.nudge || s.chase ? 0.1 * L() : minWalk('walk'))) { if (s.nudge) pos.x = s.walk; step = null; return; }
      if (dir !== facing) return turnFirst(s);
      const c = C(name), [l0, l1] = c.loop, b = BOOST[name];
      const din = carry(c, 0, l0) * b, dout = carry(c, l1, c.n) * b;
      s.gait = name; s.left = dist; s.dir = dir;
      s.scale = Math.min(1, dist / (din + dout));     // a short walk: the first and last strides, shortened
      s.rate = c.fps * (TEMPO[name] || 1) * (name === 'run' || s.chase ? fast() : 1);
      show(name, 0);
      return;
    }
    if (s.eat !== undefined) {
      if (s.eat !== facing) return turnFirst(s);
      step = { clip: 'eat', rate: C('eat').fps };
      show('eat');
      return;
    }
    if (s.pounce) {
      const p = s.spot ? { x: pos.x + facing * 0.6 * L(), y: pos.y - 1.2 * L(), kind: 'spot' } : lure();
      if (!on || !p) { step = null; return; }
      const dir = Math.sign(p.x - pos.x);
      if (dir && dir !== facing && Math.abs(p.x - pos.x) > 0.15 * L()) return turnFirst(s);
      const [x0, x1] = range(on);
      s.jump = { key: on.key, foot: !!on.foot, lx: clamp(p.x, x0, x1) };
      s.top = clamp(p.y, on.y - 2.8 * L(), on.y - 0.35 * L());
      s.quick = true; s.prey = p.kind;
    }
    if (s.jump) {
      const b = find(s.jump);
      if (!b || b.hidden) { queue = []; step = null; return; }
      const dir = Math.sign(s.jump.lx - pos.x);
      if (dir && dir !== facing && Math.abs(s.jump.lx - pos.x) > 8) return turnFirst(s);
      const j = C('jump'), a0 = j.air?.[0] ?? Math.floor(j.n * 0.4);
      s.phase = 0;
      if (hurry()) s.quick = true;          // in a hurry: no long look before he leaps
      show('jump', s.quick ? Math.floor(a0 * 0.5) : 0);
      return;
    }
    if (s.climb) {
      if (!has('climb')) { step = null; return; }
      const j = C('jump'), a0 = j.air?.[0] ?? 40;
      s.phase = 0; show('jump', Math.floor(a0 * 0.5));
      return;
    }
    if (s.clip) {
      if (!show(s.clip, 0)) { step = null; return; }
      s.rate = s.rate || C(s.clip).fps * (s.turn || s.clip === 'turn' ? fast() : 1);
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
    pos.y = s.y; pos.x = clamp(pos.x, Math.max(s.x0 + 4, 0.45 * L()), Math.min(s.x1 - 4, window.innerWidth - 0.45 * L()));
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
    stepYarn(dt); stepFly(dt);
    if (!reduced && !fly && now() > flyNext && !held && !drag && !air && !laser && !zooming() && !playing()) spawnFly();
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
          drag.w = clamp(drag.w + (tau / (rx * rx + ry * ry + kg) - drag.damp * drag.w) * h, -11, 11);
          drag.th += drag.w * h;
          if (drag.limit) drag.th = clamp(drag.th, -drag.limit, drag.limit);
        }
      }
      if (c) { anim.f += c.fps * dt; if (anim.f >= c.n) anim.f -= c.n; anim.wrap = true; }
      return;
    }

    if (air) {
      const G = G_LEN * L(), py = pos.y;
      air.vy += G * dt;
      pos.x += air.vx * dt; pos.y += air.vy * dt;
      // the righting reflex: he twists round to land feet first
      air.w += (-180 * air.rot - 2 * Math.sqrt(180) * air.w) * dt; air.rot += air.w * dt;
      const m = 0.45 * L();
      if (pos.x < m) { pos.x = m; air.vx = Math.abs(air.vx) * 0.4; }
      if (pos.x > window.innerWidth - m) { pos.x = window.innerWidth - m; air.vx = -Math.abs(air.vx) * 0.4; }
      const roof = 40 + 0.75 * L();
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
      // the target moved: steer for it (or stop and turn when it went behind him)
      const p = step.chase && on && lure();
      if (p) {
        const [x0, x1] = range(on);
        const ahead = (clamp(p.x, x0, x1) - pos.x) * step.dir;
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
        step.arc = arcTo(b, lx, step.top ?? Math.min(pos.y, b.y) - (0.3 * L() + 0.12 * Math.abs(lx - pos.x)));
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
        tiltTo = clamp(facing * Math.atan2(vy, vx) * 0.4, -0.3, 0.3);
        // the butterfly sees him coming
        if (fly && step.prey === 'fly' && Math.hypot(fly.x - pos.x, fly.y - (pos.y - 0.4 * L())) < 0.9 * L() && fly.dodge <= 0) {
          fly.dodge = 0.6; fly.tx = fly.x + rand(-1, 1) * 3 * L(); fly.ty = fly.y - rand(1.5, 3) * L();
        }
        if (u >= 1) {
          const b = find(step.jump);
          if (!b || b.hidden) return fall(0, 200);
          on = b; b.rl = b.el ? b.el.getBoundingClientRect().left : 0; pos.y = b.y; step.phase = 2; anim.f = a1 + 1;
          if (step.prey === 'yarn' && yarn && Math.abs(yarn.x - pos.x) < 0.7 * L()) kickYarn();
          if (step.prey === 'laser' && pointer) {
            // where his front paws come down, against where the dot is
            const hit = Math.hypot(pointer.x - (pos.x + facing * 0.35 * L()), pointer.y - (pos.y - 0.15 * L())) < 0.75 * L();
            catStore.onPounce?.(hit);
          }
        }
        return;
      }
      anim.f += j.fps * (step.quick ? 3.2 : 2.2) * dt;
      if (anim.f >= j.n - 1) { anim.f = j.n - 1; step = null; }
      return;
    }

    // climbing the wallpaper: a quick spring at the wall, up hand over hand, then a leap off
    if (step.climb) {
      const j = C('jump'), a0 = j.air?.[0] ?? 40, cl = C('climb');
      if (step.phase === 0) {
        anim.f += j.fps * 3.4 * dt;
        if (anim.f < a0) return;
        on = null; step.phase = 1; step.t = 0; step.y0 = pos.y; anim.f = a0;
        return;
      }
      if (step.phase === 1) {                // the spring up onto the wall
        step.t += dt;
        const u = Math.min(1, step.t / 0.22);
        pos.y = step.y0 - 0.9 * L() * (1 - (1 - u) * (1 - u));
        anim.f = a0 + 4 * u;
        if (u >= 1) { step.phase = 2; show('climb', 0, false); anim.wrap = true; pos.y -= 0.35 * L(); }
        return;
      }
      if (step.phase === 2) {                // up the wall
        pos.y -= 1.9 * L() * fast() * dt;
        anim.f += cl.fps * 1.6 * fast() * dt; if (anim.f >= cl.n) anim.f -= cl.n;
        if (pos.y > step.top) return;
        // at the top: the nearest ledge within a leap, else push off and drop
        const feet = pos.y + 0.35 * L();
        const b = surfaces.filter((s) => usable(s) && s.y >= feet - 0.6 * L() && s.y <= feet + 4 * L())
          .map((s) => ({ s, lx: clamp(pos.x, ...range(s)) }))
          .filter((q) => Math.abs(q.lx - pos.x) < 5 * L())
          .sort((a, b2) => Math.hypot(a.lx - pos.x, a.s.y - feet) - Math.hypot(b2.lx - pos.x, b2.s.y - feet))[0];
        pos.y = feet;
        const dir = b ? Math.sign(b.lx - pos.x) : (pos.x < window.innerWidth / 2 ? 1 : -1);
        if (dir) facing = dir;
        if (!b) { show('jump', a0 + 4); return fall(facing * rand(150, 260), -120); }
        step = { jump: { key: b.s.key, foot: !!b.s.foot, lx: b.lx }, phase: 1, quick: true };
        show('jump', a0, false); anim.mirror = facing < 0;
        step.arc = arcTo(b.s, b.lx, Math.min(pos.y, b.s.y) - 0.5 * L());
        return;
      }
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
      if (step && step.dur < (hurry() ? 0 : -1.5)) step = null;
      return;
    }
    if (step.kick && anim.f > c.n * 0.4) { step.kick = false; if (yarn && Math.abs(yarn.x - pos.x) < 1.1 * L()) kickYarn(); }
    if (anim.f >= c.n - 1) {
      anim.f = c.n - 1;
      if (step.turn || anim.clip === 'turn') { pos.x += c.dx * D * facing; facing = -facing; anim.mirror = facing < 0; show('idle', 0, false); }
      if (step.marks) addMarks(pos.x + facing * 0.45 * L(), pos.y - 0.78 * L());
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
    lastRot = rot; lastOy = oy;
    canvas.style.transformOrigin = `${OX}px ${oy.toFixed(1)}px`;
    canvas.style.transform = `translate3d(${(pos.x - OX).toFixed(1)}px, ${(pos.y - OY).toFixed(1)}px, 0)${rot ? ` rotate(${rot.toFixed(4)}rad)` : ''}`;
    const len = L();
    const climbing = anim.clip === 'climb';
    const tall = posture === 'sleep' ? 0.3 : 0.64;
    const wide = posture === 'sit' ? 0.4 : posture === 'sleep' ? 0.46 : 0.8;
    let hx = pos.x - (wide * len) / 2, top = pos.y - tall * len, hw = wide, hh = tall;
    if (drag?.moved) { hx = pos.x - 0.25 * len; top = pos.y - 0.15 * len; hw = 0.5; hh = 0.8; }
    else if (climbing) { hx = pos.x - 0.2 * len; top = pos.y - 0.6 * len; hw = 0.4; hh = 1; }
    if (hitbox) {
      hitbox.style.width = `${hw * len | 0}px`; hitbox.style.height = `${hh * len | 0}px`;
      hitbox.style.transform = `translate3d(${hx.toFixed(1)}px, ${top.toFixed(1)}px, 0)`;
    }
    if (follower) follower.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${(top - 0.05 * len).toFixed(1)}px, 0)`;
    if (laser && pointer) dot.style.transform = `translate3d(${pointer.x}px, ${pointer.y}px, 0)`;
    if (bedEls) {
      const inBed = on?.bed && !air && !drag?.moved ? '1' : '0';
      if (bedEls[1].style.opacity !== inBed) bedEls[1].style.opacity = inBed;
    }
  }

  // ---- loop ---------------------------------------------------------------------
  let raf = 0, last = now();
  const frame = (t) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((t - last) / 1000, 0.05); last = t;
    if (!ready || document.hidden) return;
    update(dt);
    place();
    draw(dt);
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
    // by the scruff (his front third): he dangles from it. Anywhere else: carried under the belly.
    const scruff = drag.lx > 0.14;
    const h = scruff ? (loaded('held') && C('held')) : (loaded('carry') && C('carry'));
    if (!h) {
      const c = C('jump'); drag.r = null;
      show('jump', c?.air?.length ? c.air[Math.floor(c.air.length * 0.45)] : 0);
      return;
    }
    if (scruff) {
      const [cx, cy] = h.pts.com;
      anim.pivot = { x: 0, y: 0 };
      drag.r = { x: cx * k * facing, y: cy * k };
      // he starts as he was, along the ground (head toward where he faced), then swings down
      drag.th = facing * Math.PI / 2; drag.w = 0; drag.damp = 2.8; drag.limit = 0;
      show('held', 0);
    } else {
      // the hand under his middle: he sways a little about it, legs hanging
      const [cx, cy] = h.pts.com, up = 0.06 * L();
      anim.pivot = { x: cx * k, y: cy * k - up };
      drag.r = { x: 0, y: up };
      drag.th = 0; drag.w = 0; drag.damp = 3.6; drag.limit = 0.5;
      show('carry', 0);
    }
    anim.wrap = true;
    if (Math.random() < 0.7) say(pick(['mrrow?', '?!', 'mew.', 'hey…', 'where to?']));
    meow(0.4);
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
    const rot = wrapA(anim.clip === 'held' ? d.th - facing * Math.PI / 2 : d.th);
    fall(vx, vy, true, rot);
    air.w = d.w * 0.5;
    pos.x = cxw; pos.y = cyw + 0.3 * L();
  };
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  window.addEventListener('resize', size);

  const api = {
    setHitbox(e) { hitbox = e; },
    setFollower(e) { follower = e; },
    hold(v) { held = v; },
    grab(e) {
      if (!ready) return;
      drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, px: e.clientX, py: e.clientY, vx: 0, vy: 0, ax: 0, ay: 0, moved: false,
        lx: ((e.clientX - pos.x) * facing) / L(), ly: (pos.y - e.clientY) / L() };
    },
    stroke() {
      if (!ready) return;
      say(pick(['purrr.', 'mrrp.', '♥']));
      meow(0.3);
      if (air || posture === 'sleep') return;
      act([{ clip: 'sitidle', dur: 1.5 }, { clip: 'groom' }, { clip: 'sitidle', dur: 3 }], 'sit');
    },
    // play: a ball of yarn to chase, pounce on and bat about for a while
    play() {
      if (!ready || air || !on) return;
      ['run', 'jump', 'play', 'turn'].forEach(ensure);
      playUntil = now() + 16000;
      spawnYarn();
      act([{ clip: 'idle', dur: 0.3 }]);
    },
    nap() {
      if (!ready || air) return;
      zoomUntil = 0; zoomOn = false; playUntil = 0;
      if (canSleep()) { queue = sleepPlan(); step = null; } else act([{ clip: 'sitidle', dur: 20 }], 'sit');
    },
    zoomies() {
      if (!ready || air) return;
      zoomUntil = now() + ZOOM_MS; zoomOn = true; playUntil = 0;
      ['run', 'turn', 'jump', 'climb'].forEach(ensure); act([]);
    },
    laser(v) {
      if (!ready) return;
      const was = laser; laser = v; dot.style.display = v ? 'block' : 'none';
      if (v) { ['run', 'turn', 'jump', 'walk'].forEach(ensure); act([]); }
      else if (was && !air) act([{ clip: 'sitidle', dur: 3 }], 'sit');
    },
    sound(v) {
      if (v === undefined) return sound();
      catStore.set({ sound: !!v });
      if (v) { meows = Math.min(meows, 2); lastMeow = 0; meow(1); }
      return sound();
    },
    butterfly() { if (ready && !fly) spawnFly(); },
    // Is the pointer on him (or within a few px of him)? Read from what is actually drawn, so his
    // head, ears and tail count, and the empty corners around him don't.
    hitTest(x, y, pad = 10) {
      if (!ready || !M || canvas.style.opacity === '0') return false;
      const dx = x - pos.x, dy = y - pos.y + (OY - lastOy);
      if (Math.abs(dx) > CW || Math.abs(dy) > CH) return false;
      const co = Math.cos(-lastRot), si = Math.sin(-lastRot);
      const qx = OX + dx * co - dy * si, qy = lastOy + dx * si + dy * co;
      const x0 = Math.max(0, Math.round((qx - pad) * dpr)), y0 = Math.max(0, Math.round((qy - pad) * dpr));
      const x1 = Math.min(canvas.width, Math.round((qx + pad) * dpr)), y1 = Math.min(canvas.height, Math.round((qy + pad) * dpr));
      if (x1 <= x0 || y1 <= y0) return false;
      // copied into a small CPU-side canvas first: reading the drawn canvas itself, again and
      // again, would make the browser keep it off the GPU
      const w = x1 - x0, h = y1 - y0;
      if (!probe) { probe = document.createElement('canvas'); probeCtx = probe.getContext('2d', { willReadFrequently: true }); }
      if (probe.width < w || probe.height < h) { probe.width = Math.max(probe.width, w); probe.height = Math.max(probe.height, h); }
      probeCtx.clearRect(0, 0, w, h);
      probeCtx.drawImage(canvas, x0, y0, w, h, 0, 0, w, h);
      const d = probeCtx.getImageData(0, 0, w, h).data;
      for (let i = 3; i < d.length; i += 8) if (d[i] > 90) return true;
      return false;
    },
    status() {
      if (!ready) return 'Waking up…';
      if (drag?.moved) return 'Being carried';
      if (air) return 'Falling!';
      if (zooming()) return 'Zoomies!';
      if (laser) return 'Chasing the dot';
      if (fly?.chase) return 'Chasing a butterfly';
      if (playing()) return 'Playing with yarn';
      if (anim.clip === 'eat') return 'Eating';
      if (anim.clip === 'scratch') return 'Scratching';
      if (posture === 'sleep') return on?.bed ? 'Asleep in his bed' : 'Asleep';
      if (anim.clip === 'tap') return 'Pawing at something';
      if (posture === 'sit') return anim.clip === 'groom' ? 'Washing' : 'Sitting';
      return step?.walk !== undefined ? 'Out for a walk' : 'Looking around';
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('resize', size);
      Object.values(bitmaps).forEach((b) => b.close?.());
      canvas.remove(); dot.remove(); marks.remove(); props.remove(); bedEls?.forEach((e) => e.remove());
    },
  };
  if (import.meta.env?.DEV) {
    window.__cat2d = { api, state: () => ({ pos: { ...pos }, facing, posture, on: on?.key === 'floorL' || on?.key === 'floorR' ? on.key : on?.dock ? 'dock' : on?.bed ? 'bed' : on?.el?.className?.slice?.(0, 30) || on?.key, clip: anim.clip, f: anim.f, step: step && Object.keys(step).join('+'), air: !!air, ready, L: M && L(), loaded: Object.keys(bitmaps), drag: drag && { th: drag.th, moved: drag.moved }, plan: lastPlan, pointer, fly: fly && { x: fly.x, y: fly.y }, yarn: yarn && { x: yarn.x } }),
      force: (steps, want) => act(steps, want), spawnFly: () => { flyNext = 0; } };
  }
  return api;
}
