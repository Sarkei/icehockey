/**
 * Anmelde- und Registrierungsseite.
 *
 * Nach layout.md: zentrierte Karte auf ruhigem Grund, Marke oben, ein Titel in
 * Serif, ein Satz darunter, Felder, ein Knopf über die volle Breite.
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
      <div className="w-full max-w-[420px]">
        {/* Marke */}
        <div className="mb-7 flex flex-col items-center gap-3">
          <span className="app-brand__mark" aria-hidden="true">
            <PuckMark size={24} />
          </span>
          <div className="text-center">
            <p className="font-serif text-lg leading-tight">Icehockey</p>
            <p className="text-[11px] uppercase tracking-[0.14em] text-muted">
              DEL2 · DEL · NHL
            </p>
          </div>
        </div>

        <div className="app-card">
          <h1 className="font-serif text-2xl leading-tight">
            {modus === 'anmelden' ? 'Willkommen zurück' : 'Konto anlegen'}
          </h1>
          <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
            {modus === 'anmelden'
              ? 'Melde dich an, um deinen Verein, die Tabelle und alle Meldungen zu sehen.'
              : 'Ein Konto reicht — Lieblingsverein und Benachrichtigungen stellst du danach ein.'}
          </p>

          <form onSubmit={absenden} className="mt-5 space-y-3">
            {modus === 'registrieren' && (
              <label className="block">
                <span className="app-label">Name</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Wie sollen wir dich nennen?"
                  className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm outline-none focus:border-accent"
                />
              </label>
            )}

            <label className="block">
              <span className="app-label">E-Mail</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@beispiel.de"
                autoComplete="email"
                className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm outline-none focus:border-accent"
              />
            </label>

            <label className="block">
              <span className="app-label">Passwort</span>
              <input
                type="password"
                required
                minLength={8}
                value={passwort}
                onChange={(e) => setPasswort(e.target.value)}
                placeholder="mindestens 8 Zeichen"
                autoComplete={modus === 'registrieren' ? 'new-password' : 'current-password'}
                className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm outline-none focus:border-accent"
              />
            </label>

            {fehler && (
              <p className="rounded-xl bg-danger-soft px-3 py-2 text-[11.5px] font-medium text-danger">
                {fehler}
              </p>
            )}

            <button
              type="submit"
              disabled={laeuft}
              className="w-full rounded-full bg-accent px-5 py-3 text-sm font-semibold text-on-accent disabled:opacity-50"
            >
              {laeuft ? 'Einen Moment …' : modus === 'anmelden' ? 'Anmelden' : 'Konto anlegen'}
            </button>
          </form>

          <p className="mt-4 text-center text-[11.5px] text-muted">
            {modus === 'anmelden' ? 'Noch kein Konto?' : 'Schon dabei?'}{' '}
            <button
              type="button"
              onClick={() => {
                setModus(modus === 'anmelden' ? 'registrieren' : 'anmelden');
                setFehler(null);
              }}
              className="font-semibold text-accent"
            >
              {modus === 'anmelden' ? 'Jetzt anlegen' : 'Anmelden'}
            </button>
          </p>
        </div>

        <p className="mt-5 text-center text-[11px] leading-relaxed text-muted">
          Daten von del-2.org, penny-del.org und nhl.com
        </p>
      </div>
    </div>
  );
}
