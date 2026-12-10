import { useEffect, useRef, useState } from 'react';
import { projects, getProjectCoverUrl, getProjectById, BEST_WORK_ID } from '../../data/projects.js';
import { BEST_WORK } from '../../data/bestWork.js';
import { CLAUDE_GREETING, CLAUDE_TOPICS, getClaudeResponse } from '../../utils/claudeBot.js';
import { ROLES } from '../../data/about.js';
import { motion, useReducedMotion } from 'framer-motion';
import MobileProjectGallery from './MobileProjectGallery.jsx';
import StatusBar from './StatusBar.jsx';
import MobileGame from './MobileGame.jsx';
import SpotifyApp from './SpotifyApp.jsx';
import { Brief } from '../Brief/BriefSheet.jsx';
import { paletteStyle, readPalette } from '../Journey/C/palette.js';
import { SCREENS, DARK_SCREENS } from '../IOS26/screens.jsx';
import { PhoneContext, usePhone } from '../IOS26/PhoneContext.js';
import AppTile from '../IOS26/AppTile.jsx';
import styles from './AppSheet.module.css';

/* The brief, as an app: the same form as the page, on paper. */
function BriefContent() {
  return (
    <div style={{ ...paletteStyle(readPalette()), padding: '0 0 40px' }}>
      <Brief headingId="phone-brief-heading" />
    </div>
  );
}

