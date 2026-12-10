import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        sans: ['"DM Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        zawira: {
          canvas: '#F7F5F0',
          linen: '#EFECE6',
          surface: '#FFFFFF',
          border: '#E7E5DF',
          hairline: '#E5E1D8',
          ink: '#18181B',
          stone: '#44403C',
          muted: '#57534E',
          subtle: '#64615B',
          emerald: '#0F5132',
          amber: '#B45309',
          crimson: '#BE123C',
        },
      },
      boxShadow: {
        xs: '0 1px 2px 0 rgba(24, 24, 27, 0.04)',
        card: '0 1px 2px rgba(24, 24, 27, 0.04), 0 8px 24px -12px rgba(24, 24, 27, 0.06)',
      },
      backdropBlur: {
        xs: '2px',
      },
    },
  },
  plugins: [],
};

export default config;