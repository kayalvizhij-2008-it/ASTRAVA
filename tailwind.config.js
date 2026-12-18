/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#FFFFFF',
        slatepanel: '#FAF8FC',
        eggplant: {
          DEFAULT: '#3B0D5E',
          deep: '#2D0A4E',
          ink: '#1E0735',
          muted: '#5B4B6B',
        },
        astra: '#EC4899',
        pinkpulse: '#DB2777',
        warn: '#F97316',
        alert: '#EA580C',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'Helvetica', 'Arial', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      boxShadow: {
        glow: '0 12px 36px rgba(59, 13, 94, 0.10)',
        alert: '0 10px 28px rgba(249, 115, 22, 0.25)',
      },
      keyframes: {
        pulseAlert: {
          '0%, 100%': { opacity: '1', boxShadow: '0 0 0 0 rgba(249, 115, 22, 0.45)' },
          '50%': { opacity: '0.88', boxShadow: '0 0 0 8px rgba(249, 115, 22, 0)' },
        },
        scan: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(400%)' },
        },
        blink: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.25' },
        },
        floatOrb: {
          '0%, 100%': { transform: 'translate3d(0, 0, 0) scale(1)' },
          '50%': { transform: 'translate3d(24px, -18px, 0) scale(1.06)' },
        },
      },
      animation: {
        pulseAlert: 'pulseAlert 1.2s ease-in-out infinite',
        scan: 'scan 4s linear infinite',
        blink: 'blink 1.2s steps(2, end) infinite',
        floatOrb: 'floatOrb 14s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
