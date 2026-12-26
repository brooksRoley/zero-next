const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]
const ramp = (name) => Object.fromEntries(STEPS.map((n) => [n, `rgb(var(--${name}-${n}) / <alpha-value>)`]))

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx}',
    './src/components/**/*.{js,ts,jsx,tsx}',
    './src/app/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // Ink & Brass (2026-10-23): burnt-blue base, cream and gray text, brass
        // accent. The values live in globals.css as RGB triplets, because a page
        // set in the isometric world swaps the whole ramp for its chapter's.
        ink: ramp('ink'),
        void: {
          50:  '#f5f3ff',
          100: '#ede9fe',
          200: '#ddd6fe',
          300: '#c4b5fd',
          400: '#a78bfa',
          500: '#8b5cf6',
          600: '#7c3aed',
          700: '#6d28d9',
          800: '#5b21b6',
          900: '#4c1d95',
          950: '#2e1065',
        },
        brass: ramp('brass'),
        charcoal: 'rgb(var(--charcoal) / <alpha-value>)',
        clay: { 400: '#C9754F', 500: '#B5643F' },
      },
      // White as text or a hairline means "the strongest thing on the dark", so on a
      // light page it becomes the chapter's ink. White fills stay white.
      textColor: { white: 'rgb(var(--white-text) / <alpha-value>)' },
      borderColor: { white: 'rgb(var(--white-text) / <alpha-value>)' },
      backgroundImage: {
        'br-logo-box': "url('/BRLogoBox.png')",
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-conic':
          'conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(-4px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        heroFade: {
          '0%': { opacity: '0', transform: 'translateY(20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        revealUp: {
          '0%': { opacity: '0', transform: 'translateY(24px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideDown: {
          '0%': { opacity: '0', maxHeight: '0' },
          '100%': { opacity: '1', maxHeight: '400px' },
        },
        glow: {
          '0%, 100%': { boxShadow: '0 0 8px rgba(205,163,95,0.15)' },
          '50%': { boxShadow: '0 0 20px rgba(205,163,95,0.3)' },
        },
        stonePop: {
          '0%': { transform: 'scale(0)', opacity: '0' },
          '60%': { transform: 'scale(1.2)' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
      },
      // Motion vocabulary: the --ease-* / --dur-* variables in globals.css,
      // which mirror EASING and DURATION in src/lib/ui/tactile.js.
      transitionTimingFunction: {
        overshoot: 'var(--ease-overshoot)',
        responsive: 'var(--ease-responsive)',
        weighted: 'var(--ease-weighted)',
        settle: 'var(--ease-settle)',
        exit: 'var(--ease-exit)',
      },
      transitionDuration: {
        tap: 'var(--dur-tap)',
        ui: 'var(--dur-ui)',
        enter: 'var(--dur-enter)',
      },
      animation: {
        fadeIn: 'fadeIn var(--dur-tap) var(--ease-settle)',
        'hero-1': 'heroFade 0.7s var(--ease-settle) 0.1s both',
        'hero-2': 'heroFade 0.7s var(--ease-settle) 0.3s both',
        'hero-3': 'heroFade 0.7s var(--ease-settle) 0.5s both',
        'reveal': 'revealUp var(--dur-enter) var(--ease-settle) both',
        'slide-down': 'slideDown var(--dur-ui) var(--ease-settle) both',
        'glow': 'glow 2s ease-in-out infinite',
        'stone-pop': 'stonePop 0.2s var(--ease-settle) both',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
