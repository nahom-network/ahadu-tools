import { useEffect, useRef, useState } from 'react';
import { Download, Image as ImageIcon, RefreshCw, Sparkles, Upload } from 'lucide-react';
import { FileDrop } from '../components/FileDrop';
import { useToast } from '../context/ToastContext';
import { clamp, cx, downloadBlob, formatBytes } from '../lib/format';

type OutputFormat = 'image/webp' | 'image/jpeg' | 'image/png';

interface SourceInfo {
  file: File;
  width: number;
  height: number;
  url: string;
}

interface ConvertedImage {
  blob: Blob;
  url: string;
  width: number;
  height: number;
  filename: string;
  mime: string;
}

const FORMATS: Array<{ value: OutputFormat; label: string; ext: string }> = [
  { value: 'image/webp', label: 'WebP', ext: 'webp' },
  { value: 'image/jpeg', label: 'JPEG', ext: 'jpg' },
  { value: 'image/png', label: 'PNG', ext: 'png' },
];

const WIDTH_PRESETS = [
  { label: 'Original', value: '' },
  { label: '1920', value: '1920' },
  { label: '1280', value: '1280' },
  { label: '640', value: '640' },
];

function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('This browser couldn’t decode that image.'));
    image.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('The browser could not encode this image in the selected format.'));
      },
      type,
      quality,
    );
  });
}

