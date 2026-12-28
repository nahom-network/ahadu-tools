import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent, KeyboardEvent, PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Camera,
  CameraOff,
  Check,
  Copy,
  LoaderCircle,
  Palette,
  Pause,
  Pipette,
  Play,
  Plus,
  RefreshCcw,
  Sparkles,
  Trash2,
  Upload,
  Zap,
  ZapOff,
} from 'lucide-react';
import { ColorComparer } from '../components/ColorComparer';
import { CopyButton } from '../components/CopyButton';
import { useToast } from '../context/ToastContext';
import { useDraftState } from '../hooks/useDraftState';
import {
  cameraErrorMessage,
  requestCameraStream,
  setTorchEnabled,
  supportsTorch,
} from '../lib/camera';
import type { CameraFacing } from '../lib/camera';
import { averageRgbPatch, readableTextColor, rgbToHex } from '../lib/color';
import { parseColorInput } from '../lib/calcTools';
import type { ColorFormats } from '../lib/calcTools';
import { clamp, copyText } from '../lib/format';

const CANVAS_WIDTH = 960;
const CANVAS_HEIGHT = 720;
const MAX_HISTORY = 12;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const SAMPLE_SIZES = [1, 5, 15] as const;

type CameraMode = 'idle' | 'live' | 'frozen' | 'image';

interface ContentBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface CanvasPoint {
  x: number;
  y: number;
}

function clampPointToBox(point: CanvasPoint, box: ContentBox): CanvasPoint {
  return {
    x: clamp(point.x, box.x, box.x + box.width),
    y: clamp(point.y, box.y, box.y + box.height),
  };
}

function stateLabel(mode: CameraMode, starting: boolean): string {
  if (starting) return 'Starting…';
  if (mode === 'live') return 'Live';
  if (mode === 'frozen') return 'Frozen';
  if (mode === 'image') return 'Photo';
  return 'Camera off';
}

async function loadImageSource(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      release: () => bitmap.close(),
    };
  }

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Could not decode that image.'));
      image.src = url;
    });
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      release: () => URL.revokeObjectURL(url),
    };
  } catch (caught) {
    URL.revokeObjectURL(url);
    throw caught;
  }
}

