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
  const [modus, setModus] = useState<'anmelden' | 'registrieren' | 'vergessen'>('anmelden');
  const [email, setEmail] = useState('');
  const [passwort, setPasswort] = useState('');
  const [name, setName] = useState('');
  const [fehler, setFehler] = useState<string | null>(null);
  const [hinweis, setHinweis] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);

  const absenden = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setLaeuft(true);
    setFehler(null);
    setHinweis(null);
    try {
      if (modus === 'vergessen') {
        const r = await api.passwortVergessen(email);
        setHinweis(r.meldung);
        return;
      }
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

  const wechsle = (neu: 'anmelden' | 'registrieren' | 'vergessen') => {
    setModus(neu);
    setFehler(null);
    setHinweis(null);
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
            {modus === 'anmelden' ? 'Willkommen zurück' : modus === 'registrieren' ? 'Konto anlegen' : 'Passwort zurücksetzen'}
          </h1>
          <p className="app-lede" style={{ marginTop: 6 }}>
            {modus === 'anmelden'
              ? 'Melde dich an, um deinen Verein, die Tabelle und alle Meldungen zu sehen.'
              : modus === 'registrieren'
                ? 'Ein Konto reicht — Lieblingsverein und Benachrichtigungen stellst du danach ein.'
                : 'Gib deine E-Mail an — wir schicken dir einen Link, mit dem du ein neues Passwort setzt.'}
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

            {modus !== 'vergessen' && (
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
            )}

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

            {hinweis && (
              <p
                role="status"
                style={{
                  margin: 0, padding: '9px 12px', borderRadius: 'var(--radius-sm)',
                  background: 'var(--surface-2)', color: 'var(--text)', fontSize: 12, fontWeight: 500,
                }}
              >
                {hinweis}
              </p>
            )}

            <button type="submit" disabled={laeuft} className="app-btn" style={{ width: '100%' }}>
              {laeuft
                ? 'Einen Moment …'
                : modus === 'anmelden'
                  ? 'Anmelden'
                  : modus === 'registrieren'
                    ? 'Konto anlegen'
                    : 'Link schicken'}
            </button>
          </form>

          {modus === 'anmelden' && (
            <p className="leise" style={{ margin: '12px 0 0', textAlign: 'center', fontSize: 12 }}>
              <button
                type="button"
                onClick={() => wechsle('vergessen')}
                style={{ background: 'none', border: 0, padding: 0, color: 'var(--accent)', font: 'inherit', fontWeight: 600, cursor: 'pointer' }}
              >
                Passwort vergessen?
              </button>
            </p>
          )}

          <p className="leise" style={{ margin: '16px 0 0', textAlign: 'center', fontSize: 12 }}>
            {modus === 'anmelden' && (
              <>
                Noch kein Konto?{' '}
                <button
                  type="button"
                  onClick={() => wechsle('registrieren')}
                  style={{ background: 'none', border: 0, padding: 0, color: 'var(--accent)', font: 'inherit', fontWeight: 600, cursor: 'pointer' }}
                >
                  Jetzt anlegen
                </button>
              </>
            )}
            {modus === 'registrieren' && (
              <>
                Schon dabei?{' '}
                <button
                  type="button"
                  onClick={() => wechsle('anmelden')}
                  style={{ background: 'none', border: 0, padding: 0, color: 'var(--accent)', font: 'inherit', fontWeight: 600, cursor: 'pointer' }}
                >
                  Anmelden
                </button>
              </>
            )}
            {modus === 'vergessen' && (
              <button
                type="button"
                onClick={() => wechsle('anmelden')}
                style={{ background: 'none', border: 0, padding: 0, color: 'var(--accent)', font: 'inherit', fontWeight: 600, cursor: 'pointer' }}
              >
                Zurück zur Anmeldung
              </button>
            )}
          </p>
        </div>

        <p className="leise" style={{ marginTop: 20, textAlign: 'center', fontSize: 11 }}>
          Daten von del-2.org, penny-del.org und nhl.com
        </p>
      </div>
    </div>
  );
}
