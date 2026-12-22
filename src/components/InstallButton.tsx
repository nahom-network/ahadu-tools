import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import {
  canInstallPrompt,
  promptInstall,
  subscribeInstallAvailability,
} from '../pwa/install';

export function InstallButton({ className = 'btn btn--outline' }: { className?: string }) {
  const { notify } = useToast();
  const [available, setAvailable] = useState(() => canInstallPrompt());

  useEffect(() => {
    const update = () => setAvailable(canInstallPrompt());
    update();
    return subscribeInstallAvailability(update);
  }, []);

  if (!available) return null;

  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        const outcome = await promptInstall();
        if (outcome === 'accepted') notify('Ahadu Tools installed');
        setAvailable(canInstallPrompt());
      }}
    >
      <Download size={15} aria-hidden="true" /> Install app
    </button>
  );
}
