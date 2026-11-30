import React from 'react';

interface LogoProps {
  variant?: 'full' | 'icon';
  theme?: 'light' | 'dark' | 'auto';
  size?: number;
  className?: string;
}

export const ClassFocusLogo: React.FC<LogoProps> = ({
  variant = 'full',
  theme = 'auto',
  size = 32,
  className = '',
}) => {
  const gradId = React.useId();

  return (
    <span className={`inline-flex items-center gap-2.5 select-none shrink-0 ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id={gradId} x1="8" y1="10" x2="56" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#06B6D4" />
          </linearGradient>
        </defs>
        <rect
          width="64"
          height="64"
          rx="16"
          className={
            theme === 'dark'
              ? 'fill-slate-900'
              : theme === 'light'
              ? 'fill-blue-50'
              : 'fill-slate-900 dark:fill-slate-800'
          }
        />
        {/* Laptop Screen Frame */}
        <rect
          x="12"
          y="16"
          width="40"
          height="26"
          rx="4"
          stroke={`url(#${gradId})`}
          strokeWidth="3.5"
        />
        {/* Laptop Base */}
        <path
          d="M8 48H56"
          stroke={`url(#${gradId})`}
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        {/* Connection Nodes */}
        <circle cx="19" cy="23" r="2.2" fill="#06B6D4" />
        <circle cx="45" cy="23" r="2.2" fill="#3B82F6" />
        <path d="M21 23H26M38 23H43" stroke="#3B82F6" strokeWidth="1.5" strokeLinecap="round" opacity="0.6" />
        {/* Focus Target Reticle */}
        <circle cx="32" cy="29" r="7.5" stroke="#06B6D4" strokeWidth="2.4" />
        <circle cx="32" cy="29" r="3" fill="#3B82F6" />
      </svg>
      {variant === 'full' && (
        <span
          className={`font-display font-bold tracking-tight whitespace-nowrap ${
            theme === 'dark'
              ? 'text-white'
              : theme === 'light'
              ? 'text-slate-900'
              : 'text-slate-900 dark:text-white'
          }`}
          style={{ fontSize: Math.max(16, Math.round(size * 0.56)) }}
        >
          ClassFocus
        </span>
      )}
    </span>
  );
};
