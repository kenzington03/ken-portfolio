// Toothless on the desktop: the rigged 3D black cat (/cat3d/black_cat.glb, 20 authored clips)
// as a desktop pet. He lives on the page's real surfaces (the floor, the Dock, window title
// bars, desktop icons, ledges inside windows; see surfaces.js): walks and runs along them,
// jumps between them, rides a window while you drag it, falls when his ledge goes away.
// Left alone he strolls, sits, grooms, stretches, loafs and naps. You can pick him up and
// throw him, stroke him, make him chase a laser dot, give him the zoomies or send him to nap.
//
// He is drawn into a small canvas that follows him around (not a full-screen one), so the
// cost is a few hundred pixels square per frame. Nothing here takes clicks: the wrapper's
// invisible handle does, and the engine keeps it over his body.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { addFur, addWhiskers } from './catFur.js';
import { readWindows, readSurfaces } from './surfaces.js';

const ONCE = new Set(['Jump', 'Play', 'Fall', 'Reach', 'Stretch', 'Arch', 'Sit_Down', 'Groom', 'Sit_To_Stand',
  'Lie_Down', 'Lie_To_Sit']);
const AFTER = { Sit_Down: 'sit', Sit_To_Stand: 'stand', Lie_Down: 'lie', Lie_To_Sit: 'sit' };
const PAWS = ['leg_front_left_4', 'leg_front_right_4', 'leg_back_left_4', 'leg_back_right_4'];
const CAT_LEN = 0.72;      // model units, nose to tail tip
// How far the planted paws travel per cycle, measured from the clips (model units). The body
// has to move exactly this far per cycle or the paws slide.
const WALK_STRIDE = 0.2;
const RUN_STRIDE = 1.2;
const WALK_RATE = 1.5;     // playback rates: an easy stroll, a quick gallop
const RUN_RATE = 1.45;
const PAW_REST = 0.007;    // how high the paw bones sit when planted
// His canvas, in model units: wide enough for a full stretch, tall enough to rear up.
const VIEW_W = 1.5;
const VIEW_H = 1.0;
const FLOOR = 0.1;         // the ground line, up from the canvas's bottom edge

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];
const ease = (u) => u * u * (3 - 2 * u);

