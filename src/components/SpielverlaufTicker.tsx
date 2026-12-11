import { TrendingUp } from 'lucide-react';

type Ereignis = {
  art: 'tor' | 'strafe';
  zeit: string;
  team: 'heim' | 'gast';
  teamKurz: string | null;
  heim: number | null;
  gast: number | null;
  spielerNr: string | null;
  spieler: string | null;
  assists: string[];
  situation: string | null;
  minuten: number | null;
  grund: string | null;
};

/**
 * Situation eines Tors in Klartext.
 *
 * Nur Überzahl und Unterzahl werden gezeigt — die sind die Information.
 * „Gleichzahl" ist der Normalfall und stand bei fast jedem Tor als Rauschen
 * daneben. „Leeres Tor" und „Penalty" bleiben, weil sie echte Ausnahmen sind.
 */
function situationLabel(s: string | null): string | null {
  if (!s) return null;
  if (s.startsWith('PP')) return 'Überzahl';
  if (s.startsWith('SH')) return 'Unterzahl';
  if (s === 'EN' || s === 'ENG') return 'Leeres Tor';
  if (s === 'PS') return 'Penalty';
  // EQ (Gleichzahl) und Unbekanntes: kein Badge
  return null;
}

/** Minute eines Zeitstempels — für die Drittel-Grenzen. */
function minute(zeit: string): number {
  return Number(zeit.split(':')[0]) || 0;
}

/**
 * Spielverlauf als Ticker.
 *
 * Zeit in einer festen Spalte links, daneben Art (Tor/Strafe), Spielstand,
 * Team und Spieler untereinander. Jüngstes Ereignis steht oben — so sieht man
 * beim Öffnen sofort, was zuletzt passiert ist.
 *
 * Die Drittel-Trenner werden aus der Spielminute abgeleitet (bis 20, bis 40,
 * danach). Verlängerung und Penaltyschießen laufen als „Verlängerung" weiter.
 */
export function SpielverlaufTicker({
  ereignisse,
  heimKurz,
  gastKurz,
}: {
  ereignisse: Ereignis[];
  heimKurz: string | null;
  gastKurz: string | null;
}) {
  if (!ereignisse.length) return null;

  /** Drittel-Label zu einer Minute. */
  const drittel = (m: number): string => {
    if (m <= 20) return '1. Drittel';
    if (m <= 40) return '2. Drittel';
    if (m <= 60) return '3. Drittel';
    return 'Verlängerung';
  };

  const kurz = (team: 'heim' | 'gast', fallback: string | null, e: Ereignis) =>
    e.teamKurz || (team === 'heim' ? heimKurz : gastKurz) || fallback || (team === 'heim' ? 'Heim' : 'Gast');

  const zeilen: React.ReactNode[] = [];
  let letztesDrittel: string | null = null;

  for (const e of ereignisse) {
    const d = drittel(minute(e.zeit));
    if (d !== letztesDrittel) {
      zeilen.push(
        <p key={`d-${d}`} className="ticker__drittel">
          {d}
        </p>,
      );
      letztesDrittel = d;
    }

    const teamName = kurz(e.team, null, e);
    const sit = situationLabel(e.situation);

    zeilen.push(
      <div key={`${e.art}-${e.zeit}-${e.spieler}-${zeilen.length}`} className="ticker__zeile">
        <span className="ticker__zeit">{e.zeit}</span>
        <span
          className={`ticker__marke ticker__marke--${e.art}`}
          aria-label={e.art === 'tor' ? 'Tor' : 'Strafe'}
        />

        <div className="ticker__inhalt">
          <div className="ticker__kopf">
            <span className={`ticker__art ticker__art--${e.art}`}>
              {e.art === 'tor' ? 'Tor' : e.minuten ? `${e.minuten} Min` : 'Strafe'}
            </span>
            {e.art === 'tor' && e.heim != null && e.gast != null && (
              <span className="ticker__stand">
                {e.heim}:{e.gast}
              </span>
            )}
            <span className="ticker__team">{teamName}</span>
            {e.art === 'tor' && sit && (
              <span className={`ticker__badge ${e.situation?.startsWith('PP') ? 'ticker__badge--pp' : ''}`}>
                {sit}
              </span>
            )}
          </div>

          <span className="ticker__spieler">
            {e.spielerNr && <span className="text-muted">#{e.spielerNr} </span>}
            {e.spieler ?? 'Unbekannt'}
          </span>

          {e.art === 'tor' && e.assists.length > 0 && (
            <span className="ticker__detail">Vorlage: {e.assists.join(', ')}</span>
          )}
          {e.art === 'strafe' && e.grund && <span className="ticker__detail">{e.grund}</span>}
        </div>
      </div>,
    );
  }

  return (
    <section className="app-card">
      <h2 className="app-section__title flex items-center gap-2">
        <TrendingUp size={16} className="text-accent" /> Spielverlauf
      </h2>
      <div className="ticker mt-3">{zeilen}</div>
      <p className="ticker__fuss">
        Tore und Strafzeiten, neuestes zuerst. Auszeiten (Timeouts) veröffentlicht del-2.org nicht.
      </p>
    </section>
  );
}
