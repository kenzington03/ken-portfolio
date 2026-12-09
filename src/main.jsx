import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import ErrorBoundary from './components/ErrorBoundary/ErrorBoundary.jsx';
import './styles/fonts.css';
import './styles/global.css';
import { startAnalytics } from './utils/track.js';
import { startBookings } from './utils/cal.js';

startAnalytics();

// Android Chrome (and Samsung Internet) pop up their own "Install app" bar for
// a page with a web manifest. This is a portfolio, not an app to install: keep
// the bar away. The page still works from the home screen if someone adds it.
window.addEventListener('beforeinstallprompt', (e) => e.preventDefault());
startBookings();

const root = document.getElementById('root');

if (root) {
  createRoot(root).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>
  );
}
