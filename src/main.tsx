import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import { holeToken, setzeToken } from './lib/api';
import './styles/tokens.css';
import './styles/kit.css';
import './index.css';
import './spiel.css';
import './duell.css';
import './trainer.css';
import './spieler.css';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

/**
 * Demo-Zugang: auf `demo-*`-Domains und mit `?demo=1` wird das Beispielkonto
 * angemeldet, damit die Portfolio-Vorschau ohne Registrierung hineinsehen kann.
 * Der Merker in der Sitzung verhindert eine Schleife, falls der Server ablehnt.
 */
async function starteDemo(): Promise<void> {
  const host = window.location.hostname.toLowerCase();
  const willDemo =
    host.startsWith('demo-') ||
    host.startsWith('demo.') ||
    new URLSearchParams(window.location.search).get('demo') === '1';
  if (!willDemo || holeToken() || sessionStorage.getItem('icehockey.demoVersucht')) return;
  sessionStorage.setItem('icehockey.demoVersucht', '1');
  try {
    const r = await fetch('/api/konto/demo?demo=1');
    if (!r.ok) return;
    const d = (await r.json()) as { token?: string };
    if (!d.token) return;
    setzeToken(d.token);
    window.location.replace(window.location.pathname + window.location.hash);
  } catch {
    /* ohne Demo weiter — dann erscheint die normale Anmeldung */
  }
}

async function start(): Promise<void> {
  await starteDemo();
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <HashRouter>
        <App />
      </HashRouter>
    </StrictMode>,
  );
}

void start();