export function createDesktopCat({ layer, src = '/cat3d/black_cat.glb', onSay, onReady } = {}) {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  const canvas = renderer.domElement;
  Object.assign(canvas.style, { position: 'absolute', left: '0', top: '0', pointerEvents: 'none', willChange: 'transform', opacity: '0', transition: 'opacity .4s' });
  canvas.setAttribute('aria-hidden', 'true');
  layer.appendChild(canvas);

  // the laser's red dot
  const dot = document.createElement('i');
  Object.assign(dot.style, { position: 'absolute', left: '-6px', top: '-6px', width: '12px', height: '12px', borderRadius: '50%',
    background: 'radial-gradient(circle, #fff 0 18%, #ff3b30 40%, rgba(255,59,48,0) 72%)', boxShadow: '0 0 14px 4px rgba(255,59,48,.55)',
    pointerEvents: 'none', display: 'none', willChange: 'transform' });
  layer.appendChild(dot);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(22, VIEW_W / VIEW_H, 0.01, 50);
  {
    const dist = VIEW_H / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const cy = VIEW_H / 2 - FLOOR;
    camera.position.set(0, cy + dist * 0.1, dist);
    camera.lookAt(0, cy, 0);
  }
  scene.add(new THREE.HemisphereLight('#ffffff', '#3a3a3a', 0.7));
  const key = new THREE.DirectionalLight('#ffffff', 2.6);
  key.position.set(0.3, 2.4, 1.1); key.castShadow = true;
  key.shadow.mapSize.set(512, 512);
  key.shadow.radius = 5;
  Object.assign(key.shadow.camera, { left: -0.8, right: 0.8, top: 0.8, bottom: -0.8, near: 0.1, far: 6 });
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight('#e6f0ff', 3.2); rim.position.set(-1.5, 1.2, -1.5); scene.add(rim);
  const rim2 = new THREE.DirectionalLight('#ffffff', 1.6); rim2.position.set(1.2, 0.8, -1.8); scene.add(rim2);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.2), new THREE.ShadowMaterial({ opacity: 0.26 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const holder = new THREE.Group();
  scene.add(holder);

  // ---- state ------------------------------------------------------------------
  let k = 200, W = 300, H = 200;      // px per model unit; canvas size in px
  let mixer = null, actions = {}, current = null, bones = {}, catRoot = null;
  let destroyed = false, ready = false;
  const T = { launch: 0.9, land: 1.5, fallLand: 1, hang: 0.4 };   // clip phases, measured at load
  const pos = { x: 0, y: 0 };         // where his feet are, in screen px
  let facing = 1;                     // +1 right, -1 left
  let posture = 'stand';              // stand | sit | lie
  let on = null;                      // the surface he stands on
  let surfaces = [], scanT = 0, knownWins = null, goal = null;
  let queue = [], step = null, stepT = 0;
  let air = null;                     // falling or thrown: { vx, vy, thrown }
  let drag = null;                    // being held
  let lift = 0;                       // shift so his paws (not the clip's root) follow pos
  let held = false, laser = false, zoom = 0;
  let pointer = null, lookW = 0, swing = 0;
  let hitbox = null, follower = null, placed = false;
  const visited = [];

  const inset = () => 0.2 * k;                       // paws reach this far from his centre
  const minW = () => 2 * inset() + 30;
  // Wide ledges he can walk along; narrow ones (a desktop icon) are perches: he lands in the
  // middle, sits a while and hops off again.
  const usable = (s) => !s.hidden && s.x1 - s.x0 >= 44;
  const range = (s) => (s.x1 - s.x0 >= minW() ? [s.x0 + inset(), s.x1 - inset()] : [(s.x0 + s.x1) / 2, (s.x0 + s.x1) / 2]);
  const say = (t) => onSay?.(t);
  const clipLen = (n) => actions[n]?.getClip().duration ?? 1;

  function size() {
    const catPx = clamp(window.innerWidth * 0.105, 118, 168);
    k = catPx / CAT_LEN;
    W = Math.round(VIEW_W * k); H = Math.round(VIEW_H * k);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H, false);
    canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
    scanT = 0;
  }
  size();

  function play(name, fade = 0.35, rate = 1) {
    const next = actions[name]; if (!next) return null;
    if (next === current && !ONCE.has(name) && next.isRunning()) { next.timeScale = rate; return next; }
    next.reset();
    next.setLoop(ONCE.has(name) ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = true;
    next.timeScale = rate; next.paused = false;
    if (current && current !== next) next.crossFadeFrom(current, fade, false);
    next.play(); current = next; current.__name = name;
    return next;
  }

  function pawY() {
    holder.updateMatrixWorld(true);
    let m = 9; const v = new THREE.Vector3();
    for (const n of PAWS) m = Math.min(m, bones[n].getWorldPosition(v).y);
    return m;
  }

  // ---- the world ----------------------------------------------------------------
  function scan() {
    const wins = readWindows();
    const raw = readSurfaces(wins, 40);
    const out = [];
    for (const s of raw) {
      if (s.key !== 'floor') { out.push(s); continue; }
      // the floor, either side of the Dock; the Dock is its own ledge he hops onto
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

  // follow the thing he stands on (a window being dragged, the Dock magnifying)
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
        // what's left of the ledge on screen
        on.x0 = Math.max(on.x0 + dx, 4); on.x1 = Math.min(on.x1 + dx, window.innerWidth - 4);
        if (step?.walk !== undefined) step.walk = Math.min(Math.max(step.walk + dx, on.x0 + inset()), on.x1 - inset());
      }
      on.y = on.foot ? r.bottom : on.dock ? r.top : r.top;
    } else {
      on.y = window.innerHeight - 1;
    }
    pos.y = on.y;
    if (pos.x < on.x0 - 4 || pos.x > on.x1 + 4) fall();
  }

  // can he jump from a to b? where from, where to
  function link(a, b, fromX = pos.x) {
    const [a0, a1] = range(a), [b0, b1] = range(b);
    if (a1 < a0 || b1 < b0) return null;
    let tx, lx;
    const lo = Math.max(a0, b0), hi = Math.min(a1, b1);
    if (lo <= hi) { tx = clamp(fromX, lo, hi); lx = tx; }
    else if (b0 > a1) { tx = a1; lx = b0; }
    else { tx = a0; lx = b1; }
    const rise = a.y - b.y, dx = Math.abs(lx - tx);
    if (Math.abs(rise) < 6) return null;                       // same level: walk, don't jump
    if (rise > 1.35 * k || dx > 2.4 * k) return null;         // too high, too far
    if (rise < -4.5 * k) return null;                          // too deep a drop to choose
    return { tx, lx };
  }
  const reachable = () => surfaces.filter((b) => b !== on && usable(b) && link(on, b));

  // a route of jumps to a surface (breadth first, a few hops)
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

  // ---- what he does ---------------------------------------------------------------
  function toPosture(want) {
    if (posture === want) return [];
    const s = [];
    if (posture === 'lie') { s.push({ clip: 'Lie_To_Sit' }); if (want === 'stand') s.push({ clip: 'Sit_To_Stand' }); }
    else if (posture === 'sit') s.push({ clip: want === 'stand' ? 'Sit_To_Stand' : 'Lie_Down' });
    else { s.push({ clip: 'Sit_Down' }); if (want === 'lie') s.push({ clip: 'Lie_Down' }); }
    return s;
  }
  const act = (steps, want = 'stand') => { queue = [...toPosture(want), ...steps]; step = null; };

  function hopSteps(b) {
    const r = routeTo(b);
    if (r) { visited.push(b.key); if (visited.length > 4) visited.shift(); }
    return r;
  }

  function plan() {
    if (!on) return [{ wait: 0.2 }];
    if (reduced || held) return [...toPosture('sit'), { clip: 'Sit_Idle', dur: held ? 1.2 : 1e9 }];
    const stand = toPosture('stand');
    const [x0, x1] = range(on);
    const roomy = x1 - x0 > 0.3 * k;
    const reach = reachable();

    if (laser && pointer) return chase(reach, stand);
    if (zoom > 0) {
      zoom -= 1;
      if (zoom === 0) return [...stand, { clip: 'Idle', dur: 0.6 }, { clip: 'Sit_Down' }, { clip: 'Sit_Idle', dur: rand(3, 5) }];
      const far = surfaces.filter((s) => s !== on && usable(s));
      const r = far.length && Math.random() < 0.7 ? hopSteps(pick(far)) : null;
      if (r) return [...stand, ...r];
      if (roomy) return [...stand, { walk: pos.x - x0 > x1 - pos.x ? x0 : x1, run: true }];
      return [...stand, { clip: 'Jump', rate: 1.3 }];
    }
    if (goal && performance.now() > goal.at) {
      const g = goal; goal = null;
      const s = surfaces.find((q) => q.el && !q.foot && usable(q) && q.el.matches('[data-window-titlebar]') && g.win.contains(q.el));
      const r = s && Math.random() < 0.7 && hopSteps(s);
      if (r) return [...stand, ...r, { clip: 'Idle', dur: rand(1, 2) }];
    }
    // on something too small to live on: leave
    if (!usable(on) || !roomy) {
      const stay = usable(on) && Math.random() < 0.6;
      if (stay && posture !== 'sit') return [...toPosture('sit'), { clip: 'Sit_Idle', dur: rand(4, 9) }];
      if (stay && Math.random() < 0.5) return [{ clip: 'Groom' }, { clip: 'Sit_Idle', dur: rand(2, 4) }];
      const r = reach.length && hopSteps(pick(reach));
      return r ? [...stand, ...r] : [...toPosture('sit'), { clip: 'Sit_Idle', dur: rand(4, 8) }];
    }

    const fresh = reach.filter((s) => !visited.includes(s.key));
    const choices = [
      ['walk', 5], ['sit', 3], ['lie', 2], ['groom', 2], ['idle', 2], ['stretch', 1], ['arch', 0.4], ['reach', 0.5],
      ['hop', reach.length ? 3.5 : 0], ['trip', surfaces.length > 4 ? 1.2 : 0],
    ];
    let r = Math.random() * choices.reduce((s, c) => s + c[1], 0);
    let what = 'idle';
    for (const [name, w] of choices) { if ((r -= w) <= 0) { what = name; break; } }
    const walkTo = () => {
      let x = rand(x0, x1);
      if (Math.abs(x - pos.x) < 0.5 * k) x = pos.x - x0 > x1 - pos.x ? rand(x0, (x0 + pos.x) / 2) : rand((pos.x + x1) / 2, x1);
      return x;
    };
    switch (what) {
      case 'walk': return [...stand, { walk: walkTo() }, { clip: 'Idle', dur: rand(1.5, 3) }];
      case 'idle': return [...stand, { clip: 'Idle', dur: rand(3, 6) }];
      case 'stretch': return [...stand, { clip: 'Stretch' }, { clip: 'Idle', dur: 1.5 }];
      case 'arch': return [...stand, { clip: 'Arch' }, { clip: 'Idle', dur: 1.5 }];
      case 'reach': return [...stand, { clip: 'Reach' }, { clip: 'Idle', dur: 1.5 }];
      case 'groom': return [...toPosture('sit'), { clip: 'Sit_Idle', dur: rand(1.5, 3) }, { clip: 'Groom' }, { clip: 'Sit_Idle', dur: rand(2, 4) }];
      case 'sit': return [...toPosture('sit'), { clip: 'Sit_Idle', dur: rand(5, 10) }];
      case 'lie': {
        // (not Sleep_Side: from this side-on camera it reads as a flat plank, not a cat)
        const nap = pick(['Lie_Idle', 'Loaf', 'Sleep', 'Sleep_Curl']);
        return [...toPosture('lie'), { clip: 'Lie_Idle', dur: rand(2, 4) },
          ...(nap === 'Lie_Idle' ? [] : [{ clip: nap, dur: rand(9, 18), fade: 1.2 }, { clip: 'Lie_Idle', dur: 1.5, fade: 1.2 }])];
      }
      case 'hop': {
        const s = hopSteps(pick(fresh.length ? fresh : reach));
        return s ? [...stand, ...s, { clip: 'Idle', dur: rand(1, 2.5) }] : [...stand, { clip: 'Idle', dur: 2 }];
      }
      case 'trip': {   // somewhere further: the highest ledge, or anywhere he hasn't been
        const far = surfaces.filter((s) => s !== on && usable(s) && !visited.includes(s.key));
        const top = far.length ? (Math.random() < 0.5 ? far.reduce((a, b) => (b.y < a.y ? b : a)) : pick(far)) : null;
        const s = top && hopSteps(top);
        return s ? [...stand, ...s, { clip: 'Idle', dur: rand(1, 2.5) }] : [...stand, { walk: walkTo() }];
      }
      default: return [...stand, { clip: 'Idle', dur: 3 }];
    }
  }

  // the laser: get to the dot, pounce when it's close
  function chase(reach, stand) {
    const [x0, x1] = range(on);
    const dist = (s) => Math.hypot(clamp(pointer.x, s.x0, s.x1) - pointer.x, s.y - pointer.y);
    const here = dist(on);
    const better = reach.filter((s) => dist(s) < here - 0.5 * k).sort((a, b) => dist(a) - dist(b))[0];
    if (better) { const r = routeTo(better); if (r) return [...stand, ...r]; }
    const tx = clamp(pointer.x, x0, x1);
    if (Math.abs(tx - pos.x) > 0.18 * k) return [...stand, { walk: tx, run: Math.abs(tx - pos.x) > 0.9 * k, chase: true }];
    if (here < 0.9 * k) return [...stand, { clip: pick(['Jump', 'Reach']), rate: 1.5 }, { clip: 'Idle', dur: 0.4 }];
    return [...stand, { clip: 'Idle', dur: 0.4 }];
  }

  const find = (j) => surfaces.find((s) => s.key === j.key && !!s.foot === j.foot);

  function startStep(s) {
    step = s; stepT = 0;
    if (s.walk !== undefined) {
      if (s.surface && on && s.surface !== on.key) { queue = []; step = null; return; }
      const dir = Math.sign(s.walk - pos.x);
      if (dir && dir !== facing && Math.abs(s.walk - pos.x) > 3) { queue.unshift(s); step = { turn: dir }; play('Walk', 0.25, 1.3); return; }
      play(s.run ? 'Run' : 'Walk', s.run ? 0.2 : 0.3, s.run ? RUN_RATE : WALK_RATE);
    } else if (s.turn) {
      play('Walk', 0.25, 1.3);
    } else if (s.jump) {
      const b = find(s.jump);
      if (!b || b.hidden) { queue = []; step = null; return; }
      const dir = Math.sign(s.jump.lx - pos.x);
      if (dir && dir !== facing && Math.abs(s.jump.lx - pos.x) > 8) { queue.unshift(s); step = { turn: dir }; play('Walk', 0.25, 1.3); return; }
      s.phase = 0; play('Jump', 0.2, 1.35);
    } else if (s.clip) {
      play(s.clip, s.fade ?? 0.35, s.rate ?? 1);
    }
  }

  function fall(vx = 0, vy = 0, thrown = false) {
    air = { vx, vy, thrown };
    on = null; step = null; queue = []; posture = 'stand';
    const a = play('Fall', 0.18); if (a) { a.time = T.hang; a.paused = true; }
  }

  function land(s) {
    const thrown = air.thrown;
    air = null; on = s; s.rl = s.el ? s.el.getBoundingClientRect().left : 0;
    pos.y = s.y; pos.x = clamp(pos.x, s.x0 + 4, s.x1 - 4);
    const a = current; a.paused = false; a.time = Math.max(0, T.fallLand - 0.05); a.timeScale = 1.15;
    step = { landing: true, dur: (clipLen('Fall') - a.time) / 1.15 }; stepT = 0;
    queue = [{ clip: 'Idle', dur: thrown ? 1 : 0.5 }];
    if (thrown) say(pick(['mrrp.', 'hey.', '!']));
  }

  function update(dt) {
    scanT -= dt;
    if (scanT <= 0) { scan(); scanT = 0.25; }
    if (!placed) {   // first placement: sitting on the Dock, or on the floor
      const s = surfaces.find((q) => q.dock && usable(q)) || surfaces.find((q) => !q.el && usable(q)) || surfaces[0];
      if (!s) return;
      placed = true;
      on = s; pos.x = s.x0 + (s.x1 - s.x0) * (s.dock ? 0.82 : 0.7); pos.y = s.y; facing = -1;
      posture = 'sit'; play('Sit_Idle', 0); step = { clip: 'Sit_Idle', dur: rand(2, 4) }; stepT = 0;
    }
    mixer.update(dt);
    lift = 0;

    if (drag?.moved) {
      // held by the scruff: his neck is at the pointer, the rest of him hangs and swings
      drag.vx += ((drag.x - drag.px) / dt - drag.vx) * Math.min(1, dt * 12);
      drag.vy += ((drag.y - drag.py) / dt - drag.vy) * Math.min(1, dt * 12);
      drag.px = drag.x; drag.py = drag.y;
      swing += (clamp(-drag.vx * 0.0007, -0.6, 0.6) - swing) * Math.min(1, dt * 6);
      holder.rotation.z = swing;
      holder.updateMatrixWorld(true);
      const n = bones.neck.getWorldPosition(new THREE.Vector3());
      pos.x = drag.x - n.x * k; pos.y = drag.y + n.y * k;
      return;
    }
    if (swing) { swing *= Math.exp(-dt * 8); if (Math.abs(swing) < 0.002) swing = 0; holder.rotation.z = swing; }

    if (air) {
      const G = 9.5 * k;
      const py = pos.y;
      air.vy += G * dt;
      pos.x += air.vx * dt; pos.y += air.vy * dt;
      if (pos.x < 24) { pos.x = 24; air.vx = Math.abs(air.vx) * 0.4; }
      if (pos.x > window.innerWidth - 24) { pos.x = window.innerWidth - 24; air.vx = -Math.abs(air.vx) * 0.4; }
      // the top of the screen is a ceiling (his head is about 0.45 of his length above his feet)
      const roof = 30 + 0.45 * k * CAT_LEN / 0.72;
      if (pos.y < roof && air.vy < 0) { pos.y = roof; air.vy = Math.abs(air.vy) * 0.25; }
      if (air.vx && Math.sign(air.vx) !== facing && Math.abs(air.vx) > 60) { facing = Math.sign(air.vx); holder.rotation.y = facing > 0 ? 0 : -Math.PI; }
      lift = Math.max(0, pawY() - PAW_REST);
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
    stepT += dt;

    if (step.walk !== undefined) {
      if (step.chase && pointer && on) {
        const [x0, x1] = range(on);
        const tx = clamp(pointer.x, x0, x1);
        if (Math.sign(tx - pos.x) === -facing && Math.abs(tx - pos.x) > 0.3 * k) { step = null; return; }
        step.walk = tx;
      }
      const speed = step.run ? (RUN_STRIDE / clipLen('Run')) * RUN_RATE * k : (WALK_STRIDE / clipLen('Walk')) * WALK_RATE * k;
      const dx = step.walk - pos.x, v = speed * dt;
      if (Math.abs(dx) <= v) { pos.x = step.walk; step = null; } else pos.x += v * Math.sign(dx);
      return;
    }
    if (step.turn) {
      const from = facing > 0 ? 0 : -Math.PI, to = step.turn > 0 ? 0 : -Math.PI;
      const u = Math.min(1, stepT / 0.55);
      holder.rotation.y = from + (to - from) * ease(u);
      if (u >= 1) { facing = step.turn; step = null; }
      return;
    }
    if (step.jump) {
      const j = step.jump, a = current;
      if (step.phase === 0) {
        if (a.time < T.launch) return;
        const b = find(j);
        if (!b || b.hidden) { step.phase = 3; return; }           // it went away: a hop on the spot
        const lx = clamp(j.lx, b.x0 + 4, b.x1 - 4);
        const top = Math.min(pos.y, b.y) - (0.2 * k + 0.1 * Math.abs(lx - pos.x));
        const G = 9.5 * k;
        const tUp = Math.sqrt((2 * (pos.y - top)) / G), tDown = Math.sqrt((2 * (b.y - top)) / G);
        step.arc = { x0: pos.x, y0: pos.y, x1: lx, y1: b.y, top, G, tUp, T: tUp + tDown, t: 0, b };
        a.timeScale = (T.land - T.launch) / step.arc.T;
        on = null; step.phase = 1;
        return;
      }
      if (step.phase === 1) {
        const c = step.arc; c.t += dt;
        const u = Math.min(1, c.t / c.T);
        pos.x = c.x0 + (c.x1 - c.x0) * u;
        const tt = c.t - c.tUp;                                   // time from the top of the arc
        pos.y = c.top + 0.5 * c.G * tt * tt;
        lift = Math.max(0, pawY() - PAW_REST);
        if (u >= 1) {
          const b = find(j);
          if (!b || b.hidden) { pos.y = c.y1; return fall(0, 200); }
          on = b; b.rl = b.el ? b.el.getBoundingClientRect().left : 0; pos.x = c.x1; pos.y = b.y;
          a.time = T.land; a.timeScale = 1.25; step.phase = 2;
        }
        return;
      }
      lift = Math.max(0, pawY() - PAW_REST) * (step.phase === 2 ? 1 : 0);
      if (a.time >= clipLen('Jump') - 0.02 || !a.isRunning()) step = null;
      return;
    }
    if (step.landing) { lift = Math.max(0, pawY() - PAW_REST); if (stepT >= step.dur) step = null; return; }
    if (step.wait) { if (stepT >= step.wait) step = null; return; }
    const dur = step.dur ?? clipLen(step.clip) / (step.rate ?? 1);
    if (stepT >= dur) { if (AFTER[step.clip]) posture = AFTER[step.clip]; step = null; }
  }

  // his head follows the pointer when he has nothing better to do
  const qd = new THREE.Quaternion(), qp = new THREE.Quaternion(), qb = new THREE.Quaternion(), qi = new THREE.Quaternion();
  const eu = new THREE.Euler(), hv = new THREE.Vector3();
  let lookYaw = 0, lookPitch = 0;
  function look(dt) {
    const name = current?.__name;
    const free = !reduced && pointer && !drag && !air && (laser || ['Idle', 'Sit_Idle', 'Lie_Idle'].includes(name));
    lookW += ((free ? 1 : 0) - lookW) * Math.min(1, dt * 4);
    if (lookW < 0.01 || !pointer) return;
    holder.updateMatrixWorld(true);
    bones.head.getWorldPosition(hv);
    const dx = (pointer.x - (pos.x + hv.x * k)) * facing, dy = pos.y - hv.y * k - pointer.y;
    const near = Math.hypot(dx, dy) < 5 * k || laser ? 1 : 0.45;
    const pitch = clamp(Math.atan2(dy, Math.max(Math.abs(dx), 0.5 * k)), -0.45, 0.55) * near;
    const yaw = clamp(0.25 - dx / (2.2 * k), 0, 1) * 0.95 * near;   // towards you when the pointer is behind him
    lookYaw += (yaw - lookYaw) * Math.min(1, dt * 5);
    lookPitch += (pitch - lookPitch) * Math.min(1, dt * 5);
    for (const [bone, w] of [[bones.neck, 0.4], [bones.head, 0.6]]) {
      eu.set(0, -lookYaw * facing * w * lookW, lookPitch * facing * w * lookW, 'YZX');
      qd.setFromEuler(eu);
      bone.parent.getWorldQuaternion(qp);
      qb.copy(qp).multiply(bone.quaternion);
      bone.quaternion.copy(qi.copy(qp).invert()).multiply(qd.multiply(qb));
      bone.updateMatrixWorld(true);
    }
  }

  function place() {
    const ox = W / 2, oy = H - FLOOR * k;
    canvas.style.transform = `translate3d(${(pos.x - ox).toFixed(1)}px, ${(pos.y - oy + lift * k).toFixed(1)}px, 0)`;
    const top = pos.y + lift * k - (posture === 'lie' ? 0.22 : 0.42) * k;
    if (hitbox) {
      const w = 0.62 * k, h = pos.y + lift * k - top;
      hitbox.style.width = `${w.toFixed(0)}px`; hitbox.style.height = `${h.toFixed(0)}px`;
      hitbox.style.transform = `translate3d(${(pos.x - w / 2 - 0.04 * k * facing).toFixed(1)}px, ${top.toFixed(1)}px, 0)`;
    }
    if (follower) follower.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${(top - 0.06 * k).toFixed(1)}px, 0)`;
    if (laser && pointer) dot.style.transform = `translate3d(${pointer.x}px, ${pointer.y}px, 0)`;
  }

  // ---- loading ------------------------------------------------------------------
  new GLTFLoader().load(src, (g) => {
    if (destroyed) return;
    catRoot = g.scene;
    catRoot.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; }
      if (o.isBone) bones[o.name] = o;
    });
    holder.add(catRoot);
    let body = null;
    catRoot.traverse((o) => { if (o.isSkinnedMesh && !body) body = o; });
    addWhiskers(catRoot);
    if (body) addFur(body, { shells: 10 });
    mixer = new THREE.AnimationMixer(catRoot);
    for (const clip of g.animations) actions[clip.name] = mixer.clipAction(clip);
    if (PAWS.some((n) => !bones[n]) || !bones.neck || !bones.head || !actions.Walk) { console.warn('cat: unexpected rig'); return; }
    // when is he off the ground in Jump, and when does he touch down in Fall?
    const probe = (name, fn) => {
      const a = actions[name]; a.reset().play(); const d = a.getClip().duration;
      for (let i = 0; i <= 80; i++) { a.time = (d * i) / 80; mixer.update(0); fn((d * i) / 80, pawY()); }
      a.stop();
    };
    let first = null, last = null;
    probe('Jump', (t, y) => { if (y > PAW_REST + 0.012) { if (first === null) first = t; last = t; } });
    if (first !== null) { T.launch = first; T.land = last + clipLen('Jump') / 80; }
    let down = null;
    probe('Fall', (t, y) => { if (down === null && y < PAW_REST + 0.008) down = t; });
    if (down !== null) { T.fallLand = down; T.hang = down * 0.5; }
    mixer.stopAllAction();
    ready = true;
    requestAnimationFrame(() => { canvas.style.opacity = '1'; });
    onReady?.(api);
  }, undefined, (e) => console.warn('cat: could not load', e));

  // ---- the loop -------------------------------------------------------------------
  let frameN = 0, owed = 0, lastT = performance.now();
  renderer.setAnimationLoop(() => {
    const nowT = performance.now();
    owed += (nowT - lastT) / 1000; lastT = nowT;
    if (!ready || document.hidden) { owed = 0; return; }
    frameN += 1;
    const asleep = /^Sleep|Loaf/.test(current?.__name || '') && !drag && !air;
    if (asleep && frameN % 3) return;                 // a sleeping cat needs few frames
    const dt = Math.min(owed, 0.1); owed = 0;
    update(dt);
    look(dt);
    place();
    renderer.render(scene, camera);
  });

  const onMove = (e) => {
    pointer = { x: e.clientX, y: e.clientY };
    if (drag) { drag.x = e.clientX; drag.y = e.clientY; if (!drag.moved && Math.hypot(drag.x - drag.sx, drag.y - drag.sy) > 5) pickUp(); }
  };
  function pickUp() {
    drag.moved = true; drag.px = drag.x; drag.py = drag.y;
    air = null; on = null; step = null; queue = []; posture = 'stand';
    const a = play('Fall', 0.15); if (a) { a.time = T.hang; a.paused = true; }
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
    /** Keep him sitting where he is (on the Dock, as you arrive). */
    hold(v) { held = v; },
    grab(e) {
      if (!ready || reduced) return;
      drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, px: e.clientX, py: e.clientY, vx: 0, vy: 0, moved: false };
    },
    stroke() {
      if (!ready) return;
      say(pick(['purrr.', 'mrrp.', '♥']));
      if (reduced || air || posture === 'lie') return;
      if (posture === 'sit') act([{ clip: 'Groom' }, { clip: 'Sit_Idle', dur: 2 }], 'sit');
      else act([{ clip: 'Arch' }, { clip: 'Idle', dur: 1 }]);
    },
    play() {
      if (!ready || reduced || air) return;
      act([{ clip: 'Play' }, { clip: 'Idle', dur: 1 }]);
    },
    nap() {
      if (!ready || air) return;
      zoom = 0;
      act([{ clip: 'Lie_Idle', dur: 1.2 }, { clip: 'Sleep_Curl', dur: 25, fade: 1.2 }, { clip: 'Lie_Idle', dur: 1.5, fade: 1.2 }], 'lie');
    },
    zoomies() {
      if (!ready || reduced || air) return;
      zoom = 9; act([]);
    },
    laser(v) {
      if (!ready || reduced) return;
      const was = laser; laser = v; dot.style.display = v ? 'block' : 'none';
      if (v) act([]);
      else if (was && !air) act([{ clip: 'Sit_Idle', dur: 3 }], 'sit');
    },
    destroy() {
      destroyed = true;
      renderer.setAnimationLoop(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('resize', size);
      scene.traverse((o) => {
        o.geometry?.dispose?.();
        const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => x.dispose());
      });
      envTex.dispose(); pmrem.dispose(); renderer.dispose();
      canvas.remove(); dot.remove();
    },
  };
  if (import.meta.env?.DEV) {
    window.__cat3d = { api, state: () => ({ pos: { ...pos }, facing, posture, on: on?.key, step, queue: [...queue], air, T, k, clip: current?.__name, surfaces }),
      force: (steps, want) => act(steps, want) };
  }
  return api;
}
