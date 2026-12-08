import { useMemo, useState } from 'react';
import AppTile from './AppTile.jsx';
import { ALL_APPS, PROJECT_APPS } from './apps.js';
import { INDUSTRIES, projectsIn } from '../../data/industries.js';
import styles from './ios26.module.css';

/* The App Library, past the last home page. On top, as on an iPhone, boxes
   that sort the apps: here the work, by industry (food and drink, hotels,
   corporate and tech, just for fun). Under them every app on the phone, A to
   Z, with a search field, as iOS shows it when you search the Library. */

const BOXES = INDUSTRIES.map((ind) => ({
  ...ind,
  apps: projectsIn(ind.id)
    .map((p) => PROJECT_APPS.find((a) => a.appKey === `project-${p.slug}`))
    .filter(Boolean),
})).filter((b) => b.apps.length);

export default function AppLibraryList({ onOpen }) {
  const [q, setQ] = useState('');
  const groups = useMemo(() => {
    const seen = new Set();
    const all = ALL_APPS.filter((a) => {
      if (!a.label || seen.has(a.label)) return false;
      seen.add(a.label);
      return true;
    })
      .filter((a) => !q || a.label.toLowerCase().includes(q.trim().toLowerCase()))
      .sort((a, b) => a.label.localeCompare(b.label));
    const by = new Map();
    all.forEach((a) => {
      const k = /[a-z]/i.test(a.label[0]) ? a.label[0].toUpperCase() : '#';
      if (!by.has(k)) by.set(k, []);
      by.get(k).push(a);
    });
    return [...by.entries()];
  }, [q]);

  return (
    <div className={styles.library}>
      <label className={styles.librarySearch}>
        <svg viewBox="0 0 16 16" aria-hidden>
          <circle cx="7" cy="7" r="5" />
          <path d="M11 11l3.5 3.5" />
        </svg>
        <input type="search" placeholder="App Library" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the App Library" />
      </label>
      {!q && (
        <div className={styles.libBoxes}>
          {BOXES.map((b) => (
            <section key={b.id} className={styles.libBox} aria-label={b.label}>
              <div className={styles.libBoxGrid}>
                {b.apps.slice(0, 4).map((a) => (
                  <button key={a.id} type="button" className={styles.libBoxApp} onClick={(e) => onOpen?.(a, e.currentTarget.querySelector('[data-icon]'))} aria-label={a.label}>
                    <span data-icon className={styles.libBoxIcon}>
                      <AppTile app={a} />
                    </span>
                  </button>
                ))}
              </div>
              <h3 className={styles.libBoxLabel}>{b.label}</h3>
            </section>
          ))}
        </div>
      )}
      {groups.length === 0 && <p className={styles.libraryEmpty}>No apps called “{q}”.</p>}
      {groups.map(([letter, apps]) => (
        <section key={letter} className={styles.librarySection}>
          <h3 className={styles.libraryLetter}>{letter}</h3>
          {apps.map((a) => (
            <button key={a.id} type="button" className={styles.libraryRow} onClick={(e) => onOpen?.(a, e.currentTarget.querySelector('[data-icon]'))}>
              <span data-icon className={styles.libraryIcon}>
                <AppTile app={a} />
              </span>
              <span className={styles.libraryName}>{a.label}</span>
            </button>
          ))}
        </section>
      ))}
    </div>
  );
}
