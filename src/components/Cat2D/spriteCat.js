// Toothless, the desktop cat: a painted black cat animated frame by frame, the way the
// Flash desktop pets were (MyFelix). Every action is a sequence of drawn frames
// (public/cat2d/<action>.webp sprite sheets, cat.json describes them), all drawn from one
// camera, so every action starts and ends on the same pose in the same place: standing,
// sitting or asleep. Nothing here is a puppet of parts; each frame is the whole cat.
//
// He lives on the page's real surfaces (surfaces.js): the floor, the Dock, window title
// bars, desktop icons, ledges inside windows. He walks (the body moves exactly as far as
// the planted paws push, so they never slide), runs, turns round, jumps between ledges,
// rides a window you drag, falls when his ledge goes, can be picked up and thrown, and
// left alone he idles, sits, grooms, stretches, plays, lies down and sleeps.
import { readWindows, readSurfaces } from './surfaces.js';

const BASE = '/cat2d/';
const CORE = ['idle', 'walk', 'turn', 'sitdown', 'sitidle', 'standup', 'jump'];
const AFTER = { sitdown: 'sit', standup: 'stand', liedown: 'sleep', wake: 'stand' };
const G_LEN = 9.5;          // gravity, in cat lengths per s²

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];

export function createSpriteCat({ layer, onSay, onReady } = {}) {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const canvas = document.createElement('canvas');
  Object.assign(canvas.style, { position: 'absolute', left: '0', top: '0', pointerEvents: 'none',
    willChange: 'transform', opacity: '0', transition: 'opacity .35s' });
  canvas.setAttribute('aria-hidden', 'true');
  layer.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const dot = document.createElement('i');
  Object.assign(dot.style, { position: 'absolute', left: '-6px', top: '-6px', width: '12px', height: '12px', borderRadius: '50%',
    background: 'radial-gradient(circle, #fff 0 18%, #ff3b30 40%, rgba(255,59,48,0) 72%)', boxShadow: '0 0 14px 4px rgba(255,59,48,.55)',
    pointerEvents: 'none', display: 'none', willChange: 'transform' });
  layer.appendChild(dot);

  let M = null;                       // cat.json
  const sheets = {};                  // clip -> HTMLImageElement (loaded)
  const loading = {};
  let destroyed = false, ready = false;
  let D = 0.16, k = 0.5;              // screen px per video px; screen px per sheet px
  let CW = 300, CH = 200, OX = 150, OY = 150;   // canvas size and where the feet go in it
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  const pos = { x: 0, y: 0 };
  let facing = 1, posture = 'stand', on = null, placed = false;
  let surfaces = [], scanT = 0, knownWins = null, goal = null;
  let queue = [], step = null;
  let air = null, drag = null, held = false, laser = false, zoom = 0, pointer = null;
  let hitbox = null, follower = null;
  const visited = [];
  // what is on screen
  const anim = { clip: 'idle', f: 0, t: 0, mirror: false, lastDrawn: '' };

  const L = () => M.baseLen * D;                       // his length on screen, px
  const inset = () => 0.22 * L();
  const usable = (s) => !s.hidden && s.x1 - s.x0 >= 44;
  const range = (s) => (s.x1 - s.x0 >= 2 * inset() + 30 ? [s.x0 + inset(), s.x1 - inset()] : [(s.x0 + s.x1) / 2, (s.x0 + s.x1) / 2]);
  const say = (t) => onSay?.(t);
  const C = (name) => M.clips[name];
  const has = (name) => !!(M && M.clips[name]);

  function load(name) {
    if (!has(name) || sheets[name] || loading[name]) return;
    loading[name] = true;
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => { sheets[name] = im; };
    im.src = BASE + name + '.webp';
  }

  function size() {
    if (!M) return;
    const lenPx = clamp(window.innerWidth * 0.1, 118, 160);
    D = lenPx / M.baseLen;
    k = D / M.scale;
    let left = 0, right = 0, up = 0, down = 0;
    for (const c of Object.values(M.clips)) {
      left = Math.max(left, c.ax); right = Math.max(right, c.w - c.ax);
      up = Math.max(up, c.ay); down = Math.max(down, c.h - c.ay);
    }
    const half = Math.max(left, right) * k;
    CW = Math.ceil(half * 2); CH = Math.ceil((up + down) * k);
    OX = CW / 2; OY = up * k;
    canvas.width = Math.round(CW * dpr); canvas.height = Math.round(CH * dpr);
    canvas.style.width = `${CW}px`; canvas.style.height = `${CH}px`;
    anim.lastDrawn = '';
    scanT = 0;
  }

  // ---- drawing ----------------------------------------------------------------
  function draw() {
    const c = C(anim.clip), im = sheets[anim.clip];
    if (!c || !im) return;
    const f = clamp(Math.floor(anim.f), 0, c.n - 1);
    const key = `${anim.clip}:${f}:${anim.mirror}:${CW}:${posture}:${!!air}:${!!drag?.moved}:${step?.phase}`;
    if (key === anim.lastDrawn) return;
    anim.lastDrawn = key;
    const sx = (f % c.cols) * c.w, sy = Math.floor(f / c.cols) * c.h;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, CW, CH);
    // a soft contact shadow under him (not while he is in the air or held)
    if (!air && !drag?.moved && !(step?.jump && step.phase === 1)) {
      const w = (posture === 'sit' ? 0.3 : posture === 'sleep' ? 0.46 : 0.5) * L();
      const g = ctx.createRadialGradient(OX, OY, 0, OX, OY, w / 2);
      g.addColorStop(0, 'rgba(0,0,0,0.22)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save(); ctx.translate(OX, OY); ctx.scale(1, 0.12); ctx.translate(-OX, -OY);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(OX, OY, w / 2, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    if (anim.mirror) { ctx.translate(OX, 0); ctx.scale(-1, 1); ctx.translate(-OX, 0); }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(im, sx, sy, c.w, c.h, OX - c.ax * k, OY - c.ay * k, c.w * k, c.h * k);
  }

  function show(clip, f = 0) {
    if (!has(clip)) return false;
    load(clip);
    anim.clip = clip; anim.f = f; anim.t = 0; anim.mirror = facing < 0;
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
      out.push({ ...s, key: 'floorL', step: null, x0: 6, x1: s.step.x0 - 18 });
      out.push({ key: dockEl, el: dockEl, x0: s.step.x0, x1: s.step.x1, y: s.step.y, layer: -1, hidden: false, dock: true });
      out.push({ ...s, key: 'floorR', step: null, x0: s.step.x1 + 18, x1: window.innerWidth - 6 });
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
        if (step?.walk !== undefined) step.walk = clamp(step.walk + dx, on.x0 + inset(), on.x1 - inset());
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
    if (rise > 1.5 * L() || dx > 2.6 * L() || rise < -5 * L()) return null;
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
      steps.push({ walk: l.tx, run: zoom > 0 || laser, surface: a.key }, { jump: { key: b.key, foot: !!b.foot, lx: l.lx } });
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
    // asleep
    return posture === 'sit' ? [{ clip: 'liedown' }] : [{ clip: 'sitdown' }, { clip: 'liedown' }];
  }
  const canSleep = () => has('liedown') && has('sleep') && has('wake');
  const act = (steps, want = 'stand') => { queue = [...toPosture(want), ...steps]; step = null; };

  function plan() {
    if (!on) return [{ wait: 0.2 }];
    if (reduced || held) return [...toPosture('sit'), { clip: 'sitidle', dur: held ? 1.2 : 1e9 }];
    const stand = toPosture('stand');
    const [x0, x1] = range(on);
    const roomy = x1 - x0 > 0.4 * L();
    const reach = reachable();
    if (laser && pointer) return chase(reach, stand);
    if (zoom > 0) {
      zoom -= 1;
      if (zoom === 0) return [...stand, { clip: 'sitdown' }, { clip: 'sitidle', dur: rand(3, 5) }];
      const far = surfaces.filter((s) => s !== on && usable(s));
      const r = far.length && Math.random() < 0.7 ? hopSteps(pick(far)) : null;
      if (r) return [...stand, ...r];
      if (roomy) return [...stand, { walk: pos.x - x0 > x1 - pos.x ? x0 : x1, run: true }];
      return [...stand, { clip: 'play' }];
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
      ['walk', 5], ['sit', 3], ['groom', 2], ['idle', 2.5], ['stretch', 1], ['play', 0.7],
      ['sleep', canSleep() ? 1.6 : 0], ['hop', reach.length ? 3.2 : 0], ['trip', surfaces.length > 4 ? 1.2 : 0],
    ];
    let r = Math.random() * choices.reduce((s, c) => s + c[1], 0);
    let what = 'idle';
    for (const [name, w] of choices) { if ((r -= w) <= 0) { what = name; break; } }
    const walkTo = () => {
      const m = minWalk() * 1.2;
      const left = pos.x - x0, right = x1 - pos.x;
      if (Math.max(left, right) < m) return pos.x;               // no room to stroll: stay
      if (left >= m && (right < m || Math.random() < 0.5)) return rand(x0, pos.x - m);
      return rand(pos.x + m, x1);
    };
    switch (what) {
      case 'walk': return [...stand, { walk: walkTo() }, { clip: 'idle', dur: rand(2, 4) }];
      case 'idle': return [...stand, { clip: 'idle', dur: rand(4, 7) }];
      case 'stretch': return [...stand, { clip: 'stretch' }, { clip: 'idle', dur: 2 }];
      case 'play': return [...stand, { clip: 'play' }, { clip: 'idle', dur: 2 }];
      case 'groom': return [...toPosture('sit'), { clip: 'sitidle', dur: rand(1.5, 3) }, { clip: 'groom' }, { clip: 'sitidle', dur: rand(3, 5) }];
      case 'sit': return [...toPosture('sit'), { clip: 'sitidle', dur: rand(6, 12) }];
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

  function chase(reach, stand) {
    const [x0, x1] = range(on);
    const dist = (s) => Math.hypot(clamp(pointer.x, s.x0, s.x1) - pointer.x, s.y - pointer.y);
    const here = dist(on);
    const better = reach.filter((s) => dist(s) < here - 0.6 * L()).sort((a, b) => dist(a) - dist(b))[0];
    if (better) { const r = routeTo(better); if (r) return [...stand, ...r]; }
    const tx = clamp(pointer.x, x0, x1);
    if (Math.abs(tx - pos.x) > 0.3 * L()) return [...stand, { walk: tx, run: Math.abs(tx - pos.x) > 1.4 * L() }];
    return [...stand, { clip: here < 1.2 * L() ? 'play' : 'idle', dur: here < 1.2 * L() ? undefined : 0.5 }];
  }

  const find = (j) => surfaces.find((s) => s.key === j.key && !!s.foot === j.foot);

  // ---- locomotion: in, loop, out, with the body moving as the paws push ------------
  // distance (screen px) a range of frames carries him
  function carry(c, a, b) { let d = 0; for (let i = a; i < b; i++) d += c.v[i] || 0; return d * D; }
  // the shortest walk that still looks like walking: setting off and settling, no strides between
  const minWalk = (gait = 'walk') => { const c = C(gait); return c ? 0.85 * (carry(c, 0, c.loop[0]) + carry(c, c.loop[1], c.n)) : 40; };

  function startStep(s) {
    step = s;
    if (s.walk !== undefined) {
      if (s.surface && on && s.surface !== on.key) { queue = []; step = null; return; }
      const dist = Math.abs(s.walk - pos.x), dir = Math.sign(s.walk - pos.x);
      // too short to be a walk (a nudge before a jump): he just goes from where he is
      if (dist < minWalk(s.run && has('run') ? 'run' : 'walk')) { step = null; return; }
      if (dir !== facing) { queue.unshift(s); step = { clip: 'turn', turn: true }; show('turn'); return; }
      const name = s.run && has('run') ? 'run' : 'walk';
      const c = C(name), [l0, l1] = c.loop;
      const din = carry(c, 0, l0), dloop = carry(c, l0, l1), dout = carry(c, l1, c.n);
      const loops = Math.max(0, Math.round((dist - din - dout) / dloop));
      s.gait = name; s.loops = loops; s.left = dist;
      s.scale = dist / (din + dout + loops * dloop);   // ~1: stretches the stride a touch to land exactly
      s.dir = dir;
      show(name, 0);
      return;
    }
    if (s.jump) {
      const b = find(s.jump);
      if (!b || b.hidden) { queue = []; step = null; return; }
      const dir = Math.sign(s.jump.lx - pos.x);
      if (dir && dir !== facing && Math.abs(s.jump.lx - pos.x) > 8) { queue.unshift(s); step = { clip: 'turn', turn: true }; show('turn'); return; }
      s.phase = 0; show('jump', 0);
      return;
    }
    if (s.clip) {
      if (!show(s.clip, 0)) { step = null; return; }
      s.loopsLeft = s.dur;
    }
  }

  function fall(vx = 0, vy = 0, thrown = false) {
    air = { vx, vy, thrown };
    on = null; step = null; queue = []; posture = 'stand';
    const c = C('jump');
    show('jump', c?.air?.length ? c.air[Math.floor(c.air.length * 0.45)] : 0);
  }

  function land(s) {
    const thrown = air.thrown;
    air = null; on = s; s.rl = s.el ? s.el.getBoundingClientRect().left : 0;
    pos.y = s.y; pos.x = clamp(pos.x, s.x0 + 4, s.x1 - 4);
    const c = C('jump'), last = c.air?.length ? c.air[c.air.length - 1] + 1 : c.n - 8;
    show('jump', last);
    step = { landing: true };
    queue = [{ clip: 'idle', dur: thrown ? 1.5 : 0.8 }];
    if (thrown) say(pick(['mrrp.', 'hey.', '!']));
  }

  function update(dt) {
    scanT -= dt;
    if (scanT <= 0) { scan(); scanT = 0.25; }
    if (!placed) {
      const s = surfaces.find((q) => q.dock && usable(q)) || surfaces.find((q) => !q.el && usable(q)) || surfaces[0];
      if (!s) return;
      placed = true; on = s;
      pos.x = s.x0 + (s.x1 - s.x0) * (s.dock ? 0.8 : 0.7); pos.y = s.y; facing = -1;
      posture = 'sit'; show('sitidle', 0); step = { clip: 'sitidle', loopsLeft: rand(3, 5) };
    }
    const c = C(anim.clip);

    if (drag?.moved) {
      drag.vx += ((drag.x - drag.px) / dt - drag.vx) * Math.min(1, dt * 12);
      drag.vy += ((drag.y - drag.py) / dt - drag.vy) * Math.min(1, dt * 12);
      drag.px = drag.x; drag.py = drag.y;
      if (Math.abs(drag.vx) > 80 && Math.sign(drag.vx) !== facing) { facing = Math.sign(drag.vx); anim.mirror = facing < 0; }
      // held by the scruff: the pointer is at his shoulders, he hangs below it
      pos.x = drag.x - 0.18 * L() * facing; pos.y = drag.y + 0.42 * L();
      return;
    }

    if (air) {
      const G = G_LEN * L(), py = pos.y;
      air.vy += G * dt;
      pos.x += air.vx * dt; pos.y += air.vy * dt;
      if (pos.x < 24) { pos.x = 24; air.vx = Math.abs(air.vx) * 0.4; }
      if (pos.x > window.innerWidth - 24) { pos.x = window.innerWidth - 24; air.vx = -Math.abs(air.vx) * 0.4; }
      const roof = 30 + 0.55 * L();
      if (pos.y < roof && air.vy < 0) { pos.y = roof; air.vy = Math.abs(air.vy) * 0.25; }
      if (Math.abs(air.vx) > 60 && Math.sign(air.vx) !== facing) { facing = Math.sign(air.vx); anim.mirror = facing < 0; }
      if (air.vy > 0) {
        let hit = null;
        for (const s of surfaces) {
          if (s.hidden || pos.x < s.x0 + 6 || pos.x > s.x1 - 6) continue;
          if (py <= s.y + 1 && pos.y >= s.y && (!hit || s.y < hit.y)) hit = s;
        }
        if (!hit && pos.y >= window.innerHeight - 1) hit = { key: 'ground', el: null, x0: 6, x1: window.innerWidth - 6, y: window.innerHeight - 1, layer: -1 };
        if (hit) land(hit);
      }
      return;
    }

    ride();
    if (air) return;
    if (!step) {
      if (!queue.length) queue = plan();
      if (queue.length) startStep(queue.shift());
      return;
    }

    // walking / running
    if (step.walk !== undefined && step.gait) {
      const g = C(step.gait), [l0, l1] = g.loop;
      const f = Math.floor(anim.f);
      const move = (g.v[f] || 0) * D * step.scale * g.fps * dt;
      const d = Math.min(move, step.left);
      pos.x += d * step.dir; step.left -= d;
      anim.f += g.fps * dt;
      if (anim.f >= l1 && f < l1 && step.loops > 0) { step.loops -= 1; anim.f -= (l1 - l0); }
      if (anim.f >= g.n || (step.left <= 0.5 && anim.f >= l1)) {
        if (anim.f >= g.n) { anim.f = g.n - 1; step = null; }
      }
      // never stop mid-stride in the air: if the distance ran out early, finish the frames
      return;
    }

    // jumping
    if (step.jump) {
      const j = C('jump'); const a0 = j.air?.[0] ?? Math.floor(j.n * 0.4), a1 = j.air?.[j.air.length - 1] ?? Math.floor(j.n * 0.65);
      if (step.phase === 0) {
        anim.f += j.fps * 1.7 * dt;   // the crouch and wiggle, brisker than the clip
        if (anim.f < a0) return;
        const b = find(step.jump);
        if (!b || b.hidden) { step = null; queue = []; return; }
        const lx = clamp(step.jump.lx, b.x0 + 4, b.x1 - 4);
        const top = Math.min(pos.y, b.y) - (0.25 * L() + 0.12 * Math.abs(lx - pos.x));
        const G = G_LEN * L();
        const tUp = Math.sqrt((2 * (pos.y - top)) / G), tDown = Math.sqrt((2 * (b.y - top)) / G);
        step.arc = { x0: pos.x, x1: lx, top, G, tUp, T: tUp + tDown, t: 0 };
        on = null; step.phase = 1; anim.f = a0;
        return;
      }
      if (step.phase === 1) {
        const c2 = step.arc; c2.t += dt;
        const u = Math.min(1, c2.t / c2.T);
        pos.x = c2.x0 + (c2.x1 - c2.x0) * u;
        const tt = c2.t - c2.tUp; pos.y = c2.top + 0.5 * c2.G * tt * tt;
        anim.f = a0 + (a1 - a0) * u;
        if (u >= 1) {
          const b = find(step.jump);
          if (!b || b.hidden) return fall(0, 200);
          on = b; b.rl = b.el ? b.el.getBoundingClientRect().left : 0; pos.y = b.y; step.phase = 2; anim.f = a1 + 1;
        }
        return;
      }
      anim.f += j.fps * 1.4 * dt;
      if (anim.f >= j.n - 1) { anim.f = j.n - 1; step = null; }
      return;
    }

    if (step.landing) {
      anim.f += c.fps * 1.4 * dt;
      if (anim.f >= c.n - 1) step = null;
      return;
    }
    if (step.wait !== undefined) { step.wait -= dt; if (step.wait <= 0) step = null; return; }

    // a clip: once through, or looped for `dur` seconds
    if (!c) { step = null; return; }
    anim.f += c.fps * dt;
    if (step.dur !== undefined && c.loop) {
      step.dur -= dt;
      const [l0, l1] = c.loop;
      if (anim.f >= l1) anim.f = l0 + ((anim.f - l0) % (l1 - l0));
      if (step.dur <= 0 && anim.f < l0 + 1) step = null;   // end on the loop's start: the rest pose
      if (step && step.dur < -4) step = null;
      return;
    }
    if (step.loopsLeft !== undefined && c.loop) {      // first placement
      step.loopsLeft -= dt; if (anim.f >= c.loop[1]) anim.f = c.loop[0];
      if (step.loopsLeft <= 0) step = null;
      return;
    }
    if (anim.f >= c.n - 1) {
      anim.f = c.n - 1;
      if (step.turn) { pos.x += c.dx * D * facing; facing = -facing; anim.mirror = facing < 0; show('idle', 0); }
      if (AFTER[anim.clip]) posture = AFTER[anim.clip];
      step = null;
    }
  }

  function place() {
    canvas.style.transform = `translate3d(${(pos.x - OX).toFixed(1)}px, ${(pos.y - OY).toFixed(1)}px, 0)`;
    const len = L();
    const tall = posture === 'sleep' ? 0.28 : posture === 'sit' ? 0.62 : 0.5;
    const wide = posture === 'sit' ? 0.34 : posture === 'sleep' ? 0.42 : 0.62;
    const top = pos.y - tall * len;
    if (hitbox) {
      hitbox.style.width = `${(wide * len).toFixed(0)}px`; hitbox.style.height = `${(tall * len).toFixed(0)}px`;
      hitbox.style.transform = `translate3d(${(pos.x - (wide * len) / 2).toFixed(1)}px, ${top.toFixed(1)}px, 0)`;
    }
    if (follower) follower.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${(top - 0.05 * len).toFixed(1)}px, 0)`;
    if (laser && pointer) dot.style.transform = `translate3d(${pointer.x}px, ${pointer.y}px, 0)`;
  }

  // ---- loop ---------------------------------------------------------------------
  let raf = 0, last = performance.now();
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    if (!ready || document.hidden) return;
    update(dt);
    place();
    draw();
  };

  fetch(BASE + 'cat.json').then((r) => r.json()).then((meta) => {
    if (destroyed) return;
    M = meta;
    size();
    CORE.forEach(load);
    // the rest, a little later
    setTimeout(() => Object.keys(M.clips).forEach(load), 4000);
    const wait = () => {
      if (destroyed) return;
      if (!sheets.sitidle || !sheets.idle) { setTimeout(wait, 120); return; }
      ready = true;
      requestAnimationFrame(() => { canvas.style.opacity = '1'; });
      onReady?.(api);
    };
    wait();
    raf = requestAnimationFrame(frame);
  }).catch((e) => console.warn('cat: could not load', e));

  const onMove = (e) => {
    pointer = { x: e.clientX, y: e.clientY };
    if (drag) { drag.x = e.clientX; drag.y = e.clientY; if (!drag.moved && Math.hypot(drag.x - drag.sx, drag.y - drag.sy) > 5) pickUp(); }
  };
  function pickUp() {
    drag.moved = true; drag.px = drag.x; drag.py = drag.y;
    air = null; on = null; step = null; queue = []; posture = 'stand';
    const c = C('jump');
    show('jump', c?.air?.length ? c.air[Math.floor(c.air.length * 0.45)] : 0);
  }
  const onUp = () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.moved) fall(clamp(d.vx, -1100, 1100), clamp(d.vy, -1100, 700), true);
    else api.stroke();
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
      drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, px: e.clientX, py: e.clientY, vx: 0, vy: 0, moved: false };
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
      zoom = 0;
      if (canSleep()) act([{ clip: 'sleep', dur: 30 }], 'sleep');
      else act([{ clip: 'sitidle', dur: 20 }], 'sit');
    },
    zoomies() { if (ready && !reduced && !air) { zoom = 9; act([]); } },
    laser(v) {
      if (!ready || reduced) return;
      const was = laser; laser = v; dot.style.display = v ? 'block' : 'none';
      if (v) act([]);
      else if (was && !air) act([{ clip: 'sitidle', dur: 3 }], 'sit');
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('resize', size);
      canvas.remove(); dot.remove();
    },
  };
  if (import.meta.env?.DEV) {
    window.__cat2d = { api, state: () => ({ pos: { ...pos }, facing, posture, on: on?.key === 'floorL' || on?.key === 'floorR' ? on.key : on?.el?.className?.slice?.(0, 30) || on?.key, clip: anim.clip, f: anim.f, step: step && Object.keys(step).join('+'), air: !!air, ready, L: M && L() }),
      force: (steps, want) => act(steps, want) };
  }
  return api;
}
