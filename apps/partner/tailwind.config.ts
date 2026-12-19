import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        primary: '#1F7A4D',
        'primary-dark': '#165B39',
        accent: '#F5A623',
        background: '#FAF7F4',
        surface: '#FFFFFF',
        'text-primary': '#1F2937',
        'text-secondary': '#4B5563',
        border: '#E5E7EB',
      },
    },
  },
  plugins: [],
};

export default config;
