/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        meow: {
          bg: '#0B1619',
          card: '#112226',
          cardHover: '#162C31',
          border: '#1D373D',
          teal: '#2DD4BF',
          tealDim: '#1A8A7D',
          amber: '#D97706',
        },
      },
    },
  },
  plugins: [],
};
