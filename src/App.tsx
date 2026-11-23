/**
 * App-Gerüst: Kopfzeile, Tab-Leiste, Routing.
 *
 * Bewusst schlank gehalten — sechs Bereiche, keine Untermenüs. Startseite ist
 * der Verein, danach Tabelle, Spiele, News und Einstellungen.
 */

import { useEffect, useState } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { CalendarDays, ListOrdered, Newspaper, Settings, Trophy } from 'lucide-react';
import StartPage from './pages/StartPage';
import TabellePage from './pages/TabellePage';
import SpielePage from './pages/SpielePage';
import NewsPage from './pages/NewsPage';
import EinstellungenPage from './pages/EinstellungenPage';
import SpielPage from './pages/SpielPage';
import { ladeEinstellungen, type Einstellungen } from './lib/api';

export type AppKontext = {
  einstellungen: Einstellungen;
  setEinstellungen: (e: Einstellungen) => void;
};

const TABS = [
  { pfad: '/', label: 'Start', icon: Trophy },
  { pfad: '/tabelle', label: 'Tabelle', icon: ListOrdered },
  { pfad: '/spiele', label: 'Spiele', icon: CalendarDays },
  { pfad: '/news', label: 'News', icon: Newspaper },
  { pfad: '/einstellungen', label: 'Mehr', icon: Settings },
];

export default function App() {
  const [einstellungen, setEinstellungen] = useState<Einstellungen>(() => ladeEinstellungen());
  const ort = useLocation();

  // Beim Wechsel nach oben scrollen, wie in jeder App.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [ort.pathname]);

  return (
    <div className="min-h-screen pb-20">
      {/* Kopfzeile */}
      <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-[var(--surface)]/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--on-accent)]">
            <Trophy size={17} />
          </span>
          <div className="min-w-0">
            <p className="text-[15px] font-semibold leading-none">Icehockey</p>
            <p className="truncate text-[11px] text-[var(--muted)]">
              {einstellungen.vereinName || 'Eishockey'} · {einstellungen.liga.toUpperCase()}
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-4">
        <Routes>
          <Route path="/" element={<StartPage />} />
          <Route path="/tabelle" element={<TabellePage />} />
          <Route path="/spiele" element={<SpielePage />} />
          <Route path="/spiel/:id" element={<SpielPage />} />
          <Route path="/news" element={<NewsPage />} />
          <Route path="/einstellungen" element={<EinstellungenPage />} />
        </Routes>
      </main>

      {/* Tab-Leiste unten */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--line)] bg-[var(--surface)]/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl">
          {TABS.map(({ pfad, label, icon: Icon }) => {
            const aktiv = pfad === '/' ? ort.pathname === '/' : ort.pathname.startsWith(pfad);
            return (
              <Link
                key={pfad}
                to={pfad}
                className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-semibold transition ${
                  aktiv ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
                }`}
              >
                <Icon size={18} />
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
