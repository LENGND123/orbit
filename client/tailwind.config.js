export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'selector',
  theme: {
    extend: {
      colors: Object.fromEntries(
        ['canvas', 'surface', 'ink', 'muted', 'line', 'accent'].map((name) => [
          name,
          `var(--${name})`,
        ]),
      ),
      spacing: Object.fromEntries(
        [1, 2, 3, 4, 6, 8, 12, 16, 24].map((unit) => [unit, `${unit / 4}rem`]),
      ),
      borderRadius: { sm: 'var(--radius-sm)', DEFAULT: 'var(--radius-md)', lg: 'var(--radius-lg)' },
      boxShadow: { card: 'var(--shadow-card)', overlay: 'var(--shadow-overlay)' },
      fontFamily: {
        display: ['Bricolage Grotesque', 'Georgia', 'serif'],
        sans: ['DM Sans', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        display: 'var(--type-display)',
        title: 'var(--type-title)',
        meta: 'var(--type-meta)',
      },
    },
  },
};
