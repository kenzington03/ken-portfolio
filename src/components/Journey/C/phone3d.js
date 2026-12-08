// The iPhone in three dimensions: a real model of the 17 Pro Max in a studio,
// finished in silver to match the bezel it hands over to.
//
// World units are CSS pixels and the front glass rests on z = 0, so when the
// phone faces us it lies exactly over the flat phone that replaces it.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { APPLE_BOX, APPLE_PATH } from '../../IOS26/applePath.js';
import { BODY_H, BODY_W } from '../../IOS26/geometry.js';
import { LOGO_AT, LOGO_VH } from './phoneStops.js';

const URL = '/models/iphone17pro.glb';
const RIM = 9; // the bezel art's margin around the body, in its own units
const MODEL = { w: 0.0776, h: 0.163, front: 0.0045, back: -0.0045 }; // metres
const D = 1500; // the camera's distance, px

// Silver, not the model's orange: the flat phone it hands over to wears the
// silver bezel, and silver reads on the dark room where black did not.
const FINISH = {
  'Metal Body': { color: 0xaeb2b8, metalness: 1, roughness: 0.24 },
  'Metal Camera Frame': { color: 0xbcc0c5, metalness: 1, roughness: 0.2 },
  'Plastic Body Antena': { color: 0xa9acb2, metalness: 0.2, roughness: 0.5 },
  'Frosted Glass': { color: 0xa7abb1, metalness: 0.35, roughness: 0.38 },
  'Frosted Glass Tint': { color: 0xa7abb1 },
  'Glass Camera Control': { color: 0xb9bcc1 },
  Display: { color: 0x020203, roughness: 0.12, metalness: 0 },
};

export function createPhone3D(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.03);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.85;
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(-0.6, 0.9, 1);
  const rim = new THREE.DirectionalLight(0xbfd0ff, 1.2);
  rim.position.set(1, 0.2, -0.8);
  scene.add(key, rim);

  const camera = new THREE.PerspectiveCamera(30, 1, 100, 5000);
  const phone = new THREE.Group(); // turns and moves
  const body = new THREE.Group(); // the model, sized to the bezel
  phone.add(body);
  scene.add(phone);
  phone.visible = false;

  // The model has its own logo pressed into the back glass. The back must be
  // blank until ours is placed, so a patch of the same glass covers it.
  const patch = new THREE.Mesh(new THREE.PlaneGeometry(0.024, 0.03));
  patch.rotation.y = Math.PI;
  patch.position.set(0, -0.0224, MODEL.back - 0.00003);

  // The logo on the back, in polished metal.
  // Unlit, shaded like the flat chrome logo that presses into it, so nothing
  // changes colour at the hand-over.
  const logoMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, opacity: 0, side: THREE.DoubleSide });
  const shapes = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${APPLE_PATH}"/></svg>`).paths.flatMap((p) => SVGLoader.createShapes(p));
  const logoGeo = new THREE.ShapeGeometry(shapes, 24);
  logoGeo.translate(-(APPLE_BOX.x + APPLE_BOX.w / 2), -(APPLE_BOX.y + APPLE_BOX.h / 2), 0);
  logoGeo.rotateX(Math.PI); // SVG's y runs down
  const top = new THREE.Color(0xf2f3f5);
  const foot = new THREE.Color(0x9a9da4);
  const pos = logoGeo.attributes.position;
  const shade = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    foot.clone().lerp(top, pos.getY(i) / APPLE_BOX.h + 0.5).toArray(shade, i * 3);
  }
  logoGeo.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  const logo = new THREE.Mesh(logoGeo, logoMat);
  logo.rotation.y = Math.PI; // reads from behind
  phone.add(logo);

  let fit = null;
  let dead = false;
  let ready = false;
  let failed = false;

  const place = () => {
    if (!fit) return;
    const { k, vh, vw } = fit;
    const sx = ((BODY_W - RIM * 2) * k) / MODEL.w;
    const sy = ((BODY_H - RIM * 2) * k) / MODEL.h;
    body.scale.set(sx, sy, sx);
    const depth = (MODEL.front - MODEL.back) * sx;
    body.position.z = -(MODEL.front * sx) + depth / 2; // the group turns about the phone's middle
    // It sits a phone's depth behind the screen plane, so it is drawn that much
    // larger and further out, to lie exactly under the flat chrome logo.
    const near = (D + depth) / D;
    const s = ((vh * LOGO_VH) / APPLE_BOX.h) * near;
    logo.scale.setScalar(s);
    const cy = fit.top + fit.h * LOGO_AT;
    logo.position.set(0, ((vh / 2 - cy) * near - (vh / 2 - (fit.top + fit.h / 2))), -depth / 2 - 1);
    phone.userData = { depth, x: fit.left + fit.w / 2 - vw / 2, y: vh / 2 - (fit.top + fit.h / 2) };
  };

  const resize = (next) => {
    fit = next;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.5));
    renderer.setSize(fit.vw, fit.vh, false);
    camera.aspect = fit.vw / fit.vh;
    camera.fov = (2 * Math.atan(fit.vh / 2 / D) * 180) / Math.PI;
    camera.position.set(0, 0, D);
    camera.updateProjectionMatrix();
    place();
  };

  new GLTFLoader().load(URL, (gltf) => {
    if (dead) return;
    gltf.scene.traverse((o) => {
      const f = o.isMesh && FINISH[o.material.name];
      if (!f) return;
      const { color, ...rest } = f;
      o.material.color.setHex(color);
      Object.assign(o.material, rest);
    });
    // The front glass reflects only a little, or it flashes white as it turns.
    gltf.scene.traverse((o) => {
      if (!o.isMesh || !['Glass', 'Display', 'Glass Tint'].includes(o.material.name)) return;
      o.geometry.computeBoundingBox();
      if (o.geometry.boundingBox.min.z < 0) return; // the lenses keep their shine
      o.material = o.material.clone();
      o.material.envMap = env.texture;
      o.material.envMapIntensity = 0.12;
    });
    gltf.scene.traverse((o) => {
      if (o.isMesh && o.material.name === 'Frosted Glass') patch.material = o.material;
    });
    body.add(gltf.scene, patch);
    ready = true;
  }, undefined, () => {
    failed = true; // no model (offline, blocked): the phone ending goes flat
  });

  return {
    resize,
    get failed() {
      return failed;
    },
    get ready() {
      return ready;
    },
    /** yaw/pitch in radians; rise: px below its place; logoOp: 0..1 */
    render({ yaw, pitch, rise, lift, logoOp }) {
      if (!ready || !fit) return;
      const { depth, x, y } = phone.userData;
      phone.visible = true;
      phone.position.set(x, y - rise, -depth / 2);
      phone.rotation.set(pitch, yaw, 0, 'YXZ');
      phone.scale.setScalar(1 + lift);
      logoMat.opacity = logoOp;
      renderer.render(scene, camera);
    },
    dispose() {
      dead = true;
      scene.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose?.();
      });
      env.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
