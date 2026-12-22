import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Camera, CameraOff, ExternalLink, LoaderCircle, RefreshCcw, Upload } from 'lucide-react';
import jsQR from 'jsqr';
import { CopyButton } from '../components/CopyButton';
import { useToast } from '../context/ToastContext';

type CameraFacing = 'environment' | 'user';

function cameraErrorMessage(caught: unknown): string {
  if (caught instanceof DOMException) {
    if (caught.name === 'NotAllowedError' || caught.name === 'SecurityError') {
      return 'Camera permission was blocked. Allow camera access in your browser, then try again — or upload a QR image instead.';
    }
    if (caught.name === 'NotFoundError' || caught.name === 'DevicesNotFoundError') {
      return 'No camera was found on this device. Upload a QR image instead.';
    }
    if (caught.name === 'NotReadableError' || caught.name === 'TrackStartError') {
      return 'The camera is busy or could not be started. Close other apps using it and try again.';
    }
    if (caught.name === 'OverconstrainedError' || caught.name === 'ConstraintNotSatisfiedError') {
      return 'This camera could not provide a usable video stream. Try another camera or upload an image.';
    }
    if (caught.name === 'AbortError') {
      return 'Camera access was interrupted. Try again.';
    }
  }
  return 'Could not start the camera. Check your browser permissions and try again — or upload an image instead.';
}

