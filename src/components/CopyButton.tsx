import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { copyText, cx } from '../lib/format';
import { useToast } from '../context/ToastContext';

interface CopyButtonProps {
  text: string;
  label?: string;
  copiedLabel?: string;
  className?: string;
  iconOnly?: boolean;
  toastMessage?: string;
  disabled?: boolean;
  title?: string;
}

export function CopyButton({
  text,
  label = 'Copy',
  copiedLabel = 'Copied',
  className = 'btn btn--sm btn--outline',
  iconOnly = false,
  toastMessage,
  disabled = false,
  title,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);
  const { notify } = useToast();

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  async function handleCopy() {
    if (disabled || !text) return;
    const ok = await copyText(text);
    if (ok) {
      setCopied(true);
      notify(toastMessage ?? 'Copied to clipboard');
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1800);
    } else {
      notify('Clipboard is blocked here. Select the text and copy manually.');
    }
  }

  return (
    <button
      type="button"
      className={cx(className, iconOnly && 'icon-btn')}
      onClick={handleCopy}
      disabled={disabled || !text}
      aria-label={iconOnly ? (copied ? copiedLabel : label) : undefined}
      title={title ?? label}
    >
      {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
      {!iconOnly && <span>{copied ? copiedLabel : label}</span>}
    </button>
  );
}
