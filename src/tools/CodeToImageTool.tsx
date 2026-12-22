import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Highlight } from 'prism-react-renderer';
import type { PrismTheme } from 'prism-react-renderer';
import { toPng } from 'html-to-image';
import { AlertCircle, Image as ImageIcon, LoaderCircle, RefreshCw, Sparkles } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { useDraftState } from '../hooks/useDraftState';
import { cx, downloadBlob, formatNumber, sanitizeFilename, toArrayBuffer } from '../lib/format';

const EXPORT_WIDTH = 880;
const MAX_CODE = 8000;

const SAMPLE_CODE = `const tools = ['convert', 'tidy', 'share'];

function pickTool(mood) {
  const match = tools.find((tool) => tool.startsWith(mood));
  return match ?? 'share';
}

console.log(\`Ahadu says: \${pickTool('conv')}\`);`;

interface LanguageDef {
  value: string;
  label: string;
  prism: string;
  ext: string;
}

const LANGUAGES: LanguageDef[] = [
  { value: 'javascript', label: 'JavaScript', prism: 'javascript', ext: 'js' },
  { value: 'typescript', label: 'TypeScript', prism: 'typescript', ext: 'ts' },
  { value: 'jsx', label: 'JSX', prism: 'jsx', ext: 'jsx' },
  { value: 'tsx', label: 'TSX', prism: 'tsx', ext: 'tsx' },
  { value: 'python', label: 'Python', prism: 'python', ext: 'py' },
  { value: 'json', label: 'JSON', prism: 'json', ext: 'json' },
  { value: 'html', label: 'HTML', prism: 'markup', ext: 'html' },
  { value: 'css', label: 'CSS', prism: 'css', ext: 'css' },
  { value: 'bash', label: 'Bash / Shell', prism: 'bash', ext: 'sh' },
  { value: 'sql', label: 'SQL', prism: 'sql', ext: 'sql' },
  { value: 'go', label: 'Go', prism: 'go', ext: 'go' },
  { value: 'yaml', label: 'YAML', prism: 'yaml', ext: 'yaml' },
  { value: 'markdown', label: 'Markdown', prism: 'markdown', ext: 'md' },
  { value: 'c', label: 'C', prism: 'c', ext: 'c' },
  { value: 'cpp', label: 'C++', prism: 'cpp', ext: 'cpp' },
];

const PADDING_OPTIONS = [
  { value: 28, label: 'Compact' },
  { value: 44, label: 'Cozy' },
  { value: 64, label: 'Roomy' },
];

interface ThemeDef {
  label: string;
  vars: CSSProperties;
  prism: PrismTheme;
}

function makeTheme(
  label: string,
  vars: Record<string, string>,
  colors: {
    text: string;
    comment: string;
    keyword: string;
    string: string;
    number: string;
    func: string;
    punct: string;
    operator: string;
    property: string;
    tag: string;
    attr: string;
    builtin: string;
    className: string;
    regex: string;
  },
): ThemeDef {
  return {
    label,
    vars: vars as CSSProperties,
    prism: {
      plain: { color: colors.text, backgroundColor: 'transparent' },
      styles: [
        { types: ['comment', 'prolog', 'doctype', 'cdata'], style: { color: colors.comment, fontStyle: 'italic' } },
        { types: ['keyword', 'atrule', 'rule', 'important', 'selector'], style: { color: colors.keyword } },
        { types: ['string', 'char', 'attr-value', 'template-string'], style: { color: colors.string } },
        { types: ['number', 'boolean', 'constant', 'symbol'], style: { color: colors.number } },
        { types: ['function', 'function-variable', 'method'], style: { color: colors.func } },
        { types: ['punctuation', 'operator'], style: { color: colors.operator } },
        { types: ['punctuation'], style: { color: colors.punct } },
        { types: ['property', 'key', 'variable', 'parameter'], style: { color: colors.property } },
        { types: ['tag', 'selector'], style: { color: colors.tag } },
        { types: ['attr-name', 'class-name'], style: { color: colors.attr } },
        { types: ['builtin', 'namespace'], style: { color: colors.builtin } },
        { types: ['regex'], style: { color: colors.regex } },
        { types: ['deleted'], style: { color: colors.number } },
        { types: ['inserted'], style: { color: colors.func } },
      ],
    },
  };
}

