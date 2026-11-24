/**
 * App-Gerüst nach dem Portfolio-Stil, mit Anmeldung.
 */

import { useEffect, useState } from 'react';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import AuthPage from './pages/AuthPage';
import StartPage from './pages/StartPage';
import TabellePage from './pages/TabellePage';
import SpielePage from './pages/SpielePage';
import SpielPage from './pages/SpielPage';
import NewsPage from './pages/NewsPage';
import ArtikelPage from './pages/ArtikelPage';
import EinstellungenPage from './pages/EinstellungenPage';
import SpielerPage from './pages/SpielerPage';
import VereinPage from './pages/VereinPage';
import DuellPage from './pages/DuellPage';
import TrainerPage from './pages/TrainerPage';
import { api, holeToken, setzeToken, LIGA_LABEL, type Konto } from './lib/api';

const NAV = [
  { id: 'start', label: 'Start' },
  { id: 'tabelle', label: 'Tabelle' },
  { id: 'spiele', label: 'Spiele' },
  { id: 'news', label: 'News' },
  { id: 'einstellungen', label: 'Einstellungen' },
];

const ID_ZU_PFAD: Record<string, string> = {
  start: '/', tabelle: '/tabelle', spiele: '/spiele', news: '/news', einstellungen: '/einstellungen',
};

function pfadZuId(p: string): string {
  if (p === '/') return 'start';
  if (p.startsWith('/tabelle')) return 'tabelle';
  if (p.startsWith('/spiele')) return 'spiele';
  if (p.startsWith('/news') || p.startsWith('/artikel')) return 'news';
  if (p.startsWith('/einstellungen')) return 'einstellungen';
  return 'start';
}

function startTheme(): 'light' | 'dark' {
  const g = localStorage.getItem('icehockey.theme');
  return g === 'light' || g === 'dark' ? g : 'dark';
}

export default function App() {
  const navigate = useNavigate();
  const ort = useLocation();
  const [theme, setTheme] = useState<'light' | 'dark'>(startTheme);
  const [konto, setKonto] = useState<Konto | null>(null);
  const [pruefeKonto, setPruefeKonto] = useState(true);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('icehockey.theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!holeToken()) {
      setPruefeKonto(false);
      return;
    }
    api
      .ich()
      .then((r) => setKonto(r.konto))
      .catch(() => setzeToken(null))
      .finally(() => setPruefeKonto(false));
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [ort.pathname]);

  if (pruefeKonto) {
    return <p className="p-10 text-center text-sm text-muted">Einen Moment …</p>;
  }

  if (!konto) {
    return <AuthPage onAngemeldet={(k) => { setKonto(k); navigate('/'); }} />;
  }

  const vereinKuerzel = konto.verein_name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <AppShell
      name="Icehockey"
      subtitle={`${LIGA_LABEL[konto.liga] ?? konto.liga} · ${konto.verein_name}`}
      mark={<span className="text-[12px] font-semibold">{vereinKuerzel}</span>}
      items={NAV}
      active={pfadZuId(ort.pathname)}
      onNavigate={(id) => navigate(ID_ZU_PFAD[id] ?? '/')}
      theme={theme}
      onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
    >
      <Routes>
        <Route path="/" element={<StartPage konto={konto} />} />
        <Route path="/tabelle" element={<TabellePage konto={konto} />} />
        <Route path="/spiele" element={<SpielePage konto={konto} />} />
        <Route path="/news" element={<NewsPage konto={konto} />} />
        <Route path="/artikel" element={<ArtikelPage konto={konto} />} />
        <Route path="/einstellungen" element={<EinstellungenPage konto={konto} onKonto={setKonto} />} />
        <Route path="/spiel/:id" element={<SpielPage konto={konto} />} />
        <Route path="/spieler/:slug" element={<SpielerPage konto={konto} />} />
        <Route path="/verein/:name" element={<VereinPage konto={konto} />} />
        <Route path="/duell/:heim/:gast" element={<DuellPage konto={konto} />} />
        <Route path="/trainer/:name" element={<TrainerPage konto={konto} />} />
      </Routes>
    </AppShell>
  );
}