/* ─── Project list ─── */
function ProjectList({ onProjectTap }) {
  return (
    <div className={styles.projectGrid}>
      {projects.map((project) => {
        const cover = getProjectCoverUrl(project);
        return (
          <button
            key={project.id}
            type="button"
            className={styles.projectCard}
            onClick={() => onProjectTap(project)}
          >
            <div
              className={styles.projectCover}
              style={{ backgroundImage: `url("${cover}")` }}
            />
            <span className={styles.projectName}>{project.name}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ─── Best Work: the five that prove it, each opening the project it came from ─── */
function BestWorkContent({ onProjectTap }) {
  return (
    <ol className={styles.bwList}>
      {BEST_WORK.map((b, i) => {
        const p = getProjectById(b.projectId);
        return (
          <li key={b.title}>
            <button type="button" className={styles.bwItem} onClick={() => p && onProjectTap(p)}>
              <img className={styles.bwShot} src={`/assets/phone/best/${i + 1}.webp`} alt={b.pieces[0].alt} loading={i ? 'lazy' : 'eager'} decoding="async" />
              <span className={styles.bwMeta}>
                <span className={styles.bwNum}>{String(i + 1).padStart(2, '0')}</span>
                {b.client} · {b.kind}
              </span>
              <b className={styles.bwTitle}>{b.title}</b>
              <span className={styles.bwLine}>{b.line}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/* ─── Individual project viewer ─── */
/** The navigation bar above it carries the name and the back button. */
function ProjectDetail({ project }) {
  const cover = getProjectCoverUrl(project);
  return (
    <div className={styles.projectDetail}>
      <div
        className={styles.projectHero}
        style={{ backgroundImage: `url("${cover}")` }}
      />
      <div className={styles.projectInfo}>
        {project.category && (
          <p className={styles.projectCategory}>{project.category}</p>
        )}
        {project.client && (
          <p className={styles.projectMeta}>Client: {project.client}</p>
        )}
        {project.year && (
          <p className={styles.projectMeta}>Year: {project.year}</p>
        )}
        {project.description && project.description !== '[ placeholder ]' && (
          <p className={styles.projectDesc}>{project.description}</p>
        )}
        <div className={styles.projectTags}>
          {(project.tags || []).map((tag) => (
            <span key={tag} className={styles.projectTag}>{tag}</span>
          ))}
        </div>
      </div>
      <div className={styles.gallery}>
        <MobileProjectGallery project={project} />
      </div>
    </div>
  );
}

/* ─── About content ─── */
function AboutContent() {
  return (
    <div className={styles.scrollContent}>
      <div className={styles.aboutHero}>
        <img className={styles.aboutAvatar} src="/assets/profile/ken.jpg" alt="Kenneth Nathanael" />
        <h2 className={styles.aboutName}>Kenneth Nathanael</h2>
        <p className={styles.aboutTitle}>Designer · India</p>
      </div>
      <div className={styles.aboutBio}>
        <p>10+ years shaping brands, campaigns and interfaces. I start with the idea and stay for the last pixel.</p>
        <p style={{ marginTop: 12 }}>Based in Hyderabad. Brand identity, motion, video, UI/UX and print, from the first sketch to the file that ships.</p>
      </div>
      <div className={styles.aboutSkills}>
        {['Brand Identity', 'Motion Design', 'UI/UX', 'Print Design', 'Social Media', 'Illustration'].map(s => (
          <span key={s} className={styles.skillChip}>{s}</span>
        ))}
      </div>
    </div>
  );
}

/* ─── Resume content ─── */
function ResumeContent() {
  return (
    <div className={styles.scrollContent}>
      <div className={styles.resumeHeader}>
        <p className={styles.resumeIntro}>Kenneth Nathanael, Designer</p>
      </div>
      <a
        href="/Kenneth-Nathanael-Resume.pdf"
        download="Kenneth-Nathanael-Resume.pdf"
        className={styles.downloadBtn}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M8 1v9M4 7l4 4 4-4" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M2 13h12" stroke="white" strokeWidth="1.8" strokeLinecap="round"/>
        </svg>
        Download Resume PDF
      </a>
      <div className={styles.resumeSection}>
        <h3 className={styles.sectionHead}>Experience</h3>
        {ROLES.map((r) => (
          <div key={`${r.company}-${r.from}`} className={styles.resumeItem}>
            <p className={styles.resumeRole}>{r.role}</p>
            <p className={styles.resumeOrg}>
              {r.company} · {r.dates.replace(' - ', ' to ')}
            </p>
          </div>
        ))}
      </div>
      <div className={styles.resumeSection}>
        <h3 className={styles.sectionHead}>Skills</h3>
        <p className={styles.resumeSkills}>Adobe CC · Figma · After Effects · Premiere Pro · Illustrator · Photoshop · InDesign</p>
      </div>
    </div>
  );
}

/* ─── Contact content ─── */
function ContactContent() {
  const { openApp } = usePhone();
  const extra = [
    { label: 'WhatsApp', sub: 'Quickest reply', tile: { custom: 'whatsapp' }, onClick: () => openApp({ appKey: 'link-whatsapp', label: 'WhatsApp' }) },
    { label: 'Call', sub: '+91 72046 62258', tile: { icon: 'phone' }, href: 'tel:+917204662258' },
    { label: 'Book a call', sub: '30 minutes, your time', tile: { live: 'calendar' }, href: 'https://cal.com/kenneth-nathanael-hymjak/30min', ext: true },
    { label: 'Instagram', sub: '@nathanaelkenneth', tile: { custom: 'instagram' }, onClick: () => openApp({ appKey: 'link-instagram', label: 'Instagram' }) },
  ];
  const chev = (
    <svg className={styles.chevron} width="7" height="11" viewBox="0 0 7 11" fill="none">
      <path d="M1 1l5 4.5L1 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  );
  return (
    <div className={styles.scrollContent}>
      <div className={styles.contactLink} style={{ alignItems: 'flex-start', cursor: 'default', marginBottom: 20 }}>
        <div className={styles.contactIcon} style={{ background: '#0a84ff', fontWeight: 700, color: '#fff', fontSize: 13 }}>KN</div>
        <div>
          <p className={styles.contactLinkLabel}>Ken · New</p>
          <p className={styles.contactLinkSub}>Got a project, or just want to say hi? Pick whatever's easiest below and I'll get back to you fast.</p>
        </div>
      </div>
      <p className={styles.contactIntro}>Let's work together</p>
      <div className={styles.contactLinks}>
        {extra.map((x) => {
          const inner = (
            <>
              <div className={styles.contactIcon} style={{ background: 'none', overflow: 'hidden' }}><AppTile app={x.tile} /></div>
              <div>
                <p className={styles.contactLinkLabel}>{x.label}</p>
                <p className={styles.contactLinkSub}>{x.sub}</p>
              </div>
              {chev}
            </>
          );
          return x.href ? (
            <a key={x.label} href={x.href} className={styles.contactLink} {...(x.ext ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{inner}</a>
          ) : (
            <button key={x.label} type="button" onClick={x.onClick} className={styles.contactLink} style={{ width: '100%', border: 0, font: 'inherit', textAlign: 'left', color: 'inherit', cursor: 'pointer' }}>{inner}</button>
          );
        })}
        <a href="mailto:kennethnathanael@gmail.com" className={styles.contactLink}>
          <div className={styles.contactIcon} style={{ background: 'linear-gradient(135deg,#0ea5e9,#0284c7)' }}>
            <svg width="20" height="15" viewBox="0 0 20 15" fill="none">
              <path d="M0 0h20L10 8z" fill="white" fillOpacity="0.9"/>
              <path d="M0 2v13h20V2L10 10z" fill="white" fillOpacity="0.85"/>
            </svg>
          </div>
          <div>
            <p className={styles.contactLinkLabel}>Email</p>
            <p className={styles.contactLinkSub}>Send a message</p>
          </div>
          <svg className={styles.chevron} width="7" height="11" viewBox="0 0 7 11" fill="none">
            <path d="M1 1l5 4.5L1 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
          </svg>
        </a>
        <a href="https://linkedin.com/in/kenneth-n-576134103" target="_blank" rel="noreferrer" className={styles.contactLink}>
          <div className={styles.contactIcon} style={{ background: 'linear-gradient(135deg,#0a66c2,#004182)' }}>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="white">
              <rect width="4" height="12" x="0" y="6" rx="1"/>
              <circle cx="2" cy="2" r="2"/>
              <path d="M6 18V9a4 4 0 018 0v9h-4v-8a1 1 0 00-2 0v8z"/>
            </svg>
          </div>
          <div>
            <p className={styles.contactLinkLabel}>LinkedIn</p>
            <p className={styles.contactLinkSub}>Connect professionally</p>
          </div>
          <svg className={styles.chevron} width="7" height="11" viewBox="0 0 7 11" fill="none">
            <path d="M1 1l5 4.5L1 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
          </svg>
        </a>
      </div>
    </div>
  );
}

/* ─── iMessage content ─── */
function IMessageContent() {
  const { openApp } = usePhone();
  const [draft, setDraft] = useState('');

  const onSend = (e) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    // A text, as Messages would send: the phone's own Messages app, to Ken.
    window.location.href = `sms:+917204662258?&body=${encodeURIComponent(trimmed)}`;
    setDraft('');
  };

  return (
    <div className={styles.imessageWrap}>
      <div className={styles.imessageThread}>
        <button type="button" className={styles.imessageContact} onClick={() => openApp({ appKey: 'about', label: 'About', custom: 'contacts' })} aria-label="Ken's contact card" style={{ border: 0, background: 'none', font: 'inherit', color: 'inherit', cursor: 'pointer', width: '100%' }}>
          <div className={styles.imessageAvatar}>KN</div>
          <p className={styles.imessageContactName}>Ken Nathanael ›</p>
        </button>
        <span className={styles.imessageTimestamp}>iMessage</span>
        <div className={styles.imessageRow}>
          <div className={styles.imessageBubbleIn}>Hey! 👋 Thanks for stopping by my portfolio.</div>
        </div>
        <div className={styles.imessageRow}>
          <div className={styles.imessageBubbleIn}>
            Have a project in mind, or just want to say hi? Send me a message and I'll get back to you.
          </div>
        </div>
      </div>
      <form className={styles.imessageInputBar} onSubmit={onSend}>
        <input
          type="text"
          className={styles.imessageInput}
          placeholder="iMessage"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button
          type="submit"
          className={styles.imessageSendBtn}
          disabled={!draft.trim()}
          aria-label="Send"
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
            <circle cx="9" cy="9" r="9" style={{ fill: draft.trim() ? 'var(--ios-blue)' : 'var(--ios-fill)' }} />
            <path d="M9 12.5V5.5M9 5.5L5.5 9M9 5.5L12.5 9" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </form>
    </div>
  );
}

/* ─── Claude content (mobile) ─── */
const SUGGESTED = CLAUDE_TOPICS.flatMap((t) => t.questions.slice(0, 2));
function ClaudeMobileContent() {
  const [messages, setMessages] = useState([{ role: 'claude', text: CLAUDE_GREETING }]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, typing]);

  // `answer`: a suggested question already knows its reply.
  const sendMessage = (text, answer) => {
    const trimmed = text.trim();
    if (!trimmed || typing) return;
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setInput('');
    setTyping(true);
    setTimeout(() => {
      const reply = answer ?? getClaudeResponse(trimmed);
      setMessages((prev) => [...prev, { role: 'claude', text: reply }]);
      setTyping(false);
    }, 800);
  };

  return (
    <div className={styles.imessageWrap}>
      <div className={styles.imessageThread} ref={scrollRef}>
        {messages.map((msg, i) => (
          <div
            key={`${msg.role}-${i}`}
            className={styles.imessageRow}
            style={msg.role === 'user' ? { justifyContent: 'flex-end' } : undefined}
          >
            <div className={msg.role === 'user' ? styles.imessageBubbleOut : styles.imessageBubbleIn}>
              {msg.text}
            </div>
          </div>
        ))}
        {typing && (
          <div className={styles.imessageRow}>
            <div className={styles.imessageBubbleIn}>
              <span className={styles.typingDots}>
                <span />
                <span />
                <span />
              </span>
            </div>
          </div>
        )}
      </div>
      {/* Suggested questions, as a scrolling row above the field. */}
      <div className={styles.suggestions}>
        {SUGGESTED.map(({ q, a: answer }) => (
          <button key={q} type="button" className={styles.suggestion} onClick={() => sendMessage(q, answer)} disabled={typing}>
            {q}
          </button>
        ))}
      </div>
      <form
        className={styles.imessageInputBar}
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
      >
        <input
          type="text"
          className={styles.imessageInput}
          placeholder="Ask about Ken..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={typing}
        />
        <button
          type="submit"
          className={styles.imessageSendBtn}
          disabled={!input.trim() || typing}
          aria-label="Send"
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
            <circle cx="9" cy="9" r="9" style={{ fill: input.trim() ? 'var(--ios-blue)' : 'var(--ios-fill)' }} />
            <path d="M9 12.5V5.5M9 5.5L5.5 9M9 5.5L12.5 9" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </form>
    </div>
  );
}


/* ─── Social / Print content ─── */
function CategoryContent({ appKey }) {
  const projectMap = {
    social: projects.find(p => p.folder === '05-social-media'),
    print: projects.find(p => p.folder === '08-print-info'),
  };
  const project = projectMap[appKey];
  const cover = project ? getProjectCoverUrl(project) : null;
  return (
    <div className={styles.scrollContent}>
      {cover && (
        <div className={styles.projectHero} style={{ backgroundImage: `url("${cover}")` }} />
      )}
      {project && (
        <div className={styles.gallery}>
          <MobileProjectGallery project={project} />
        </div>
      )}
    </div>
  );
}

/* ─── The app, full screen ───
   iOS apps never open as sheets: they zoom out of the icon that was tapped
   (the icon's colour fills the frame, then the app shows through), run full
   screen under the status bar, and close with a swipe up from the home
   indicator, shrinking back into the icon. */

// Apps that draw their own full-screen UI (no navigation bar).
const IMMERSIVE = new Set(['minesweeper', 'flappy', 'chrome', 'tumbleblocks', 'mazemuncher', 'hoops', 'spotify']);
// Apps with a light background: black status bar and home indicator.
const LIGHT = new Set(['chrome']);
const SPRING = { type: 'spring', stiffness: 320, damping: 36, mass: 0.9 };

/* The same frame as iconClip, as a box: where the tapped icon sits (and what it
   grows to). Percentages of the phone's canvas, so it holds at any scale. */
const FULL_BOX = { left: '0%', top: '0%', width: '100%', height: '100%' };
function iconBox(rect) {
  if (!rect) return { left: '32%', top: '36%', width: '36%', height: '28%' };
  const vw = rect.vw ?? window.innerWidth;
  const vh = rect.vh ?? window.innerHeight;
  const pct = (v, of) => `${((v / of) * 100).toFixed(3)}%`;
  return { left: pct(rect.left, vw), top: pct(rect.top, vh), width: pct(rect.width, vw), height: pct(rect.height, vh) };
}

function iconClip(rect) {
  // Percentages when there is no icon to grow from; and `rect` carries the phone
  // canvas's own size (it can be scaled, so the window's is the wrong yardstick).
  if (!rect) return 'inset(36% 32% 36% 32% round 28px)';
  const vw = rect.vw ?? window.innerWidth;
  const vh = rect.vh ?? window.innerHeight;
  return `inset(${rect.top}px ${vw - rect.right}px ${vh - rect.bottom}px ${rect.left}px round ${rect.width * 0.225}px)`;
}

function HomeIndicator({ tone, onClose }) {
  const start = useRef(null);
  const down = (y) => {
    start.current = y;
  };
  const move = (y) => {
    if (start.current != null && start.current - y > 36) {
      start.current = null;
      onClose();
    }
  };
  return (
    <div
      className={`${styles.homeIndicator} ${tone === 'dark' ? styles.homeIndicatorDark : ''}`}
      onTouchStart={(e) => down(e.touches[0].clientY)}
      onTouchMove={(e) => move(e.touches[0].clientY)}
      onPointerDown={(e) => e.pointerType === 'mouse' && down(e.clientY)}
      onPointerMove={(e) => e.pointerType === 'mouse' && move(e.clientY)}
      onPointerUp={() => (start.current = null)}
      onClick={onClose}
      role="button"
      aria-label="Close app"
      tabIndex={0}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onClose()}
    >
      <span />
    </div>
  );
}

// An app opened from inside another app slides in from the right, over it,
// and slides back out on Back, as a page does in iOS.
const SLIDE = { type: 'tween', duration: 0.42, ease: [0.32, 0.72, 0, 1] };

export default function AppSheet({ app, onClose, closeRequest = 0, pushed = false, under = false, backLabel = null }) {
  const phone = usePhone();
  const { theme, pushSub, back } = phone;
  // Reduce Motion: no zoom out of the icon, the app simply fades in and out.
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(null);
  const [closing, setClosing] = useState(false);
  const [selectedProject, setSelectedProject] = useState(null);
  const scroller = useRef(null);
  const [far, setFar] = useState(false); // scrolled well down: the Top button shows
  // A project opened inside an app is a step of its own: Back (the button, or
  // a swipe from the left edge) goes back to the list, not out of the app.
  const openProject = (p) => {
    setSelectedProject(p);
    scroller.current?.scrollTo({ top: 0 });
    pushSub?.(() => setSelectedProject(null));
  };

  useEffect(() => {
    if (!app) return;
    setShown(app);
    setClosing(false);
    setSelectedProject(null);
    // (its key, when it has one: the phone hands a new object to close it)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app?.key ?? app]);

  // The phone asks it to close (Home / Back / the browser's Back): it closes the
  // same way a swipe would, so there is one animation, not a cut.
  useEffect(() => {
    if (closeRequest) setClosing(true);
  }, [closeRequest]);

  useEffect(() => {
    if (!shown) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setClosing(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shown]);

  if (!shown) return null;

  const close = () => setClosing(true);
  // One step back: out of a project to its list, else out of the app (to the
  // app it was opened from, or home). Through the phone's history when there is
  // one, so the browser's Back and this never disagree.
  const goBack = () => {
    if (selectedProject) return pushSub ? back() : setSelectedProject(null);
    return pushSub ? phone.close() : close();
  };
  const appKey = shown.appKey;
  const immersive = IMMERSIVE.has(appKey);
  const Screen = !selectedProject ? SCREENS[appKey] : null;
  // Themed screens (Notes, Contacts, Settings...) draw their own page and follow
  // the phone's Light / Dark; their status bar glyphs have to as well.
  // The plain pages (Contact, Messages, Claude, a project) follow Light / Dark
  // too. The brief keeps its own paper; games and Spotify their own screens.
  const themed = !Screen && !immersive && appKey !== 'brief';
  const tone = Screen
    ? DARK_SCREENS.has(appKey) || theme === 'dark' ? 'light' : 'dark'
    : themed
      ? theme === 'dark' ? 'light' : 'dark'
      : LIGHT.has(appKey) ? 'dark' : 'light';
  const clip = iconClip(shown.rect);
  const box = iconBox(shown.rect);
  // The tile that grows out of the icon is the icon itself (not a blank field).
  const hasTile = !shown.cover && !!(shown.custom || shown.icon || shown.live || shown.imgSrc || shown.glyph);

  let content = null;
  let title = shown.label;
  if (Screen) {
    content = <Screen app={shown} />;
  } else if (selectedProject) {
    content = <ProjectDetail project={selectedProject} />;
    title = selectedProject.name;
  } else if (appKey === 'about') {
    content = <AboutContent />;
  } else if (appKey === 'brief') {
    content = <BriefContent />;
  } else if (appKey === 'resume') {
    content = <ResumeContent />;
  } else if (appKey === 'contact') {
    content = <ContactContent />;
  } else if (appKey === 'imessage') {
    content = <IMessageContent />;
  } else if (appKey === 'spotify') {
    content = <SpotifyApp />;
  } else if (appKey === 'claude') {
    content = <ClaudeMobileContent />;
  } else if (appKey === 'social' || appKey === 'print') {
    content = <CategoryContent appKey={appKey} />;
  } else if (IMMERSIVE.has(appKey)) {
    content = <MobileGame appKey={appKey} />;
  } else if (appKey && appKey.startsWith('project-')) {
    const project = projects.find((p) => p.slug === appKey.replace('project-', ''));
    content = !project ? (
      <ProjectList onProjectTap={openProject} />
    ) : project.id === BEST_WORK_ID ? (
      <BestWorkContent onProjectTap={openProject} />
    ) : (
      <ProjectDetail project={project} />
    );
  } else {
    content = <ProjectList onProjectTap={openProject} />;
  }

  return (
    <motion.div
      className={`${styles.app} ${pushed ? styles.appPushed : ''} ${themed ? styles.appThemed : !Screen && tone === 'dark' ? styles.appLight : ''}`}
      style={Screen ? { background: DARK_SCREENS.has(appKey) ? '#000' : 'var(--ios-bg)' } : appKey === 'spotify' ? { background: '#1f1f1f' } : undefined}
      initial={reduced ? { opacity: 0 } : pushed ? { x: '100%' } : { clipPath: clip, x: '0%' }}
      animate={
        reduced
          ? { opacity: closing ? 0 : 1 }
          : pushed
            ? { x: closing ? '100%' : under ? '-28%' : '0%' }
            : { clipPath: closing ? clip : 'inset(0px 0px 0px 0px round 0px)', x: under ? '-28%' : '0%' }
      }
      transition={reduced ? { duration: 0.2 } : { ...SPRING, x: SLIDE }}
      onAnimationComplete={() => {
        if (closing) {
          setShown(null);
          setClosing(false);
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-hidden={under || undefined}
      aria-label={shown.label}
    >
      <PhoneContext.Provider value={backLabel ? { ...phone, backLabel } : phone}>
      <motion.div
        className={styles.appBody}
        initial={reduced ? false : { scale: 0.9, opacity: 0 }}
        animate={reduced ? { scale: 1, opacity: 1 } : closing ? { scale: 0.9, opacity: 0 } : { scale: 1, opacity: 1 }}
        transition={closing ? { duration: 0.22 } : { ...SPRING, opacity: { duration: 0.28, delay: 0.1 } }}
      >
        <StatusBar tone={tone} />
        {Screen ? (
          content
        ) : immersive ? (
          <>
            {/* the bar floats on the iOS 26 screen, so the page starts below it */}
            <div style={{ height: 62, flexShrink: 0 }} />
            {/* a way home that is always there: a swipe is easy to miss, and in a
                browser the bottom edge belongs to Safari. It has its own row, so
                it never sits on the game's score or the app's first line. */}
            <div className={styles.pillBar}>
              <button type="button" className={styles.homePill} onClick={close}>
                <svg width="9" height="15" viewBox="0 0 12 20" fill="none" aria-hidden><path d="M10 2L2 10l8 8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
                Home
              </button>
            </div>
            <div className={styles.immersive}>{content}</div>
          </>
        ) : (
          <>
            <div style={{ height: 62, flexShrink: 0 }} />
            <header className={styles.nav}>
              {/* Always a way back on the screen itself: to the list when a project is
                  open inside an app, otherwise home. */}
              <button type="button" className={styles.back} onClick={goBack}>
                <svg width="12" height="20" viewBox="0 0 12 20" fill="none" aria-hidden>
                  <path d="M10 2L2 10l8 8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {selectedProject ? shown.label : backLabel || 'Home'}
              </button>
              <h1 className={styles.largeTitle}>{title}</h1>
            </header>
            <div
              ref={scroller}
              className={styles.contentArea}
              onScroll={(e) => {
                const el = e.currentTarget;
                // well down, but not at the end, where the buttons below take over
                const f = el.scrollTop > el.clientHeight * 1.2 && el.scrollTop + el.clientHeight < el.scrollHeight - 170;
                if (f !== far) setFar(f);
              }}
            >
              {content}
              {/* the end of the page: back up, or back to where they came from */}
              <div className={styles.endNav}>
                <button type="button" className={styles.endBtn} onClick={() => scroller.current?.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })}>
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden><path d="M7 12V2M2.5 6.5L7 2l4.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  Back to top
                </button>
                <button type="button" className={styles.endBtn} onClick={goBack}>
                  <svg width="9" height="14" viewBox="0 0 12 20" fill="none" aria-hidden><path d="M10 2L2 10l8 8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  {selectedProject ? `Back to ${shown.label}` : backLabel ? `Back to ${backLabel}` : 'Back to Home'}
                </button>
              </div>
            </div>
            <button
              type="button"
              className={`${styles.topPill} ${far ? styles.topPillOn : ''}`}
              tabIndex={far ? 0 : -1}
              aria-hidden={!far}
              onClick={() => scroller.current?.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })}
            >
              <svg width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden><path d="M7 12V2M2.5 6.5L7 2l4.5 4.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              Top
            </button>
          </>
        )}
      </motion.div>

      </PhoneContext.Provider>

      {/* The icon itself, filling the frame as it opens and as it closes. */}
      {!pushed && (
      <motion.div
        className={styles.appIcon}
        style={{ background: shown.cover ? `center / cover url("${shown.cover}")` : shown.style || '#1c1c1e' }}
        initial={{ opacity: reduced ? 0 : 1 }}
        animate={{ opacity: closing && !reduced ? 1 : 0 }}
        transition={closing ? { duration: 0.2, delay: 0.05 } : { duration: 0.3, delay: 0.12 }}
        aria-hidden
      >
        {hasTile && (
          // The icon's own face, in the same frame as the clip: it starts as
          // the icon that was tapped and ends as the icon it returns to.
          <motion.div className={styles.appIconTile} initial={box} animate={closing ? box : FULL_BOX} transition={SPRING}>
            <AppTile app={shown} />
          </motion.div>
        )}
      </motion.div>
      )}

      {/* the app under the one on top, dimmed, as iOS does behind a pushed page */}
      <motion.div
        aria-hidden
        style={{ position: 'absolute', inset: 0, background: '#000', pointerEvents: under ? 'auto' : 'none', zIndex: 5 }}
        initial={false}
        animate={{ opacity: under ? 0.25 : 0 }}
        transition={SLIDE}
      />
    </motion.div>
  );
}
