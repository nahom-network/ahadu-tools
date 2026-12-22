import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { OUTBOX_CHANGED_EVENT } from '../lib/idb';
import { flushOutbox, isOnline, pendingOutboxCount } from '../lib/sync';
import { registerServiceWorker } from '../pwa/register';

export function PwaManager() {
  const { notify } = useToast();
  const online = useOnlineStatus();
  const [pending, setPending] = useState(0);
  const updateNotified = useRef(false);

  const refreshPending = useCallback(() => {
    pendingOutboxCount()
      .then((count) => setPending(count))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    registerServiceWorker(() => {
      if (updateNotified.current) return;
      updateNotified.current = true;
      notify('A new version is ready — refresh to update');
    });
  }, [notify]);

  useEffect(() => {
    refreshPending();
    window.addEventListener(OUTBOX_CHANGED_EVENT, refreshPending);
    return () => {
      window.removeEventListener(OUTBOX_CHANGED_EVENT, refreshPending);
    };
  }, [refreshPending]);

  const syncNow = useCallback(async () => {
    if (!isOnline()) return;
    const result = await flushOutbox();
    if (result.synced > 0) {
      notify(`Synced ${result.synced} saved ${result.synced === 1 ? 'item' : 'items'}`);
    }
    refreshPending();
  }, [notify, refreshPending]);

  useEffect(() => {
    if (online) void syncNow();
  }, [online, syncNow]);

  useEffect(() => {
    if (!online || pending === 0) return;
    const timer = window.setInterval(() => {
      void syncNow();
    }, 20000);
    return () => window.clearInterval(timer);
  }, [online, pending, syncNow]);

  if (online && pending === 0) return null;

  return (
    <div className={`pwa-banner${online ? ' pwa-banner--pending' : ' pwa-banner--offline'}`} role="status">
      <div className="container pwa-banner-inner">
        {online ? (
          <RefreshCw size={15} aria-hidden="true" />
        ) : (
          <WifiOff size={15} aria-hidden="true" />
        )}
        {online ? (
          <span>
            <strong>{pending} saved {pending === 1 ? 'change is' : 'changes are'}</strong> waiting to sync to the cloud.
          </span>
        ) : (
          <span>
            <strong>Offline.</strong> Every tool still works on this device; share links and suggestions are queued and
            will sync automatically.
          </span>
        )}
        {!online && pending > 0 && (
          <span className="pwa-banner-count">
            {pending} queued
          </span>
        )}
        {online && pending > 0 && (
          <button type="button" className="pwa-banner-btn" onClick={() => void syncNow()}>
            <RefreshCw size={13} aria-hidden="true" /> Sync now
          </button>
        )}
      </div>
    </div>
  );
}
