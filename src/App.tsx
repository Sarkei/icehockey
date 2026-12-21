/**
 * App-Gerüst mit Anmeldung und fünf Zielen.
 *
 * Die Navigation ist flach: Start, Tabelle, Spiele, News, Profil. Vereine,
 * Spieler und Trainer erreicht man aus dem Inhalt (Tabelle, Kader, Duell) —
 * sie brauchen keinen eigenen Reiter.
 */

import { useEffect, useState } from 'react';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { PuckMark } from './components/PuckMark';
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
import PasswortResetPage from './pages/PasswortResetPage';
import { api, ApiFehler, holeToken, setzeToken, LIGA_LABEL, type Konto } from './lib/api';
import { setzeVereinsfarben } from './lib/vereinsfarben';
import { useSeitenanfang } from './lib/navigation';

const NAV = [
  { id: 'start', label: 'Start', icon: <IconStart /> },
  { id: 'tabelle', label: 'Tabelle', icon: <IconTabelle /> },
  { id: 'spiele', label: 'Spiele', icon: <IconSpiele /> },
  { id: 'news', label: 'News', icon: <IconNews /> },
  { id: 'einstellungen', label: 'Profil', icon: <IconProfil /> },
];

const ID_ZU_PFAD: Record<string, string> = {
  start: '/', tabelle: '/tabelle', spiele: '/spiele', news: '/news', einstellungen: '/einstellungen',
};

/**
 * Bereich zu einem Pfad. `null` heißt: Detailseite — dort bleibt der zuletzt
 * gewählte Reiter markiert, statt einen falschen zu behaupten. Vorher zeigte
 * `/spieler/:slug` den Reiter „News", obwohl man aus dem Kader kam.
 */
function pfadZuId(p: string): string | null {
  if (p === '/') return 'start';
  if (p === '/tabelle') return 'tabelle';
  if (p === '/spiele') return 'spiele';
  if (p === '/news') return 'news';
  if (p === '/einstellungen') return 'einstellungen';
  if (p.startsWith('/verein') || p.startsWith('/trainer') || p.startsWith('/spieler')) return 'tabelle';
  if (p.startsWith('/spiel/') || p.startsWith('/duell')) return 'spiele';
  if (p.startsWith('/artikel')) return 'news';
  return null;
}

function startTheme(): 'light' | 'dark' {
  const g = localStorage.getItem('icehockey.theme');
  return g === 'light' || g === 'dark' ? g : 'light';
}

