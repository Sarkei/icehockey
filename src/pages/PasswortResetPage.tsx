/**
 * Neues Passwort setzen — Ziel des Links aus der Reset-Mail.
 *
 * Die Seite läuft ohne Anmeldung und außerhalb der App-Hülle, weil sie auch
 * aufgerufen wird, wenn die Sitzung längst abgelaufen ist. Sie prüft den Token
 * beim Öffnen, damit ein alter Link sofort als solcher erkennbar ist, statt erst
 * nach dem Ausfüllen zu scheitern.
 */

import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { PuckMark } from '../components/PuckMark';

type Lage = 'pruefen' | 'gueltig' | 'ungueltig' | 'fertig';

export default function PasswortResetPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') ?? '';

  const [lage, setLage] = useState<Lage>(token ? 'pruefen' : 'ungueltig');
  const [passwort, setPasswort] = useState('');
  const [wiederholung, setWiederholung] = useState('');
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);

  useEffect(() => {
    if (!token) return;
    let abgemeldet = false;
    api
      .passwortResetPruefen(token)
      .then((r) => {
        if (!abgemeldet) setLage(r.gueltig ? 'gueltig' : 'ungueltig');
      })
      .catch(() => {
        if (!abgemeldet) setLage('ungueltig');
      });
    return () => {
      abgemeldet = true;
    };
  }, [token]);

  const absenden = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setFehler(null);
    if (passwort.length < 8) {
      setFehler('Das Passwort braucht mindestens 8 Zeichen.');
      return;
    }
    if (passwort !== wiederholung) {
      setFehler('Die beiden Passwörter stimmen nicht überein.');
      return;
    }
    setLaeuft(true);
    try {
      await api.passwortReset(token, passwort);
      setLage('fertig');
    } catch (e) {
      setFehler(e instanceof Error ? e.message : 'Das Passwort konnte nicht gespeichert werden.');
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
          {lage === 'pruefen' && (
            <>
              <h1 className="app-title" style={{ fontSize: 24 }}>Link wird geprüft</h1>
              <div className="stapel" style={{ marginTop: 16, gap: 10 }} aria-hidden="true">
                <div className="skelett" style={{ height: 14, width: '70%' }} />
                <div className="skelett" style={{ height: 42, marginTop: 8 }} />
                <div className="skelett" style={{ height: 42 }} />
                <div className="skelett" style={{ height: 40, marginTop: 8 }} />
              </div>
            </>
          )}

          {lage === 'ungueltig' && (
            <>
              <h1 className="app-title" style={{ fontSize: 24 }}>Link nicht mehr gültig</h1>
              <p className="app-lede" style={{ marginTop: 6 }}>
                Der Link ist abgelaufen oder wurde schon benutzt. Fordere auf der Anmeldeseite einen
                neuen an — er gilt eine Stunde.
              </p>
              <button
                type="button"
                className="app-btn"
                style={{ width: '100%', marginTop: 18 }}
                onClick={() => navigate('/')}
              >
                Zur Anmeldung
              </button>
            </>
          )}

          {lage === 'gueltig' && (
            <>
              <h1 className="app-title" style={{ fontSize: 24 }}>Neues Passwort</h1>
              <p className="app-lede" style={{ marginTop: 6 }}>
                Wähle ein Passwort mit mindestens 8 Zeichen. Danach kannst du dich sofort anmelden.
              </p>
              <form onSubmit={absenden} className="stapel" style={{ marginTop: 18, gap: 12 }}>
                <label className="app-feld">
                  <span className="app-label">Neues Passwort</span>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={passwort}
                    onChange={(e) => setPasswort(e.target.value)}
                    placeholder="mindestens 8 Zeichen"
                    autoComplete="new-password"
                    className="app-input"
                  />
                </label>
                <label className="app-feld">
                  <span className="app-label">Passwort wiederholen</span>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={wiederholung}
                    onChange={(e) => setWiederholung(e.target.value)}
                    placeholder="noch einmal eingeben"
                    autoComplete="new-password"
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
                  {laeuft ? 'Einen Moment …' : 'Passwort speichern'}
                </button>
              </form>
            </>
          )}

          {lage === 'fertig' && (
            <>
              <h1 className="app-title" style={{ fontSize: 24 }}>Passwort gesetzt</h1>
              <p className="app-lede" style={{ marginTop: 6 }}>
                Dein neues Passwort ist gespeichert. Melde dich jetzt an.
              </p>
              <button
                type="button"
                className="app-btn"
                style={{ width: '100%', marginTop: 18 }}
                onClick={() => navigate('/')}
              >
                Zur Anmeldung
              </button>
            </>
          )}
        </div>

        <p className="leise" style={{ marginTop: 20, textAlign: 'center', fontSize: 11 }}>
          Daten von del-2.org, penny-del.org und nhl.com
        </p>
      </div>
    </div>
  );
}
