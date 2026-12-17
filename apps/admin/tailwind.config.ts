import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#FAF7F4',
          100: '#F2EAE1',
          200: '#E2D3C3',
          300: '#CBB49B',
          400: '#AC8968',
          500: '#93785B',
          600: '#865D36',
          700: '#6F4C2B',
          800: '#553B23',
          900: '#3E362E',
          950: '#2A241F',
        },
      },
    },
  },
  plugins: [],
};

export default config;
