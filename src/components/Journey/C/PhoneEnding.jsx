// Phones get a phone. Where desktop visitors see the MacBook open, phone
// visitors see an iPhone (iOS 26, built from the Figma kit).
//
// The chrome ball has become the Apple logo; the phone slides up from below,
// revolving, and stops BACK first: the logo lands on it, where it belongs. Then
// the phone (a real 3D model, phone3d.js) turns over to show its screen, which wakes as the
// lock screen, and the live phone (App.jsx) takes over in exactly the same
// place, so you are inside it.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { animate, motion, useAnimationFrame, useMotionValue, useMotionValueEvent, useScroll, useTransform } from 'framer-motion';
import IOS26Phone from '../../IOS26/IOS26Phone.jsx';
import { deviceFit, INSET_X, INSET_Y, SCREEN_H, SCREEN_W, ROOM } from '../../IOS26/geometry.js';
import { useTheme } from '../../IOS26/theme.js';
import { createPhone3D } from './phone3d.js';
import styles from './PhoneEnding.module.css';

export { PHONE_STOPS, LOGO_VH, phoneLogoPoint } from './phoneStops.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const within = (v, [a, b]) => clamp01((v - a) / (b - a));
const inOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const outCubic = (t) => 1 - (1 - t) ** 3;

// Frame by frame: the chrome logo waits alone. The phone comes up flat, back
// first and BLANK, to meet it. The logo presses into the glass and is part of
// the phone from then on. Only then does the phone turn over.
const RISE = [0.02, 0.34]; // straight up, no turning
const STAMP = [0.355, 0.395]; // the logo on the back appears, under the chrome one
const PRESS = [0.36, 0.45]; // the phone gives a little as the logo goes in
const SWAY = [0.45, 0.5]; // then it tips, to show its depth (logo and all)
const TURN = [0.52, 0.78]; // the half-turn to the screen
const SWAP = [0.768, 0.78]; // facing us: the flat phone takes its place
const WAKE = [0.78, 0.815]; // the screen lights
const HANDOFF = 0.82; // the live phone takes over
// Played, not scrolled: from the logo to the lit screen in one go. Scroll on a
// phone stutters (the finger, momentum, Safari's bars coming and going), so the
// journey hands this part a clock instead (see play below).
const PLAY_S = 3.2;


export default function PhoneEnding({ onReach, innerRef, progressOut, playRef }) {
  const ref = useRef(null);
  const done = useRef(false);
  const [theme] = useTheme();
  const [g, setG] = useState(() => deviceFit());
  const { scrollYProgress: scrolled } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  // Where the ending is: the scroll's, until it is played; then the clock's.
  const played = useMotionValue(-1);
  const q = useTransform([scrolled, played], ([s, p]) => (p >= 0 ? p : s));
  const playing = useRef(null);
  useEffect(() => {
    if (!playRef) return undefined;
    playRef.current = (done) => {
      if (playing.current) return;
      const from = Math.max(0, Math.min(scrolled.get(), HANDOFF));
      played.set(from);
      const end = HANDOFF + 0.004;
      // From the start: the rise, a short beat as the logo goes in, then the
      // turn, timed as one movement (no long hold on the back). Each stage
      // eases itself (RISE, TURN...), so the clock runs straight.
      const fromStart = from < RISE[0] + 0.01;
      playing.current = animate(played, fromStart ? [from, RISE[1], TURN[0], end] : end, {
        duration: fromStart ? PLAY_S : PLAY_S * ((HANDOFF - from) / HANDOFF),
        times: fromStart ? [0, 0.4, 0.58, 1] : undefined,
        ease: 'linear',
        onComplete: () => {
          playing.current = null;
          done?.();
        },
      });
    };
    return () => {
      playRef.current = null;
      playing.current?.stop();
    };
  }, [playRef, played, scrolled]);

  useLayoutEffect(() => {
    const on = () => setG(deviceFit());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);

  const canvasRef = useRef(null);
  const three = useRef(null);
  const [flat, setFlat] = useState(false); // no WebGL: just the screen

  useEffect(() => {
    try {
      three.current = createPhone3D(canvasRef.current);
    } catch {
      setFlat(true);
    }
    return () => {
      three.current?.dispose();
      three.current = null;
    };
  }, []);
  useEffect(() => {
    three.current?.resize(g);
  }, [g]);

  useAnimationFrame((time) => {
    const phone = three.current;
    if (phone?.failed) {
      setFlat(true);
      return;
    }
    const v = q.get();
    if (!phone?.ready || v <= 0.001 || v > SWAP[1] + 0.01) return;
    const rise = outCubic(within(v, RISE));
    const turn = inOut(within(v, TURN));
    const arc = Math.sin(Math.PI * turn);
    const w = within(v, SWAY) * (1 - turn);
    const t = time / 1000;
    phone.render({
      yaw: Math.PI * (1 - turn) + 0.22 * Math.sin(t * 0.9) * w,
      pitch: -0.12 * arc + 0.04 * Math.sin(t * 0.7 + 1) * w,
      rise: (1 - rise) * g.vh,
      lift: arc * 0.05 - 0.025 * Math.sin(Math.PI * within(v, PRESS)),
      logoOp: within(v, STAMP),
    });
  });

  const frontOp = useTransform(q, (v) => (flat ? within(v, RISE) : within(v, SWAP)));
  const canvasOp = useTransform(q, (v) => (v > 0.005 && v <= SWAP[1] ? 1 : 0));
  const glow = useTransform(q, (v) => within(v, [0.02, 0.3]));
  // The screen stays dark until the turn is nearly done, then lights.
  const bootOpacity = useTransform(q, (v) => 1 - inOut(within(v, WAKE)));

  useMotionValueEvent(q, 'change', (v) => {
    progressOut?.set(v);
    if (v >= HANDOFF && !done.current) {
      done.current = true;
      onReach?.();
    }
    if (v < HANDOFF - 0.1) done.current = false;
  });

  useEffect(() => {
    if (innerRef) innerRef.current = ref.current;
  }, [innerRef]);

  const vars = { '--w': `${g.w}px`, '--h': `${g.h}px`, '--left': `${g.left}px`, '--top': `${g.top}px`, '--k': g.k, '--room': ROOM };

  return (
    <section
      ref={ref}
      className={styles.runway}
      style={vars}
      aria-label="Open the iPhone"
      // "Open the iPhone": a tap on it does, gliding on to where it lights up.
      onClick={() => {
        if (playRef?.current) {
          playRef.current();
          return;
        }
        const el = ref.current;
        if (el) window.scrollTo({ top: el.getBoundingClientRect().bottom + window.scrollY - window.innerHeight, behavior: 'smooth' });
      }}
    >
      <div className={styles.stage}>
        <motion.div className={styles.glow} style={{ opacity: glow }} aria-hidden />
        <motion.canvas ref={canvasRef} className={styles.canvas} style={{ opacity: canvasOp }} aria-hidden />
        <motion.div className={styles.device} style={{ opacity: frontOp }} aria-hidden>
          {/* A still copy of the real lock screen, at the phone's size. */}
          <IOS26Phone theme={theme} framed inert scaleOverride={g.k} screen="lock" />
          <motion.div className={styles.boot} style={{ opacity: bootOpacity, left: INSET_X * g.k, top: INSET_Y * g.k, width: SCREEN_W * g.k, height: SCREEN_H * g.k }} />
        </motion.div>
      </div>
    </section>
  );
}
