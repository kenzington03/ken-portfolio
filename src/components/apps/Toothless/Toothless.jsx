import { useEffect, useRef, useState } from 'react';
import { useOS } from '../../../context/OSContext.jsx';
import { catStore, useCatSettings } from '../../Cat2D/catStore.js';
import styles from './Toothless.module.css';

const GAME_MS = 30000;
const BEST_KEY = 'toothless-pounce-best';

function Toggle({ on, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={`${styles.toggle} ${on ? styles.toggleOn : ''}`}
      onClick={() => onChange(!on)}
    >
      <i />
    </button>
  );
}

function Row({ label, sub, children }) {
  return (
    <div className={styles.row}>
      <div className={styles.rowText}>
        {label}
        {sub && <small>{sub}</small>}
      </div>
      {children}
    </div>
  );
}

const readBest = () => {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
};

// Toothless's app: what he's up to, things to do with him, his things, his voice, and a game.
export default function Toothless() {
  const { petVisible, togglePet } = useOS();
  const settings = useCatSettings();
  const [status, setStatus] = useState('');
  const [game, setGame] = useState(null); // { end, pounces, hits } while playing
  const [last, setLast] = useState(null);
  const [best, setBest] = useState(readBest);
  const tick = useRef(0);

  // what he's doing, as it happens
  useEffect(() => {
    const read = () => setStatus(petVisible ? catStore.engine?.status() ?? 'Waking up…' : 'Hidden');
    read();
    const t = setInterval(read, 600);
    return () => clearInterval(t);
  }, [petVisible]);

  // Pounce: lead the red dot; every pounce that lands on it is a point
  const start = () => {
    if (!catStore.engine || !catStore.laser) return;
    const g = { end: Date.now() + GAME_MS, pounces: 0, hits: 0 };
    catStore.onPounce = (hit) => {
      g.pounces += 1;
      if (hit) g.hits += 1;
      setGame({ ...g });
    };
    catStore.laser(GAME_MS);
    setLast(null);
    setGame({ ...g });
  };
  useEffect(() => {
    if (!game) return undefined;
    tick.current = setInterval(() => {
      if (Date.now() < game.end) {
        setGame((g) => (g ? { ...g } : g));
        return;
      }
      clearInterval(tick.current);
      catStore.onPounce = null;
      catStore.laser?.(0);
      setLast(game.hits);
      if (game.hits > best) {
        setBest(game.hits);
        try {
          localStorage.setItem(BEST_KEY, String(game.hits));
        } catch {
          /* ignore */
        }
      }
      setGame(null);
    }, 250);
    return () => clearInterval(tick.current);
  }, [game?.end]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(
    () => () => {
      if (catStore.onPounce) {
        catStore.onPounce = null;
        catStore.laser?.(0);
      }
    },
    [],
  );

  const cat = catStore.engine;
  const off = !petVisible || !cat;
  const actions = [
    ['Laser pointer', () => catStore.laser?.(10000)],
    ['Ball of yarn', () => cat?.play()],
    ['Butterfly', () => cat?.butterfly()],
    ['Zoomies', () => cat?.zoomies()],
    ['Nap', () => cat?.nap()],
    ['Pet him', () => cat?.stroke()],
  ];
  const left = game ? Math.max(0, Math.ceil((game.end - Date.now()) / 1000)) : 0;

  return (
    <div className={styles.app}>
      <header className={styles.head}>
        <img src="/assets/icons/toothless.webp" alt="" width="52" height="52" />
        <div>
          <h1>Toothless</h1>
          <p className={styles.status}>
            <i className={off ? styles.dotOff : styles.dot} />
            {status}
          </p>
        </div>
      </header>

      <h3>Play with him</h3>
      <div className={styles.actions}>
        {actions.map(([label, fn]) => (
          <button key={label} type="button" className={styles.btn} onClick={fn} disabled={off || !!game}>
            {label}
          </button>
        ))}
      </div>
      {off && petVisible === false && <p className={styles.hint}>He's hidden. Turn him on below to play.</p>}

      <h3>Pounce</h3>
      <div className={styles.game}>
        <div className={styles.gameText}>
          {game ? (
            <>
              <b>Lead the dot</b>
              <small>
                0:{String(left).padStart(2, '0')} left · {game.pounces} {game.pounces === 1 ? 'pounce' : 'pounces'}
              </small>
            </>
          ) : (
            <>
              <b>Lead the red dot around</b>
              <small>Every pounce that lands on it is a point. 30 seconds.</small>
            </>
          )}
        </div>
        <div className={styles.score} aria-live="polite">
          <span>{game ? game.hits : last ?? '–'}</span>
          <small>Best {best}</small>
        </div>
        {!game && (
          <button type="button" className={`${styles.btn} ${styles.primary}`} onClick={start} disabled={off}>
            {last === null ? 'Start' : 'Again'}
          </button>
        )}
      </div>

      <h3>His things</h3>
      <div className={styles.group}>
        <Row label="Bed" sub="On top of his corner, with the games">
          <Toggle on={settings.bed} onChange={(v) => catStore.set({ bed: v })} label="Bed" />
        </Row>
        <Row label="Food bowl" sub="On the floor, by the Dock">
          <Toggle on={settings.food} onChange={(v) => catStore.set({ food: v })} label="Food bowl" />
        </Row>
        <Row label="Water bowl">
          <Toggle on={settings.water} onChange={(v) => catStore.set({ water: v })} label="Water bowl" />
        </Row>
      </div>

      <h3>Him</h3>
      <div className={styles.group}>
        <Row label="Meows" sub="Quiet and rare, never from a tab you aren't looking at">
          <Toggle
            on={settings.sound}
            onChange={(v) => (cat ? cat.sound(v) : catStore.set({ sound: v }))}
            label="Meows"
          />
        </Row>
        <Row label="On the desktop">
          <Toggle on={petVisible} onChange={togglePet} label="Show Toothless on the desktop" />
        </Row>
      </div>
    </div>
  );
}
