// The sitting black cat, alive. The painting itself (public/assets/cat/sitting.webp,
// cut out of the artwork) is drawn as a mesh and bent every frame in a vertex
// shader: it breathes, shifts its weight, the head follows you, the ears flick
// on their own, the tail drifts and swishes, the whiskers twitch, the eyes blink
// (lids are drawn in the fragment shader, in the painting's own space, so they
// ride the head). Nothing is redrawn, so it stays the painted cat.
//
// createSitCat({ canvas }) -> controls. Coordinates inside are the cut-out's own
// pixels (549 x 1066).

export const CAT_W = 549;
export const CAT_H = 1066;
const PAD = 46; // room around the cut-out for the tail lifting, the squash, the lean
export const CAT_ASPECT = (CAT_W + PAD * 2) / (CAT_H + PAD * 2);

const VERT = `#version 300 es
precision highp float;
in vec2 a_pos;
uniform vec2 u_size;
uniform float u_pad;
uniform float u_time;
uniform float u_breath;   // -1..1
uniform float u_head;     // radians, head turn about the neck
uniform float u_lean;     // px, the upper body shifting its weight
uniform float u_earL, u_earR; // radians
uniform float u_whisk;    // radians
uniform float u_tail;     // swish strength 0..3
uniform float u_tailPh;   // tail phase
uniform float u_purr;     // 0..1
uniform vec2 u_squash;    // scale about the bottom
uniform float u_drop;     // px, dropped from above
uniform float u_hang;     // 0..1, carried by the scruff
out vec2 v_rest;
out vec2 v_uv;

vec2 rot(vec2 p, vec2 piv, float a) {
  float c = cos(a), s = sin(a);
  vec2 d = p - piv;
  return piv + vec2(c * d.x - s * d.y, s * d.x + c * d.y);
}

const int N = 7;
const vec2 T[N] = vec2[N](vec2(515.,925.), vec2(537.,972.), vec2(502.,1020.), vec2(430.,1040.), vec2(340.,1042.), vec2(262.,1028.), vec2(228.,998.));

void main() {
  vec2 p = a_pos;
  vec2 rest = a_pos;

  // the tail: weight by distance to its centre line, phase by how far along it
  float best = 1e9, along = 0., total = 0., acc = 0.;
  for (int i = 0; i < N - 1; i++) total += length(T[i + 1] - T[i]);
  for (int i = 0; i < N - 1; i++) {
    vec2 a = T[i], b = T[i + 1];
    vec2 ab = b - a;
    float L = length(ab);
    float t = clamp(dot(rest - a, ab) / (L * L), 0., 1.);
    float d = distance(rest, a + ab * t);
    if (d < best) { best = d; along = (acc + t * L) / total; }
    acc += L;
  }
  float tw = (1. - smoothstep(26., 40., best)) * smoothstep(0.1, 0.34, along);
  float s = along;
  float ph = u_tailPh - 2.7 * s;
  vec2 tailD = vec2(11. * pow(s, 2.) * cos(ph), -24. * pow(s, 1.5) * (0.5 + 0.5 * sin(ph))) * u_tail * tw;
  tailD.y += 1.5 * sin(u_time * 0.8 - s * 2.) * pow(s, 1.5) * tw; // never perfectly still
  p += tailD;

  // breathing: ribs widen, shoulders lift
  float rib = smoothstep(330., 450., rest.y) * (1. - smoothstep(780., 900., rest.y));
  float shoulder = 1. - smoothstep(300., 760., rest.y);
  p.x += (rest.x - 290.) * 0.013 * u_breath * rib;
  p.y -= 3.2 * u_breath * shoulder * (0.4 + 0.6 * rib);

  // purring: a fine tremor through the body
  float body = smoothstep(260., 520., rest.y) * (1. - smoothstep(940., 1010., rest.y));
  p.y += u_purr * 0.9 * sin(u_time * 58. + rest.y * 0.03) * body;
  p.x += u_purr * 0.45 * sin(u_time * 47. + rest.y * 0.02) * body;

  // ears, each about its own base (before the head carries them)
  float wl = clamp((112. - rest.y) / 70., 0., 1.) * (1. - smoothstep(34., 70., abs(rest.x - 162.)));
  p = mix(p, rot(p, vec2(163., 108.), u_earL), wl);
  float wr = clamp((136. - rest.y) / 80., 0., 1.) * smoothstep(232., 262., rest.x) * (1. - smoothstep(60., 95., abs(rest.x - 288.)));
  p = mix(p, rot(p, vec2(272., 138.), u_earR), wr);

  // whiskers, about the muzzle
  float ww = (1. - smoothstep(66., 100., rest.x)) * smoothstep(185., 215., rest.y) * (1. - smoothstep(330., 430., rest.y));
  p = mix(p, rot(p, vec2(100., 222.), u_whisk), ww);

  // the head turns about the neck; the whole upper body leans a little
  float wh = 1. - smoothstep(320., 480., rest.y);
  p = rot(p, vec2(242., 400.), u_head * wh);
  p.x += u_lean * pow(clamp(1. - rest.y / u_size.y, 0., 1.), 1.4);

  // lifted by the scruff: stretches, the paws hang
  float hang = u_hang;
  p.y += hang * (rest.y - 540.) * 0.045;
  p.x += hang * 2. * sin(u_time * 2.6 + rest.y * 0.01) * smoothstep(600., 1000., rest.y);

  // squash and the drop-in, about the cat's seat
  vec2 o = vec2(u_size.x * 0.5, u_size.y);
  p = (p - o) * u_squash + o + vec2(0., u_drop);

  v_rest = rest;
  v_uv = rest / u_size;
  vec2 full = u_size + vec2(2. * u_pad);
  vec2 q = (p + vec2(u_pad)) / full;
  gl_Position = vec4(q.x * 2. - 1., 1. - q.y * 2., 0., 1.);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 v_rest;
in vec2 v_uv;
uniform sampler2D u_tex;
uniform float u_blink; // 0 open .. 1 shut
uniform float u_glint; // 0..1 eye shine
out vec4 o;

float eye(vec2 c, vec2 r, float blink) {
  vec2 d = (v_rest - c) / r;
  float e = 1. - smoothstep(0.82, 1.04, dot(d, d));
  // the lid comes down from the top
  float lid = c.y - r.y + 2. * r.y * blink;
  return e * (1. - smoothstep(lid - 1.6, lid + 1.6, v_rest.y)) ;
}

void main() {
  vec4 c = texture(u_tex, v_uv); // premultiplied
  float lids = max(eye(vec2(107., 147.5), vec2(12.5, 16.5), u_blink), eye(vec2(176.5, 154.), vec2(24., 19.), u_blink));
  vec3 fur = vec3(0.027, 0.043, 0.055);
  c.rgb = mix(c.rgb, fur * c.a, lids);
  // a touch of life in the eyes: the highlight breathes
  vec2 hl = (v_rest - vec2(171., 148.)) / vec2(5., 4.);
  float spark = (1. - smoothstep(0.7, 1.1, dot(hl, hl))) * u_glint * (1. - lids);
  c.rgb += vec3(0.5, 0.55, 0.45) * spark * c.a;
  o = c;
}`;

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
  return sh;
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rand = (a, b) => a + Math.random() * (b - a);
const ease = (t) => t * t * (3 - 2 * t);