const THEMES: Record<string, ThemeDef> = {
  midnight: makeTheme(
    'Midnight pine',
    {
      '--cs-bg': 'radial-gradient(120% 120% at 18% 0%, #1e4032 0%, #13261f 46%, #0b1a15 100%)',
      '--cs-window': 'rgba(8, 22, 18, 0.82)',
      '--cs-border': 'rgba(216, 240, 106, 0.24)',
      '--cs-text': '#edf4ee',
      '--cs-bar-bg': 'rgba(255, 254, 248, 0.045)',
      '--cs-bar-text': '#b7cabe',
      '--cs-ln': '#8eaa9a',
      '--cs-dot1': '#ff5b2f',
      '--cs-dot2': '#ffe28a',
      '--cs-dot3': '#d8f06a',
      '--cs-shadow': 'rgba(0, 0, 0, 0.5)',
    },
    {
      text: '#edf4ee',
      comment: '#7c9a8b',
      keyword: '#d8f06a',
      string: '#ffb38a',
      number: '#ff8f6b',
      func: '#7fd8ff',
      punct: '#a7bdb1',
      operator: '#ffe28a',
      property: '#c7b8ff',
      tag: '#ff9d7a',
      attr: '#d8f06a',
      builtin: '#7fd8ff',
      className: '#ffe28a',
      regex: '#b7f5c9',
    },
  ),
  paper: makeTheme(
    'Warm paper',
    {
      '--cs-bg': 'linear-gradient(135deg, #f3eee1 0%, #fffef8 48%, #e7efe2 100%)',
      '--cs-window': '#fffef8',
      '--cs-border': '#13261f',
      '--cs-text': '#13261f',
      '--cs-bar-bg': '#eef1e7',
      '--cs-bar-text': '#52645a',
      '--cs-ln': '#86968c',
      '--cs-dot1': '#ff5b2f',
      '--cs-dot2': '#f2b705',
      '--cs-dot3': '#4f8a2b',
      '--cs-shadow': 'rgba(19, 38, 31, 0.22)',
    },
    {
      text: '#13261f',
      comment: '#7b8b80',
      keyword: '#c7371b',
      string: '#0b7285',
      number: '#6741d9',
      func: '#1c5dd6',
      punct: '#52645a',
      operator: '#a35800',
      property: '#8a3aa0',
      tag: '#c7371b',
      attr: '#0b7285',
      builtin: '#1c5dd6',
      className: '#7a4d00',
      regex: '#2b7a3d',
    },
  ),
  ocean: makeTheme(
    'Deep ocean',
    {
      '--cs-bg': 'linear-gradient(135deg, #071a2e 0%, #0b2d4d 52%, #125078 100%)',
      '--cs-window': 'rgba(5, 20, 36, 0.86)',
      '--cs-border': 'rgba(125, 211, 252, 0.26)',
      '--cs-text': '#e6f4ff',
      '--cs-bar-bg': 'rgba(255, 255, 255, 0.045)',
      '--cs-bar-text': '#9fc5dd',
      '--cs-ln': '#6f96b2',
      '--cs-dot1': '#ff6b6b',
      '--cs-dot2': '#ffd166',
      '--cs-dot3': '#4ade80',
      '--cs-shadow': 'rgba(0, 0, 0, 0.5)',
    },
    {
      text: '#e6f4ff',
      comment: '#7397b3',
      keyword: '#7dd3fc',
      string: '#fde68a',
      number: '#fca5a5',
      func: '#86efac',
      punct: '#a9c7dd',
      operator: '#f0abfc',
      property: '#c4b5fd',
      tag: '#fca5a5',
      attr: '#fde68a',
      builtin: '#86efac',
      className: '#fde68a',
      regex: '#86efac',
    },
  ),
  ember: makeTheme(
    'Ember',
    {
      '--cs-bg': 'linear-gradient(135deg, #231310 0%, #3a1d16 50%, #5b2a19 100%)',
      '--cs-window': 'rgba(25, 12, 10, 0.84)',
      '--cs-border': 'rgba(255, 196, 140, 0.28)',
      '--cs-text': '#fff1e6',
      '--cs-bar-bg': 'rgba(255, 255, 255, 0.05)',
      '--cs-bar-text': '#d7b29e',
      '--cs-ln': '#a98474',
      '--cs-dot1': '#ff7a59',
      '--cs-dot2': '#ffd166',
      '--cs-dot3': '#b8e986',
      '--cs-shadow': 'rgba(0, 0, 0, 0.45)',
    },
    {
      text: '#fff1e6',
      comment: '#a98474',
      keyword: '#ff9e64',
      string: '#ffd580',
      number: '#ffb4a2',
      func: '#ffd166',
      punct: '#d6b5a4',
      operator: '#f472b6',
      property: '#fbcfe8',
      tag: '#ff9e64',
      attr: '#ffd580',
      builtin: '#ffd166',
      className: '#fde047',
      regex: '#86efac',
    },
  ),
};

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, body] = dataUrl.split(',');
  const mime = /data:([^;]+)/.exec(header)?.[1] ?? 'image/png';
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([toArrayBuffer(bytes)], { type: mime });
}

