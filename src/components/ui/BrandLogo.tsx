import React from 'react';

interface BrandLogoProps {
  variant?: 'dark-sidebar' | 'light-header' | 'compact-rail';
  showTagline?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'light-header',
  showTagline = true,
}) => {
  const isSidebar = variant === 'dark-sidebar';
  const isCompact = variant === 'compact-rail';

  return (
    <div
      className={`flex items-center gap-3 ${
        isSidebar ? 'flex-col text-center' : isCompact ? 'justify-center' : ''
      }`}
    >
      <div
        className={`relative flex items-center justify-center rounded-xl shrink-0 border border-[#E2C792]/30 bg-gradient-to-br from-[#1B2240] via-[#272D59] to-[#4338CA] shadow-[0_8px_24px_-6px_rgba(79,70,229,0.55),inset_0_1px_0_rgba(255,255,255,0.2)] ${
          isSidebar ? 'w-12 h-12' : 'w-10 h-10'
        }`}
      >
        <svg
          viewBox="0 0 36 36"
          fill="none"
          className={isSidebar ? 'w-7 h-7' : 'w-6 h-6'}
          aria-hidden="true"
        >
          <path
            d="M18 5C14.686 5 12 7.686 12 11C12 15.2 18 21 18 21C18 21 24 15.2 24 11C24 7.686 21.314 5 18 5Z"
            fill="#FFFFFF"
          />
          <circle cx="18" cy="11" r="2.5" fill="#4F46E5" />
          <path
            d="M7 22.5C10.5 21.2 14.5 21.8 18 23.8C21.5 21.8 25.5 21.2 29 22.5V29.5C25.5 28.2 21.5 28.8 18 30.8C14.5 28.8 10.5 28.2 7 29.5V22.5Z"
            stroke="#E2C792"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      {!isCompact && (
        <div className="min-w-0">
          <div
            className={`font-display font-bold tracking-tight leading-tight text-white ${
              isSidebar ? 'text-lg' : 'text-base'
            }`}
          >
            Campus Lost &amp; Found
          </div>
          {showTagline && (
            <div className="text-[11px] font-mono tracking-wide uppercase mt-0.5 text-[#E2C792]">
              Find · Return · Reconnect
            </div>
          )}
        </div>
      )}
    </div>
  );
};
