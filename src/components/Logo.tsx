import { useId } from 'react';
import { cx } from '../lib/format';

export function Logo({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  const id = useId();
  return (
    <span className={cx('logo', light && 'logo--light', compact && 'logo--compact')}>
      <svg className="logo-mark" viewBox="0 0 36 36" aria-hidden="true">
        <rect x="1" y="1" width="34" height="34" rx="10" fill={light ? '#D8F06A' : '#13261F'} />
        <path
          d="M9.5 26L18 9.5L26.5 26"
          fill="none"
          stroke={light ? '#13261F' : '#D8F06A'}
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M13.6 20.2H22.4"
          fill="none"
          stroke={light ? '#FF5B2F' : '#FF5B2F'}
          strokeWidth="3.6"
          strokeLinecap="round"
        />
        <circle cx="28.2" cy="9.6" r="2.7" fill="#FF5B2F" />
      </svg>
      <span className="logo-word" aria-hidden="true">
        ahadu
      </span>
      {!compact && (
        <span className="logo-suffix" id={`${id}-suffix`} aria-hidden="true">
          tools
        </span>
      )}
      <span className="sr-only">Ahadu Tools home</span>
    </span>
  );
}
