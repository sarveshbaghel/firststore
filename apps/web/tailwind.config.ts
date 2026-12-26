import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        primary: 'var(--color-primary)',
        'primary-dark': 'var(--color-primary-dark)',
        accent: 'var(--color-accent)',
        background: 'var(--color-background)',
        surface: 'var(--color-surface)',
        'text-primary': 'var(--color-text-primary)',
        'text-secondary': 'var(--color-text-secondary)',
        border: 'var(--color-border)',
        espresso: {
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
        brand: {
          50: '#ECFDF5',
          100: '#D1FAE5',
          200: '#A7F3D0',
          300: '#6EE7B7',
          400: '#34D399',
          500: '#10B981',
          600: '#1F7A4D',
          700: '#165B39',
          800: '#11472D',
          900: '#1F2937',
        },
      },
    },
  },
  plugins: [],
};

export default config;