export default function App() {
  const navigate = useNavigate();
  const ort = useLocation();
  const [theme, setTheme] = useState<'light' | 'dark'>(startTheme);
  const [konto, setKonto] = useState<Konto | null>(null);
  const [pruefeKonto, setPruefeKonto] = useState(true);
  const [ladeFehler, setLadeFehler] = useState<string | null>(null);
  const [versuchKonto, setVersuchKonto] = useState(0);
  /* Zuletzt geöffneter Reiter — bleibt auf Detailseiten markiert. */
  const [bereich, setBereich] = useState('start');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('icehockey.theme', theme);
  }, [theme]);

  /*
   * Konto prüfen. Ein Netzwerkfehler darf niemanden abmelden — vorher führte
   * jeder Aussetzer zurück zur Anmeldemaske. Nur eine echte Ablehnung (401)
   * löscht das Token; alles andere zeigt einen Fehler mit „Erneut".
   *
   * Die Ablehnung wird am Statuscode erkannt, nicht am Antworttext: der Server
   * schickt „Bitte anmelden.", und geraten wurde auf „nicht angemeldet",
   * „abgelaufen", „ungültig". Wer nach einer Passwort- oder Secret-Änderung ein
   * altes Token hatte, blieb auf dem Fehlerbildschirm hängen statt bei der
   * Anmeldung zu landen.
   */
  useEffect(() => {
    const token = holeToken();
    if (!token) {
      setPruefeKonto(false);
      return;
    }
    api
      .ich()
      .then((r) => { setKonto(r.konto); setLadeFehler(null); })
      .catch((e: unknown) => {
        if (e instanceof ApiFehler && e.istAbmeldung) {
          setzeToken(null);
          setKonto(null);
        } else {
          setLadeFehler(e instanceof Error ? e.message : 'Server nicht erreichbar.');
        }
      })
      .finally(() => setPruefeKonto(false));
  }, [versuchKonto]);

  /*
   * Neue Seiten beginnen oben, „zurück" nicht: dann holt der Browser die alte
   * Scrollposition zurück. Vorher sprang jeder Zurück-Gang an den Anfang.
   */
  useSeitenanfang();

  /*
   * Die Vereinsfarbe ist die zweite Ebene neben dem Eisblau: sie füllt den
   * Hero, die aktive Marke in der Leiste und Etiketten. Sie ersetzt nicht mehr
   * den Akzent der ganzen App — vorher wurde aus jedem Verein ein anderes
   * Programm, und bei Gelb kippte die Lesbarkeit.
   */
  useEffect(() => {
    setzeVereinsfarben(konto?.verein_id ?? null);
  }, [konto?.verein_id]);

  useEffect(() => {
    const id = pfadZuId(ort.pathname);
    if (id) setBereich(id);
  }, [ort.pathname]);

  /*
   * Reset-Seite aus dem Mail-Link: läuft ohne Anmeldung und ohne App-Hülle.
   * Sie steht vor der Kontoprüfung, damit ein abgelaufenes Token nicht erst
   * durch das Anmelde-Skelett muss.
   */
  if (ort.pathname.startsWith('/passwort-zuruecksetzen')) {
    return <PasswortResetPage />;
  }

  if (pruefeKonto) {
    return (
      <div className="app">
        <div className="app-container" style={{ paddingBlock: 80 }}>
          <div className="skelett" style={{ height: 120 }} />
          <div className="skelett" style={{ height: 200, marginTop: 16 }} />
        </div>
      </div>
    );
  }

  if (!konto && ladeFehler) {
    return (
      <div className="auth-seite">
        <div className="auth-karte">
          <div className="fehler" role="alert">
            <strong>Verbindung zum Server gestört</strong>
            <span>{ladeFehler}</span>
            <button
              type="button"
              className="app-btn app-btn--klein"
              onClick={() => { setLadeFehler(null); setPruefeKonto(true); setVersuchKonto((v) => v + 1); }}
            >
              Erneut versuchen
            </button>
            {/* Ausweg aus dem Fehlerbild: Sitzung verwerfen und neu anmelden. */}
            <button
              type="button"
              className="app-btn app-btn--klein app-btn--ghost"
              onClick={() => { setzeToken(null); setKonto(null); setLadeFehler(null); }}
            >
              Neu anmelden
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!konto) {
    return <AuthPage onAngemeldet={(k) => { setKonto(k); navigate('/'); }} />;
  }

  return (
    <AppShell
      name="Eishockey"
      subtitle={`${LIGA_LABEL[konto.liga] ?? konto.liga} · ${konto.verein_name}`}
      mark={<PuckMark size={22} />}
      items={NAV}
      active={pfadZuId(ort.pathname) ?? bereich}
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

/* --- Symbole (24 px, 1,7 Strich) --------------------------------------- */

function IconStart() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V21h5v-6h4v6h5V9.5" />
    </svg>
  );
}

function IconTabelle() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 4h16v16H4z" />
      <path d="M4 10h16M4 15h16M10 4v16" />
    </svg>
  );
}

function IconSpiele() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 3v3M17 3v3" />
      <path d="M4 8h16v13H4z" />
      <path d="M4 12h16" />
    </svg>
  );
}

function IconNews() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 5h12v14H4z" />
      <path d="M16 8h4v9a2 2 0 0 1-2 2h-2" />
      <path d="M7 8h6M7 12h6M7 16h4" />
    </svg>
  );
}

function IconProfil() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </svg>
  );
}