/** A damped spring that can overshoot a little, like a head settling. */
function spring(k = 90, c = 11) {
  return {
    x: 0,
    v: 0,
    to: 0,
    step(dt) {
      const n = Math.max(1, Math.ceil(dt / 0.008));
      const h = dt / n;
      for (let i = 0; i < n; i++) {
        this.v += (-k * (this.x - this.to) - c * this.v) * h;
        this.x += this.v * h;
      }
      return this.x;
    },
  };
}

export function createSitCat({ canvas, src = '/assets/cat/sitting.webp', onReady }) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true });
  if (!gl) return null;

  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);

  // the mesh: a grid over the cut-out, finer than the features it bends
  const STEP = 9;
  const cols = Math.ceil(CAT_W / STEP);
  const rows = Math.ceil(CAT_H / STEP);
  const pos = new Float32Array((cols + 1) * (rows + 1) * 2);
  let k = 0;
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      pos[k++] = Math.min(CAT_W, i * STEP);
      pos[k++] = Math.min(CAT_H, j * STEP);
    }
  }
  const idx = new Uint32Array(cols * rows * 6);
  k = 0;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i;
      const b = a + 1;
      const c = a + cols + 1;
      const d = c + 1;
      idx[k++] = a; idx[k++] = c; idx[k++] = b;
      idx[k++] = b; idx[k++] = c; idx[k++] = d;
    }
  }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'a_pos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);

  const U = {};
  ['u_size', 'u_pad', 'u_time', 'u_breath', 'u_head', 'u_lean', 'u_earL', 'u_earR', 'u_whisk', 'u_tail', 'u_tailPh', 'u_purr', 'u_squash', 'u_drop', 'u_hang', 'u_tex', 'u_blink', 'u_glint'].forEach((n) => {
    U[n] = gl.getUniformLocation(prog, n);
  });
  gl.uniform2f(U.u_size, CAT_W, CAT_H);
  gl.uniform1f(U.u_pad, PAD);
  gl.uniform1i(U.u_tex, 0);

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  const tex = gl.createTexture();
  let ready = false;
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    ready = true;
    onReady?.();
  };
  img.src = src;

  // ───────────── the cat's life ─────────────
  const headS = spring(70, 9.5);
  const leanS = spring(40, 7);
  const earLS = spring(260, 14);
  const earRS = spring(260, 14);
  const whiskS = spring(300, 12);
  const squashS = spring(150, 9);
  const dropS = spring(120, 10);
  const tailS = spring(30, 4);

  const st = {
    t: 0,
    look: { x: 0, y: 0 }, // -1..1 where the visitor's pointer is, relative to the cat
    lookNow: { x: 0, y: 0 },
    blinkAt: 1.5,
    blinkT: -1,
    blinkLen: 0.16,
    blinkHold: 0,
    doubleBlink: false,
    earAt: [rand(2, 5), rand(4, 8)],
    swishAt: rand(5, 9),
    swishT: -1,
    whiskAt: rand(5, 10),
    whiskT: -1,
    purr: 0,
    purrTarget: 0,
    hang: 0,
    hangTarget: 0,
    tailBoost: 0,
    wander: rand(0, 100),
    glanceAt: rand(4, 8),
    glance: { x: 0, y: 0, t: -1 },
    startled: 0,
  };

  const api = {
    look(nx, ny) {
      st.look.x = clamp(nx, -1, 1);
      st.look.y = clamp(ny, -1, 1);
    },
    blink(slow = false) {
      st.blinkT = 0;
      st.blinkLen = slow ? 0.55 : 0.15;
      st.blinkHold = slow ? 0.35 : 0;
    },
    flickEar(side = Math.random() < 0.5 ? 0 : 1, power = 1) {
      (side === 0 ? earLS : earRS).v += (side === 0 ? -1 : 1) * 14 * power;
    },
    swish(power = 1) {
      st.swishT = 0;
      st.tailBoost = Math.max(st.tailBoost, power);
    },
    twitchWhiskers() {
      whiskS.v += 9;
    },
    purr(seconds = 4) {
      st.purrTarget = seconds;
    },
    poke() {
      // a touch: ears prick, tail flicks, a slow blink, a short purr
      api.flickEar(0, 1.2);
      api.flickEar(1, 1.2);
      api.swish(1.2);
      api.twitchWhiskers();
      api.blink(true);
      api.purr(3.5);
      leanS.v += rand(-30, 30);
    },
    startle() {
      st.startled = 0.6;
      squashS.v += -0.9;
      api.flickEar(0, 1.6);
      api.flickEar(1, 1.6);
      api.swish(1.6);
    },
    drop() {
      dropS.x = -260;
      dropS.v = 0;
      squashS.x = 1;
      st.dropping = 1;
    },
    carry(on) {
      st.hangTarget = on ? 1 : 0;
    },
    destroy() {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
    get ready() {
      return ready;
    },
  };

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const r = canvas.getBoundingClientRect();
    const w = Math.max(2, Math.round(r.width * dpr));
    const h = Math.max(2, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  let last = performance.now();
  let raf = 0;
  let hidden = document.hidden;
  const onVis = () => {
    hidden = document.hidden;
    last = performance.now();
  };
  document.addEventListener('visibilitychange', onVis);

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (hidden || !ready) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    st.t += dt;
    const t = st.t;
    resize();

    // eyes: blinks at human-cat intervals, sometimes twice, sometimes slow
    let blink = 0;
    if (st.blinkT < 0) {
      st.blinkAt -= dt;
      if (st.blinkAt <= 0) {
        st.doubleBlink = Math.random() < 0.22;
        api.blink(Math.random() < 0.12);
        st.blinkAt = rand(2.4, 6.2);
      }
    } else {
      st.blinkT += dt;
      const L = st.blinkLen;
      const tt = st.blinkT;
      if (tt < L) blink = ease(tt / L);
      else if (tt < L + st.blinkHold) blink = 1;
      else if (tt < L * 2 + st.blinkHold) blink = 1 - ease((tt - L - st.blinkHold) / L);
      else {
        st.blinkT = -1;
        if (st.doubleBlink) {
          st.doubleBlink = false;
          st.blinkAt = 0.05;
        }
      }
    }
    // content (purring) half-closes the eyes
    st.purr += (Math.min(1, st.purrTarget) - st.purr) * Math.min(1, dt * 2.5);
    st.purrTarget = Math.max(0, st.purrTarget - dt);
    blink = Math.max(blink, st.purr * 0.5 * (0.85 + 0.15 * Math.sin(t * 1.3)));

    // glances: now and then he looks away from you, then back
    st.glanceAt -= dt;
    if (st.glanceAt <= 0 && st.glance.t < 0) {
      st.glance = { x: rand(-0.9, 0.9), y: rand(-0.6, 0.6), t: 0 };
      st.glanceAt = rand(5, 11);
    }
    let g = 0;
    if (st.glance.t >= 0) {
      st.glance.t += dt;
      g = Math.sin((Math.PI * st.glance.t) / 2.2);
      if (st.glance.t > 2.2) st.glance.t = -1;
    }
    const lx = st.look.x * (1 - 0.6 * g) + st.glance.x * 0.7 * g;
    const ly = st.look.y * (1 - 0.6 * g) + st.glance.y * 0.7 * g;
    st.lookNow.x += (lx - st.lookNow.x) * Math.min(1, dt * 4);
    st.lookNow.y += (ly - st.lookNow.y) * Math.min(1, dt * 4);

    // the head: follows the pointer, with slow drift so it is never still
    const drift = 0.012 * Math.sin(t * 0.7 + st.wander) + 0.008 * Math.sin(t * 1.9);
    headS.to = clamp(st.lookNow.x * 0.07 + st.lookNow.y * 0.012, -0.09, 0.09) + drift;
    const head = headS.step(dt);
    leanS.to = st.lookNow.x * 4 + 2.2 * Math.sin(t * 0.37 + st.wander);
    const lean = leanS.step(dt);

    // ears: random flicks, and they swivel toward where you are
    for (let s = 0; s < 2; s++) {
      st.earAt[s] -= dt;
      if (st.earAt[s] <= 0) {
        api.flickEar(s, rand(0.6, 1.1));
        st.earAt[s] = rand(3, 9);
      }
    }
    earLS.to = st.lookNow.x * 0.05 + 0.01 * Math.sin(t * 1.1);
    earRS.to = st.lookNow.x * -0.035 + 0.01 * Math.sin(t * 0.9 + 1);
    const earL = earLS.step(dt);
    const earR = earRS.step(dt);

    // whiskers
    st.whiskAt -= dt;
    if (st.whiskAt <= 0) {
      api.twitchWhiskers();
      st.whiskAt = rand(4, 11);
    }
    whiskS.to = 0.012 * Math.sin(t * 1.4);
    const whisk = whiskS.step(dt);

    // tail: a slow drift, with a swish every so often
    st.swishAt -= dt;
    if (st.swishAt <= 0 && st.swishT < 0) {
      api.swish(rand(0.7, 1.1));
      st.swishAt = rand(7, 14);
    }
    let swish = 0;
    if (st.swishT >= 0) {
      st.swishT += dt;
      const tt = st.swishT / 2.2;
      swish = tt < 1 ? Math.sin(Math.PI * tt) : 0;
      if (tt >= 1) {
        st.swishT = -1;
        st.tailBoost = 0;
      }
    }
    tailS.to = 0.42 + 1.8 * swish * Math.max(0.6, st.tailBoost) + st.purr * 0.2;
    const tailAmp = Math.max(0, tailS.step(dt));
    const tailPh = t * (1.5 + 1.4 * swish) + 0.6 * Math.sin(t * 0.6);

    // breathing: slow when calm, a little deeper when purring
    const bRate = 1.45 + st.purr * 0.5;
    const breath = Math.sin(t * bRate) * (0.8 + 0.25 * st.purr) + 0.15 * Math.sin(t * bRate * 2.1 + 1);

    // squash from landing / a startle
    st.hang += (st.hangTarget - st.hang) * Math.min(1, dt * 7);
    squashS.to = 1;
    const sy = squashS.step(dt);
    const sx = 1 + (1 - sy) * 0.55;
    dropS.to = 0;
    const dropY = dropS.step(dt);
    if (st.dropping && dropY > -2 && dropS.v > 0) {
      squashS.x = 0.9;
      squashS.v = 0;
      st.dropping = 0;
    }
    st.startled = Math.max(0, st.startled - dt);

    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(prog);
    gl.bindVertexArray(vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1f(U.u_time, t);
    gl.uniform1f(U.u_breath, breath);
    gl.uniform1f(U.u_head, head);
    gl.uniform1f(U.u_lean, lean);
    gl.uniform1f(U.u_earL, earL);
    gl.uniform1f(U.u_earR, earR);
    gl.uniform1f(U.u_whisk, whisk);
    gl.uniform1f(U.u_tail, tailAmp);
    gl.uniform1f(U.u_tailPh, tailPh);
    gl.uniform1f(U.u_purr, st.purr);
    gl.uniform2f(U.u_squash, sx, sy);
    gl.uniform1f(U.u_drop, dropY);
    gl.uniform1f(U.u_hang, st.hang);
    gl.uniform1f(U.u_blink, blink);
    gl.uniform1f(U.u_glint, 0.5 + 0.5 * Math.sin(t * 0.9));
    gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0);
  }
  raf = requestAnimationFrame(frame);
  api.state = st;
  return api;
}
