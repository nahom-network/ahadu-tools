import { useEffect, useRef, useState } from 'react';
import { Download, Image as ImageIcon, RefreshCw, Sparkles } from 'lucide-react';
import { FileDrop } from '../components/FileDrop';
import { CopyButton } from '../components/CopyButton';
import { useToast } from '../context/ToastContext';
import { cx, downloadBlob, formatBytes, formatNumber, sanitizeFilename } from '../lib/format';

type AsciiStyle = 'classic' | 'detailed' | 'blocks' | 'minimal' | 'braille';

interface ImageInfo {
  file: File;
  url: string;
  width: number;
  height: number;
}

const STYLES: Array<{ value: AsciiStyle; label: string; description: string }> = [
  { value: 'classic', label: 'Classic ASCII — @%#*+=-:.', description: 'The familiar 10-step ramp. Great for photos and portraits.' },
  { value: 'detailed', label: 'Detailed — @#W8&$%0QOCo*+=-~:.', description: 'More tones for smoother gradients and extra detail.' },
  { value: 'blocks', label: 'Solid blocks — █▓▒░', description: 'Chunky shade blocks with a bold, poster-like feel.' },
  { value: 'minimal', label: 'Minimal — @#+-.', description: 'High-contrast, sparse art that reads well in small text.' },
  { value: 'braille', label: 'Braille dots — ⠿⣿⣶', description: '2×4 dots per character; the highest detail for line art and icons.' },
];

const RAMPS: Record<Exclude<AsciiStyle, 'braille'>, string> = {
  classic: '@%#*+=-:. ',
  detailed: '@#W8&$%0QOCo*+=-~:. ',
  blocks: '█▓▒░ ',
  minimal: '@#+-. ',
};

const BRAILLE_BITS = [
  [0x01, 0x02, 0x04, 0x40],
  [0x08, 0x10, 0x20, 0x80],
];

const BRAILLE_FONT_STACK = '"Apple Braille", "Segoe UI Symbol", "Noto Sans Symbols 2", "DejaVu Sans", monospace';

function renderImageAscii(image: HTMLImageElement, columns: number, style: AsciiStyle, invert: boolean): string {
  const ratio = image.naturalHeight / Math.max(1, image.naturalWidth);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return '';

  if (style === 'braille') {
    const sampleW = Math.max(2, columns * 2);
    const rawH = Math.max(4, Math.round(sampleW * ratio));
    const sampleH = Math.max(4, Math.ceil(rawH / 4) * 4);
    canvas.width = sampleW;
    canvas.height = sampleH;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, sampleW, sampleH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, sampleW, sampleH);
    const data = ctx.getImageData(0, 0, sampleW, sampleH).data;
    const rows = sampleH / 4;
    const lines: string[] = [];
    for (let row = 0; row < rows; row += 1) {
      let line = '';
      for (let col = 0; col < columns; col += 1) {
        let mask = 0;
        for (let dx = 0; dx < 2; dx += 1) {
          for (let dy = 0; dy < 4; dy += 1) {
            const x = col * 2 + dx;
            const y = row * 4 + dy;
            const i = (y * sampleW + x) * 4;
            let lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            if (invert) lum = 255 - lum;
            if (lum < 128) mask |= BRAILLE_BITS[dx][dy];
          }
        }
        line += String.fromCodePoint(0x2800 + mask);
      }
      lines.push(line.replace(/\u2800+$/g, ''));
    }
    return lines.join('\n').replace(/\n+$/g, '');
  }

  const ramp = RAMPS[style];
  const sampleW = Math.max(8, columns);
  const sampleH = Math.max(1, Math.round(sampleW * ratio * 0.5));
  canvas.width = sampleW;
  canvas.height = sampleH;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sampleW, sampleH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, sampleW, sampleH);
  const data = ctx.getImageData(0, 0, sampleW, sampleH).data;
  const lines: string[] = [];
  for (let y = 0; y < sampleH; y += 1) {
    let line = '';
    for (let x = 0; x < sampleW; x += 1) {
      const i = (y * sampleW + x) * 4;
      let lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (invert) lum = 255 - lum;
      const index = Math.min(ramp.length - 1, Math.max(0, Math.floor((lum / 255) * (ramp.length - 1) + 0.001)));
      line += ramp[index];
    }
    lines.push(line.replace(/\s+$/g, ''));
  }
  return lines.join('\n').replace(/\n+$/g, '');
}

