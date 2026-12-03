import { useEffect, useRef } from 'react';
import { useOS } from '../../context/OSContext.jsx';
import { getProjectById } from '../../data/projects.js';
import { titleFor } from '../../utils/route.js';

/* The browser's Back and address bar, on the Mac.
   - Back closes the window in front, one at a time; with none open it goes
     back to the start of the story. It never leaves the site from the desk.
   - The address follows the project in front (/work/<slug>), so a copied
     link is always the project being looked at. */
export default function DeskHistory({ active }) {
  const { windows, closeWindow } = useOS();
  const winRef = useRef(windows);
  winRef.current = windows;
  const sawProject = useRef(false);

  useEffect(() => {
    if (!active) return undefined;
    try {
      window.history.pushState({ kenDesk: true }, '');
    } catch {
      return undefined;
    }
    const on = () => {
      const open = winRef.current.filter((w) => !w.minimized && !w.closing);
      if (open.length) {
        const top = open.reduce((a, b) => (b.zIndex > a.zIndex ? b : a));
        closeWindow(top.id);
        window.history.pushState({ kenDesk: true }, '');
      } else {
        window.dispatchEvent(new Event('ken:back-to-start'));
      }
    };
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, [active, closeWindow]);

  useEffect(() => {
    if (!active) return;
    const open = windows.filter((w) => !w.minimized && !w.closing && w.appId === 'projectviewer');
    const top = open.length ? open.reduce((a, b) => (b.zIndex > a.zIndex ? b : a)) : null;
    const project = top ? getProjectById(top.data?.projectId) : null;
    // A /work/<slug> link is read once the desk opens it: until a project
    // window has been up, the address is left alone.
    if (project) sawProject.current = true;
    if (!sawProject.current) return;
    const path = project ? `/work/${project.slug}` : '/';
    if (window.location.pathname !== path) {
      try {
        window.history.replaceState(window.history.state, '', `${path}${window.location.search}`);
      } catch {
        /* sandboxed */
      }
    }
    titleFor(project?.name);
  }, [active, windows]);

  return null;
}
