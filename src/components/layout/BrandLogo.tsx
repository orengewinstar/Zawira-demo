import React from 'react';

export interface ZawiraHexMarkProps {
  theme?: 'light' | 'dark';
  className?: string;
}

/**
 * Interlocking hexagonal 'Z' ribbon mark (used for favicon, compact icon slots, and official receipts).
 */
export const ZawiraHexMark: React.FC<ZawiraHexMarkProps> = ({
  theme = 'light',
  className = 'h-7 w-7',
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
      <path
        d="M 29 119 L 29 59 L 83 90.2"
        stroke={secondary}
        strokeWidth="18"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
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
  showMark?: boolean;
  subtitle?: string;
  showSubtitle?: boolean;
  theme?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  stacked?: boolean;
}

const MARK_SIZE: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-6 w-6',
  md: 'h-8 w-8',
  lg: 'h-10 w-10',
};

const WORDMARK_SIZE: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'text-[21px] tracking-[-0.04em]',
  md: 'text-[26px] tracking-[-0.045em]',
  lg: 'text-[30px] tracking-[-0.045em]',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  compact = false,
  showMark = false,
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

  if (compact) {
    return (
      <div className="inline-flex items-center select-none">
        <ZawiraHexMark theme={theme} className={`${MARK_SIZE[size]} shrink-0`} />
      </div>
    );
  }

  if (stacked) {
    return (
      <div className="inline-flex flex-col items-center text-center gap-2 select-none">
        {showMark && <ZawiraHexMark theme={theme} className={MARK_SIZE[size]} />}
        <div className="leading-none space-y-1.5">
          <span
            className={`block font-display font-extrabold leading-none lowercase ${WORDMARK_SIZE[size]} ${wordmarkColor}`}
          >
            zawira
          </span>
          {effectiveSubtitle && (
            <span
              className={`block text-[10px] font-medium uppercase tracking-[0.14em] ${subtitleColor}`}
            >
              {effectiveSubtitle}
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-2 select-none">
      {showMark && <ZawiraHexMark theme={theme} className={`${MARK_SIZE[size]} shrink-0`} />}
      <div className="leading-none space-y-0.5">
        <span
          className={`block font-display font-extrabold leading-none lowercase ${WORDMARK_SIZE[size]} ${wordmarkColor}`}
        >
          zawira
        </span>
        {effectiveSubtitle && (
          <span
            className={`block text-[8.5px] font-medium uppercase tracking-[0.13em] ${subtitleColor}`}
          >
            {effectiveSubtitle}
          </span>
        )}
      </div>
    </div>
  );
};