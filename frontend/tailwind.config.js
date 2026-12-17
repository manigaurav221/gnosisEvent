/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#0a0b0e',
        dossier: '#111319',
        slatecard: '#171a23',
        raven: {
          accent: '#38bdf8',
          amber: '#f59e0b',
          crimson: '#ef4444',
          emerald: '#10b981',
        },
      },
      fontFamily: {
        mono: ['"JetBrains Mono"', '"Courier New"', 'monospace'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
