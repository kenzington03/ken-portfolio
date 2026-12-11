import { getOriginFromEvent } from '../../utils/animationOrigin.js';
import { FUN_ZONE_ITEMS } from '../../data/funZone.jsx';
import { useOS } from '../../context/OSContext.jsx';
import DesktopIcon from './DesktopIcon.jsx';
import styles from './FunZone.module.css';

const NUDGE_TEXT = "Explore more after you've seen the work 👀";

// Toothless's corner: the games stacked into a little castle he can climb, a
// tower of three either side, and in the middle of the U his own icon, raised
// one up on Terminal like a throne. Each icon's top is somewhere to stand. (His
// bed and bowls are on the floor by the Dock: spriteCat.js.)
// [id, column, row]: columns may be halves (the middle), row 0 is the bottom.
const SLOTS = [
  ['minesweeper', 0, 0], ['chromedino', 0, 1], ['mazemuncher', 0, 2],
  ['terminal', 1.5, 0], ['pet', 1.5, 1],
  ['tumbleblocks', 3, 0], ['flappybird', 3, 1], ['bubbleshooter', 3, 2],
];
const COLS = 4;
const ROWS = 3;
const CELL_W = 84;
const CELL_H = 92;

export default function FunZone() {
  const { launchApp, showEasterEggNudge } = useOS();
  const byId = Object.fromEntries(FUN_ZONE_ITEMS.map((it) => [it.id, it]));

  const handleClick = (item, e) => {
    if (item.action === 'pet') {
      // his app: what he does, his things, his voice, and a game
      launchApp('toothless', { animationOrigin: getOriginFromEvent(e) });
      return;
    }
    if (item.appId) launchApp(item.appId, { animationOrigin: getOriginFromEvent(e) });
  };

  return (
    <div className={styles.funZone} style={{ width: COLS * CELL_W, height: ROWS * CELL_H }} onClick={(e) => e.stopPropagation()}>
      {SLOTS.map(([id, x, y]) => {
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
              <span className={`${styles.iconGraphic} ${id === 'pet' ? styles.eared : ''}`} data-animation-origin data-cat-surface="">
                {id === 'pet' && (
                  // his icon has his ears: two soft points on the tile's top edge
                  <svg className={styles.ears} viewBox="0 0 48 12" aria-hidden>
                    <path d="M7.5 12 L10.2 2.4 Q11 0.6 12.4 1.9 L20 12 Z" fill="#0d0d0e" />
                    <path d="M40.5 12 L37.8 2.4 Q37 0.6 35.6 1.9 L28 12 Z" fill="#0d0d0e" />
                    <path d="M10.6 10.5 L11.6 5 L16.2 10.5 Z" fill="#3a2a2e" opacity="0.8" />
                    <path d="M37.4 10.5 L36.4 5 L31.8 10.5 Z" fill="#3a2a2e" opacity="0.8" />
                  </svg>
                )}
                <DesktopIcon src={item.src} icon={item.icon} bg={item.bg} />
              </span>
              <span className={styles.iconLabel}>{item.label}</span>
            </button>
          );
        })}
    </div>
  );
}
