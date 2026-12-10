// Hoops: the story's basketball, on the phone. Flick it up at the hoop.
//
// One camera, looking down the court at a glass backboard. The ball leaves your
// thumb toward the hoop and gets smaller as it goes (it is going away from you);
// how hard you flick sets how high it lands, the direction sets where. At the
// hoop it is a swish, a rattle in, off the glass, off the rim, or an airball,
// and then it is on the floor and a new ball is in your hand. Three in a row and
// the hoop starts to slide. Your best run is kept on this device.

import { useCallback, useEffect, useRef, useState } from 'react';
import styles from './Hoops.module.css';

const BEST_KEY = 'hoops-best';
export const readBest = () => {
  try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; }
};

const FLIGHT = 0.9;          // seconds from the hand to the hoop
const S1 = 0.46;             // the ball's size at the hoop, against in the hand
const AIM = 0.1;             // seconds of sideways flick carried to the hoop (forgiving: thumbs wobble)
const LEN = 4;               // rim widths of height per whole power of error (25% off: a rim's width)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

export default function Hoops() {
  const canvasRef = useRef(null);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState(readBest);
  const [call, setCall] = useState(null);     // the word after a shot: Swish, Nice, Off the rim...
  const [shot, setShot] = useState(false);    // has a first shot been taken (the hint goes)
  const api = useRef({});

  const say = useCallback((text, good) => setCall({ text, good, id: Math.random() }), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const ball = new Image();
    ball.src = '/assets/hero/art/ball-real.webp';
    let W = 360, H = 740, dpr = 1;
    let G = {};                                // geometry, from the size
    const fit = () => {
      W = canvas.clientWidth || 360; H = canvas.clientHeight || 740;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      const R0 = clamp(Math.min(W, H * 0.6) * 0.12, 30, 58);
      const RIM = R0 * S1 * 1.85;
      // the board's top clear of the run counter (about 120 px of the top), the arc's top too
      const rimY = Math.max(128 + RIM * 3.3, H * 0.34);
      G = { R0, rimY, RIM, horizon: rimY + RIM * 4.6, x0: W / 2, y0: H - 46 - R0 * 1.6, power: clamp(H * 2.6, 1500, 2600) };
    };
    fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    ro?.observe(canvas);

    // the game: where the ball is and what it is doing
    const st = {
      phase: 'ready',            // ready | held | flight | after | reset
      x: 0, y: 0, z: 0, rot: 0, spin: 0, vx: 0, vy: 0, vz: 0, t: 0, a: 1,
      hx: 0, hxT: 0, clock: 0, streak: 0, net: 0, netV: 0, trail: [],
      shot: null, result: null, bounces: 0, front: true,
    };
    const scale = (z) => 1 - (1 - S1) * clamp(z, 0, 1.25);
    const floorY = (z) => lerp(H - 34, G.horizon + (H - G.horizon) * 0.06, clamp(z, 0, 1.25) / 1.0);
    const toRest = () => { st.phase = 'reset'; st.t = 0; st.x = G.x0; st.y = G.y0; st.z = 0; st.rot = 0; st.a = 0; st.result = null; st.front = true; };
    st.x = G.x0; st.y = G.y0; st.hx = W / 2;

    const outcome = (dxN, dyN) => {
      if (Math.abs(dxN) <= 0.42 && Math.abs(dyN) <= 0.55) return 'swish';
      if (Math.abs(dxN) <= 0.65 && Math.abs(dyN) <= 0.8) return 'rimIn';
      if (Math.abs(dxN) <= 1.05 && Math.abs(dyN) <= 1.0) return 'rimOut';
      if (dyN < -0.8 && dyN > -2.6 && Math.abs(dxN) <= 1.7) return Math.abs(dxN) < 0.6 && dyN > -1.9 ? 'bankIn' : 'boardOut';
      return 'air';
    };

    // a flick: its last 90 ms, in px/s
    const shoot = (vx, vy) => {
      const p = -vy;                                   // upward speed
      const xT = st.x + vx * AIM;
      const yT = G.rimY + ((G.power - p) / G.power) * LEN * G.RIM;
      st.shot = { x0: st.x, y0: st.y, xT, yT, lift: (st.y - G.rimY) * 0.5 + G.RIM * 2.9 };
      st.result = outcome((xT - st.hx) / G.RIM, (yT - G.rimY) / G.RIM);
      st.phase = 'flight'; st.t = 0; st.spin = -9 - Math.abs(vx) / 300;
      setShot(true);
    };
    api.current.shoot = () => {                        // keyboard: a fair shot, not a sure one
      if (st.phase !== 'ready') return;
      shoot((st.hx - st.x) / AIM + (Math.random() - 0.5) * 900, -G.power * (0.86 + Math.random() * 0.28));
    };

    const scored = (kind) => {
      st.streak += 1; setStreak(st.streak);
      const b = readBest();
      if (st.streak > b) { try { localStorage.setItem(BEST_KEY, String(st.streak)); } catch { /* private mode */ } setBest(st.streak); }
      say(kind === 'swish' ? 'Swish' : kind === 'bankIn' ? 'Off the glass' : 'Rattled in', true);
      st.net = 0; st.netV = kind === 'swish' ? 9 : 6;
      navigator.vibrate?.(12);
    };
    const missed = (kind) => {
      st.streak = 0; setStreak(0);
      say(kind === 'air' ? 'Airball' : kind === 'boardOut' ? 'Off the glass, out' : 'In and out', false);
    };

    // ---- drawing ------------------------------------------------------------
    const drawCourt = () => {
      const { horizon, rimY, RIM } = G;
      const wall = ctx.createLinearGradient(0, 0, 0, horizon);
      wall.addColorStop(0, '#07070a'); wall.addColorStop(1, '#17151a');
      ctx.fillStyle = wall; ctx.fillRect(0, 0, W, horizon);
      // a soft light over the hoop, as in a gym at night
      const glow = ctx.createRadialGradient(st.hx, rimY - RIM * 1.4, 0, st.hx, rimY - RIM * 1.4, Math.max(W, H) * 0.55);
      glow.addColorStop(0, 'rgba(255,214,170,0.16)'); glow.addColorStop(1, 'rgba(255,214,170,0)');
      ctx.fillStyle = glow; ctx.fillRect(0, 0, W, horizon);
      // the floor: maple, darker away from the light
      const fl = ctx.createLinearGradient(0, horizon, 0, H);
      fl.addColorStop(0, '#3a2414'); fl.addColorStop(0.35, '#6b4423'); fl.addColorStop(1, '#8a5a2e');
      ctx.fillStyle = fl; ctx.fillRect(0, horizon, W, H - horizon);
      // boards, running away from us
      ctx.save(); ctx.globalAlpha = 0.12; ctx.strokeStyle = '#1b0f06'; ctx.lineWidth = 1;
      for (let i = -12; i <= 12; i++) {
        ctx.beginPath(); ctx.moveTo(W / 2 + i * W * 0.012, horizon); ctx.lineTo(W / 2 + i * W * 0.16, H); ctx.stroke();
      }
      ctx.restore();
      // the paint and the free-throw circle, in perspective
      const cx = W / 2, topW = RIM * 3.2, botW = W * 0.62, ft = horizon + (H - horizon) * 0.42;
      const wAt = (y) => lerp(topW, botW, (y - horizon) / (H - horizon));
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
      ctx.fillStyle = 'rgba(150,40,20,0.28)';
      ctx.beginPath(); ctx.moveTo(cx - topW / 2, horizon); ctx.lineTo(cx + topW / 2, horizon); ctx.lineTo(cx + wAt(ft) / 2, ft); ctx.lineTo(cx - wAt(ft) / 2, ft); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(cx, ft, wAt(ft) / 2, (H - horizon) * 0.09, 0, 0, Math.PI); ctx.stroke();
      ctx.restore();
      // a shade where the floor meets the wall
      const sh = ctx.createLinearGradient(0, horizon, 0, horizon + 30);
      sh.addColorStop(0, 'rgba(0,0,0,0.5)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sh; ctx.fillRect(0, horizon, W, 30);
    };

    const drawBoard = () => {
      const { rimY, RIM, horizon } = G, hx = st.hx;
      const bw = RIM * 4.4, top = rimY - RIM * 2.9, bot = rimY + RIM * 0.3;
      // the arm back to the wall
      ctx.fillStyle = '#2a2a2e'; ctx.fillRect(hx - RIM * 0.12, bot, RIM * 0.24, horizon - bot - 4);
      // glass
      ctx.save();
      ctx.fillStyle = 'rgba(210,225,240,0.07)'; ctx.strokeStyle = 'rgba(255,255,255,0.82)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.roundRect(hx - bw / 2, top, bw, bot - top, 3); ctx.fill(); ctx.stroke();
      const gl = ctx.createLinearGradient(hx - bw / 2, top, hx + bw / 2, bot);
      gl.addColorStop(0, 'rgba(255,255,255,0.10)'); gl.addColorStop(0.5, 'rgba(255,255,255,0)'); gl.addColorStop(1, 'rgba(255,255,255,0.04)');
      ctx.fillStyle = gl; ctx.fill();
      // the shooter's square
      ctx.strokeStyle = 'rgba(255,255,255,0.78)'; ctx.lineWidth = 2;
      ctx.strokeRect(hx - RIM * 0.85, rimY - RIM * 1.35, RIM * 1.7, RIM * 1.2);
      ctx.restore();
    };

    const netPts = () => {
      const { rimY, RIM } = G, hx = st.hx, n = 10, depth = RIM * 1.35;
      const sway = st.net;
      const rows = [];
      for (let r = 0; r <= 4; r++) {
        const f = r / 4, w = lerp(RIM, RIM * 0.55, f), y = rimY + depth * f + Math.sin(f * Math.PI) * sway;
        rows.push(Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (i / n); return [hx - Math.cos(a) * w, y + Math.sin(a) * RIM * 0.2 * (1 - f * 0.4)]; }));
      }
      return rows;
    };
    const drawNet = (front) => {
      const rows = netPts();
      ctx.save(); ctx.strokeStyle = front ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.1;
      for (let r = 0; r < rows.length - 1; r++) {
        for (let i = 0; i < rows[r].length - 1; i++) {
          const a = rows[r][i], b = rows[r + 1][i + 1], c = rows[r][i + 1], d = rows[r + 1][i];
          ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.moveTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.stroke();
        }
      }
      ctx.restore();
    };
    const drawRim = (front) => {
      const { rimY, RIM } = G;
      ctx.save(); ctx.strokeStyle = front ? '#ff6a1a' : '#b8460f'; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.ellipse(st.hx, rimY, RIM, RIM * 0.22, 0, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2); ctx.stroke();
      ctx.restore();
    };

    const drawBall = () => {
      const s = scale(st.z), r = G.R0 * s;
      // its shadow on the floor, softer the higher it is
      const fy = floorY(st.z), h = clamp((fy - (st.y + r)) / (G.R0 * 6), 0, 1);
      ctx.save(); ctx.globalAlpha = st.a * (0.45 - 0.3 * h);
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(st.x, fy, r * (1.1 - 0.4 * h), r * 0.26 * (1.1 - 0.4 * h), 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.save(); ctx.globalAlpha = st.a; ctx.translate(st.x, st.y); ctx.rotate(st.rot);
      if (ball.complete && ball.naturalWidth) ctx.drawImage(ball, -r, -r, 2 * r, 2 * r);
      else { ctx.fillStyle = '#e0601c'; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
      // light from the gym lamp, upper left, and a little rim shade
      ctx.save(); ctx.globalAlpha = st.a;
      const sh = ctx.createRadialGradient(st.x - r * 0.4, st.y - r * 0.45, r * 0.1, st.x, st.y, r);
      sh.addColorStop(0, 'rgba(255,240,220,0.18)'); sh.addColorStop(0.7, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.35)');
      ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(st.x, st.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };

    // ---- the frame ----------------------------------------------------------
    let raf = 0, last = performance.now();
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.033, (now - last) / 1000); last = now;
      if (document.hidden) return;
      st.clock += dt;
      // the hoop: still, until a run of three; then it slides, quicker the longer the run
      const lvl = Math.floor(st.streak / 3);
      const target = lvl ? W / 2 + Math.sin(st.clock * (0.7 + 0.25 * lvl)) * Math.min(W * 0.3, W * 0.12 * lvl) : W / 2;
      if (st.phase !== 'flight' && st.phase !== 'after') st.hxT = target;
      st.hx += (st.hxT - st.hx) * Math.min(1, dt * 3);
      // the net: a spring
      st.netV += (-st.net * 90 - st.netV * 7) * dt; st.net += st.netV * dt * 6;

      const g = H * 2.4;
      if (st.phase === 'reset') {
        st.t += dt; st.a = clamp(st.t / 0.25, 0, 1);
        st.y = G.y0 + (1 - st.a) * G.R0 * 1.5;
        if (st.t > 0.25) { st.phase = 'ready'; st.y = G.y0; }
      } else if (st.phase === 'flight') {
        st.t += dt;
        const u = st.t / FLIGHT, sh = st.shot;
        const uu = Math.min(u, 1);
        st.z = uu;
        st.x = lerp(sh.x0, sh.xT, uu);
        st.y = lerp(sh.y0, sh.yT, uu) - sh.lift * 4 * uu * (1 - uu);
        st.rot += st.spin * dt;
        st.front = true;
        if (u >= 1) {
          // at the hoop: what happens now
          const R = st.result, dir = Math.sign(st.x - st.hx) || 1;
          const dydu = (sh.yT - sh.y0) + 4 * sh.lift;          // still coming down at the rim
          st.vy = (dydu / FLIGHT) * 0.55; st.vx = ((sh.xT - sh.x0) / FLIGHT) * 0.25; st.vz = 0;
          st.front = false; st.bounces = 0; st.t = 0; st.phase = 'after';
          if (R === 'swish') { st.vx = (st.hx - st.x) * 6; scored('swish'); }
          else if (R === 'rimIn') { st.vy = -G.RIM * 5; st.vx = (st.hx - st.x) * 4; st.hit = 'rimIn'; }
          else if (R === 'rimOut') { st.vy = -G.RIM * 6; st.vx = dir * G.RIM * 7; st.vz = -0.6; st.front = true; missed('rimOut'); st.net = 0; st.netV = 3; }
          else if (R === 'bankIn') { st.vy = G.RIM * 2; st.vx = (st.hx - st.x) * 3.5; st.z = 1.06; scored('bankIn'); }
          else if (R === 'boardOut') { st.vy = G.RIM * 1; st.vx = dir * G.RIM * 5; st.vz = -0.5; st.z = 1.06; missed('boardOut'); }
          else if (st.y > G.rimY) { st.vz = -0.15; st.front = true; missed('air'); }   // short: drops in front
          else { st.vz = 0.5; st.front = false; missed('air'); }                           // long: over the top
        }
      } else if (st.phase === 'after') {
        st.t += dt;
        st.vy += g * dt; st.x += st.vx * dt; st.y += st.vy * dt; st.z += st.vz * dt; st.rot += st.spin * dt * 0.6;
        // a rattle: up off the iron, then in
        if (st.hit === 'rimIn' && st.vy > 0 && st.y > G.rimY - 2) { st.hit = null; st.vx = (st.hx - st.x) * 5; scored('rimIn'); }
        if (st.vx && st.result !== 'air' && st.result !== 'rimOut' && st.result !== 'boardOut') st.vx *= Math.exp(-4 * dt);
        if (st.z < 0.98) st.front = true;
        const s = scale(st.z), r = G.R0 * s, fy = floorY(st.z);
        if (st.y + r > fy && st.vy > 0) {
          st.y = fy - r; st.vy = -st.vy * 0.55; st.bounces += 1; st.vx *= 0.8; st.spin *= 0.6;
          if (st.bounces > 2) st.vy = 0;
        }
        if (st.t > 1.15 || st.x < -60 || st.x > W + 60) { st.a = Math.max(0, st.a - dt * 5); if (st.a <= 0) toRest(); }
      }

      // draw: court, then (when the ball is past the hoop) the ball, the hoop, then (in front) the ball
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawCourt();
      const behind = !st.front && st.z > 1.12;   // past the glass (only a long airball)
      if (behind) drawBall();
      drawBoard();
      drawNet(false);
      drawRim(false);
      const throughHoop = !st.front && !behind;
      if (throughHoop) drawBall();
      drawNet(true);
      drawRim(true);
      if (st.front) drawBall();
    };
    raf = requestAnimationFrame(frame);

    // ---- the hand -----------------------------------------------------------
    let pts = [];
    // the phone may be drawn scaled (fitted to the window): touches come in screen px, the game is in its own
    const at = (e) => { const r = canvas.getBoundingClientRect(); const k = r.width ? W / r.width : 1; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; };
    const onDown = (e) => {
      if (st.phase !== 'ready') return;
      const [x, y] = at(e);
      if (Math.hypot(x - st.x, y - st.y) > G.R0 * 2.4 && y < H * 0.55) return;
      canvas.setPointerCapture?.(e.pointerId);
      st.phase = 'held'; pts = [[performance.now(), x, y]];
      st.grab = { dx: st.x - x, dy: st.y - y };
    };
    const onMove = (e) => {
      if (st.phase !== 'held') return;
      const [x, y] = at(e);
      pts.push([performance.now(), x, y]); if (pts.length > 12) pts.shift();
      // the ball comes with your thumb, a little, in the bottom of the screen
      st.x = clamp(x + st.grab.dx, G.R0, W - G.R0); st.y = clamp(y + st.grab.dy, H * 0.55, H - 40 - G.R0);
    };
    const onUp = () => {
      if (st.phase !== 'held') return;
      const t1 = performance.now(), recent = pts.filter((p) => t1 - p[0] < 100);
      const a = recent[0], b = recent[recent.length - 1];
      const dtv = a && b ? (b[0] - a[0]) / 1000 : 0;
      const vx = dtv > 0.008 ? (b[1] - a[1]) / dtv : 0, vy = dtv > 0.008 ? (b[2] - a[2]) / dtv : 0;
      if (vy < -350) shoot(vx, vy);
      else { st.phase = 'reset'; st.t = 0.25; st.x = G.x0; }   // a nudge, not a shot: back in the hand
    };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    const onKey = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); api.current.shoot?.(); } };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(raf); ro?.disconnect();
      canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp);
      window.removeEventListener('keydown', onKey);
    };
  }, [say]);

  // the call fades on its own
  useEffect(() => {
    if (!call) return undefined;
    const id = setTimeout(() => setCall(null), 1100);
    return () => clearTimeout(id);
  }, [call]);

  return (
    <div className={styles.wrap} data-game-window>
      <canvas ref={canvasRef} className={styles.canvas} aria-label="Hoops: flick the ball up to shoot. Space or Enter shoots too." />
      <div className={styles.hud} aria-live="polite">
        <div className={styles.count}>{streak}</div>
        <div className={styles.best}>{streak ? 'in a row' : best ? `Best run ${best}` : 'Hoops'}</div>
      </div>
      {call && <div key={call.id} className={`${styles.call} ${call.good ? styles.good : ''}`}>{call.text}</div>}
      {!shot && <div className={styles.hint}>Flick the ball up to shoot</div>}
    </div>
  );
}
