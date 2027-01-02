import React from 'react';

interface AppLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AppLogoProps['size']>, { box: string; svg: string }> = {
  sm: { box: 'w-7 h-7 rounded-lg', svg: 'w-4 h-4' },
  md: { box: 'w-8 h-8 rounded-xl', svg: 'w-[18px] h-[18px]' },
  lg: { box: 'w-12 h-12 rounded-2xl', svg: 'w-7 h-7' },
};

export const AppLogo: React.FC<AppLogoProps> = ({ size = 'md', className = '' }) => {
  const dims = SIZE_CLASSES[size];
  return (
    <div
      className={`${dims.box} bg-[var(--app-accent)] text-[#042B1E] dark:text-[#042117] flex items-center justify-center shrink-0 shadow-[0_1px_2px_rgba(5,184,122,0.25)] ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" fill="none" className={dims.svg}>
        <rect x="4" y="13" width="3.75" height="7" rx="1.4" fill="currentColor" opacity="0.65" />
        <rect x="10.125" y="9" width="3.75" height="11" rx="1.4" fill="currentColor" opacity="0.85" />
        <rect x="16.25" y="4.5" width="3.75" height="15.5" rx="1.4" fill="currentColor" />
        <circle cx="5.875" cy="8.5" r="2" fill="currentColor" />
      </svg>
    </div>
  );
};