export default function CodeToImageTool() {
  const { notify } = useToast();
  const [code, setCode] = useDraftState('code-to-image:code', SAMPLE_CODE);
  const [language, setLanguage] = useDraftState('code-to-image:language', 'javascript');
  const [themeKey, setThemeKey] = useDraftState('code-to-image:theme', 'midnight');
  const [filename, setFilename] = useDraftState('code-to-image:filename', '');
  const [fontSize, setFontSize] = useDraftState('code-to-image:fontSize', 14);
  const [padding, setPadding] = useDraftState('code-to-image:padding', 44);
  const [lineNumbers, setLineNumbers] = useDraftState('code-to-image:lineNumbers', true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [scale, setScale] = useState(1);
  const [shotHeight, setShotHeight] = useState(340);
  const stageRef = useRef<HTMLDivElement>(null);
  const shotRef = useRef<HTMLDivElement>(null);

  const languageMeta = useMemo(
    () => LANGUAGES.find((item) => item.value === language) ?? LANGUAGES[0],
    [language],
  );
  const theme = THEMES[themeKey] ?? THEMES.midnight;
  const tooLong = code.length > MAX_CODE;
  const displayName = filename.trim() || `snippet.${languageMeta.ext}`;

  useEffect(() => {
    const stage = stageRef.current;
    const shot = shotRef.current;
    if (!stage || !shot) return;
    const update = () => {
      const width = stage.clientWidth || EXPORT_WIDTH;
      setScale(Math.min(1, width / EXPORT_WIDTH));
      setShotHeight(shot.offsetHeight);
    };
    const observer = new ResizeObserver(update);
    observer.observe(stage);
    observer.observe(shot);
    update();
    return () => observer.disconnect();
  }, []);

  async function downloadPng() {
    if (!shotRef.current || exporting || tooLong) return;
    setExporting(true);
    setError('');
    try {
      await document.fonts.ready;
      const dataUrl = await toPng(shotRef.current, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: undefined,
        style: { margin: '0' },
      });
      const blob = dataUrlToBlob(dataUrl);
      const baseName = sanitizeFilename(displayName.replace(/\.[^.]+$/, ''), 'code-snippet');
      downloadBlob(blob, `${baseName}.png`);
      notify('Code image downloaded');
    } catch {
      setError('The PNG export failed in this browser. Try again, use a shorter snippet, or reload the page.');
    } finally {
      setExporting(false);
    }
  }

  const themeVars = {
    ...theme.vars,
    '--cs-font': `${fontSize}px`,
  } as CSSProperties;

  return (
    <div className="tool-pad">
      <div className="code-controls panel">
        <div className="form-grid form-grid--3">
          <div className="field">
            <label className="field-label" htmlFor="code-language">
              Language
            </label>
            <select id="code-language" className="select" value={language} onChange={(event) => setLanguage(event.target.value)}>
              {LANGUAGES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="code-theme">
              Theme
            </label>
            <select id="code-theme" className="select" value={themeKey} onChange={(event) => setThemeKey(event.target.value)}>
              {Object.entries(THEMES).map(([key, value]) => (
                <option key={key} value={key}>
                  {value.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="code-filename">
              File name <span className="mono muted">optional</span>
            </label>
            <input
              id="code-filename"
              className="input"
              type="text"
              value={filename}
              onChange={(event) => setFilename(event.target.value)}
              placeholder={`snippet.${languageMeta.ext}`}
              maxLength={60}
              autoComplete="off"
            />
          </div>
        </div>

        <div className="code-controls-row">
          <div className="field code-size-field">
            <div className="field-label">
              <label htmlFor="code-font-size">Font size</label>
              <span className="mono muted">{fontSize}px</span>
            </div>
            <input
              id="code-font-size"
              type="range"
              className="range"
              min={12}
              max={18}
              step={1}
              value={fontSize}
              style={{ ['--fill' as string]: `${((fontSize - 12) / 6) * 100}%` }}
              onChange={(event) => setFontSize(Number(event.target.value))}
            />
          </div>
          <div className="field">
            <span className="field-label" id="code-padding-label">
              Canvas padding
            </span>
            <div className="segmented" role="group" aria-labelledby="code-padding-label">
              {PADDING_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={padding === option.value}
                  onClick={() => setPadding(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <div className="code-toggles">
            <label className="check check--pill">
              <input type="checkbox" checked={lineNumbers} onChange={(event) => setLineNumbers(event.target.checked)} />
              Line numbers
            </label>
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={() => {
                setCode(SAMPLE_CODE);
                setLanguage('javascript');
                setFilename('');
              }}
            >
              <RefreshCw size={14} aria-hidden="true" /> Reset sample
            </button>
          </div>
        </div>
      </div>

      <div className="field">
        <div className="field-label">
          <label htmlFor="code-input">Code</label>
          <span className={cx('mono', tooLong ? 'text-danger' : 'muted')}>
            {formatNumber(code.length)} / {formatNumber(MAX_CODE)}
          </span>
        </div>
        <textarea
          id="code-input"
          className="textarea textarea--code code-input"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="Paste your code here…"
          spellCheck={false}
          aria-invalid={tooLong}
        />
      </div>

      <div className="code-preview-block">
        <div className="code-preview-head">
          <div>
            <strong>Preview</strong>
            <span>Scaled to fit — the download is a crisp 1760 px wide PNG (2×)</span>
          </div>
          <button type="button" className="btn btn--primary" onClick={downloadPng} disabled={exporting || tooLong || !code.trim()}>
            {exporting ? (
              <>
                <LoaderCircle size={16} className="spin" aria-hidden="true" /> Rendering PNG…
              </>
            ) : (
              <>
                <ImageIcon size={16} aria-hidden="true" /> Download PNG
              </>
            )}
          </button>
        </div>

        <div className="code-stage" ref={stageRef} style={{ height: shotHeight * scale }}>
          <div
            className="code-shot-scaler"
            style={{ width: EXPORT_WIDTH, transform: `scale(${scale})`, transformOrigin: 'top left' }}
          >
            <div ref={shotRef} className="code-shot" style={themeVars}>
              <div className="code-shot-window">
                <div className="code-shot-bar">
                  <span className="code-shot-dots" aria-hidden="true">
                    <i className="code-shot-dot code-shot-dot--1" />
                    <i className="code-shot-dot code-shot-dot--2" />
                    <i className="code-shot-dot code-shot-dot--3" />
                  </span>
                  <span className="code-shot-file">{displayName}</span>
                  <span className="code-shot-lang">{languageMeta.label}</span>
                </div>
                <Highlight theme={theme.prism} code={code.replace(/\n+$/, '') || ' '} language={languageMeta.prism}>
                  {({ tokens, getLineProps, getTokenProps }) => (
                    <pre className="code-shot-pre" style={{ padding }}>
                      {tokens.map((line, index) => {
                        const lineProps = getLineProps({ line });
                        return (
                          <div
                            key={index}
                            {...lineProps}
                            className={cx('code-shot-line', lineProps.className)}
                          >
                            {lineNumbers && (
                              <span className="code-shot-ln" aria-hidden="true">
                                {index + 1}
                              </span>
                            )}
                            <span className="code-shot-code">
                              {line.map((token, tokenIndex) => (
                                <span key={tokenIndex} {...getTokenProps({ token })} />
                              ))}
                            </span>
                          </div>
                        );
                      })}
                    </pre>
                  )}
                </Highlight>
              </div>
            </div>
          </div>
        </div>
      </div>

      {tooLong && (
        <div className="alert" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>That snippet is {formatNumber(code.length)} characters. Keep it under {formatNumber(MAX_CODE)} so the PNG stays sharp and quick to export.</span>
        </div>
      )}
      {error && (
        <div className="alert" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <p className="tool-privacy-line">
        <Sparkles size={13} aria-hidden="true" /> Syntax highlighting, preview, and PNG export all run in this tab. Nothing is uploaded.
      </p>
    </div>
  );
}