export default function ImageConverterTool() {
  const { notify } = useToast();
  const [source, setSource] = useState<SourceInfo | null>(null);
  const [format, setFormat] = useState<OutputFormat>('image/webp');
  const [quality, setQuality] = useState(0.85);
  const [maxWidth, setMaxWidth] = useState('');
  const [converting, setConverting] = useState(false);
  const [result, setResult] = useState<ConvertedImage | null>(null);
  const [error, setError] = useState('');
  const runRef = useRef(0);

  useEffect(() => {
    return () => {
      if (source) URL.revokeObjectURL(source.url);
    };
  }, [source]);

  useEffect(() => {
    return () => {
      if (result) URL.revokeObjectURL(result.url);
    };
  }, [result]);

  function invalidateResult() {
    runRef.current += 1;
    setResult(null);
    setError('');
  }

  async function handleFiles(files: File[]) {
    const file = files[0];
    if (!file) return;
    if (!file.type.startsWith('image/') && !/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name)) {
      setError('Choose an image file — PNG, JPG, WebP, GIF, BMP, or AVIF.');
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const image = await loadImageElement(url);
      runRef.current += 1;
      setResult(null);
      setError('');
      setSource({ file, width: image.naturalWidth, height: image.naturalHeight, url });
    } catch (caught) {
      URL.revokeObjectURL(url);
      setError(caught instanceof Error ? caught.message : 'That image could not be opened.');
    }
  }

  function reset() {
    runRef.current += 1;
    setSource(null);
    setResult(null);
    setError('');
    setConverting(false);
  }

  async function convert() {
    if (!source) return;
    const runId = ++runRef.current;
    setConverting(true);
    setError('');
    setResult(null);
    try {
      const image = await loadImageElement(source.url);
      const requestedWidth = maxWidth ? Number.parseInt(maxWidth, 10) : 0;
      const targetWidth = requestedWidth > 0 ? Math.min(source.width, requestedWidth) : source.width;
      const scale = targetWidth / source.width;
      const targetHeight = Math.max(1, Math.round(source.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('This browser could not create a canvas for the image.');
      if (format === 'image/jpeg') {
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, targetWidth, targetHeight);
      }
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, 0, 0, targetWidth, targetHeight);
      const blob = await canvasToBlob(canvas, format, format === 'image/png' ? undefined : clamp(quality, 0.1, 1));
      if (runId !== runRef.current) return;
      const ext = FORMATS.find((item) => item.value === format)?.ext ?? 'img';
      const base = source.file.name.replace(/\.[^.]+$/, '') || 'image';
      const url = URL.createObjectURL(blob);
      setResult({
        blob,
        url,
        width: targetWidth,
        height: targetHeight,
        filename: `${base}-ahadu.${ext}`,
        mime: format,
      });
      notify('Image converted');
    } catch (caught) {
      if (runId !== runRef.current) return;
      setError(caught instanceof Error ? caught.message : 'The image could not be converted.');
    } finally {
      if (runId === runRef.current) setConverting(false);
    }
  }

  function download() {
    if (!result) return;
    downloadBlob(result.blob, result.filename);
    notify('Image downloaded');
  }

  const qualityPercent = Math.round(quality * 100);
  const sizeDelta = result && source ? Math.round((1 - result.blob.size / source.file.size) * 100) : null;

  return (
    <div className="tool-pad">
      {!source ? (
        <>
          <FileDrop
            accept="image/*,.png,.jpg,.jpeg,.webp,.gif,.bmp,.avif"
            onFiles={handleFiles}
            title="Drop an image here"
            hint="PNG, JPG, WebP, GIF, BMP, or AVIF · up to your browser’s limit"
            icon={<ImageIcon size={22} aria-hidden="true" />}
          />
          {error && (
            <div className="alert" role="alert">
              {error}
            </div>
          )}
          <p className="tool-privacy-line">Decoded and re-encoded by your browser’s Canvas. Nothing is uploaded.</p>
        </>
      ) : (
        <>
          <div className="media-grid">
            <div className="image-preview-wrap">
              <div className="image-preview">
                <img src={result ? result.url : source.url} alt="Image preview" />
              </div>
              <div className="image-preview-meta">
                <strong title={source.file.name}>{source.file.name}</strong>
                <span>
                  {result
                    ? `${result.width} × ${result.height} · ${formatBytes(result.blob.size)}`
                    : `${source.width} × ${source.height} · ${formatBytes(source.file.size)}`}
                </span>
              </div>
            </div>

            <div className="image-controls">
              <div className="field">
                <span className="field-label" id="format-label">
                  Output format
                </span>
                <div className="segmented" role="group" aria-labelledby="format-label">
                  {FORMATS.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      aria-pressed={format === item.value}
                      onClick={() => {
                        setFormat(item.value);
                        invalidateResult();
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {format !== 'image/png' && (
                <div className="field">
                  <div className="field-label">
                    <label htmlFor="image-quality">Quality</label>
                    <span className="mono muted">{qualityPercent}%</span>
                  </div>
                  <input
                    id="image-quality"
                    type="range"
                    className="range"
                    min={0.3}
                    max={1}
                    step={0.01}
                    value={quality}
                    style={{ ['--fill' as string]: `${((quality - 0.3) / 0.7) * 100}%` }}
                    onChange={(event) => {
                      setQuality(Number(event.target.value));
                      invalidateResult();
                    }}
                  />
                  <span className="field-hint">
                    {format === 'image/webp' ? 'WebP at 85% is usually a great balance.' : 'Lower quality means a smaller JPEG.'}
                  </span>
                </div>
              )}

              <div className="field">
                <label className="field-label" htmlFor="image-max-width">
                  Max width <span className="mono muted">optional</span>
                </label>
                <div className="width-presets">
                  {WIDTH_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      className={cx('size-chip', maxWidth === preset.value && 'is-active')}
                      onClick={() => {
                        setMaxWidth(preset.value);
                        invalidateResult();
                      }}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="input-row">
                  <input
                    id="image-max-width"
                    className="input input--mono"
                    type="number"
                    min={16}
                    max={12000}
                    step={1}
                    inputMode="numeric"
                    placeholder="Original width"
                    value={maxWidth}
                    onChange={(event) => {
                      setMaxWidth(event.target.value.replace(/[^\d]/g, ''));
                      invalidateResult();
                    }}
                  />
                  <span className="input-suffix">px</span>
                </div>
                <span className="field-hint">Images smaller than this width stay at their original size.</span>
              </div>

              <div className="inline-actions">
                <button type="button" className="btn btn--primary" onClick={convert} disabled={converting}>
                  {converting ? (
                    <>
                      <span className="spinner" aria-hidden="true" /> Converting…
                    </>
                  ) : (
                    <>
                      <Sparkles size={17} aria-hidden="true" /> Convert image
                    </>
                  )}
                </button>
                <button type="button" className="btn btn--outline" onClick={reset} disabled={converting}>
                  <Upload size={15} aria-hidden="true" /> Choose another
                </button>
              </div>
            </div>
          </div>

          {error && (
            <div className="alert" role="alert">
              {error}
            </div>
          )}

          {result && (
            <div className="result-card" role="status">
              <span className="result-icon result-icon--lime">
                <Sparkles size={24} aria-hidden="true" />
              </span>
              <div className="result-main">
                <h3>{result.filename}</h3>
                <p>
                  {result.width} × {result.height} · {formatBytes(result.blob.size)}
                  {sizeDelta != null && (
                    <>
                      {' '}
                      · {sizeDelta >= 0 ? `${sizeDelta}% smaller` : `${Math.abs(sizeDelta)}% larger`} than the original
                    </>
                  )}
                </p>
              </div>
              <div className="result-actions">
                <button type="button" className="btn btn--primary" onClick={download}>
                  <Download size={17} aria-hidden="true" /> Download {FORMATS.find((item) => item.value === format)?.label}
                </button>
                <button type="button" className="btn btn--outline" onClick={() => setResult(null)}>
                  <RefreshCw size={15} aria-hidden="true" /> Adjust
                </button>
              </div>
            </div>
          )}

          <p className="tool-privacy-line">Decoded and re-encoded by your browser’s Canvas. Nothing is uploaded.</p>
        </>
      )}
    </div>
  );
}
