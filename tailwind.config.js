/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/renderer/**/*.{ts,tsx,html}'],
  theme: {
    extend: {
      colors: {
        background: '#fdfcfb',   // --cream: primary page background
        surface: {
          DEFAULT: '#ffffff',    // --white: panel background
          light: '#faf9f7',      // --parchment: secondary background
          hover: '#f5f3ef',      // warm hover tint
        },
        border: {
          DEFAULT: '#d6d3d1',    // --border: dividers
          light: '#e7e5e4',      // --rule: subtle rules
        },
        text: {
          primary: '#1c1917',    // --ink: primary text
          secondary: '#44403c',  // --warm-dk: body copy
          muted: '#78716c',      // --warm-md: muted text
        },
        accent: {
          DEFAULT: '#c4923a',    // --gold: primary accent
          hover: '#d4aa62',      // --gold-lt: hover accent
        },
        'accent-purple': {
          DEFAULT: '#92681e',    // --gold-dk: active accent / tags
          hover: '#c4923a',      // --gold
        },
        ink: '#1c1917',          // sidebar background
        charcoal: '#292524',
        parchment: '#faf9f7',
        cream: '#fdfcfb',
        success: '#22C55E',
        warning: '#F59E0B',
        danger: '#EF4444',
      },
      fontFamily: {
        display: ['Fraunces', 'Georgia', 'serif'],
        serif: ['Instrument Serif', 'Georgia', 'serif'],
        sans: ['Instrument Sans', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'SF Mono', 'Menlo', 'Consolas', 'Liberation Mono', 'monospace'],
      },
      boxShadow: {
        sm: '0 1px 3px rgba(28,25,23,0.06), 0 1px 2px rgba(28,25,23,0.04)',
        md: '0 4px 16px rgba(28,25,23,0.08), 0 2px 6px rgba(28,25,23,0.05)',
        lg: '0 12px 40px rgba(28,25,23,0.12), 0 4px 12px rgba(28,25,23,0.07)',
        gold: '0 2px 8px rgba(196,146,58,0.3), 0 1px 3px rgba(196,146,58,0.2)',
        'gold-hover': '0 4px 14px rgba(196,146,58,0.4)',
      },
    },
  },
  plugins: [],
};
