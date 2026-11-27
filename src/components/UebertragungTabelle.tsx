import { ExternalLink, Tv } from 'lucide-react';
import { UEBERTRAGUNGEN, type Liga } from '../lib/uebertragung';

/**
 * Tabelle „Wo läuft das Spiel": Anbieter, was man braucht, Preis.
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
    <section className="app-card mb-4 p-0">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <Tv size={16} className="text-accent" />
        <h2 className="app-section-title !mb-0">Wo läuft das Spiel</h2>
        {zustand === 'live' && (
          <span className="ml-auto rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--accent-ink)]">
            läuft jetzt
          </span>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="app-table">
          <thead>
            <tr>
              <th className="px-4 py-2 text-left font-semibold">Anbieter</th>
              <th className="px-3 py-2 text-left font-semibold">Was du bekommst</th>
              <th className="px-3 py-2 text-right font-semibold">Preis</th>
              <th className="px-4 py-2 text-right font-semibold sr-only">Zum Angebot</th>
            </tr>
          </thead>
          <tbody>
            {eintraege.map((e) => (
              <tr key={e.anbieter} className="border-t border-line">
                <td className="px-4 py-2.5 align-top">
                  <a
                    href={e.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium text-(--accent) hover:underline"
                  >
                    {e.anbieter}
                    <ExternalLink size={11} className="opacity-70" />
                  </a>
                  {e.frei && (
                    <span className="ml-2 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-[var(--accent-ink)]">
                      gratis
                    </span>
                  )}
                  {e.hinweis && (
                    <p className="mt-0.5 text-[11px] leading-snug text-muted">{e.hinweis}</p>
                  )}
                </td>
                <td className="px-3 py-2.5 align-top text-[12.5px] text-muted">{e.was}</td>
                <td className="px-3 py-2.5 align-top text-right text-[12.5px] font-semibold tabular-nums">
                  {e.preis}
                </td>
                <td className="px-4 py-2.5 text-right align-top">
                  <a
                    href={e.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${e.anbieter} öffnen`}
                    className="text-muted hover:text-(--accent)"
                  >
                    <ExternalLink size={13} />
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="border-t border-line px-4 py-2 text-[10.5px] text-muted">
        Preise Stand 27.11.2026, ohne Gewähr — maßgeblich ist die Seite des Anbieters.
      </p>
    </section>
  );
}
