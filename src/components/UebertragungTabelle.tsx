import { ExternalLink, Tv } from 'lucide-react';
import { UEBERTRAGUNGEN, type Liga } from '../lib/uebertragung';

/**
 * Tabelle „Wo läuft das Spiel": Anbieter, was man bekommt, Preis.
 *
 * Steht auf jeder Spiel-Detailseite. Die Werte kommen aus
 * `src/lib/uebertragung.ts` — dort sind Quellen und Stand vermerkt.
 */
export function UebertragungTabelle({
  liga,
  zustand,
}: {
  liga: Liga;
  datum?: string | null;
  zustand?: 'geplant' | 'live' | 'beendet';
}) {
  const eintraege = UEBERTRAGUNGEN[liga] ?? [];
  if (!eintraege.length) return null;

  return (
    <section className="app-card" style={{ padding: 0, overflow: 'hidden' }}>
      <div className="zeile" style={{ gap: 8, padding: '12px 16px', borderBottom: '1px solid var(--line)' }}>
        <Tv size={16} style={{ color: 'var(--accent)' }} />
        <h2 className="app-card__title">Wo läuft das Spiel</h2>
        {zustand === 'live' && <span className="app-badge app-badge--live" style={{ marginLeft: 'auto' }}>läuft jetzt</span>}
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table className="app-tabelle">
          <thead>
            <tr>
              <th>Anbieter</th>
              <th style={{ textAlign: 'left' }}>Was du bekommst</th>
              <th>Preis</th>
              <th><span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden' }}>Zum Angebot</span></th>
            </tr>
          </thead>
          <tbody>
            {eintraege.map((e) => (
              <tr key={e.anbieter}>
                <td style={{ textAlign: 'left', verticalAlign: 'top' }}>
                  <a
                    href={e.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--accent)', fontWeight: 550, textDecoration: 'none' }}
                  >
                    {e.anbieter}
                    <ExternalLink size={11} style={{ opacity: 0.7 }} />
                  </a>
                  {e.frei && <span className="app-badge app-badge--ok" style={{ marginLeft: 8 }}>gratis</span>}
                  {e.hinweis && (
                    <p className="leise" style={{ margin: '3px 0 0', fontSize: 11, lineHeight: 1.35 }}>{e.hinweis}</p>
                  )}
                </td>
                <td className="leise" style={{ textAlign: 'left', verticalAlign: 'top', fontSize: 12.5 }}>{e.was}</td>
                <td style={{ verticalAlign: 'top', fontWeight: 600, fontSize: 12.5, whiteSpace: 'nowrap' }}>{e.preis}</td>
                <td style={{ verticalAlign: 'top' }}>
                  <a
                    href={e.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${e.anbieter} öffnen`}
                    style={{ color: 'var(--muted)' }}
                  >
                    <ExternalLink size={13} />
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="leise" style={{ margin: 0, padding: '8px 16px', borderTop: '1px solid var(--line)', fontSize: 10.5 }}>
        Preise Stand 27.11.2026, ohne Gewähr — maßgeblich ist die Seite des Anbieters.
      </p>
    </section>
  );
}
