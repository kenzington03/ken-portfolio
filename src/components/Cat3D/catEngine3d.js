// The 3D black cat: loads /cat3d/black_cat.glb, gives it a pitch-black satin coat, fur and
// whiskers, and lets it live inside a container (e.g. the body of the Work window):
// it wanders along the bottom edge, sits, grooms, stretches, lies down, loafs and naps.
// Click / tap the cat and it reacts (pounce, rear-up swat or a jump).
//
//   const cat = createBlackCat({ container });   // container must be position:relative
//   cat.play('Sleep_Curl');                        // force a clip (stops the wandering)
//   cat.wander();                                  // back to living on its own
//   cat.destroy();
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { addFur, addWhiskers } from './catFur.js';

export const CLIPS = ['Idle', 'Walk', 'Run', 'Jump', 'Play', 'Fall', 'Reach', 'Stretch', 'Arch', 'Sit_Down',
  'Sit_Idle', 'Groom', 'Sit_To_Stand', 'Lie_Down', 'Lie_Idle', 'Loaf', 'Sleep', 'Sleep_Curl', 'Sleep_Side',
  'Lie_To_Sit'];
const ONCE = new Set(['Jump', 'Play', 'Fall', 'Reach', 'Stretch', 'Arch', 'Sit_Down', 'Groom', 'Sit_To_Stand',
  'Lie_Down', 'Lie_To_Sit']);
const STRIDE = 0.2;    // model units the planted paws travel per Walk cycle, measured from the clip (0.13 made them slide)
const CAT_LEN = 0.72;  // model units, nose to tail tip

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];

