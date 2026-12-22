export function registerServiceWorker(onUpdate?: () => void): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

  const register = () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((registration) => {
        const announce = (worker: ServiceWorker | null) => {
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              onUpdate?.();
            }
          });
        };

        if (registration.waiting && navigator.serviceWorker.controller) {
          onUpdate?.();
        }

        registration.addEventListener('updatefound', () => {
          announce(registration.installing);
        });

        // Check for an updated worker when the tab becomes active again.
        const checkForUpdate = () => {
          if (document.visibilityState === 'visible') {
            registration.update().catch(() => undefined);
          }
        };
        document.addEventListener('visibilitychange', checkForUpdate);
        window.addEventListener('online', checkForUpdate);
      })
      .catch(() => {
        // Service workers are unavailable on insecure origins or blocked by the browser.
      });
  };

  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }
}
