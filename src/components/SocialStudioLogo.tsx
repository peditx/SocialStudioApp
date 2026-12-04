import React from 'react';

interface SocialStudioLogoProps {
  variant?: 'auto' | 'dark' | 'light' | 'monochrome';
  className?: string;
}

export const SocialStudioLogo: React.FC<SocialStudioLogoProps> = ({
  variant = 'auto',
  className = 'w-7 h-7',
}) => {
  if (variant === 'monochrome') {
    return (
      <svg viewBox="0 0 512 512" fill="none" className={className} aria-hidden="true">
        <g transform="translate(256 256) scale(0.82) translate(-256 -256)">
          <rect
            x="108"
            y="104"
            width="296"
            height="196"
            rx="34"
            className="stroke-zinc-900 dark:stroke-zinc-100"
            strokeWidth="24"
          />
          <rect x="336" y="132" width="38" height="38" rx="9" className="fill-zinc-900 dark:fill-zinc-100" />
          <path d="M222 154 L302 202 L222 250 Z" className="fill-zinc-900 dark:fill-zinc-100" />
          <rect x="108" y="336" width="296" height="28" rx="14" className="fill-zinc-900 dark:fill-zinc-100" />
          <rect x="156" y="384" width="200" height="22" rx="11" className="fill-zinc-900 dark:fill-zinc-100" />
        </g>
      </svg>
    );
  }

  if (variant === 'dark') {
    return (
      <svg viewBox="0 0 512 512" fill="none" className={className} aria-hidden="true">
        <rect x="16" y="16" width="480" height="480" rx="112" fill="#09090B" stroke="#27272A" strokeWidth="6" />
        <rect x="108" y="104" width="296" height="196" rx="34" stroke="#FAFAFA" strokeWidth="22" />
        <rect x="336" y="132" width="38" height="38" rx="9" fill="#71717A" />
        <path d="M222 154 L302 202 L222 250 Z" fill="#FAFAFA" />
        <rect x="108" y="336" width="296" height="28" rx="14" fill="#FAFAFA" />
        <rect x="156" y="384" width="200" height="24" rx="12" fill="#71717A" />
      </svg>
    );
  }

  if (variant === 'light') {
    return (
      <svg viewBox="0 0 512 512" fill="none" className={className} aria-hidden="true">
        <rect x="16" y="16" width="480" height="480" rx="112" fill="#FFFFFF" stroke="#E4E4E7" strokeWidth="6" />
        <rect x="108" y="104" width="296" height="196" rx="34" stroke="#09090B" strokeWidth="22" />
        <rect x="336" y="132" width="38" height="38" rx="9" fill="#71717A" />
        <path d="M222 154 L302 202 L222 250 Z" fill="#09090B" />
        <rect x="108" y="336" width="296" height="28" rx="14" fill="#09090B" />
        <rect x="156" y="384" width="200" height="24" rx="12" fill="#A1A1AA" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 512 512" fill="none" className={className} aria-hidden="true">
      <rect
        x="16"
        y="16"
        width="480"
        height="480"
        rx="112"
        className="fill-white stroke-zinc-200 dark:fill-[#09090B] dark:stroke-zinc-800"
        strokeWidth="6"
      />
      <rect
        x="108"
        y="104"
        width="296"
        height="196"
        rx="34"
        className="stroke-zinc-950 dark:stroke-zinc-50"
        strokeWidth="22"
      />
      <rect x="336" y="132" width="38" height="38" rx="9" className="fill-zinc-500" />
      <path d="M222 154 L302 202 L222 250 Z" className="fill-zinc-950 dark:fill-zinc-50" />
      <rect x="108" y="336" width="296" height="28" rx="14" className="fill-zinc-950 dark:fill-zinc-50" />
      <rect x="156" y="384" width="200" height="24" rx="12" className="fill-zinc-400 dark:fill-zinc-500" />
    </svg>
  );
};
