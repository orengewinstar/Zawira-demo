import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
  subtitle?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false, subtitle }) => {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div className="relative h-8 w-8 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 40 40" className="h-8 w-8" aria-hidden="true">
          <defs>
            <linearGradient id="zawiraWarmVault" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#146c43" />
              <stop offset="100%" stopColor="#0f5132" />
            </linearGradient>
          </defs>
          <polygon
            points="20,2 36,11 36,29 20,38 4,29 4,11"
            fill="url(#zawiraWarmVault)"
          />
          <path
            d="M13.5 14 H26.5 L14.5 26 H26.5"
            fill="none"
            stroke="#F7F5F0"
            strokeWidth="3.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {!compact && (
        <div className="leading-tight">
          <span className="block text-[15px] font-bold tracking-tight text-[#18181B]">
            ZAWIRA
          </span>
          {subtitle && (
            <span className="block text-[11px] text-[#64615B]">{subtitle}</span>
          )}
        </div>
      )}
    </div>
  );
};