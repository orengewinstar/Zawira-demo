import React from 'react';

export interface ZawiraHexMarkProps {
  theme?: 'light' | 'dark';
  className?: string;
}

/**
 * Exact two-color interlocking hexagonal 'Z' ribbon emblem.
 * Light theme: Forest Emerald (#0B462C) + Obsidian Charcoal (#11151A)
 * Dark theme:  Luminous Emerald (#10B981) + Platinum White (#F1F5F9)
 */
export const ZawiraHexMark: React.FC<ZawiraHexMarkProps> = ({
  theme = 'light',
  className = 'h-9 w-9',
}) => {
  const primary = theme === 'dark' ? '#10B981' : '#0B462C';
  const secondary = theme === 'dark' ? '#F1F5F9' : '#11151A';

  return (
    <svg
      viewBox="0 0 200 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Secondary Path: Left Vertical + Upper-Left Back-Diagonal (passing under center) */}
      <path
        d="M 29 119 L 29 59 L 83 90.2"
        stroke={secondary}
        strokeWidth="18"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Secondary Path: Lower-Right Back-Diagonal + Right Vertical + Bottom Chevron */}
      <path
        d="M 117 109.8 L 171 141"
        stroke={secondary}
        strokeWidth="18"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 171 81 L 171 141 L 100 182 L 49 152.5"
        stroke={secondary}
        strokeWidth="18"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Primary Path: Top Chevron + Continuous Overpass '/' Diagonal into Bottom-Left */}
      <path
        d="M 48 48 L 100 18 L 171 59 L 29 141"
        stroke={primary}
        strokeWidth="18"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

interface BrandLogoProps {
  compact?: boolean;
  subtitle?: string;
  showSubtitle?: boolean;
  theme?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  stacked?: boolean;
}

const MARK_SIZE: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-7 w-7',
  md: 'h-9 w-9',
  lg: 'h-12 w-12',
};

const WORDMARK_SIZE: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'text-[19px] tracking-[-0.025em]',
  md: 'text-[24px] tracking-[-0.03em]',
  lg: 'text-[28px] tracking-[-0.03em]',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  compact = false,
  subtitle,
  showSubtitle = false,
  theme = 'light',
  size = 'md',
  stacked = false,
}) => {
  const effectiveSubtitle =
    subtitle ?? (showSubtitle ? 'TRADE SETTLEMENT INFRASTRUCTURE' : undefined);

  const wordmarkColor = theme === 'dark' ? 'text-[#F1F5F9]' : 'text-[#11151A]';
  const subtitleColor = theme === 'dark' ? 'text-[#94A3B8]' : 'text-[#57534E]';

  if (stacked) {
    return (
      <div className="inline-flex flex-col items-center text-center gap-2 select-none">
        <ZawiraHexMark theme={theme} className={MARK_SIZE[size]} />
        {!compact && (
          <div className="leading-none space-y-1.5">
            <span
              className={`block font-display font-bold leading-none ${WORDMARK_SIZE[size]} ${wordmarkColor}`}
            >
              Zawira
            </span>
            {effectiveSubtitle && (
              <span
                className={`block text-[10px] font-medium uppercase tracking-[0.14em] ${subtitleColor}`}
              >
                {effectiveSubtitle}
              </span>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <ZawiraHexMark theme={theme} className={`${MARK_SIZE[size]} shrink-0`} />
      {!compact && (
        <div className="leading-none space-y-0.5">
          <span
            className={`block font-display font-bold leading-none ${WORDMARK_SIZE[size]} ${wordmarkColor}`}
          >
            Zawira
          </span>
          {effectiveSubtitle && (
            <span
              className={`block text-[8.5px] font-medium uppercase tracking-[0.13em] ${subtitleColor}`}
            >
              {effectiveSubtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
};