import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, Search, X } from 'lucide-react';
import { Logo } from './Logo';
import { InstallButton } from './InstallButton';
import { usePalette } from '../context/PaletteContext';

export function SiteHeader() {
  const { openPalette } = usePalette();
  const [menuOpen, setMenuOpen] = useState(false);
  const [shortcut, setShortcut] = useState('Ctrl K');
  const location = useLocation();

  useEffect(() => {
    if (typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent)) {
      setShortcut('⌘K');
    }
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        openPalette();
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [openPalette]);

  return (
    <header className="site-header">
      <div className="container site-header-inner">
        <Link to="/" className="brand" aria-label="Ahadu Tools home" onClick={() => setMenuOpen(false)}>
          <Logo />
        </Link>

        <nav className="site-nav" aria-label="Primary">
          <Link to="/#tools">Tools</Link>
          <Link to="/#why">Why Ahadu</Link>
          <Link to="/#suggest">Suggest a tool</Link>
          <Link to="/tools/share-snippet">Share a snippet</Link>
        </nav>

        <div className="site-header-actions">
          <InstallButton className="install-trigger" />
          <button type="button" className="search-trigger" onClick={openPalette} aria-label="Find a tool">
            <Search size={16} aria-hidden="true" />
            <span>Find a tool</span>
            <kbd>{shortcut}</kbd>
          </button>
          <button
            type="button"
            className="icon-btn mobile-menu-btn"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            onClick={() => setMenuOpen((value) => !value)}
          >
            {menuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav id="mobile-nav" className="mobile-nav" aria-label="Mobile">
          <div className="container mobile-nav-inner">
            <Link to="/#tools" onClick={() => setMenuOpen(false)}>
              All tools
            </Link>
            <Link to="/#why" onClick={() => setMenuOpen(false)}>
              Why Ahadu
            </Link>
            <Link to="/#suggest" onClick={() => setMenuOpen(false)}>
              Suggest a tool
            </Link>
            <Link to="/tools/share-snippet" onClick={() => setMenuOpen(false)}>
              Share a snippet
            </Link>
            <InstallButton className="btn btn--outline" />
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => {
                setMenuOpen(false);
                openPalette();
              }}
            >
              <Search size={15} aria-hidden="true" /> Find a tool
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}
