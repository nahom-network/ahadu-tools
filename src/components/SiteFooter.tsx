import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { Logo } from './Logo';
import { TOOLS } from '../data/tools';

type ApiState = 'checking' | 'online' | 'offline';

const footerTools = [
  { slug: 'ebook-to-pdf', name: 'Ebook to PDF' },
  { slug: 'merge-pdf', name: 'Merge PDFs' },
  { slug: 'image-converter', name: 'Image Converter' },
  { slug: 'share-snippet', name: 'Share Snippet' },
];

export function SiteFooter() {
  const [apiState, setApiState] = useState<ApiState>('checking');
  const [connectivityTick, setConnectivityTick] = useState(0);

  useEffect(() => {
    const refresh = () => setConnectivityTick((value) => value + 1);
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    return () => {
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setApiState('offline');
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6000);
    setApiState('checking');
    fetch(
      `${((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '').replace(/\/+$/, '')}/api/health`,
      { signal: controller.signal },
    )
      .then(async (response) => {
        const data = await response.json();
        if (active) setApiState(response.ok && data?.ok ? 'online' : 'offline');
      })
      .catch(() => {
        if (active) setApiState('offline');
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [connectivityTick]);

  const statusLabel =
    apiState === 'checking' ? 'Checking cloud API…' : apiState === 'online' ? 'Cloud API online' : 'Cloud API offline';

  return (
    <footer className="site-footer theme-dark" id="footer">
      <div className="container">
        <div className="footer-top">
          <div className="footer-brand">
            <Link to="/" className="footer-logo" aria-label="Ahadu Tools home">
              <Logo light />
            </Link>
            <p className="footer-pitch">
              Small, sharp tools for the things you actually need to get done. Most of them never leave your browser.
            </p>
            <div className="footer-status" role="status" aria-live="polite">
              <span
                className={`status-dot${apiState === 'offline' ? ' status-dot--off' : apiState === 'checking' ? ' status-dot--wait' : ''}`}
                aria-hidden="true"
              />
              <span>{statusLabel}</span>
              <a
                className="footer-status-link"
                href={`${((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '').replace(/\/+$/, '')}/api/health`}
                target="_blank"
                rel="noreferrer"
              >
                /api/health <ArrowUpRight size={12} aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="footer-cols">
            <div className="footer-col">
              <h2 className="footer-col-title">Popular tools</h2>
              <ul>
                {footerTools.map((tool) => (
                  <li key={tool.slug}>
                    <Link to={`/tools/${tool.slug}`}>{tool.name}</Link>
                  </li>
                ))}
              </ul>
            </div>
            <div className="footer-col">
              <h2 className="footer-col-title">Explore</h2>
              <ul>
                <li>
                  <Link to="/#tools">All {TOOLS.length} tools</Link>
                </li>
                <li>
                  <Link to="/#why">Why Ahadu</Link>
                </li>
                <li>
                  <Link to="/#tools">Search the shelf</Link>
                </li>
                <li>
                  <Link to="/#suggest">Suggest a tool</Link>
                </li>
                <li>
                  <a href="https://www.gutenberg.org/" target="_blank" rel="noreferrer">
                    Free books at Gutenberg
                  </a>
                </li>
              </ul>
            </div>
            <div className="footer-col footer-col--note">
              <h2 className="footer-col-title">How it’s built</h2>
              <p>
                React on Cloudflare Pages. A hand-written Rust core compiled to WebAssembly handles MOBI parsing; EPUB
                is unzipped locally with JSZip. One small Cloudflare Worker plus Workers KV powers Share Snippet and the
                tool suggestion box.
              </p>
            </div>
          </div>
        </div>

        <div className="footer-wordmark" aria-hidden="true">
          ahadu
        </div>

        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} Ahadu Tools. Free to use, no account needed.</span>
          <span className="footer-bottom-right">
            <span>No cookies. No tracking. No fuss.</span>
            <span>Works offline · installable app</span>
            <a href="#top" className="footer-top-link">
              Back to top ↑
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