export default function ColorCameraTool() {
  const { notify } = useToast();
  const [mode, setMode] = useState<CameraMode>('idle');
  const [cameraStarting, setCameraStarting] = useState(false);
  const [facingMode, setFacingMode] = useState<CameraFacing>('environment');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [error, setError] = useState('');
  const [sampleSize, setSampleSize] = useState<number>(5);
  const [current, setCurrent] = useState<ColorFormats | null>(null);
  const [pickPoint, setPickPoint] = useState<CanvasPoint | null>(null);
  const [history, setHistory] = useDraftState<string[]>('color-camera:history', []);
  const [copiedHistory, setCopiedHistory] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const requestIdRef = useRef(0);
  const contentBoxRef = useRef<ContentBox>({
    x: 0,
    y: 0,
    width: CANVAS_WIDTH,
    height: CANVAS_HEIGHT,
  });
  const pickRef = useRef<CanvasPoint | null>(null);
  const sampleSizeRef = useRef(sampleSize);
  const draggingRef = useRef(false);

  const cameraActive = mode === 'live' || mode === 'frozen';
  const frameActive = mode !== 'idle';
  const safeHistory = useMemo(
    () => (Array.isArray(history) ? history.filter((item) => typeof item === 'string') : []),
    [history],
  );

  const drawContained = useCallback(
    (source: CanvasImageSource, sourceWidth: number, sourceHeight: number): ContentBox | null => {
      const canvas = canvasRef.current;
      if (!canvas || !sourceWidth || !sourceHeight) return null;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) return null;
      context.fillStyle = '#0c1814';
      context.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      const scale = Math.min(CANVAS_WIDTH / sourceWidth, CANVAS_HEIGHT / sourceHeight);
      const width = sourceWidth * scale;
      const height = sourceHeight * scale;
      const x = (CANVAS_WIDTH - width) / 2;
      const y = (CANVAS_HEIGHT - height) / 2;
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(source, x, y, width, height);
      const box = { x, y, width, height };
      contentBoxRef.current = box;
      return box;
    },
    [],
  );

  const sampleAtPoint = useCallback((point: CanvasPoint, size: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return;
    const box = contentBoxRef.current;
    const minX = Math.ceil(box.x);
    const maxX = Math.floor(box.x + box.width) - 1;
    const minY = Math.ceil(box.y);
    const maxY = Math.floor(box.y + box.height) - 1;
    if (maxX < minX || maxY < minY) return;
    const centerX = clamp(Math.round(point.x), minX, maxX);
    const centerY = clamp(Math.round(point.y), minY, maxY);
    const half = Math.floor(size / 2);
    const left = Math.max(minX, centerX - half);
    const right = Math.min(maxX, centerX - half + size - 1);
    const top = Math.max(minY, centerY - half);
    const bottom = Math.min(maxY, centerY - half + size - 1);
    if (right < left || bottom < top) return;

    try {
      const width = right - left + 1;
      const height = bottom - top + 1;
      const data = context.getImageData(left, top, width, height).data;
      const rgb = averageRgbPatch(data, width, height, centerX - left, centerY - top, size);
      if (!rgb) return;
      const next = parseColorInput(rgbToHex(rgb));
      if (!next) return;
      setCurrent((previous) => (previous?.hex === next.hex ? previous : next));
    } catch {
      // Ignore transient read failures while a video frame is resizing.
    }
  }, []);

  const stopCamera = useCallback(() => {
    requestIdRef.current += 1;
    const stream = streamRef.current;
    streamRef.current = null;
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
    }
    const video = videoRef.current;
    if (video) video.srcObject = null;
    const context = canvasRef.current?.getContext('2d');
    if (context) {
      context.fillStyle = '#0c1814';
      context.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }
    contentBoxRef.current = { x: 0, y: 0, width: CANVAS_WIDTH, height: CANVAS_HEIGHT };
    pickRef.current = null;
    draggingRef.current = false;
    setPickPoint(null);
    setCameraStarting(false);
    setTorchSupported(false);
    setTorchOn(false);
    setMode('idle');
  }, []);

  useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      const stream = streamRef.current;
      streamRef.current = null;
      if (stream) {
        for (const track of stream.getTracks()) track.stop();
      }
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, []);

  useEffect(() => {
    if (mode !== 'live') return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;

    video.srcObject = stream;
    let stopped = false;
    let frame = 0;
    let lastDraw = 0;

    const tick = (now: number) => {
      if (stopped) return;
      frame = window.requestAnimationFrame(tick);
      if (now - lastDraw < 80) return;
      if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
      lastDraw = now;
      const box = drawContained(video, video.videoWidth, video.videoHeight);
      if (!box) return;

      let point = pickRef.current;
      if (!point) {
        point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        pickRef.current = point;
        setPickPoint(point);
      } else {
        const clamped = clampPointToBox(point, box);
        if (clamped.x !== point.x || clamped.y !== point.y) {
          pickRef.current = clamped;
          setPickPoint(clamped);
          point = clamped;
        }
      }
      sampleAtPoint(point, sampleSizeRef.current);
    };

    void video.play().catch(() => undefined);
    frame = window.requestAnimationFrame(tick);
    return () => {
      stopped = true;
      window.cancelAnimationFrame(frame);
      if (video.srcObject === stream) video.srcObject = null;
    };
  }, [drawContained, mode, sampleAtPoint]);

  useEffect(() => {
    sampleSizeRef.current = sampleSize;
    const point = pickRef.current;
    if (point && (mode === 'frozen' || mode === 'image')) {
      sampleAtPoint(point, sampleSize);
    }
  }, [mode, sampleAtPoint, sampleSize]);

  async function startCamera(nextFacing: CameraFacing = facingMode) {
    stopCamera();
    setError('');
    setFacingMode(nextFacing);

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      setError('Camera access isn’t available in this browser or requires HTTPS. You can upload a photo instead.');
      return;
    }

    setCameraStarting(true);
    const requestId = requestIdRef.current;
    try {
      const stream = await requestCameraStream(nextFacing);
      if (requestId !== requestIdRef.current) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      streamRef.current = stream;
      for (const track of stream.getVideoTracks()) {
        track.addEventListener('ended', () => {
          if (streamRef.current === stream) stopCamera();
        });
      }
      const videoTrack = stream.getVideoTracks()[0];
      setTorchSupported(supportsTorch(videoTrack));
      setTorchOn(false);
      pickRef.current = null;
      setPickPoint(null);
      setCameraStarting(false);
      setMode('live');
    } catch (caught) {
      if (requestId !== requestIdRef.current) return;
      setCameraStarting(false);
      setMode('idle');
      setError(cameraErrorMessage(caught, 'upload a photo instead'));
    }
  }

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    const ok = await setTorchEnabled(track, next);
    if (!ok) {
      setTorchSupported(false);
      setTorchOn(false);
      notify('Torch is not available on this camera');
      return;
    }
    setTorchOn(next);
    notify(next ? 'Torch on' : 'Torch off');
  }

  async function handleFile(file: File) {
    if (!file.type.startsWith('image/')) {
      setError('Choose an image file such as PNG, JPG, or WebP.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError('That image is larger than 25 MB. Choose a smaller photo.');
      return;
    }

    stopCamera();
    setError('');
    let loaded: Awaited<ReturnType<typeof loadImageSource>> | null = null;
    try {
      loaded = await loadImageSource(file);
      const box = drawContained(loaded.source, loaded.width, loaded.height);
      if (!box) throw new Error('Canvas is unavailable in this browser.');
      const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      pickRef.current = point;
      setPickPoint(point);
      sampleSizeRef.current = sampleSize;
      setMode('image');
      sampleAtPoint(point, sampleSize);
      notify('Photo ready — tap it to pick a colour');
    } catch {
      setMode('idle');
      setPickPoint(null);
      pickRef.current = null;
      setError('Could not read that image. Try a PNG, JPG, or WebP photo.');
    } finally {
      loaded?.release();
    }
  }

  function pickFromClient(clientX: number, clientY: number) {
    if (mode === 'idle') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((clientX - rect.left) / rect.width) * CANVAS_WIDTH;
    const y = ((clientY - rect.top) / rect.height) * CANVAS_HEIGHT;
    const box = contentBoxRef.current;
    if (x < box.x || x > box.x + box.width || y < box.y || y > box.y + box.height) return;
    const point = { x, y };
    pickRef.current = point;
    setPickPoint(point);
    sampleAtPoint(point, sampleSizeRef.current);
  }

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (mode === 'idle') return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    draggingRef.current = true;
    pickFromClient(event.clientX, event.clientY);
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!draggingRef.current) return;
    pickFromClient(event.clientX, event.clientY);
  }

  function handlePointerUp(event: PointerEvent<HTMLCanvasElement>) {
    draggingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function handleCanvasKeyDown(event: KeyboardEvent<HTMLCanvasElement>) {
    if (mode === 'idle') return;
    const box = contentBoxRef.current;
    const step = event.shiftKey ? 10 : 2;
    let point = pickRef.current ?? { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    if (event.key === 'ArrowLeft') point = { ...point, x: point.x - step };
    else if (event.key === 'ArrowRight') point = { ...point, x: point.x + step };
    else if (event.key === 'ArrowUp') point = { ...point, y: point.y - step };
    else if (event.key === 'ArrowDown') point = { ...point, y: point.y + step };
    else return;
    event.preventDefault();
    const clamped = clampPointToBox(point, box);
    pickRef.current = clamped;
    setPickPoint(clamped);
    sampleAtPoint(clamped, sampleSizeRef.current);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    const file = event.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  }

  function saveSwatch() {
    if (!current) return;
    if (safeHistory.includes(current.hex)) {
      notify(`${current.hex} is already in your swatches`);
      return;
    }
    setHistory((previous) => {
      const list = Array.isArray(previous) ? previous : [];
      return [current.hex, ...list.filter((item) => item !== current.hex)].slice(0, MAX_HISTORY);
    });
    notify(`${current.hex} saved to swatches`);
  }

  async function copyHistorySwatch(hex: string) {
    const ok = await copyText(hex);
    if (!ok) {
      notify('Clipboard is blocked here');
      return;
    }
    setCopiedHistory(hex);
    window.setTimeout(() => setCopiedHistory((value) => (value === hex ? null : value)), 1400);
    notify(`${hex} copied`);
  }

  const label = stateLabel(mode, cameraStarting);
  const formats = current
    ? [
        { label: 'HEX', value: current.hex },
        { label: 'RGB', value: current.cssRgb },
        { label: 'HSL', value: current.cssHsl },
        { label: 'HSV', value: `hsv(${current.hsv.h}, ${current.hsv.s}%, ${current.hsv.v}%)` },
        { label: 'CMYK', value: `cmyk(${current.cmyk.c}%, ${current.cmyk.m}%, ${current.cmyk.y}%, ${current.cmyk.k}%)` },
        { label: 'CSS', value: `--color: ${current.hex};` },
      ]
    : [];

  const historyCss = useMemo(
    () => [':root {', ...safeHistory.map((hex, index) => `  --swatch-${index + 1}: ${hex};`), '}'].join('\n'),
    [safeHistory],
  );

  const tip =
    mode === 'live'
      ? 'Live target reads the colour at the marker. Tap or drag the preview to move it.'
      : mode === 'frozen'
        ? 'Frame frozen — tap anywhere on it for a precise pixel pick.'
        : mode === 'image'
          ? 'Photo loaded — tap anywhere on it for a precise pixel pick.'
          : 'Camera frames are sampled locally in this tab and never uploaded.';

  const encodedColor = current ? encodeURIComponent(current.hex) : '';

  return (
    <div className="tool-pad color-cam-tool">
      <div className="color-cam-intro">
        <div className="color-cam-intro-copy">
          <span className="field-label">Live colour picker</span>
          <p className="field-hint">
            Aim at an object and tap the preview to sample its colour live. Freeze the frame or upload a photo for
            pixel-precise picking.
          </p>
        </div>
        <div className="inline-actions color-cam-intro-actions">
          {cameraActive ? (
            <button type="button" className="btn btn--outline" onClick={stopCamera}>
              <CameraOff size={16} aria-hidden="true" /> Stop camera
            </button>
          ) : (
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => void startCamera()}
              disabled={cameraStarting}
            >
              {cameraStarting ? (
                <LoaderCircle size={16} className="spin" aria-hidden="true" />
              ) : (
                <Camera size={16} aria-hidden="true" />
              )}
              {cameraStarting ? 'Starting camera…' : 'Start camera'}
            </button>
          )}
          <button type="button" className="btn btn--outline" onClick={() => fileInputRef.current?.click()}>
            <Upload size={16} aria-hidden="true" /> {mode === 'image' ? 'Change photo' : 'Upload photo'}
          </button>
          <input
            ref={fileInputRef}
            id="color-camera-file"
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void handleFile(file);
            }}
          />
        </div>
      </div>

      <video ref={videoRef} className="color-cam-video-source" playsInline muted autoPlay aria-hidden="true" tabIndex={-1} />

      <div className="color-cam-grid">
        <section className="color-cam-viewer" aria-label="Camera colour preview">
          <div className="color-cam-toolbar">
            <span className={`color-cam-state color-cam-state--${cameraStarting ? 'starting' : mode}`} role="status">
              <span className="color-cam-state-dot" aria-hidden="true" />
              {label}
            </span>
            <div className="inline-actions color-cam-view-actions">
              {cameraActive && (
                <>
                  <button
                    type="button"
                    className="btn btn--outline btn--sm"
                    onClick={() => void startCamera(facingMode === 'environment' ? 'user' : 'environment')}
                  >
                    <RefreshCcw size={14} aria-hidden="true" /> Flip
                  </button>
                  {mode === 'live' ? (
                    <button type="button" className="btn btn--outline btn--sm" onClick={() => setMode('frozen')}>
                      <Pause size={14} aria-hidden="true" /> Freeze
                    </button>
                  ) : (
                    <button type="button" className="btn btn--dark btn--sm" onClick={() => setMode('live')}>
                      <Play size={14} aria-hidden="true" /> Resume live
                    </button>
                  )}
                  {torchSupported && (
                    <button
                      type="button"
                      className="btn btn--outline btn--sm"
                      aria-pressed={torchOn}
                      onClick={() => void toggleTorch()}
                    >
                      {torchOn ? <ZapOff size={14} aria-hidden="true" /> : <Zap size={14} aria-hidden="true" />}
                      Torch
                    </button>
                  )}
                </>
              )}
              {mode === 'image' && (
                <button type="button" className="btn btn--outline btn--sm" onClick={stopCamera}>
                  <CameraOff size={14} aria-hidden="true" /> Clear photo
                </button>
              )}
            </div>
          </div>

          <div
            className={`color-cam-stage${frameActive ? ' is-active' : ''}`}
            onDragOver={(event) => event.preventDefault()}
            onDrop={handleDrop}
          >
            <canvas
              ref={canvasRef}
              className="color-cam-canvas"
              width={CANVAS_WIDTH}
              height={CANVAS_HEIGHT}
              tabIndex={frameActive ? 0 : -1}
              role="application"
              aria-label="Camera colour preview. Tap or click to pick a colour, drag to scan, use arrow keys to move the sample point, and press Enter to save a swatch."
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onKeyDown={handleCanvasKeyDown}
            />
            {frameActive && pickPoint && (
              <span
                className="color-cam-reticle"
                style={{
                  left: `${(pickPoint.x / CANVAS_WIDTH) * 100}%`,
                  top: `${(pickPoint.y / CANVAS_HEIGHT) * 100}%`,
                  ['--sample-color' as string]: current?.hex ?? '#FF5B2F',
                }}
                aria-hidden="true"
              />
            )}
            {!frameActive && (
              <div className="color-cam-placeholder">
                <span className="color-cam-placeholder-icon" aria-hidden="true">
                  <Camera size={28} />
                </span>
                <strong>Camera is off</strong>
                <span>Use Start camera above, or upload a photo — you can also drop an image right here.</span>
              </div>
            )}
          </div>

          <div className="color-cam-sample-row">
            <div className="color-cam-sample">
              <span className="field-label" id="color-cam-sample-label">
                Sample area
              </span>
              <div className="segmented" role="group" aria-labelledby="color-cam-sample-label">
                {SAMPLE_SIZES.map((size) => (
                  <button
                    key={size}
                    type="button"
                    aria-pressed={sampleSize === size}
                    onClick={() => setSampleSize(size)}
                    title={size === 1 ? 'Exact pixel' : `Average of a ${size} × ${size} pixel patch`}
                  >
                    {size === 1 ? '1 px' : `${size}×${size}`}
                  </button>
                ))}
              </div>
            </div>
            <p className="field-hint color-cam-tip">{tip}</p>
          </div>

          {error && (
            <div className="alert" role="alert">
              <span>{error}</span>
            </div>
          )}
        </section>

        <section className="color-cam-panel" aria-label="Sampled colour">
          <div className={`color-cam-result${current ? '' : ' is-empty'}`}>
            <div
              className="color-cam-result-swatch"
              style={current ? { background: current.hex, color: readableTextColor(current.hex) } : undefined}
            >
              <span className="color-cam-swatch-label">{current ? 'Sampled colour' : 'Waiting for a colour'}</span>
              <strong className="color-cam-hex">{current ? current.hex : '—'}</strong>
            </div>
            <div className="color-cam-result-meta">
              <span>{current ? `RGB ${current.rgb.r}, ${current.rgb.g}, ${current.rgb.b}` : 'Start the camera or upload a photo to begin.'}</span>
              {current && <span>{`H ${current.hsl.h}° · S ${current.hsl.s}% · L ${current.hsl.l}%`}</span>}
            </div>
            <div className="inline-actions color-cam-result-actions">
              <CopyButton
                text={current?.hex ?? ''}
                label="Copy HEX"
                copiedLabel="HEX copied"
                className="btn btn--primary btn--sm"
                disabled={!current}
                toastMessage={current ? `${current.hex} copied` : undefined}
              />
              <button type="button" className="btn btn--outline btn--sm" onClick={saveSwatch} disabled={!current}>
                <Plus size={15} aria-hidden="true" /> Save swatch
              </button>
            </div>
          </div>

          {current ? (
            <div className="color-cam-formats" aria-label="Colour formats">
              {formats.map((row) => (
                <div className="color-cam-format-row" key={row.label}>
                  <span className="color-cam-format-label">{row.label}</span>
                  <code>{row.value}</code>
                  <CopyButton
                    text={row.value}
                    iconOnly
                    label={`Copy ${row.label} value`}
                    copiedLabel={`${row.label} copied`}
                    className="icon-btn icon-btn--plain color-cam-format-copy"
                    toastMessage={`${row.label} copied`}
                  />
                </div>
              ))}
            </div>
          ) : (
            <div className="util-empty">
              <Pipette size={16} aria-hidden="true" /> Sample a colour to see HEX, RGB, HSL, HSV, CMYK, and CSS values.
            </div>
          )}

          {current && (
            <div className="color-cam-handoff">
              <span className="field-label">Continue with this colour</span>
              <div className="color-cam-links">
                <Link
                  to={`/tools/color-converter?color=${encodedColor}`}
                  className="color-cam-link color-cam-link--wide"
                  aria-label="Open in Color Converter"
                >
                  <Pipette size={14} aria-hidden="true" />
                  <span>Color Converter</span>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
                <Link
                  to={`/tools/color-lab?color=${encodedColor}`}
                  className="color-cam-link"
                  aria-label="Open in Color Lab"
                >
                  <Sparkles size={14} aria-hidden="true" />
                  <span>Color Lab</span>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
                <Link
                  to={`/tools/color-wheel?color=${encodedColor}`}
                  className="color-cam-link"
                  aria-label="Open in Color Wheel"
                >
                  <Palette size={14} aria-hidden="true" />
                  <span>Color Wheel</span>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </div>
            </div>
          )}
        </section>
      </div>

      <ColorComparer sampledHex={current?.hex ?? null} savedSwatches={safeHistory} />

      <section className="color-cam-history-block" aria-label="Saved swatches">
        <div className="color-cam-history-head">
          <div>
            <h3>Saved swatches</h3>
            <span className="mono muted">
              {safeHistory.length}/{MAX_HISTORY} · tap a swatch to copy
            </span>
          </div>
          <div className="inline-actions">
            {safeHistory.length > 0 && (
              <CopyButton
                text={historyCss}
                label="Copy CSS"
                copiedLabel="CSS copied"
                className="btn btn--outline btn--sm"
                toastMessage="Swatch CSS copied"
              />
            )}
            {safeHistory.length > 0 && (
              <button
                type="button"
                className="btn btn--outline btn--sm"
                onClick={() => {
                  setHistory([]);
                  notify('Saved swatches cleared');
                }}
              >
                <Trash2 size={14} aria-hidden="true" /> Clear
              </button>
            )}
          </div>
        </div>
        {safeHistory.length > 0 ? (
          <div className="color-cam-history">
            {safeHistory.map((hex) => {
              const fg = readableTextColor(hex);
              return (
                <button
                  key={hex}
                  type="button"
                  className="color-cam-history-swatch"
                  style={{ background: hex, color: fg }}
                  title={`Copy ${hex}`}
                  aria-label={`Copy saved swatch ${hex}`}
                  onClick={() => void copyHistorySwatch(hex)}
                >
                  <span className="color-cam-history-top" aria-hidden="true">
                    {copiedHistory === hex ? <Check size={13} /> : <Copy size={13} />}
                  </span>
                  <strong>{hex}</strong>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="util-empty">
            <Palette size={16} aria-hidden="true" /> Pick a colour and tap Save swatch to keep up to {MAX_HISTORY}{' '}
            colours here, ready to copy as CSS.
          </div>
        )}
      </section>

      <p className="tool-privacy-line">
        Camera frames and uploaded photos are sampled locally in this tab and never leave your device. The camera stops
        when you press Stop camera or leave the page.
      </p>
    </div>
  );
}
