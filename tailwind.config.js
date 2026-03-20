/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/renderer/**/*.{ts,tsx,html}'],
  theme: {
    extend: {
      colors: {
        background: '#09090B',
        surface: {
          DEFAULT: '#18181B',
          light: '#1E1E28',
          hover: '#252530',
        },
        border: {
          DEFAULT: '#27272A',
          light: '#3A3A4A',
        },
        text: {
          primary: '#FAFAFA',
          secondary: '#A1A1AA',
          muted: '#52525B',
        },
        accent: {
          DEFAULT: '#00E5FF',
          hover: '#00CCE5',
        },
        'accent-purple': {
          DEFAULT: '#A78BFA',
          hover: '#9575F0',
        },
        success: '#22C55E',
        warning: '#F59E0B',
        danger: '#EF4444',
      },
      fontFamily: {
        mono: ['ui-monospace', 'SFMono-Regular', 'SF Mono', 'Menlo', 'Consolas', 'Liberation Mono', 'monospace'],
      },
    },
  },
  plugins: [],
};