export default function ImageToAsciiTool() {
  const { notify } = useToast();
  const [imageInfo, setImageInfo] = useState<ImageInfo | null>(null);
  const [columns, setColumns] = useState(100);
  const [style, setStyle] = useState<AsciiStyle>('classic');
  const [invert, setInvert] = useState(false);
  const [ascii, setAscii] = useState('');
  const [computing, setComputing] = useState(false);
  const [error, setError] = useState('');
  const [round, setRound] = useState(0);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const runRef = useRef(0);

  useEffect(() => {
    return () => {
      if (imageInfo) URL.revokeObjectURL(imageInfo.url);
    };
  }, [imageInfo]);

  async function handleFiles(files: File[]) {
    const file = files[0];
    if (!file) return;
    if (!file.type.startsWith('image/') && !/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name)) {
      setError('Choose an image file — PNG, JPG, WebP, GIF, BMP, or AVIF.');
      return;
    }
    if (file.size > 30 * 1024 * 1024) {
      setError('That image is over 30 MB. Pick a smaller file so the ASCII renderer stays snappy.');
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error('decode'));
        element.src = url;
      });
      imageRef.current = image;
      setError('');
      setAscii('');
      setImageInfo({ file, url, width: image.naturalWidth, height: image.naturalHeight });
      setRound((value) => value + 1);
    } catch {
      URL.revokeObjectURL(url);
      setError('This browser couldn’t decode that image.');
    }
  }

  useEffect(() => {
    if (!imageInfo || !imageRef.current) return;
    const runId = ++runRef.current;
    setComputing(true);
    const timer = window.setTimeout(() => {
      try {
        const art = renderImageAscii(imageRef.current!, columns, style, invert);
        if (runId !== runRef.current) return;
        setAscii(art);
        setError('');
      } catch {
        if (runId === runRef.current) setError('The image could not be rendered to text art.');
      } finally {
        if (runId === runRef.current) setComputing(false);
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [imageInfo, columns, style, invert, round]);

  function reset() {
    runRef.current += 1;
    setImageInfo(null);
    setAscii('');
    setComputing(false);
    setError('');
    imageRef.current = null;
  }

  const lineCount = ascii ? ascii.split('\n').length : 0;
  const charCount = ascii.length;
  const styleMeta = STYLES.find((item) => item.value === style)!;

  return (
    <div className="tool-pad">
      {!imageInfo ? (
        <FileDrop
          accept="image/*,.png,.jpg,.jpeg,.webp,.gif,.bmp,.avif"
          onFiles={handleFiles}
          title="Drop an image to turn into ASCII art"
          hint="PNG, JPG, WebP, GIF, BMP, or AVIF · up to 30 MB"
          icon={<ImageIcon size={22} aria-hidden="true" />}
        />
      ) : (
        <>
          <div className="media-grid ascii-media">
            <div className="image-preview-wrap">
              <div className="image-preview">
                <img src={imageInfo.url} alt="Source for ASCII art" />
              </div>
              <div className="image-preview-meta">
                <strong title={imageInfo.file.name}>{imageInfo.file.name}</strong>
                <span>
                  {imageInfo.width} × {imageInfo.height} · {formatBytes(imageInfo.file.size)}
                </span>
              </div>
            </div>

            <div className="image-controls">
              <div className="ascii-side-head">
                <div>
                  <strong>Render settings</strong>
                  <span>ASCII updates as you adjust</span>
                </div>
                <label className="btn btn--outline btn--sm base64-replace">
                  <RefreshCw size={14} aria-hidden="true" /> Replace image
                  <input
                    type="file"
                    accept="image/*,.png,.jpg,.jpeg,.webp,.gif,.bmp,.avif"
                    onChange={(event) => {
                      const files = Array.from(event.target.files ?? []);
                      if (files.length) void handleFiles(files);
                      event.target.value = '';
                    }}
                  />
                </label>
              </div>

              <div className="field">
                <div className="field-label">
                  <label htmlFor="img-ascii-cols">Output width</label>
                  <span className="mono muted">{columns} columns</span>
                </div>
                <input
                  id="img-ascii-cols"
                  type="range"
                  className="range"
                  min={32}
                  max={160}
                  step={4}
                  value={columns}
                  style={{ ['--fill' as string]: `${((columns - 32) / 128) * 100}%` }}
                  onChange={(event) => setColumns(Number(event.target.value))}
                />
                <span className="field-hint">More columns means finer detail — and a taller, wider text block.</span>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="img-ascii-style">
                  Character style
                </label>
                <select
                  id="img-ascii-style"
                  className="select"
                  value={style}
                  onChange={(event) => setStyle(event.target.value as AsciiStyle)}
                >
                  {STYLES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <span className="field-hint">{styleMeta.description}</span>
              </div>

              <div className="inline-actions">
                <label className="check check--pill">
                  <input type="checkbox" checked={invert} onChange={(event) => setInvert(event.target.checked)} />
                  Invert light &amp; dark
                </label>
                <button type="button" className="btn btn--ghost btn--sm" onClick={reset}>
                  Choose another
                </button>
              </div>

              <button type="button" className="btn btn--primary btn--block" onClick={() => setRound((value) => value + 1)} disabled={computing}>
                {computing ? (
                  <>
                    <span className="spinner" aria-hidden="true" /> Rendering ASCII…
                  </>
                ) : (
                  <>
                    <Sparkles size={17} aria-hidden="true" /> Render ASCII art
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="ascii-output-wrap">
            <div className="ascii-output-head">
              <div>
                <strong>ASCII art</strong>
                <span>
                  {computing ? 'Rendering…' : `${formatNumber(lineCount)} lines · ${columns} columns · ${formatNumber(charCount)} characters`}
                </span>
              </div>
              <div className="inline-actions">
                <CopyButton
                  text={ascii}
                  label="Copy art"
                  copiedLabel="Copied"
                  className="btn btn--outline btn--sm"
                  toastMessage="ASCII art copied"
                  disabled={!ascii}
                />
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  disabled={!ascii}
                  onClick={() => {
                    downloadBlob(new Blob([ascii], { type: 'text/plain;charset=utf-8' }), `${sanitizeFilename(imageInfo.file.name, 'image')}-ascii.txt`);
                    notify('ASCII art downloaded');
                  }}
                >
                  <Download size={15} aria-hidden="true" /> Download .txt
                </button>
              </div>
            </div>
            <pre
              className={cx('ascii-output', style === 'braille' && 'ascii-output--braille')}
              style={style === 'braille' ? { fontFamily: BRAILLE_FONT_STACK } : undefined}
              tabIndex={0}
              aria-label="ASCII art output"
            >
              {ascii || 'Rendering your image into characters…'}
            </pre>
          </div>
        </>
      )}

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      <p className="tool-privacy-line">Decoded and sampled on a Canvas in this tab. Nothing is uploaded.</p>
    </div>
  );
}
