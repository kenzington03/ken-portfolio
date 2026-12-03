import { getOriginFromEvent } from '../../utils/animationOrigin.js';
import { FUN_ZONE_ITEMS } from '../../data/funZone.jsx';
import { useOS } from '../../context/OSContext.jsx';
import DesktopIcon from './DesktopIcon.jsx';
import { useCatSettings } from '../Cat2D/catStore.js';
import styles from './FunZone.module.css';

const NUDGE_TEXT = "Explore more after you've seen the work 👀";

// Toothless's corner: the games stacked into a little castle he can climb, a
// tower of three either side and a low courtyard between. Each icon's top is
// somewhere to stand; his own icon, in the courtyard, is where he naps.
const COLUMNS = [
  ['minesweeper', 'chromedino', 'mazemuncher'],
  ['pet'],
  ['terminal'],
  ['tumbleblocks', 'flappybird', 'bubbleshooter'],
];
const CELL_W = 84;
const CELL_H = 92;
const BED_ON = ['pet', 'terminal'];   // the icons under his bed

export default function FunZone() {
  const { launchApp, petVisible, showEasterEggNudge } = useOS();
  const { bed } = useCatSettings();
  const showBed = petVisible && bed;
  const byId = Object.fromEntries(FUN_ZONE_ITEMS.map((it) => [it.id, it]));

  const handleClick = (item, e) => {
    if (item.action === 'pet') {
      // his app: what he does, his things, his voice, and a game
      launchApp('toothless', { animationOrigin: getOriginFromEvent(e) });
      return;
    }
    if (item.appId) launchApp(item.appId, { animationOrigin: getOriginFromEvent(e) });
  };

  const tallest = Math.max(...COLUMNS.map((col) => col.length));
  return (
    <div className={styles.funZone} style={{ width: COLUMNS.length * CELL_W, height: tallest * CELL_H }} onClick={(e) => e.stopPropagation()}>
      {COLUMNS.map((col, x) =>
        col.map((id, y) => {
          const item = byId[id];
          if (!item) return null;
          return (
            <button
              key={id}
              type="button"
              style={{ left: x * CELL_W, bottom: y * CELL_H }}
              className={styles.iconButton}
              onClick={(e) => handleClick(item, e)}
            >
              {showEasterEggNudge && item.nudge && <span className={styles.nudgeTooltip} aria-hidden>{NUDGE_TEXT}</span>}
              <span className={styles.iconGraphic} data-animation-origin data-cat-skip={showBed && BED_ON.includes(id) ? '' : undefined} data-cat-surface={showBed && BED_ON.includes(id) ? undefined : ''}>
                <DesktopIcon src={item.src} icon={item.icon} bg={item.bg} />
              </span>
              <span className={styles.iconLabel}>{item.label}</span>
            </button>
          );
        }),
      )}
      {showBed && (
        // his bed, on top of his own icon and Terminal's, between the towers
        <img
          src="/cat2d/bed.webp?v=3"
          alt=""
          aria-hidden
          className={styles.bed}
          style={{ left: CELL_W + 4, bottom: CELL_H - 14, width: 2 * CELL_W - 12 }}
          data-cat-surface="bed"
          data-cat-y="0.5"
          data-cat-inset="0.12"
          draggable={false}
        />
      )}
    </div>
  );
}
