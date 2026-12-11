/**
 * Anmelden und Registrieren.
 *
 * Ruhige Fläche mit Eis-Verlauf, Marke oben, eine Karte, ein Knopf über die
 * volle Breite. Auf dem Handy oben ausgerichtet (100dvh), damit die Felder
 * nicht unter die Tastatur rutschen.
 */

import { useState } from 'react';
import { api, setzeToken, type Konto } from '../lib/api';
import { PuckMark } from '../components/PuckMark';

export default function AuthPage({ onAngemeldet }: { onAngemeldet: (k: Konto) => void }) {
  const [modus, setModus] = useState<'anmelden' | 'registrieren'>('anmelden');
  const [email, setEmail] = useState('');
  const [passwort, setPasswort] = useState('');
  const [name, setName] = useState('');
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);

  const absenden = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setLaeuft(true);
    setFehler(null);
    try {
      const r =
        modus === 'registrieren'
          ? await api.registrieren(email, passwort, name)
          : await api.anmelden(email, passwort);
      setzeToken(r.token);
      onAngemeldet(r.konto);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : 'Anmeldung fehlgeschlagen.');
    } finally {
      setLaeuft(false);
    }
  };

  return (
    <div className="auth-seite">
      <div className="auth-karte">
        <div className="auth-marke">
          <span className="auth-marke__zeichen" aria-hidden="true">
            <PuckMark size={26} />
          </span>
          <div>
            <p className="auth-marke__name">Eishockey</p>
            <p className="app-label" style={{ marginTop: 2 }}>DEL2 · DEL · NHL</p>
          </div>
        </div>

        <div className="app-card" style={{ padding: 22 }}>
          <h1 className="app-title" style={{ fontSize: 24 }}>
            {modus === 'anmelden' ? 'Willkommen zurück' : 'Konto anlegen'}
          </h1>
          <p className="app-lede" style={{ marginTop: 6 }}>
            {modus === 'anmelden'
              ? 'Melde dich an, um deinen Verein, die Tabelle und alle Meldungen zu sehen.'
              : 'Ein Konto reicht — Lieblingsverein und Benachrichtigungen stellst du danach ein.'}
          </p>

          <form onSubmit={absenden} className="stapel" style={{ marginTop: 18, gap: 12 }}>
            {modus === 'registrieren' && (
              <label className="app-feld">
                <span className="app-label">Name</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Wie sollen wir dich nennen?"
                  className="app-input"
                  autoComplete="name"
                />
              </label>
            )}

            <label className="app-feld">
              <span className="app-label">E-Mail</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@beispiel.de"
                autoComplete="email"
                className="app-input"
              />
            </label>

            <label className="app-feld">
              <span className="app-label">Passwort</span>
              <input
                type="password"
                required
                minLength={8}
                value={passwort}
                onChange={(e) => setPasswort(e.target.value)}
                placeholder="mindestens 8 Zeichen"
                autoComplete={modus === 'registrieren' ? 'new-password' : 'current-password'}
                className="app-input"
              />
            </label>

            {fehler && (
              <p
                role="alert"
                style={{
                  margin: 0, padding: '9px 12px', borderRadius: 'var(--radius-sm)',
                  background: 'var(--danger-soft)', color: 'var(--danger)', fontSize: 12, fontWeight: 500,
                }}
              >
                {fehler}
              </p>
            )}

            <button type="submit" disabled={laeuft} className="app-btn" style={{ width: '100%' }}>
              {laeuft ? 'Einen Moment …' : modus === 'anmelden' ? 'Anmelden' : 'Konto anlegen'}
            </button>
          </form>

          <p className="leise" style={{ margin: '16px 0 0', textAlign: 'center', fontSize: 12 }}>
            {modus === 'anmelden' ? 'Noch kein Konto?' : 'Schon dabei?'}{' '}
            <button
              type="button"
              onClick={() => {
                setModus(modus === 'anmelden' ? 'registrieren' : 'anmelden');
                setFehler(null);
              }}
              style={{ background: 'none', border: 0, padding: 0, color: 'var(--accent)', font: 'inherit', fontWeight: 600, cursor: 'pointer' }}
            >
              {modus === 'anmelden' ? 'Jetzt anlegen' : 'Anmelden'}
            </button>
          </p>
        </div>

        <p className="leise" style={{ marginTop: 20, textAlign: 'center', fontSize: 11 }}>
          Daten von del-2.org, penny-del.org und nhl.com
        </p>
      </div>
    </div>
  );
}
