import { useId } from 'react';
import { Link } from 'react-router-dom';

export function LogoMark({ size = 30 }: { size?: number }) {
  const gradientId = `tulyvo-mark-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="logo-mark">
      <defs>
        <linearGradient id={gradientId} x1="10" y1="6" x2="54" y2="60" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4468FF" />
          <stop offset="1" stopColor="#2344D8" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill={`url(#${gradientId})`} />
      <path
        d="M19 21.5h22.5a4.25 4.25 0 0 1 0 8.5H36v15.5a4.5 4.5 0 0 1-9 0V30h-8a4.25 4.25 0 0 1 0-8.5Z"
        fill="#ffffff"
      />
      <circle cx="47.5" cy="45" r="4.25" fill="#BED0FF" />
    </svg>
  );
}

interface LogoProps {
  onClick?: () => void;
}

export function Logo({ onClick }: LogoProps) {
  return (
    <Link to="/" className="logo" aria-label="Tulyvo ホーム" onClick={onClick}>
      <LogoMark />
      <span className="logo-word">Tulyvo</span>
    </Link>
  );
}
