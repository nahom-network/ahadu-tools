import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/public-sans';
import '@fontsource-variable/noto-sans-ethiopic';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/patrick-hand/latin-400.css';
import '@fontsource/gochi-hand/latin-400.css';
import '@fontsource/indie-flower/latin-400.css';
import '@fontsource/caveat-brush/latin-400.css';
import '@fontsource/permanent-marker/latin-400.css';
import '@fontsource/rock-salt/latin-400.css';
import './styles/base.css';
import './styles/site.css';
import './styles/home.css';
import './styles/tool.css';
import './styles/converter.css';
import './styles/tools.css';
import './styles/workbench.css';
import './styles/pwa.css';
import { initInstallPrompt } from './pwa/install';
import App from './App';

initInstallPrompt();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
