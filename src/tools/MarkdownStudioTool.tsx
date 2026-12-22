import { useMemo, useRef } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import {
  Bold,
  Code2,
  Download,
  Eye,
  FileDown,
  Heading2,
  Italic,
  Link2,
  List,
  Quote,
  Trash2,
} from 'lucide-react';
import { CopyButton } from '../components/CopyButton';
import { useToast } from '../context/ToastContext';
import { useDraftState } from '../hooks/useDraftState';
import { downloadBlob } from '../lib/format';

const DEFAULT_MARKDOWN = `# Notes from the workbench

A tiny Markdown editor that stays **out of your way**. Type on the left, watch the page take shape on the right.

## Why it’s handy

- Live preview as you type
- Sanitised HTML output
- One-click download as a finished page

> Good tools should feel like a clean desk: everything you need, nothing you don’t.

### A small code block

\`\`\`js
const tools = ['convert', 'tidy', 'share'];
console.log(tools.join(' → '));
\`\`\`

| Tool | Where it runs |
| --- | --- |
| Markdown Studio | Your browser |
| Share Snippet | Cloudflare Worker |

[Back to Ahadu Tools](https://ahadutools.pages.dev)
`;

const EXPORT_CSS = `
:root { color-scheme: light; }
* { box-sizing: border-box; }
body {
  margin: 0; padding: 48px 20px; background: #f2f4ed; color: #13261f;
  font-family: "Public Sans", system-ui, -apple-system, "Segoe UI", sans-serif;
  font-size: 17px; line-height: 1.68;
}
main {
  max-width: 740px; margin: 0 auto; background: #fffef8; border: 1.5px solid #13261f;
  border-radius: 22px; padding: 48px clamp(22px, 5vw, 56px);
  box-shadow: 6px 6px 0 #13261f;
}
h1, h2, h3, h4 { font-family: "Bricolage Grotesque", "Public Sans", system-ui, sans-serif; line-height: 1.12; letter-spacing: -0.03em; margin: 1.4em 0 0.5em; }
h1 { font-size: 2.4rem; margin-top: 0; }
h2 { font-size: 1.65rem; }
h3 { font-size: 1.25rem; }
p, ul, ol, blockquote, pre, table { margin: 0 0 1.1em; }
a { color: #2b49ff; text-underline-offset: 3px; }
blockquote { margin-left: 0; padding: 4px 0 4px 20px; border-left: 4px solid #ff5b2f; color: #3c5147; font-style: italic; }
code { font-family: "IBM Plex Mono", ui-monospace, monospace; font-size: 0.88em; background: #e7ebe0; padding: 2px 6px; border-radius: 6px; }
pre { background: #13261f; color: #f2f4ed; padding: 18px 20px; border-radius: 14px; overflow-x: auto; }
pre code { background: none; padding: 0; color: inherit; }
table { width: 100%; border-collapse: collapse; font-size: 0.95em; }
th, td { border: 1px solid #c3cfc2; padding: 9px 12px; text-align: left; }
th { background: #e7ebe0; }
hr { border: 0; border-top: 1px solid #c3cfc2; margin: 2em 0; }
img { max-width: 100%; border-radius: 12px; }
`;

type ToolbarAction = 'bold' | 'italic' | 'heading' | 'link' | 'list' | 'quote' | 'code';

const TOOLBAR: Array<{ action: ToolbarAction; label: string; icon: typeof Bold }> = [
  { action: 'bold', label: 'Bold', icon: Bold },
  { action: 'italic', label: 'Italic', icon: Italic },
  { action: 'heading', label: 'Heading', icon: Heading2 },
  { action: 'link', label: 'Link', icon: Link2 },
  { action: 'list', label: 'List', icon: List },
  { action: 'quote', label: 'Quote', icon: Quote },
  { action: 'code', label: 'Code', icon: Code2 },
];

