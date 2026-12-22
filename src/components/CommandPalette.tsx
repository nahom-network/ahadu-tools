import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CornerDownLeft, Pin, Search, X } from 'lucide-react';
import { TOOLS, searchTools } from '../data/tools';
import { useFavorites } from '../hooks/useFavorites';
import { ToolGlyph } from './ToolGlyph';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { favorites } = useFavorites();

  const results = useMemo(() => {
    const base = searchTools(query);
    if (!favorites.length) return base;
    const order = new Map(favorites.map((slug, index) => [slug, index]));
    return [...base].sort((a, b) => {
      const aIndex = order.get(a.slug);
      const bIndex = order.get(b.slug);
      if (aIndex != null && bIndex != null) return aIndex - bIndex;
      if (aIndex != null) return -1;
      if (bIndex != null) return 1;
      return 0;
    });
  }, [query, favorites]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    document.body.classList.add('no-scroll');
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.classList.remove('no-scroll');
    };
  }, [open]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  function openTool(slug: string) {
    onClose();
    navigate(`/tools/${slug}`);
  }

  return (
    <div
      className="palette-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="palette panel" role="dialog" aria-modal="true" aria-label="Find a tool">
        <div className="palette-search">
          <Search size={19} aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Search ${TOOLS.length} tools — try “pdf”, “image”, or “password”`}
            aria-label="Search tools"
            aria-controls="palette-results"
            aria-activedescendant={results[active] ? `palette-${results[active].slug}` : undefined}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                setActive((value) => (results.length ? (value + 1) % results.length : 0));
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setActive((value) => (results.length ? (value - 1 + results.length) % results.length : 0));
              } else if (event.key === 'Enter' && results[active]) {
                event.preventDefault();
                openTool(results[active].slug);
              }
            }}
          />
          <button type="button" className="icon-btn icon-btn--plain" onClick={onClose} aria-label="Close search">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <ul className="palette-results" id="palette-results" role="listbox" aria-label="Tools">
          {results.map((tool, index) => (
            <li key={tool.slug} role="option" aria-selected={index === active} id={`palette-${tool.slug}`}>
              <button
                type="button"
                className={`palette-item${index === active ? ' is-active' : ''}`}
                onMouseEnter={() => setActive(index)}
                onClick={() => openTool(tool.slug)}
              >
                <span className={`palette-item-icon tile-${tool.color}`}>
                  <ToolGlyph slug={tool.slug} size={24} />
                </span>
                <span className="palette-item-copy">
                  <strong>
                    {favorites.includes(tool.slug) && (
                      <Pin
                        size={12}
                        fill="currentColor"
                        className="palette-item-pin"
                        aria-label="Pinned"
                      />
                    )}
                    {tool.name}
                  </strong>
                  <span>{tool.tagline}</span>
                </span>
                <span className="tag tag--soft">{favorites.includes(tool.slug) ? 'Pinned' : tool.category}</span>
              </button>
            </li>
          ))}
          {results.length === 0 && (
            <li className="palette-empty">
              <p>No tool matches “{query}”.</p>
              <span>Try a broader word, like “pdf”, “text”, or “colour”.</span>
            </li>
          )}
        </ul>

        <div className="palette-foot">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> move
          </span>
          <span>
            <kbd>
              <CornerDownLeft size={11} aria-hidden="true" />
            </kbd>{' '}
            open
          </span>
          <span>
            <kbd>esc</kbd> close
          </span>
        </div>
      </div>
    </div>
  );
}
