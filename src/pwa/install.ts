export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const INSTALL_EVENT = 'ahadu:install-available';

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let initialized = false;
let installed = false;

export function initInstallPrompt(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    window.dispatchEvent(new Event(INSTALL_EVENT));
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    deferredPrompt = null;
    window.dispatchEvent(new Event(INSTALL_EVENT));
  });
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const navigatorWithStandalone = navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    navigatorWithStandalone.standalone === true
  );
}

export function canInstallPrompt(): boolean {
  return Boolean(deferredPrompt) && !installed && !isStandalone();
}

export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt) return 'unavailable';
  const promptEvent = deferredPrompt;
  deferredPrompt = null;
  window.dispatchEvent(new Event(INSTALL_EVENT));
  await promptEvent.prompt();
  const choice = await promptEvent.userChoice;
  return choice.outcome;
}

export function subscribeInstallAvailability(callback: () => void): () => void {
  window.addEventListener(INSTALL_EVENT, callback);
  return () => window.removeEventListener(INSTALL_EVENT, callback);
}
