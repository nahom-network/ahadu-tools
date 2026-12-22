import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Cloud,
  Laptop,
  Lightbulb,
  LockKeyhole,
  Pin,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { MobiConverter } from '../components/MobiConverter';
import { SuggestionBox } from '../components/SuggestionBox';
import { ToolGlyph } from '../components/ToolGlyph';
import { useToast } from '../context/ToastContext';
import { CATEGORIES, TOOLS, searchTools } from '../data/tools';
import type { ToolCategory, ToolMeta } from '../data/tools';
import { useFavorites } from '../hooks/useFavorites';

const TOOL_COUNT = TOOLS.length;

const TICKER = [
  'Ebook to PDF, right in your browser',
  'WebAssembly inside',
  `${TOOL_COUNT} tools, zero sign-ups`,
  'On-device by default',
  'A Cloudflare Worker for snippets + the idea box',
  'No cookies. No fuss.',
];

const LOCAL_TOOL_SLUGS = TOOLS.filter((tool) => !tool.cloud).map((tool) => tool.slug);

function Star({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 1.8c.9 5.7 4.5 9.3 10.2 10.2-5.7.9-9.3 4.5-10.2 10.2C11.1 16.5 7.5 12.9 1.8 12 7.5 11.1 11.1 7.5 12 1.8Z"
        fill="currentColor"
      />
    </svg>
  );
}

function FlagshipArt() {
  return (
    <div className="flagship-art" aria-hidden="true">
      <span className="flagship-blob" />
      <span className="flagship-dots" />
      <div className="flagship-book">
        <span className="flagship-book-label">EBOOK</span>
        <span className="flagship-book-line" />
        <span className="flagship-book-line flagship-book-line--short" />
        <span className="flagship-book-star">
          <Star />
        </span>
      </div>
      <div className="flagship-pdf">
        <span className="flagship-pdf-tag">PDF</span>
        <span className="flagship-pdf-line" />
        <span className="flagship-pdf-line" />
        <span className="flagship-pdf-line flagship-pdf-line--short" />
        <span className="flagship-pdf-arrow">
          <ArrowRight size={20} strokeWidth={2.6} />
        </span>
      </div>
    </div>
  );
}