export default function QrReaderTool() {
  const { notify } = useToast();
  const [preview, setPreview] = useState('');
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [facingMode, setFacingMode] = useState<CameraFacing>('environment');
  const inputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const requestIdRef = useRef(0);
  const previewUrlRef = useRef('');

  const releasePreview = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = '';
    }
  }, []);

  const stopCamera = useCallback(() => {
    requestIdRef.current += 1;
    const stream = streamRef.current;
    streamRef.current = null;
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
    setCameraStarting(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
      releasePreview();
    };
  }, [releasePreview, stopCamera]);

  useEffect(() => {
    if (!cameraActive) return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;

    video.srcObject = stream;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    let frame = 0;
    let stopped = false;
    let lastScan = 0;

    const scan = (now: number) => {
      if (stopped) return;
      frame = window.requestAnimationFrame(scan);
      if (now - lastScan < 120) return;
      if (!context || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return;
      lastScan = now;

      const maxSide = 960;
      const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
      const width = Math.max(1, Math.round(video.videoWidth * scale));
      const height = Math.max(1, Math.round(video.videoHeight * scale));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      context.drawImage(video, 0, 0, width, height);
      let decoded: ReturnType<typeof jsQR> = null;
      try {
        const imageData = context.getImageData(0, 0, width, height);
        decoded = jsQR(imageData.data, width, height, { inversionAttempts: 'attemptBoth' });
      } catch {
        decoded = null;
      }
      if (decoded?.data) {
        stopped = true;
        window.cancelAnimationFrame(frame);
        stopCamera();
        setResult(decoded.data);
        setError('');
        notify('QR code decoded');
      }
    };

    void video.play().catch(() => undefined);
    frame = window.requestAnimationFrame(scan);
    return () => {
      stopped = true;
      window.cancelAnimationFrame(frame);
      if (video.srcObject === stream) video.srcObject = null;
    };
  }, [cameraActive, notify, stopCamera]);

  async function startCamera(mode: CameraFacing = facingMode) {
    stopCamera();
    setError('');
    setResult('');
    setFacingMode(mode);

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      setError('Camera scanning isn’t available in this browser or requires HTTPS. Upload a QR image instead.');
      return;
    }

    setCameraStarting(true);
    const requestId = requestIdRef.current;
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });
      } catch (first) {
        if (
          first instanceof DOMException &&
          (first.name === 'OverconstrainedError' || first.name === 'ConstraintNotSatisfiedError')
        ) {
          stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
        } else {
          throw first;
        }
      }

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
      setCameraStarting(false);
      setCameraActive(true);
    } catch (caught) {
      if (requestId !== requestIdRef.current) return;
      setCameraStarting(false);
      setCameraActive(false);
      setError(cameraErrorMessage(caught));
    }
  }

  async function handleFile(file: File) {
    stopCamera();
    setError('');
    setResult('');
    releasePreview();
    const url = URL.createObjectURL(file);
    previewUrlRef.current = url;
    setPreview(url);
    setBusy(true);
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('Canvas is unavailable in this browser.');
      context.drawImage(bitmap, 0, 0, width, height);
      const imageData = context.getImageData(0, 0, width, height);
      const decoded = jsQR(imageData.data, width, height, { inversionAttempts: 'attemptBoth' });
      bitmap.close();
      if (!decoded || !decoded.data) {
        throw new Error('No QR code found. Try a sharper photo or crop closer to the code.');
      }
      setResult(decoded.data);
      notify('QR code decoded');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not read that image.');
    } finally {
      setBusy(false);
    }
  }

  const isUrl = /^https?:\/\//i.test(result);

  return (
    <div className="tool-pad">
      <div
        className="qr-drop"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          const file = event.dataTransfer.files?.[0];
          if (file) void handleFile(file);
        }}
      >
        <input
          ref={inputRef}
          id="qr-file"
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void handleFile(file);
          }}
        />
        {preview ? (
          <img className="qr-reader-preview" src={preview} alt="Uploaded QR image preview" />
        ) : (
          <div className="qr-drop-art" aria-hidden="true">
            <span className="qr-reader-icon">
              <Camera size={34} />
            </span>
            <span>Drop a QR photo here</span>
          </div>
        )}
        <button type="button" className="btn btn--primary" disabled={busy} onClick={() => inputRef.current?.click()}>
          <Upload size={16} aria-hidden="true" /> {busy ? 'Scanning…' : preview ? 'Choose another image' : 'Choose an image'}
        </button>
        <p className="field-hint">PNG, JPG, WebP, or a screenshot. Images are scanned locally and never uploaded.</p>
      </div>

      <div className="qr-camera-panel">
        <div className="qr-camera-head">
          <div>
            <strong>
              <Camera size={16} aria-hidden="true" /> Scan with camera
            </strong>
            <span>Point a phone or webcam at a QR code. Frames are decoded on-device and never uploaded.</span>
          </div>
          {cameraActive ? (
            <div className="inline-actions qr-camera-actions">
              <button
                type="button"
                className="btn btn--outline btn--sm"
                disabled={cameraStarting}
                onClick={() => void startCamera(facingMode === 'environment' ? 'user' : 'environment')}
              >
                <RefreshCcw size={14} aria-hidden="true" /> Flip camera
              </button>
              <button type="button" className="btn btn--dark btn--sm" onClick={stopCamera}>
                <CameraOff size={14} aria-hidden="true" /> Stop camera
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn--outline"
              onClick={() => void startCamera()}
              disabled={busy || cameraStarting}
            >
              {cameraStarting ? (
                <LoaderCircle size={16} className="spin" aria-hidden="true" />
              ) : (
                <Camera size={16} aria-hidden="true" />
              )}
              {cameraStarting ? 'Starting camera…' : 'Scan with camera'}
            </button>
          )}
        </div>

        {cameraActive && (
          <>
            <div className="qr-camera-stage">
              <video
                ref={videoRef}
                className="qr-camera-video"
                playsInline
                muted
                autoPlay
                aria-label="Camera preview for QR scanning"
              />
              <span className="qr-camera-frame" aria-hidden="true" />
            </div>
            <p className="qr-camera-status" role="status">
              Scanning… hold the QR code steady inside the frame.
            </p>
          </>
        )}
      </div>

      {error && (
        <div className="alert" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="util-card util-card--accent">
          <div className="util-card-head">
            <strong>Decoded content</strong>
            <div className="inline-actions">
              <CopyButton text={result} label="Copy text" className="btn btn--sm btn--outline" />
              {isUrl && (
                <a className="btn btn--sm btn--dark" href={result} target="_blank" rel="noreferrer">
                  <ExternalLink size={14} aria-hidden="true" /> Open link
                </a>
              )}
            </div>
          </div>
          <pre id="qr-reader-result" className="code-block code-block--wrap">
            <code>{result}</code>
          </pre>
        </div>
      )}
      <p className="tool-privacy-line">
        Scanning uses the pure-JavaScript jsQR decoder in this tab for both uploaded images and live camera frames —
        your images and camera feed stay on-device.
      </p>
    </div>
  );
}
