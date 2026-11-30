// Coat, fur and whiskers for the black cat (three.js).
// addFur: draws the body N extra times ("shells"), each pushed out along the skinned normal and
// alpha-tested per strand, so a short sleek pelt follows every animation.
// addWhiskers: thin whiskers parented to the head bone.
// Usage: import { addFur, addWhiskers } from './cat-fur.js';
import * as THREE from 'three';

export function addFur(body, opts = {}) {
  const o = {
    shells: 12,          // more = denser fur (cost: one draw of the body per shell)
    length: 0.0045,      // hair length in model units (cat is ~0.72 long): short, sleek coat
    density: 2400,       // strands per unit
    rootColor: 0x020203, // pitch black at the skin
    tipColor: 0x23272e,  // tips catch a cool highlight
    comb: 0.9,           // hairs lie back towards the tail
    droop: 0.25,         // gravity on the tips
    ...opts,
  };
  const uniforms = {
    uLen: { value: o.length },
    uDensity: { value: o.density },
    uDroop: { value: o.droop },
    uComb: { value: o.comb },
    uRoot: { value: new THREE.Color(o.rootColor) },
    uTip: { value: new THREE.Color(o.tipColor) },
  };
  const shells = [];
  for (let i = 1; i <= o.shells; i++) {
    const t = i / o.shells;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0, envMapIntensity: 0.3 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms, { uShell: { value: t } });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
          uniform float uShell, uLen, uDroop, uComb; varying vec3 vRest; varying float vShell;`)
        .replace('#include <skinning_vertex>', `#include <skinning_vertex>
          vRest = position;
          // shorter hair on face and paws (model space: +x is forward, +y is up)
          float face = smoothstep(0.235, 0.27, position.x);
          float paw  = 1.0 - smoothstep(0.015, 0.05, position.y);
          float len  = uLen * (1.0 - 0.9 * face) * (1.0 - 0.6 * paw);
          transformed += normalize(objectNormal) * len * uShell;
          transformed.x -= uComb * len * uShell * uShell;   // lie back along the body
          transformed.y -= uDroop * len * uShell * uShell;
          vShell = uShell;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float uDensity; uniform vec3 uRoot, uTip; varying vec3 vRest; varying float vShell;
          float hash3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33);
                                return fract((p.x + p.y) * p.z); }`)
        .replace('#include <alphatest_fragment>', `
          // rotated lattice (no axis-aligned banding); each cell is one hair, random length
          const mat3 R = mat3(0.788, -0.346, 0.509, 0.574, 0.719, -0.391, -0.231, 0.603, 0.764);
          vec3 q = R * vRest * uDensity;
          float h = hash3(floor(q));
          float h2 = hash3(floor(q * 1.73 + 17.0));          // finer undercoat
          float hair = max(h, h2 * 0.85);
          if (hair < vShell * 0.97 + 0.03) discard;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          diffuseColor.rgb = mix(uRoot, uTip, pow(vShell, 1.4));`);
    };
    const shell = new THREE.SkinnedMesh(body.geometry, mat);
    shell.bind(body.skeleton, body.bindMatrix);
    shell.position.copy(body.position); shell.quaternion.copy(body.quaternion); shell.scale.copy(body.scale);
    shell.frustumCulled = false;
    shell.renderOrder = i;
    body.parent.add(shell);
    shells.push(shell);
  }
  // base coat: pitch black with a glossy, satin sheen like a healthy short black pelt
  body.material = new THREE.MeshPhysicalMaterial({
    color: o.rootColor, roughness: 0.52, metalness: 0,
    specularIntensity: 0.5, specularColor: new THREE.Color(0xcfd8e6),
    sheen: 1.0, sheenRoughness: 0.38, sheenColor: new THREE.Color(0x2e343d),
    clearcoat: 0.12, clearcoatRoughness: 0.5, envMapIntensity: 0.32,
  });
  return {
    shells,
    set(key, v) { if (uniforms[key]) uniforms[key].value = v; },
    setVisible(v) { shells.forEach(s => (s.visible = v)); },
  };
}

// Whiskers: call once right after loading, before any animation has posed the skeleton.
export function addWhiskers(root, opts = {}) {
  const o = { count: 6, length: 0.05, color: 0xdedede, opacity: 0.75, radius: 0.00035, ...opts };
  root.updateMatrixWorld(true);
  let head = null, nose = null;
  root.traverse(n => {
    if (!head && n.isBone && /^head$/i.test(n.name)) head = n;
    if (!nose && /^nose/i.test(n.name)) nose = n;
  });
  if (!head || !nose) { console.warn('addWhiskers: head bone or nose not found'); return null; }
  const tip = nose.getWorldPosition(new THREE.Vector3());
  const mat = new THREE.MeshBasicMaterial({ color: o.color, transparent: true, opacity: o.opacity, depthWrite: false });
  const group = new THREE.Group();
  for (const side of [1, -1]) {           // three.js: +x forward, +y up, +z = cat's left
    for (let i = 0; i < o.count; i++) {
      const u = i / (o.count - 1) - 0.5;   // -0.5..0.5 spread top to bottom
      const start = tip.clone().add(new THREE.Vector3(-0.011 - 0.002 * Math.abs(u), -0.006 + 0.004 * u, 0.008 * side));
      const len = o.length * (1 - 0.25 * Math.abs(u * 2));
      const dir = new THREE.Vector3(0.35, 0.35 * u, side).normalize();
      const mid = start.clone().addScaledVector(dir, len * 0.5).add(new THREE.Vector3(0, -0.002, 0));
      const end = start.clone().addScaledVector(dir, len).add(new THREE.Vector3(-0.006, -0.008 - 0.006 * u, 0));
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 8, o.radius, 3, false), mat));
    }
  }
  root.add(group);
  group.updateMatrixWorld(true);
  head.attach(group);                     // keep world placement, follow the head from now on
  return group;
}
