/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        coconut: {
          bg: '#0c0f14',
          surface: '#141923',
          card: '#1a2130',
          border: '#273145',
          accent: '#38bdf8',
          palm: '#10b981',
          warm: '#f59e0b'
        }
      }
    }
  },
  plugins: []
};