export default function MarkdownStudioTool() {
  const { notify } = useToast();
  const [draft, setDraft, draftMeta] = useDraftState('markdown-studio', DEFAULT_MARKDOWN);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const html = useMemo(() => {
    if (!draft.trim()) return '';
    const raw = marked.parse(draft, { gfm: true, breaks: true, async: false }) as string;
    return DOMPurify.sanitize(raw, { USE_PROFILES: { html: true } });
  }, [draft]);

  const stats = useMemo(() => {
    const words = draft.trim() ? draft.trim().split(/\s+/).length : 0;
    return {
      words,
      chars: draft.length,
      minutes: words === 0 ? 0 : Math.max(1, Math.round(words / 220)),
    };
  }, [draft]);

  function replaceSelection(before: string, after: string, placeholder: string) {
    const area = textareaRef.current;
    if (!area) return;
    const start = area.selectionStart;
    const end = area.selectionEnd;
    const selected = draft.slice(start, end) || placeholder;
    const next = `${draft.slice(0, start)}${before}${selected}${after}${draft.slice(end)}`;
    setDraft(next);
    window.requestAnimationFrame(() => {
      area.focus();
      const selectionStart = start + before.length;
      area.setSelectionRange(selectionStart, selectionStart + selected.length);
    });
  }

  function prefixLine(prefix: string) {
    const area = textareaRef.current;
    if (!area) return;
    const start = area.selectionStart;
    const lineStart = draft.lastIndexOf('\n', start - 1) + 1;
    const next = `${draft.slice(0, lineStart)}${prefix}${draft.slice(lineStart)}`;
    setDraft(next);
    window.requestAnimationFrame(() => {
      area.focus();
      area.setSelectionRange(start + prefix.length, start + prefix.length);
    });
  }

  function runAction(action: ToolbarAction) {
    switch (action) {
      case 'bold':
        replaceSelection('**', '**', 'bold text');
        break;
      case 'italic':
        replaceSelection('*', '*', 'italic text');
        break;
      case 'heading':
        prefixLine('## ');
        break;
      case 'link':
        replaceSelection('[', '](https://example.com)', 'link text');
        break;
      case 'list':
        prefixLine('- ');
        break;
      case 'quote':
        prefixLine('> ');
        break;
      case 'code':
        replaceSelection('\n```\n', '\n```\n', 'code here');
        break;
      default:
        break;
    }
  }

  function downloadMd() {
    if (!draft.trim()) {
      notify('Nothing to download yet');
      return;
    }
    downloadBlob(new Blob([draft], { type: 'text/markdown;charset=utf-8' }), 'notes.md');
    notify('Markdown downloaded');
  }

  function downloadHtml() {
    if (!html.trim()) {
      notify('Write something first');
      return;
    }
    const documentHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Markdown export — Ahadu Tools</title>
<style>${EXPORT_CSS}</style>
</head>
<body>
<main>
${html}
</main>
</body>
</html>
`;
    downloadBlob(new Blob([documentHtml], { type: 'text/html;charset=utf-8' }), 'notes.html');
    notify('Standalone HTML downloaded');
  }

  return (
    <div className="md-tool">
      <div className="md-toolbar">
        <div className="md-toolbar-group" role="toolbar" aria-label="Markdown formatting">
          {TOOLBAR.map(({ action, label, icon: Icon }) => (
            <button
              key={action}
              type="button"
              className="md-tool-btn"
              title={label}
              aria-label={label}
              onClick={() => runAction(action)}
            >
              <Icon size={17} aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className="md-toolbar-meta">
          <span className="mono muted">
            {stats.words} words · {stats.chars} chars · {stats.minutes} min read
          </span>
          <button
            type="button"
            className="btn-text"
            onClick={() => {
              setDraft('');
              notify('Editor cleared');
            }}
          >
            <Trash2 size={14} aria-hidden="true" /> Clear
          </button>
        </div>
      </div>

      <div className="md-split">
        <section className="md-pane" aria-label="Markdown editor">
          <header className="md-pane-head">
            <span>
              <Code2 size={15} aria-hidden="true" /> Markdown
            </span>
            <small>{draftMeta.savedAt ? 'Draft saved offline on this device' : 'Draft lives in this tab only'}</small>
          </header>
          <textarea
            ref={textareaRef}
            className="md-editor"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            spellCheck={false}
            aria-label="Markdown source"
            placeholder="# Start writing…"
          />
        </section>

        <section className="md-pane md-pane--preview" aria-label="Rendered preview">
          <header className="md-pane-head">
            <span>
              <Eye size={15} aria-hidden="true" /> Preview
            </span>
            <small>Sanitised with DOMPurify</small>
          </header>
          <div className="md-preview-scroll">
            {html ? (
              <div className="md-prose" dangerouslySetInnerHTML={{ __html: html }} />
            ) : (
              <div className="md-preview-empty">
                <p>Your rendered Markdown will appear here as you type.</p>
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="md-actions">
        <CopyButton
          text={html}
          label="Copy HTML"
          copiedLabel="HTML copied"
          className="btn btn--outline"
          toastMessage="Clean HTML copied"
          disabled={!html}
        />
        <button type="button" className="btn btn--outline" onClick={downloadMd} disabled={!draft.trim()}>
          <FileDown size={16} aria-hidden="true" /> Download .md
        </button>
        <button type="button" className="btn btn--primary" onClick={downloadHtml} disabled={!html}>
          <Download size={16} aria-hidden="true" /> Download .html
        </button>
      </div>
      <p className="tool-privacy-line">Preview HTML is sanitised before rendering. Nothing you type leaves this page.</p>
    </div>
  );
}
