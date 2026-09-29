/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Poppins', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Poppins', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#f3f1fa',
          100: '#e7e3f5',
          200: '#cfc7ec',
          300: '#afa2dd',
          400: '#8c7cc9',
          500: '#6b58b5',
          600: '#5a479f',
          700: '#4a3a86',
        },
        // Kept as a near-brand shade so legacy brand→accent gradients read as solid purple.
        accent: {
          400: '#7a68c0',
          500: '#5f4ca6',
          600: '#4a3a86',
        },
        // Dashboard category colors, taken from the design mock.
        dash: {
          coral: '#f07470',
          purple: '#6b58b5',
          amber: '#d9a000',
          'amber-soft': '#f5b90f',
          green: '#2f9e50',
          'green-soft': '#34b35a',
          page: '#f3f4f9',
        },
      },
      boxShadow: {
        pop: '0 4px 12px -4px rgba(74, 58, 134, 0.35)',
        card: '0 1px 3px rgba(16, 24, 40, 0.06), 0 1px 2px rgba(16, 24, 40, 0.04)',
      },
      keyframes: {
        pop: {
          '0%': { transform: 'scale(0.96)', opacity: '0' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        floaty: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' },
        },
      },
      animation: {
        pop: 'pop 0.25s ease-out',
        floaty: 'floaty 3s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
