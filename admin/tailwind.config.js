/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#6347F5',
          hover: '#5235E8',
          soft: '#EFECFE',
        },
        surface: '#F8F9FC',
        line: '#E5E7EB',
      },
    },
  },
  plugins: [],
};
