import { useEffect, useMemo, useRef, useState } from 'react';
import { projects } from '../../data/projects.js';
import { getTagLabel } from '../../data/tags.js';
import { getOriginFromEvent } from '../../utils/animationOrigin.js';
import { useOS } from '../../context/OSContext.jsx';
import styles from './Spotlight.module.css';

function matchProjects(query) {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  return projects
    .map((project) => {
      const nameMatch = project.name.toLowerCase().includes(q);
      const tagMatches = (project.tags ?? []).filter((tag) =>
        getTagLabel(tag).toLowerCase().includes(q)
      );
      if (!nameMatch && tagMatches.length === 0) return null;
      return { project, tagMatches };
    })
    .filter(Boolean)
    .slice(0, 8);
}

export default function Spotlight({ open, onClose }) {
  const { openProject } = useOS();
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);

  const results = useMemo(() => matchProjects(query), [query]);
  // The highlighted result: the first, until the arrows or the pointer move it.
  const [active, setActive] = useState(0);
  useEffect(() => setActive(0), [query]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return undefined;
    }
    inputRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const openResult = (project, e) => {
    openProject(project.id, { animationOrigin: e ? getOriginFromEvent(e) : null });
    onClose();
  };

  // Up and down move through the results, Return opens the one highlighted.
  const onInputKey = (e) => {
    if (!results.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      openResult(results[Math.min(active, results.length - 1)].project);
    }
  };

  return (
    <div className={styles.overlay} onClick={onClose} role="presentation">
      <div
        className={styles.panel}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Spotlight search"
      >
        <div className={styles.field}>
          <svg className={styles.fieldIcon} viewBox="0 0 22 22" aria-hidden>
            <circle cx="9.5" cy="9.5" r="6.5" />
            <path d="M14.4 14.4l5 5" />
          </svg>
          <input
            ref={inputRef}
            type="search"
            className={styles.input}
            placeholder="Search projects…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onInputKey}
            aria-label="Search"
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        {results.length > 0 && (
          <ul className={styles.results}>
            {results.map(({ project, tagMatches }, i) => (
              <li key={project.id}>
                <button
                  type="button"
                  tabIndex={-1}
                  className={`${styles.resultBtn} ${i === active ? styles.resultActive : ''}`}
                  onMouseMove={() => setActive(i)}
                  onClick={(e) => openResult(project, e)}
                >
                  <span className={styles.resultName}>{project.name}</span>
                  <span className={styles.resultTags}>
                    {(tagMatches.length > 0 ? tagMatches : project.tags ?? [])
                      .slice(0, 3)
                      .map((tag) => getTagLabel(tag))
                      .join(' · ')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {query && results.length === 0 && (
          <p className={styles.empty}>No projects found</p>
        )}
      </div>
    </div>
  );
}
