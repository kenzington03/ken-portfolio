import { useCallback, useEffect, useRef, useState } from 'react';
import PhotoLibrary from '../../Photos/PhotoLibrary.jsx';
import { PHOTO_ALBUMS } from '../../../data/photos.js';
import { useOS } from '../../../context/OSContext.jsx';
import styles from './Photos.module.css';

/** Photos on the Mac: the same library as the iPhone's, in a window. */
export default function Photos() {
  const { openProject } = useOS();
  const [note, setNote] = useState('');
  const timer = useRef(0);
  const toast = useCallback((t) => {
    setNote(t);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNote(''), 2000);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <div className={styles.win}>
      <PhotoLibrary albums={PHOTO_ALBUMS} defaultCols={5} colSteps={[2, 3, 5, 7, 10]} title="Photos" toast={toast} onOpenProject={(p) => p.id != null && openProject(p.id)} />
      <div className={`${styles.toast} ${note ? styles.toastOn : ''}`} role="status">
        {note}
      </div>
    </div>
  );
}
