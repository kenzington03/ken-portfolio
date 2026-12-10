import { useEffect, useState } from 'react';
import AppTile from './AppTile.jsx';
import { PROJECT_APPS } from './apps.js';
import { readBest } from '../apps/Hoops/Hoops.jsx';
import styles from './ios26.module.css';

/* The Today view: swipe right from the first home page, as on an iPhone. A
   column of widgets, each one a way into the phone: Ken's day where he is,
   his to-dos, a call to book, what he is playing, his ball, the latest work. */

const KEN_TZ = 'Asia/Kolkata';
const fmt = (d, opts) => d.toLocaleString('en-US', opts);

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function Widget({ title, glyph, tint, onClick, children, wide = true, label }) {
  return (
    <button type="button" className={`${styles.widget} ${wide ? '' : styles.widgetSmall}`} onClick={onClick} aria-label={label || title}>
      {title && (
        <span className={styles.widgetHead} style={{ color: tint }}>
          {glyph}
          {title}
        </span>
      )}
      {children}
    </button>
  );
}

export default function TodayView({ onOpen }) {
  const now = useNow();
  const date = fmt(now, { weekday: 'long', month: 'long', day: 'numeric' });
  const kenTime = fmt(now, { hour: 'numeric', minute: '2-digit', timeZone: KEN_TZ });
  const kenHour = Number(fmt(now, { hour: 'numeric', hour12: false, timeZone: KEN_TZ }));
  const awake = kenHour >= 8 && kenHour < 23;
  const latest = PROJECT_APPS.slice(1, 5);
  const best = readBest();
  const app = (id, label, appKey, extra = {}) => ({ id, label, appKey, ...extra });

  return (
    <div className={styles.today}>
      <p className={styles.todayDate}>{date}</p>

      <Widget title="Hyderabad" glyph={<span className={styles.widgetDot} style={{ background: awake ? '#30d158' : '#ff9f0a' }} />} tint="#fff" onClick={() => onOpen?.(app('clock', 'Clock', 'clock', { icon: 'clock' }))} label={`Ken's time: ${kenTime}`}>
        <span className={styles.widgetBig}>{kenTime}</span>
        <span className={styles.widgetLine}>{awake ? 'Ken is around. Replies come quick.' : 'Ken is asleep. He replies in the morning.'}</span>
      </Widget>

      <Widget title="Reminders" glyph={<span className={styles.widgetCount}>3</span>} tint="#ff9f0a" onClick={() => onOpen?.(app('reminders', 'Reminders', 'reminders', { icon: 'reminders' }))}>
        <ul className={styles.todo}>
          <li className={styles.todoDone}>Make the coolest portfolio on the internet</li>
          <li>Say hi to whoever is reading this</li>
          <li>Design something great together</li>
        </ul>
      </Widget>

      <div className={styles.widgetRow}>
        <Widget wide={false} title="Up next" tint="#ff453a" onClick={() => onOpen?.(app('calendar', 'Calendar', 'calendar', { live: 'calendar' }))} label="Book a call with Ken">
          <span className={styles.widgetMid}>A 30 min call with Ken</span>
          <span className={styles.widgetLine}>Pick a time</span>
        </Widget>
        <Widget wide={false} title="Playing" tint="#1ed760" onClick={() => onOpen?.(app('spotify', 'Spotify', 'spotify', { custom: 'spotify' }))} label="What Ken is playing">
          <span className={styles.widgetMid}>Ken's design playlist</span>
          <span className={styles.widgetLine}>Tap to play</span>
        </Widget>
      </div>

      <Widget title="Hoops" glyph={<span className={styles.widgetBall} />} tint="#ff9a3c" onClick={() => onOpen?.(app('hoops', 'Hoops', 'hoops', { custom: 'hoops' }))} label="Hoops: shoot a few with Ken's ball">
        <span className={styles.hoopsRow}>
          <span className={styles.hoopsText}>
            {best ? <span className={styles.widgetBig}>{best}</span> : <span className={styles.widgetMid}>Ken's ball is out</span>}
            <span className={styles.widgetLine}>{best ? `Your best run. Beat it.` : 'Flick it up. See how many in a row.'}</span>
          </span>
          <img className={styles.hoopsPhoto} src="/assets/me/photos/ken-29-t.webp" alt="" loading="lazy" draggable={false} />
        </span>
      </Widget>

      <Widget title="Latest work" tint="#64d2ff" onClick={() => onOpen?.(latest[0])} label="Latest work">
        <span className={styles.widgetCovers}>
          {latest.map((a) => (
            <span
              key={a.id}
              role="presentation"
              className={styles.widgetCover}
              onClick={(e) => {
                e.stopPropagation();
                onOpen?.(a);
              }}
            >
              <span className={styles.widgetCoverIcon}>
                <AppTile app={a} />
              </span>
              <span className={styles.widgetCoverLabel}>{a.label}</span>
            </span>
          ))}
        </span>
      </Widget>

      <Widget title="Ken" tint="#bf5af2" onClick={() => onOpen?.(app('about', 'About', 'about', { custom: 'contacts' }))} label="About Ken">
        <span className={styles.widgetMid}>Design Lead. Brands, campaigns and the odd cat.</span>
        <span className={styles.widgetLine}>10+ years · Hyderabad, India</span>
      </Widget>
    </div>
  );
}
