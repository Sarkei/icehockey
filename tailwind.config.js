/**
 * Tailwind-Konfiguration.
 *
 * **Wichtig:** Die Farben der App stehen in `src/theme.css` als CSS-Variablen
 * (`--accent`, `--surface`, `--ink` …), damit hell/dunkel umschaltbar bleibt.
 * Tailwind kennt diese Namen aber nicht von selbst — ohne die Zuordnung unten
 * erzeugt `bg-accent` keine Regel und der Klassenname bleibt wirkungslos.
 *
 * Genau das war der Fall: Der ausgewählte Tab hatte `bg-accent text-on-accent`,
 * im Browser kam aber `background: transparent` an — aktiver und inaktiver Tab
 * sahen identisch aus. Dasselbe galt für `bg-surface-2`, `text-muted`,
 * `border-line` und alle anderen Stellen der App.
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        surface: 'var(--surface)',
        'surface-2': 'var(--surface-2)',
        'surface-3': 'var(--surface-3)',
        ink: 'var(--ink)',
        muted: 'var(--muted)',
        placeholder: 'var(--placeholder)',
        line: 'var(--line)',
        'line-strong': 'var(--line-strong)',
        accent: 'var(--accent)',
        'accent-hover': 'var(--accent-hover)',
        'accent-soft': 'var(--accent-soft)',
        'accent-ink': 'var(--accent-ink)',
        'on-accent': 'var(--on-accent)',
        danger: 'var(--danger)',
        'danger-soft': 'var(--danger-soft)',
        warn: 'var(--warn)',
        'warn-soft': 'var(--warn-soft)',
        success: 'var(--success)',
        'success-soft': 'var(--success-soft)',
      },
      borderColor: {
        DEFAULT: 'var(--line)',
      },
    },
  },
  plugins: [],
};
