import { useEffect, useState } from 'react';
import { useOS } from './context/OSContext.jsx';
import { useGlobalKeyboard } from './hooks/useGlobalKeyboard.js';
import Desktop from './components/Desktop/Desktop.jsx';
import MenuBar from './components/MenuBar/MenuBar.jsx';
import Dock from './components/Dock/Dock.jsx';
import Screensaver from './components/Screensaver/Screensaver.jsx';
import Modal from './components/Modal/Modal.jsx';
import AchievementsPanel from './components/Achievements/AchievementsPanel.jsx';
import AchievementToast from './components/Achievements/AchievementToast.jsx';
import Spotlight from './components/Spotlight/Spotlight.jsx';
import HelloScreen from './components/HelloScreen/HelloScreen.jsx';
import JourneyBridge from './components/JourneyBridge/JourneyBridge.jsx';
import OnboardingTour from './components/OnboardingTour/OnboardingTour.jsx';
import ShutdownPrompt from './components/ShutdownPrompt/ShutdownPrompt.jsx';
import BriefSheet from './components/Brief/BriefSheet.jsx';
import DeskHistory from './components/DeskHistory/DeskHistory.jsx';
import { paletteStyle, readPalette } from './components/Journey/C/palette.js';
import styles from './App.module.css';

// The Mac: menu bar, desktop, Dock and everything that opens on them. Its own
// chunk (App.jsx loads it lazily), so phones never download it.
function GlobalKeyboardBridge({ spotlightOpen, onSpotlightToggle }) {
  const { activeWindowId, closeWindow, windows } = useOS();
  useGlobalKeyboard({
    activeWindowId,
    closeWindow,
    windows,
    spotlightOpen,
    onSpotlightToggle,
  });
  return null;
}

export default function DesktopShell({ unlocked = true, onShutDown }) {
  const [achievementsOpen, setAchievementsOpen] = useState(false);
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [briefOpen, setBriefOpen] = useState(false);
  const { helloDismissed, dismissHello } = useOS();
  // "Let's talk", from anywhere on the Mac (the desktop icon asks for it).
  useEffect(() => {
    const open = () => setBriefOpen(true);
    window.addEventListener('ken:brief', open);
    return () => window.removeEventListener('ken:brief', open);
  }, []);

  // Intro flow: the welcome screen stands in for the hello screen.
  useEffect(() => {
    if (onShutDown && unlocked && !helloDismissed) dismissHello();
  }, [onShutDown, unlocked, helloDismissed, dismissHello]);

  const toggleSpotlight = () => setSpotlightOpen((open) => !open);

  return (
    <main className={styles.shell}>
      <GlobalKeyboardBridge
        spotlightOpen={spotlightOpen}
        onSpotlightToggle={toggleSpotlight}
      />
      <JourneyBridge />
      <DeskHistory active={unlocked && !!onShutDown} />
      <MenuBar
        onOpenAchievements={() => setAchievementsOpen(true)}
        onShutDown={onShutDown}
        onWorkWithMe={() => setBriefOpen(true)}
      />
      <Desktop />
      <Dock />
      <HelloScreen />
      <OnboardingTour />
      <Spotlight open={spotlightOpen} onClose={() => setSpotlightOpen(false)} />
      <Screensaver />
      {onShutDown && <ShutdownPrompt onShutDown={onShutDown} disabled={!unlocked} />}
      <AchievementToast />
      <BriefSheet open={briefOpen} onClose={() => setBriefOpen(false)} style={paletteStyle(readPalette())} />
      <Modal
        title="Achievements"
        open={achievementsOpen}
        onClose={() => setAchievementsOpen(false)}
      >
        <AchievementsPanel />
      </Modal>
    </main>
  );
}
