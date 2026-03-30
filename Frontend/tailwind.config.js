/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: '#14151b', // Main background very dark blue/black
        card: '#1a1b23', // Card background 
        panel: '#20222c', // Panel or inputs background
        accent: '#1f6feb', // Blue accent
        accentHover: '#388bfd',
        textMain: '#c9d1d9',
        textMuted: '#8b949e',
        success: '#238636',
        successBg: '#11341c',
        danger: '#da3633',
        dangerBg: '#441416',
        warning: '#d29922',
        warningBg: '#423315',
        border: '#30363d',
      }
    },
  },
  plugins: [],
}