export function HomePage() {
  const { notify } = useToast();
  const { favorites, isFavorite, toggleFavorite } = useFavorites();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | ToolCategory>('All');

  const results = useMemo(() => searchTools(query, category), [query, category]);
  const pinnedSet = useMemo(() => new Set(favorites), [favorites]);
  const pinnedResults = useMemo(
    () =>
      favorites.flatMap((slug) => {
        const tool = results.find((item) => item.slug === slug);
        return tool ? [tool] : [];
      }),
    [favorites, results],
  );
  const unpinnedResults = useMemo(
    () => results.filter((tool) => !pinnedSet.has(tool.slug)),
    [results, pinnedSet],
  );
  const flagship = unpinnedResults.find((tool) => tool.flagship);
  const rest = unpinnedResults.filter((tool) => !tool.flagship);

  async function handlePin(slug: string, name: string) {
    const pinned = await toggleFavorite(slug);
    notify(pinned ? `${name} pinned to the top of the shelf` : `${name} unpinned`);
  }

  function renderToolTile(tool: ToolMeta) {
    const pinned = isFavorite(tool.slug);
    return (
      <Link
        key={tool.slug}
        to={`/tools/${tool.slug}`}
        className={`tool-tile tile-${tool.color}${pinned ? ' tool-tile--pinned' : ''}`}
        data-pinned={pinned ? 'true' : undefined}
      >
        <div className="tool-tile-top">
          <span className="tool-tile-icon">
            <ToolGlyph slug={tool.slug} size={30} />
          </span>
          <span className="tool-tile-top-actions">
            <span className="tool-tile-cat">{tool.category}</span>
            <button
              type="button"
              className={`tool-tile-pin${pinned ? ' is-pinned' : ''}`}
              aria-label={pinned ? `Unpin ${tool.name}` : `Pin ${tool.name}`}
              aria-pressed={pinned}
              title={pinned ? 'Unpin tool' : 'Pin tool'}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                void handlePin(tool.slug, tool.name);
              }}
            >
              <Pin size={15} fill={pinned ? 'currentColor' : 'none'} aria-hidden="true" />
            </button>
          </span>
        </div>
        <div className="tool-tile-copy">
          <h3>{tool.name}</h3>
          <p>{tool.tagline}</p>
        </div>
        <div className="tool-tile-foot">
          <span className="tool-tile-badge">
            {tool.cloud && <Cloud size={12} aria-hidden="true" />}
            {tool.badge}
          </span>
          <span className="tool-tile-go" aria-hidden="true">
            <ArrowUpRight size={18} />
          </span>
        </div>
      </Link>
    );
  }

  function clearFilters() {
    setQuery('');
    setCategory('All');
  }

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="container hero-grid">
          <div className="hero-copy">
            <div className="hero-kicker">
              <span className="tag tag--dark">
                <Sparkles size={13} aria-hidden="true" /> {TOOL_COUNT} tools. Zero sign-ups.
              </span>
              <span className="hero-kicker-note">Free, fast, and mostly on-device.</span>
            </div>

            <h1 id="hero-title" className="hero-title">
              Everyday tools,
              <br />
              <span className="hero-highlight">minus the fuss.</span>
            </h1>

            <p className="hero-lede">
              Convert an eBook to PDF, turn code into a shareable image, make ASCII art, or generate a strong password.
              Ahadu runs in your browser, so most jobs never leave your device.
            </p>

            <div className="hero-actions">
              <a href="#hero-converter" className="btn btn--primary btn--lg">
                Convert a book <ArrowRight size={18} aria-hidden="true" />
              </a>
              <a href="#tools" className="btn btn--outline btn--lg">
                Browse the shelf
              </a>
            </div>

            <ul className="hero-promises" aria-label="Good to know">
              <li>
                <Check size={15} aria-hidden="true" /> No account
              </li>
              <li>
                <Check size={15} aria-hidden="true" /> Free to use
              </li>
              <li>
                <Check size={15} aria-hidden="true" /> No tracking
              </li>
            </ul>
          </div>

          <div className="hero-stage" id="hero-converter">
            <div className="paper-stack" aria-hidden="true">
              <span className="sheet sheet--cobalt" />
              <span className="sheet sheet--lime" />
              <span className="sheet sheet--orange" />
            </div>

            <div className="hero-card panel">
              <div className="hero-card-head">
                <div className="hero-card-title">
                  <span className="hero-card-icon">
                    <ToolGlyph slug="ebook-to-pdf" size={26} />
                  </span>
                  <div>
                    <strong>Ebook to PDF</strong>
                    <span>MOBI + EPUB · unpacked on-device</span>
                  </div>
                </div>
                <Link to="/tools/ebook-to-pdf" className="hero-card-link">
                  Full page <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </div>
              <MobiConverter variant="compact" />
            </div>

            <div className="hero-side-note" aria-hidden="true">
              <span className="status-dot" />
              Files stay on your device
            </div>
          </div>
        </div>
      </section>

      <div className="ticker" aria-hidden="true">
        <div className="ticker-track">
          {[0, 1].map((copy) => (
            <div className="ticker-group" key={copy}>
              {TICKER.map((item) => (
                <span className="ticker-item" key={`${copy}-${item}`}>
                  <Star className="ticker-star" />
                  {item}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      <section className="shelf" id="tools" aria-labelledby="shelf-title">
        <div className="container">
          <div className="shelf-head">
            <div className="shelf-head-copy">
              <span className="tag tag--lime">
                <Star className="tag-star" /> The shelf
              </span>
              <h2 id="shelf-title">Pick a tool. Get on with it.</h2>
              <p>{TOOL_COUNT} small, sharp utilities for files, words, pixels, and code. No sign-up gate in sight.</p>
            </div>

            <div className="shelf-search">
              <label htmlFor="shelf-search-input" className="sr-only">
                Search tools
              </label>
              <Search size={18} aria-hidden="true" />
              <input
                id="shelf-search-input"
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Try “pdf”, “image”, or “passphrase”"
                autoComplete="off"
              />
              {query && (
                <button type="button" className="icon-btn icon-btn--plain shelf-search-clear" onClick={() => setQuery('')} aria-label="Clear search">
                  <X size={17} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="shelf-filters" role="group" aria-label="Filter tools by category">
            {CATEGORIES.map((item) => {
              const count = item === 'All' ? TOOLS.length : TOOLS.filter((tool) => tool.category === item).length;
              return (
                <button
                  key={item}
                  type="button"
                  className={`filter-pill${category === item ? ' is-active' : ''}`}
                  aria-pressed={category === item}
                  onClick={() => setCategory(item)}
                >
                  {item}
                  <span className="filter-count">{count}</span>
                </button>
              );
            })}
            <span className="shelf-result-count" role="status" aria-live="polite">
              {results.length} {results.length === 1 ? 'tool' : 'tools'}
            </span>
          </div>

          {results.length === 0 ? (
            <div className="shelf-empty panel">
              <span className="shelf-empty-icon">
                <Search size={24} aria-hidden="true" />
              </span>
              <h3>No tool goes by that name.</h3>
              <p>Try a shorter search like “pdf”, “text”, or “design” — or clear the filters and browse the whole shelf.</p>
              <button type="button" className="btn btn--primary btn--sm" onClick={clearFilters}>
                Clear filters
              </button>
            </div>
          ) : (
            <>
              {pinnedResults.length > 0 && (
                <section className="shelf-pinned" aria-labelledby="shelf-pinned-title">
                  <div className="shelf-pinned-head">
                    <h3 id="shelf-pinned-title">
                      <Pin size={15} fill="currentColor" aria-hidden="true" /> Pinned tools
                    </h3>
                    <span className="mono muted">
                      {pinnedResults.length} pinned · shown first on your shelf
                    </span>
                  </div>
                  <div className="tools-grid tools-grid--pinned">
                    {pinnedResults.map((tool) => renderToolTile(tool))}
                  </div>
                </section>
              )}

              {unpinnedResults.length > 0 && (
                <div className="tools-grid">
                  {flagship && (
                    <Link
                      to={`/tools/${flagship.slug}`}
                      className={`tool-tile tool-tile--flagship tile-pine${
                        isFavorite(flagship.slug) ? ' tool-tile--pinned' : ''
                      }`}
                      data-pinned={isFavorite(flagship.slug) ? 'true' : undefined}
                    >
                      <div className="flagship-top">
                        <div className="flagship-tags">
                          <span className="tag tag--lime">The flagship</span>
                          <span className="tag tag--ghost-light">WebAssembly</span>
                        </div>
                        <div className="flagship-top-actions">
                          <span className="flagship-icon">
                            <ToolGlyph slug="ebook-to-pdf" size={38} />
                          </span>
                          <button
                            type="button"
                            className={`tool-tile-pin tool-tile-pin--flagship${
                              isFavorite(flagship.slug) ? ' is-pinned' : ''
                            }`}
                            aria-label={
                              isFavorite(flagship.slug) ? `Unpin ${flagship.name}` : `Pin ${flagship.name}`
                            }
                            aria-pressed={isFavorite(flagship.slug)}
                            title={isFavorite(flagship.slug) ? 'Unpin tool' : 'Pin tool'}
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              void handlePin(flagship.slug, flagship.name);
                            }}
                          >
                            <Pin
                              size={15}
                              fill={isFavorite(flagship.slug) ? 'currentColor' : 'none'}
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      </div>
                      <div className="flagship-copy">
                        <h3>{flagship.name}</h3>
                        <p>{flagship.tagline}</p>
                      </div>
                      <FlagshipArt />
                      <div className="flagship-foot">
                        <span className="flagship-cta">
                          Open converter <ArrowRight size={17} aria-hidden="true" />
                        </span>
                        <span className="flagship-meta">.mobi / .epub · stays on-device</span>
                      </div>
                    </Link>
                  )}

                  {rest.map((tool) => renderToolTile(tool))}
                </div>
              )}
            </>
          )}
        </div>
      </section>

      <section className="why" id="why" aria-labelledby="why-title">
        <div className="container why-grid">
          <div className="why-copy">
            <span className="tag tag--dark">
              <LockKeyhole size={13} aria-hidden="true" /> Local by default
            </span>
            <h2 id="why-title">Most of the work never leaves this tab.</h2>
            <p>
              Ahadu is built the way a good workbench should be: pick up a tool, finish the job, move on. No account
              wall, no upload queue, no “we’ll email you a link” theatre.
            </p>
            <p>
              For {LOCAL_TOOL_SLUGS.length} of the {TOOL_COUNT} tools, the file or text is processed right here in your
              browser using WebAssembly, Canvas, Web Crypto, and plain JavaScript. Close the page and every trace is gone.
            </p>
            <div className="why-highlight">
              <Sparkles size={17} aria-hidden="true" />
              <span>
                Share Snippet and the suggestion box below are the deliberate cloud-backed exceptions — both are clearly
                labelled.
              </span>
            </div>
          </div>

          <div className="privacy-ledger panel" aria-label="How Ahadu handles your data">
            <div className="ledger-col ledger-col--local">
              <header className="ledger-head">
                <span className="ledger-icon ledger-icon--lime">
                  <Laptop size={21} aria-hidden="true" />
                </span>
                <div>
                  <h3>On your device</h3>
                  <p>{LOCAL_TOOL_SLUGS.length} tools. No upload, no round-trip.</p>
                </div>
              </header>
              <div className="ledger-chips">
                {LOCAL_TOOL_SLUGS.map((slug) => {
                  const tool = TOOLS.find((item) => item.slug === slug);
                  if (!tool) return null;
                  return (
                    <Link key={slug} to={`/tools/${slug}`} className="ledger-chip">
                      {tool.name}
                    </Link>
                  );
                })}
              </div>
              <div className="ledger-foot">
                <ShieldCheck size={17} aria-hidden="true" />
                <span>Once a tool page has loaded, most of them keep working with Wi-Fi off.</span>
              </div>
            </div>

            <div className="ledger-col ledger-col--cloud">
              <header className="ledger-head">
                <span className="ledger-icon ledger-icon--orange">
                  <Cloud size={21} aria-hidden="true" />
                </span>
                <div>
                  <h3>Cloud-backed, on purpose</h3>
                  <p>1 shelf tool + the idea box. Built on Cloudflare Workers.</p>
                </div>
              </header>

              <div className="ledger-cloud-card">
                <div className="cloud-tool">
                  <span className="cloud-tool-icon">
                    <ToolGlyph slug="share-snippet" size={26} />
                  </span>
                  <div>
                    <strong>Share Snippet</strong>
                    <span>Worker API + Workers KV</span>
                  </div>
                </div>
                <code className="cloud-route">POST /api/snippets → /s/8fk2m9q</code>
                <ul className="cloud-points">
                  <li>Payload checked and rate-limited at the edge</li>
                  <li>Stored in Workers KV with automatic expiry</li>
                  <li>Read back by a tiny GET endpoint on /s/:id</li>
                  <li>The suggestion box posts ideas to the same Worker, kept 180 days</li>
                </ul>
                <Link to="/tools/share-snippet" className="btn btn--dark btn--sm">
                  Open Share Snippet <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="suggest" id="suggest" aria-labelledby="suggest-title">
        <div className="container suggest-grid">
          <div className="suggest-copy">
            <span className="tag tag--lime">
              <Lightbulb size={13} aria-hidden="true" /> Suggestion box
            </span>
            <h2 id="suggest-title">Missing a tool? Put it in the box.</h2>
            <p>
              The shelf keeps growing. If there’s a small job you keep bouncing between tabs — or sketchy download sites
              — to finish, tell us what it is. The next Ahadu tool might start with your idea.
            </p>
            <ul className="suggest-points">
              <li>
                <Check size={13} aria-hidden="true" /> No account, email, or sign-up needed
              </li>
              <li>
                <Check size={13} aria-hidden="true" /> Goes straight to the builders through a Cloudflare Worker
              </li>
              <li>
                <Check size={13} aria-hidden="true" /> Kept in Workers KV for 180 days, then expires automatically
              </li>
            </ul>
          </div>
          <div className="suggest-card panel">
            <SuggestionBox />
          </div>
        </div>
      </section>
    </>
  );
}
