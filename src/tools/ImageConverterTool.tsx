import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Check, Crop, Download, Image as ImageIcon, RefreshCw, RotateCcw, Sparkles, Upload } from 'lucide-react';
import { FileDrop } from '../components/FileDrop';
import { useToast } from '../context/ToastContext';
import { clamp, cx, downloadBlob, formatBytes } from '../lib/format';

type OutputFormat = 'image/webp' | 'image/jpeg' | 'image/png';
type CropAspect = 'free' | '1:1' | '4:3' | '3:2' | '16:9' | '3:4' | '9:16' | 'original';
type CropHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se';

interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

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

const CROP_ASPECTS: Array<{ value: CropAspect; label: string }> = [
  { value: 'free', label: 'Free' },
  { value: '1:1', label: '1:1' },
  { value: '4:3', label: '4:3' },
  { value: '3:2', label: '3:2' },
  { value: '16:9', label: '16:9' },
  { value: '3:4', label: '3:4' },
  { value: '9:16', label: '9:16' },
  { value: 'original', label: 'Original' },
];

const CROP_HANDLES: Array<{ mode: Exclude<CropHandle, 'move'>; className: string; label: string }> = [
  { mode: 'nw', className: 'crop-handle--nw', label: 'Top left corner' },
  { mode: 'ne', className: 'crop-handle--ne', label: 'Top right corner' },
  { mode: 'sw', className: 'crop-handle--sw', label: 'Bottom left corner' },
  { mode: 'se', className: 'crop-handle--se', label: 'Bottom right corner' },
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

function aspectRatioFor(aspect: CropAspect, source: SourceInfo | null): number | null {
  if (!source) return null;
  if (aspect === 'free') return null;
  if (aspect === 'original') return source.width / source.height;
  const [w, h] = aspect.split(':').map(Number);
  return w / h;
}

function fullCrop(source: SourceInfo): CropRect {
  return { x: 0, y: 0, w: source.width, h: source.height };
}

function isFullCrop(crop: CropRect, source: SourceInfo): boolean {
  return Math.abs(crop.x) < 0.5 && Math.abs(crop.y) < 0.5 && Math.abs(crop.w - source.width) < 0.5 && Math.abs(crop.h - source.height) < 0.5;
}

function fitAspectInRect(rect: CropRect, ratio: number, source: SourceInfo): CropRect {
  const minSize = Math.max(16, Math.min(source.width, source.height) * 0.05);
  const centerX = rect.x + rect.w / 2;
  const centerY = rect.y + rect.h / 2;
  let width = rect.w;
  let height = width / ratio;
  if (height > rect.h) {
    height = rect.h;
    width = height * ratio;
  }
  width = Math.max(width, minSize * Math.max(1, ratio));
  height = width / ratio;
  if (height < minSize) {
    height = minSize;
    width = height * ratio;
  }
  if (width > source.width) {
    width = source.width;
    height = width / ratio;
  }
  if (height > source.height) {
    height = source.height;
    width = height * ratio;
  }
  const x = clamp(centerX - width / 2, 0, Math.max(0, source.width - width));
  const y = clamp(centerY - height / 2, 0, Math.max(0, source.height - height));
  return { x, y, w: width, h: height };
}

function resizeCrop(rect: CropRect, mode: CropHandle, px: number, py: number, source: SourceInfo, ratio: number | null): CropRect {
  const minSize = Math.max(12, Math.min(source.width, source.height) * 0.04);
  if (mode === 'move') return rect;

  if (ratio) {
    const dirX = mode.includes('e') ? 1 : -1;
    const dirY = mode.includes('s') ? 1 : -1;
    const anchorX = dirX > 0 ? rect.x : rect.x + rect.w;
    const anchorY = dirY > 0 ? rect.y : rect.y + rect.h;
    const wantW = Math.max(minSize, (px - anchorX) * dirX);
    const wantH = Math.max(minSize, (py - anchorY) * dirY);
    let width = wantW;
    let height = width / ratio;
    if (height < wantH) {
      height = wantH;
      width = height * ratio;
    }
    const maxW = dirX > 0 ? source.width - anchorX : anchorX;
    const maxH = dirY > 0 ? source.height - anchorY : anchorY;
    const maxWidth = Math.min(maxW, maxH * ratio);
    if (width > maxWidth) {
      width = maxWidth;
      height = width / ratio;
    }
    const minWidth = Math.max(minSize, minSize * ratio);
    if (width < minWidth) {
      width = Math.min(minWidth, maxWidth);
      height = width / ratio;
    }
    const x = dirX > 0 ? anchorX : anchorX - width;
    const y = dirY > 0 ? anchorY : anchorY - height;
    return {
      x: clamp(x, 0, Math.max(0, source.width - width)),
      y: clamp(y, 0, Math.max(0, source.height - height)),
      w: width,
      h: height,
    };
  }

  let left = rect.x;
  let top = rect.y;
  let right = rect.x + rect.w;
  let bottom = rect.y + rect.h;

  if (mode.includes('w')) left = clamp(px, 0, right - minSize);
  if (mode.includes('e')) right = clamp(px, left + minSize, source.width);
  if (mode.includes('n')) top = clamp(py, 0, bottom - minSize);
  if (mode.includes('s')) bottom = clamp(py, top + minSize, source.height);

  left = clamp(left, 0, source.width - minSize);
  right = clamp(right, left + minSize, source.width);
  top = clamp(top, 0, source.height - minSize);
  bottom = clamp(bottom, top + minSize, source.height);
  return { x: left, y: top, w: right - left, h: bottom - top };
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
  const [crop, setCrop] = useState<CropRect>({ x: 0, y: 0, w: 0, h: 0 });
  const [cropMode, setCropMode] = useState(false);
  const [aspect, setAspect] = useState<CropAspect>('free');
  const [draggingCrop, setDraggingCrop] = useState(false);
  const runRef = useRef(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);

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

  useEffect(() => {
    return () => dragCleanupRef.current?.();
  }, []);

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
      dragCleanupRef.current?.();
      setResult(null);
      setError('');
      const nextSource: SourceInfo = { file, width: image.naturalWidth, height: image.naturalHeight, url };
      setSource(nextSource);
      setCrop(fullCrop(nextSource));
      setAspect('free');
      setCropMode(false);
    } catch (caught) {
      URL.revokeObjectURL(url);
      setError(caught instanceof Error ? caught.message : 'That image could not be opened.');
    }
  }

  function reset() {
    runRef.current += 1;
    dragCleanupRef.current?.();
    setSource(null);
    setResult(null);
    setError('');
    setConverting(false);
    setCropMode(false);
    setAspect('free');
  }

  function resetCrop() {
    if (!source) return;
    setCrop(fullCrop(source));
    setAspect('free');
  }

  function chooseAspect(nextAspect: CropAspect) {
    if (!source) return;
    setAspect(nextAspect);
    const ratio = aspectRatioFor(nextAspect, source);
    if (ratio) setCrop((current) => fitAspectInRect(current, ratio, source));
    setCropMode(true);
    invalidateResult();
  }

  function beginCropDrag(mode: CropHandle, event: ReactPointerEvent<HTMLElement>) {
    if (!source || !cropMode) return;
    event.preventDefault();
    event.stopPropagation();
    const stage = stageRef.current;
    if (!stage) return;
    const bounds = stage.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    dragCleanupRef.current?.();
    setDraggingCrop(true);
    const startClientX = event.clientX;
    const startClientY = event.clientY;
    const startCrop = crop;
    const ratio = aspectRatioFor(aspect, source);

    const handleMove = (moveEvent: PointerEvent) => {
      moveEvent.preventDefault();
      if (mode === 'move') {
        const dx = ((moveEvent.clientX - startClientX) / bounds.width) * source.width;
        const dy = ((moveEvent.clientY - startClientY) / bounds.height) * source.height;
        setCrop({
          x: clamp(startCrop.x + dx, 0, Math.max(0, source.width - startCrop.w)),
          y: clamp(startCrop.y + dy, 0, Math.max(0, source.height - startCrop.h)),
          w: startCrop.w,
          h: startCrop.h,
        });
        return;
      }
      const px = clamp(((moveEvent.clientX - bounds.left) / bounds.width) * source.width, 0, source.width);
      const py = clamp(((moveEvent.clientY - bounds.top) / bounds.height) * source.height, 0, source.height);
      setCrop(resizeCrop(startCrop, mode, px, py, source, ratio));
    };
    const finish = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      dragCleanupRef.current = null;
      setDraggingCrop(false);
    };
    dragCleanupRef.current = finish;
    window.addEventListener('pointermove', handleMove, { passive: false });
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    invalidateResult();
  }

  async function convert() {
    if (!source) return;
    const runId = ++runRef.current;
    setConverting(true);
    setError('');
    setResult(null);
    try {
      const image = await loadImageElement(source.url);
      const sx = clamp(Math.round(crop.x), 0, Math.max(0, source.width - 1));
      const sy = clamp(Math.round(crop.y), 0, Math.max(0, source.height - 1));
      const sw = Math.max(1, Math.min(Math.round(crop.w), source.width - sx));
      const sh = Math.max(1, Math.min(Math.round(crop.h), source.height - sy));
      const requestedWidth = maxWidth ? Number.parseInt(maxWidth, 10) : 0;
      const targetWidth = requestedWidth > 0 ? Math.min(sw, requestedWidth) : sw;
      const scale = targetWidth / sw;
      const targetHeight = Math.max(1, Math.round(sh * scale));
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
      context.drawImage(image, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight);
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
      setCropMode(false);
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
  const cropped = source ? !isFullCrop(crop, source) : false;
  const cropPercent = source
    ? {
        left: `${(crop.x / source.width) * 100}%`,
        top: `${(crop.y / source.height) * 100}%`,
        width: `${(crop.w / source.width) * 100}%`,
        height: `${(crop.h / source.height) * 100}%`,
      }
    : undefined;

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
          <p className="tool-privacy-line">Decoded, cropped, and re-encoded by your browser’s Canvas. Nothing is uploaded.</p>
        </>
      ) : (
        <>
          <div className="media-grid">
            <div className="image-preview-wrap">
              <div className={cx('image-preview', cropMode && 'image-preview--cropping')}>
                <div className="image-crop-stage" ref={stageRef}>
                  <img src={result ? result.url : source.url} alt="Image preview" draggable={false} />
                  {cropMode && !result && (
                    <>
                      <div className="crop-shade-layer" aria-hidden="true">
                        <div className="crop-shade-hole" style={cropPercent} />
                      </div>
                      <div
                        className={cx('crop-box', draggingCrop && 'is-dragging')}
                        style={cropPercent}
                        onPointerDown={(event) => beginCropDrag('move', event)}
                        role="presentation"
                      >
                        {CROP_HANDLES.map((handle) => (
                          <span
                            key={handle.mode}
                            className={cx('crop-handle', handle.className)}
                            aria-hidden="true"
                            onPointerDown={(event) => beginCropDrag(handle.mode, event)}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
              <div className="image-preview-meta">
                <strong title={source.file.name}>{source.file.name}</strong>
                <span>
                  {result
                    ? `${result.width} × ${result.height} · ${formatBytes(result.blob.size)}`
                    : `${source.width} × ${source.height}${cropped ? ` · cropped to ${Math.round(crop.w)} × ${Math.round(crop.h)}` : ''} · ${formatBytes(source.file.size)}`}
                </span>
              </div>
            </div>

            <div className="image-controls">
              <div className="crop-bar">
                <div className="crop-bar-head">
                  <span className="field-label">
                    <Crop size={15} aria-hidden="true" /> Crop
                  </span>
                  <span className="mono muted">
                    {Math.round(crop.w)} × {Math.round(crop.h)} px
                  </span>
                </div>
                {cropMode && !result ? (
                  <>
                    <div className="width-presets crop-presets" role="group" aria-label="Crop aspect ratio">
                      {CROP_ASPECTS.map((item) => (
                        <button
                          key={item.value}
                          type="button"
                          className={cx('size-chip', aspect === item.value && 'is-active')}
                          aria-pressed={aspect === item.value}
                          onClick={() => chooseAspect(item.value)}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                    <div className="crop-bar-actions">
                      <button type="button" className="btn btn--outline btn--sm" onClick={resetCrop}>
                        <RotateCcw size={14} aria-hidden="true" /> Reset crop
                      </button>
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={() => {
                          dragCleanupRef.current?.();
                          setCropMode(false);
                        }}
                      >
                        <Check size={15} aria-hidden="true" /> Done cropping
                      </button>
                    </div>
                    <span className="field-hint">Drag the box to move it, or drag any corner handle to resize. The crop applies when you convert.</span>
                  </>
                ) : (
                  <div className="inline-actions">
                    <button
                      type="button"
                      className="btn btn--outline btn--sm"
                      onClick={() => {
                        invalidateResult();
                        setCropMode(true);
                      }}
                      disabled={converting}
                    >
                      <Crop size={15} aria-hidden="true" /> {cropped ? 'Adjust crop' : 'Crop image'}
                    </button>
                    {cropped && (
                      <button type="button" className="btn btn--ghost btn--sm" onClick={resetCrop} disabled={converting}>
                        Use full image
                      </button>
                    )}
                  </div>
                )}
              </div>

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
                <span className="field-hint">Images smaller than this width stay at their original size. Cropping happens before resizing.</span>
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

          <p className="tool-privacy-line">Decoded, cropped, and re-encoded by your browser’s Canvas. Nothing is uploaded.</p>
        </>
      )}
    </div>
  );
}
