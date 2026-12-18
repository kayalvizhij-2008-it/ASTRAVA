/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#070B14',
        slatepanel: '#0F172A',
        astra: '#00F5D4',
        warn: '#F59E0B',
        alert: '#EF4444',
      },
      fontFamily: {
        sans: ['ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'Helvetica', 'Arial', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'Liberation Mono', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 24px rgba(0, 245, 212, 0.18)',
        alert: '0 0 28px rgba(239, 68, 68, 0.28)',
      },
      keyframes: {
        pulseAlert: {
          '0%, 100%': { opacity: '1', boxShadow: '0 0 0 0 rgba(239,68,68,0.55)' },
          '50%': { opacity: '0.82', boxShadow: '0 0 0 8px rgba(239,68,68,0)' },
        },
        scan: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(400%)' },
        },
        blink: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.25' },
        },
      },
      animation: {
        pulseAlert: 'pulseAlert 1.1s ease-in-out infinite',
        scan: 'scan 4s linear infinite',
        blink: 'blink 1.2s steps(2, end) infinite',
      },
    },
  },
  plugins: [],
};