export function createBlackCat({
  container,
  src = '/cat3d/black_cat.glb',
  catWidth = 0.34,        // cat length as a share of the container width (clamped below)
  maxCatPx = 260,         // never bigger than this many pixels long
  fur = true,
  shadow = true,
  onReady,
} = {}) {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = shadow;
  const canvas = renderer.domElement;
  Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none' });
  canvas.setAttribute('aria-hidden', 'true');
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.55;

  // camera looks at the cat side-on (slightly from above), so walking reads as a profile
  const camera = new THREE.PerspectiveCamera(22, 1, 0.01, 50);
  scene.add(new THREE.HemisphereLight('#ffffff', '#3a3a3a', 0.7));
  const key = new THREE.DirectionalLight('#ffffff', 2.6);
  key.position.set(0.6, 2, 1.6); key.castShadow = shadow;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 4;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight('#e6f0ff', 3.2); rim.position.set(-1.5, 1.2, -1.5); scene.add(rim);
  const rim2 = new THREE.DirectionalLight('#ffffff', 1.6); rim2.position.set(1.2, 0.8, -1.8); scene.add(rim2);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.22 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

  const holder = new THREE.Group();   // moves across the window and turns
  scene.add(holder);

  let mixer = null, actions = {}, current = null, catRoot = null, furApi = null;
  let halfW = 1;             // half the walkable width, in model units
  let destroyed = false;
  let queue = [];            // steps: {clip, dur?} or {walkTo} or {turn}
  let step = null, stepT = 0;
  let forced = false;
  let facing = 1;            // +1 = facing right (+x), -1 = left
  let walkSpeed = 0.078;

  function fit() {
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // choose the distance so the cat is catWidth of the width (but at most maxCatPx long)
    const catPx = Math.min(w * catWidth, maxCatPx);
    const visibleW = CAT_LEN * (w / catPx);
    const dist = visibleW / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / camera.aspect;
    const visibleH = visibleW / camera.aspect;
    // put the floor near the bottom edge of the container
    const lookY = visibleH / 2 - 0.04;
    camera.position.set(0, lookY + dist * 0.12, dist);
    camera.lookAt(0, lookY, 0);
    camera.updateProjectionMatrix();
    halfW = Math.max(0.05, visibleW / 2 - CAT_LEN * 0.55);
    Object.assign(key.shadow.camera, { left: -visibleW, right: visibleW, top: visibleH, bottom: -0.5, near: 0.1, far: 10 });
    key.shadow.camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(fit);
  ro.observe(container);
  fit();

  function play(name, fade = 0.35) {
    const next = actions[name]; if (!next) return null;
    next.reset();
    next.setLoop(ONCE.has(name) ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = true;
    if (current && current !== next) next.crossFadeFrom(current, fade, false);
    next.play(); current = next; current.__name = name;
    return next;
  }
  const clipLen = (n) => actions[n]?.getClip().duration ?? 1;

  // ---- behaviour ------------------------------------------------------------
  // Each plan is a little scene, built from transitions that start and end in the right poses.
  function plan() {
    const pos = holder.position.x;
    const choices = [
      ['walk', 5], ['sit', 3], ['lie', 2], ['stretch', 1], ['groom', 2], ['idle', 2], ['arch', 0.4], ['reach', 0.6],
    ];
    let r = Math.random() * choices.reduce((s, c) => s + c[1], 0);
    let what = choices[0][0];
    for (const [k, w] of choices) { if ((r -= w) <= 0) { what = k; break; } }
    if (reduced) what = pick(['sit', 'lie']);
    const walkTo = () => {
      let x = rand(-halfW, halfW);
      if (Math.abs(x - pos) < halfW * 0.4) x = pos > 0 ? rand(-halfW, -halfW * 0.2) : rand(halfW * 0.2, halfW);
      return x;
    };
    switch (what) {
      case 'walk': return [{ walkTo: walkTo() }, { clip: 'Idle', dur: rand(1.5, 3) }];
      case 'idle': return [{ clip: 'Idle', dur: rand(3, 6) }];
      case 'stretch': return [{ clip: 'Stretch' }, { clip: 'Idle', dur: 1.5 }];
      case 'arch': return [{ clip: 'Arch' }, { clip: 'Idle', dur: 1.5 }];
      case 'reach': return [{ clip: 'Reach' }, { clip: 'Idle', dur: 1.5 }];
      case 'groom': return [{ clip: 'Sit_Down' }, { clip: 'Sit_Idle', dur: rand(1.5, 3) }, { clip: 'Groom' },
        { clip: 'Sit_Idle', dur: rand(2, 4) }, { clip: 'Sit_To_Stand' }];
      case 'sit': return [{ clip: 'Sit_Down' }, { clip: 'Sit_Idle', dur: reduced ? 1e9 : rand(5, 10) }, { clip: 'Sit_To_Stand' }];
      case 'lie': {
        const nap = pick(['Lie_Idle', 'Loaf', 'Sleep', 'Sleep_Curl']);
        return [{ clip: 'Sit_Down' }, { clip: 'Sit_Idle', dur: rand(1, 2) }, { clip: 'Lie_Down' },
          { clip: 'Lie_Idle', dur: rand(2, 4) },
          ...(nap === 'Lie_Idle' ? [] : [{ clip: nap, dur: reduced ? 1e9 : rand(8, 16), fade: 1.2 },
            { clip: 'Lie_Idle', dur: 1.5, fade: 1.2 }]),
          { clip: 'Lie_To_Sit' }, { clip: 'Sit_Idle', dur: rand(1, 2) }, { clip: 'Sit_To_Stand' }];
      }
      default: return [{ clip: 'Idle', dur: 3 }];
    }
  }

  function startStep(s) {
    step = s; stepT = 0;
    if (s.walkTo !== undefined) {
      const dir = Math.sign(s.walkTo - holder.position.x) || facing;
      if (dir !== facing) { queue.unshift(s); step = { turn: dir }; play('Idle', 0.25); return; }
      play('Walk', 0.3);
    } else if (s.turn) {
      play('Idle', 0.25);
    } else {
      play(s.clip, s.fade ?? 0.35);
    }
  }

  function update(dt) {
    if (!mixer) return;
    mixer.update(dt);
    if (!step) { if (!queue.length && !forced) queue = plan(); if (queue.length) startStep(queue.shift()); return; }
    stepT += dt;
    if (step.walkTo !== undefined) {
      const dx = step.walkTo - holder.position.x;
      const v = walkSpeed * dt * Math.sign(dx);
      if (Math.abs(dx) <= Math.abs(v)) { holder.position.x = step.walkTo; step = null; }
      else holder.position.x += v;
      return;
    }
    if (step.turn) {   // pivot on the spot (0.5 s), eased
      const from = facing > 0 ? 0 : Math.PI, to = step.turn > 0 ? 0 : Math.PI;
      const u = Math.min(1, stepT / 0.5), e = u * u * (3 - 2 * u);
      holder.rotation.y = from + (to - from) * e;
      if (u >= 1) { facing = step.turn; step = null; }
      return;
    }
    const dur = step.dur ?? clipLen(step.clip);
    if (stepT >= dur) step = null;
  }

  // ---- loading --------------------------------------------------------------
  new GLTFLoader().load(src, (g) => {
    if (destroyed) return;
    catRoot = g.scene;
    catRoot.traverse((o) => { if (o.isMesh) { o.castShadow = shadow; o.frustumCulled = false; } });
    holder.add(catRoot);
    let body = null;
    catRoot.traverse((o) => { if (o.isSkinnedMesh && !body) body = o; });
    addWhiskers(catRoot);
    if (fur && body) furApi = addFur(body, { shells: small ? 7 : 12 });
    else if (body) addFur(body, { shells: 0 });
    mixer = new THREE.AnimationMixer(catRoot);
    for (const clip of g.animations) actions[clip.name] = mixer.clipAction(clip);
    walkSpeed = STRIDE / clipLen('Walk');
    holder.position.x = rand(-halfW * 0.5, halfW * 0.5);
    play(reduced ? 'Sit_Idle' : 'Idle', 0);
    step = { clip: 'Idle', dur: rand(0.8, 1.6) };
    onReady?.(api);
  });

  // ---- interaction: click the cat (canvas never blocks the page underneath) --------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function onPointer(e) {
    if (!catRoot || reduced) return;
    const r = canvas.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (!ray.intersectObject(catRoot, true).length) return;
    react();
  }
  function react() {
    const name = current?.__name;
    // only from standing poses; a sitting / sleeping cat just flicks into an idle look
    const standing = ['Idle', 'Walk'].includes(name);
    forced = false;
    if (standing) queue = [{ clip: pick(['Play', 'Reach', 'Jump']) }, { clip: 'Idle', dur: 1.2 }];
    else if (name === 'Sit_Idle') queue = [{ clip: 'Groom' }, { clip: 'Sit_Idle', dur: 2 }, { clip: 'Sit_To_Stand' }];
    else return;
    step = null;
  }
  const host = container.parentElement || container;
  host.addEventListener('pointerdown', onPointer);

  // ---- loop: pause when hidden or off screen ------------------------------------
  let visible = true;
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; });
  io.observe(container);
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    if (!visible || document.hidden) return;
    update(dt);
    renderer.render(scene, camera);
  });

  const api = {
    play(name) { forced = true; queue = []; step = { clip: name, dur: ONCE.has(name) ? clipLen(name) : 1e9 }; play(name); },
    wander() { forced = false; queue = []; step = null; },
    react,
    setFur(on) { furApi?.setVisible(on); },
    get clips() { return Object.keys(actions); },
    destroy() {
      destroyed = true;
      renderer.setAnimationLoop(null);
      ro.disconnect(); io.disconnect();
      host.removeEventListener('pointerdown', onPointer);
      scene.traverse((o) => {
        o.geometry?.dispose?.();
        const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => x.dispose());
      });
      envTex.dispose(); pmrem.dispose(); renderer.dispose();
      canvas.remove();
    },
  };
  return api;
}
