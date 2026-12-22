import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { SiteHeader } from './components/SiteHeader';
import { SiteFooter } from './components/SiteFooter';
import { ToastProvider } from './context/ToastContext';
import { PaletteProvider } from './context/PaletteContext';
import { PwaManager } from './components/PwaManager';
import { HomePage } from './pages/HomePage';
import { ToolPage } from './pages/ToolPage';
import { SnippetPage } from './pages/SnippetPage';
import { NotFoundPage } from './pages/NotFoundPage';

function ScrollManager() {
  const location = useLocation();

  useEffect(() => {
    if (location.hash) {
      const id = decodeURIComponent(location.hash.slice(1));
      const frame = window.requestAnimationFrame(() => {
        const target = document.getElementById(id);
        if (target) {
          const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
        }
      });
      return () => window.cancelAnimationFrame(frame);
    }
    window.scrollTo(0, 0);
  }, [location.pathname, location.hash]);

  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollManager />
      <ToastProvider>
        <PaletteProvider>
          <div id="top" className="app-shell">
            <a className="skip-link" href="#main">
              Skip to content
            </a>
            <PwaManager />
            <SiteHeader />
            <main id="main">
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/tools/:slug" element={<ToolPage />} />
                <Route path="/s/:id" element={<SnippetPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </main>
            <SiteFooter />
          </div>
        </PaletteProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
