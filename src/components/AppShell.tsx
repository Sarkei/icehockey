/**
 * Rahmen der App: Schiene ab 1024 px, klebende Kopfzeile mobil, schwebende
 * Glas-Leiste unten. Erwartet `styles/tokens.css` und `styles/kit.css`.
 *
 * Die Navigation ist bewusst flach: fünf Ziele, keine Burger-Liste. Alles
 * Weitere (Konto, Themen, Abmelden) liegt in der Schiene bzw. im Profil-Tab.
 */

import type { ReactNode } from 'react';

export type NavItem = { id: string; label: string; icon: ReactNode };

export function AppShell({
  name,
  subtitle,
  mark,
  items,
  active,
  onNavigate,
  theme,
  onToggleTheme,
  children,
}: {
  name: string;
  subtitle: string;
  mark?: ReactNode;
  items: NavItem[];
  active: string;
  onNavigate: (id: string) => void;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  children: ReactNode;
}) {
  const themenKnopf = onToggleTheme ? (
    <button
      className="topbar-btn"
      onClick={onToggleTheme}
      aria-label={theme === 'dark' ? 'Helles Design' : 'Dunkles Design'}
      title={theme === 'dark' ? 'Helles Design' : 'Dunkles Design'}
    >
      {theme === 'dark' ? <Sonne /> : <Mond />}
    </button>
  ) : null;

  return (
    <div className="app">
      <aside className="app-rail">
        <button className="rail-brand" onClick={() => onNavigate(items[0]?.id ?? '')}>
          <span className="rail-brand__mark">{mark}</span>
          <span>
            <span className="rail-brand__name">{name}</span>
            <span className="rail-brand__claim">{subtitle}</span>
          </span>
        </button>

        <nav className="rail-nav" aria-label="Hauptnavigation">
          <span className="rail-nav__label">Liga</span>
          {items.map((item) => (
            <button
              key={item.id}
              className={`rail-item${item.id === active ? ' is-active' : ''}`}
              onClick={() => onNavigate(item.id)}
              aria-current={item.id === active ? 'page' : undefined}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>

        <div className="rail-fuss">
          {onToggleTheme ? (
            <button className="rail-item" onClick={onToggleTheme}>
              {theme === 'dark' ? <Sonne /> : <Mond />}
              {theme === 'dark' ? 'Helles Design' : 'Dunkles Design'}
            </button>
          ) : null}
        </div>
      </aside>

      <div className="app-main">
        <header className="app-topbar">
          <button className="topbar-brand" onClick={() => onNavigate(items[0]?.id ?? '')}>
            <span className="topbar-brand__mark">{mark}</span>
            <span style={{ minWidth: 0 }}>
              <span className="topbar-brand__name">{name}</span>
              <span className="topbar-brand__sub">{subtitle}</span>
            </span>
          </button>
          <div className="topbar-actions">{themenKnopf}</div>
        </header>

        <main className="shell-page">
          <div className="app-container">{children}</div>
        </main>

        <nav className="app-tabbar" aria-label="Hauptnavigation">
          <div className="app-tabbar__row" style={{ ['--ziele' as string]: String(items.length) }}>
            {items.map((item) => (
              <button
                key={item.id}
                className={`app-tabbar__item${item.id === active ? ' is-active' : ''}`}
                onClick={() => onNavigate(item.id)}
                aria-current={item.id === active ? 'page' : undefined}
              >
                <span className="app-tabbar__icon">{item.icon}</span>
                <span className="app-tabbar__text">{item.label}</span>
              </button>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}

function Sonne() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

function Mond() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z" />
    </svg>
  );
}
