/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        bangers: ['Bangers', 'cursive'],
        cairo: ['Cairo', 'sans-serif'],
      },
      colors: {
        manga: {
          red: '#e62020',
          yellow: '#ffd700',
          ink: '#111111',
          panel: '#f7f7f7',
          gutter: '#e8e8e8',
        },
      },
      letterSpacing: {
        manga: '0.04em',
        wide: '0.08em',
        widest: '0.16em',
      },
    },
  },
  plugins: [],
};
