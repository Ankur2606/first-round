/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#F7F6F2',
        surface: '#FFFFFF',
        ink: '#15171C',
        muted: '#6C7076',
        line: '#E5E2DA',
        brand: '#1D4B3C',
        brandsoft: '#E8F0EB',
        strong: '#1C7A4D',
        maybe: '#A86A15',
        no: '#9C3B2E',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        serif: ['Fraunces', 'Georgia', 'serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(20,23,28,0.04), 0 8px 24px rgba(20,23,28,0.04)',
      },
    },
  },
  plugins: [],
}
