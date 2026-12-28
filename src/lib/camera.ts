export type CameraFacing = 'environment' | 'user';

type TorchCapabilities = MediaTrackCapabilities & { torch?: boolean };
type TorchConstraintSet = MediaTrackConstraintSet & { torch?: boolean };

export function cameraErrorMessage(caught: unknown, fallbackAction: string): string {
  if (caught instanceof DOMException) {
    if (caught.name === 'NotAllowedError' || caught.name === 'SecurityError') {
      return `Camera permission was blocked. Allow camera access in your browser, then try again — or ${fallbackAction}.`;
    }
    if (caught.name === 'NotFoundError' || caught.name === 'DevicesNotFoundError') {
      return `No camera was found on this device. You can ${fallbackAction}.`;
    }
    if (caught.name === 'NotReadableError' || caught.name === 'TrackStartError') {
      return `The camera is busy or could not be started. Close other apps using it and try again — or ${fallbackAction}.`;
    }
    if (caught.name === 'OverconstrainedError' || caught.name === 'ConstraintNotSatisfiedError') {
      return `This camera could not provide a usable video stream. Try another camera or ${fallbackAction}.`;
    }
    if (caught.name === 'AbortError') {
      return `Camera access was interrupted. Try again or ${fallbackAction}.`;
    }
  }
  return `Could not start the camera. Check your browser permissions and try again — or ${fallbackAction}.`;
}

export async function requestCameraStream(facingMode: CameraFacing): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
    });
  } catch (first) {
    if (
      first instanceof DOMException &&
      (first.name === 'OverconstrainedError' || first.name === 'ConstraintNotSatisfiedError')
    ) {
      return navigator.mediaDevices.getUserMedia({ audio: false, video: true });
    }
    throw first;
  }
}

export function supportsTorch(track: MediaStreamTrack | null | undefined): boolean {
  if (!track || typeof track.getCapabilities !== 'function') return false;
  try {
    return Boolean((track.getCapabilities() as TorchCapabilities).torch);
  } catch {
    return false;
  }
}

export async function setTorchEnabled(track: MediaStreamTrack, enabled: boolean): Promise<boolean> {
  if (!supportsTorch(track)) return false;
  try {
    await track.applyConstraints({
      advanced: [{ torch: enabled } as TorchConstraintSet],
    } as MediaTrackConstraints);
    return true;
  } catch {
    return false;
  }
}
