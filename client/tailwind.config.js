/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        reuse: {
          black: '#1E241C',
          olive: '#2F3A2B',
          'olive-hover': '#232C20',
          lime: '#C5F36A',
          'lime-vivid': '#8CE832',
          'lime-hover': '#b4e84f',
          white: '#FFFFFF',
          canvas: '#EFF3E7',
          surface: '#F3F5EE',
          tile: '#ECEDE7',
          gray: '#6E7469',
          border: '#E1E6D8',
          heart: '#E93D6B',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
        brand: ['Fraunces', 'Georgia', 'serif'],
      },
      boxShadow: {
        card: '0 6px 24px rgba(30, 36, 28, 0.05)',
        'card-hover': '0 16px 36px rgba(30, 36, 28, 0.10)',
      },
    },
  },
  plugins: [],
};
