import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Shirt } from 'lucide-react';

type Spieler = {
  nummer: string;
  name: string;
  position: string;
  bild?: string;
  slug?: string;
};

type Reihe = {
  label: string;
  art?: 'start' | 'reihe' | 'torhueter';
  spieler: Spieler[];
};

export type LineupTeam = { team: string; reihen: Reihe[] };

/** Nachname für die Anzeige — der volle Name ist in der Zeile zu lang. */
function kurz(name: string): string {
  const teile = name.trim().split(/\s+/);
  return teile.length > 1 ? teile[teile.length - 1] : name;
}

/**
 * Kader eines Teams in Sturmreihen und Verteidigerpaare zerlegen.
 *
 * Grundlage sind alle Reihen der Aufstellung. Die Quelle trennt die Spieler
 * nach Position (G/D/F); daraus werden fortlaufend Dreierblöcke für den Sturm
 * und Zweierblöcke für die Abwehr gebildet — so wie auf einem LINE UP-Blatt:
 *
 *   S1  Stürmer 1–3      V1  Verteidiger 1–2
 *   S2  Stürmer 4–6      V2  Verteidiger 3–4
 *   …
 *
 * Torhüter stehen getrennt oben.
 */
function aufteilen(team: LineupTeam | null) {
  if (!team?.reihen?.length) return null;

  const alle = team.reihen.flatMap((r) => r.spieler ?? []).filter((s) => s.nummer && s.name);
  if (!alle.length) return null;

  const tor = alle.filter((s) => /^G$/i.test(s.position));
  const abwehr = alle.filter((s) => /^D$/i.test(s.position));
  const sturm = alle.filter((s) => !/^G$/i.test(s.position) && !/^D$/i.test(s.position));

  /*
   * Fehlt die Positionsangabe (alte Datensätze), die Reihen der Quelle nutzen:
   * Reihe 1 = Starting Six (Tor, 2 Verteidiger, 3 Stürmer), danach fortlaufend.
   */
  if (!tor.length && !abwehr.length) {
    const bloecke = team.reihen.filter((r) => (r.spieler ?? []).length);
    const flach = bloecke.flatMap((r) => r.spieler);
    return {
      torhueter: flach.slice(0, 1),
      sturmreihen: [flach.slice(1, 4), flach.slice(4, 7), flach.slice(7, 10), flach.slice(10, 13)].filter(
        (x) => x.length,
      ),
      verteidigerpaare: [flach.slice(13, 15), flach.slice(15, 17), flach.slice(17, 19)].filter((x) => x.length),
    };
  }

  /** In Blöcke fester Größe schneiden. */
  const bloecke = <T,>(liste: T[], groesse: number): T[][] => {
    const ergebnis: T[][] = [];
    for (let i = 0; i < liste.length; i += groesse) ergebnis.push(liste.slice(i, i + groesse));
    return ergebnis;
  };

  return {
    torhueter: tor,
    sturmreihen: bloecke(sturm, 3),
    verteidigerpaare: bloecke(abwehr, 2),
  };
}

/** Ein Spieler als Kachel: Bild, Nummer, Nachname. */
function Kachel({ s, herkunft }: { s: Spieler; herkunft?: string }) {
  const inhalt = (
    <>
      <span className="lineup-kachel__bild">
        {s.bild ? (
          <img src={s.bild} alt={s.name} loading="lazy" />
        ) : (
          <span className="lineup-kachel__nr">{s.nummer}</span>
        )}
      </span>
      <span className="lineup-kachel__name">
        <span className="lineup-kachel__nummer">{s.nummer}</span>
        {kurz(s.name)}
      </span>
    </>
  );

  return s.slug ? (
    <Link
      to={`/spieler/${encodeURIComponent(s.slug)}`}
      state={herkunft ? { von: herkunft } : undefined}
      className="lineup-kachel lineup-kachel--link"
      title={s.name}
    >
      {inhalt}
    </Link>
  ) : (
    <div className="lineup-kachel" title={s.name}>
      {inhalt}
    </div>
  );
}

/**
 * Aufstellung als LINE UP-Blatt.
 *
 * Hauptansicht ist immer das Heimteam (bzw. der Lieblingsteam-Kontext), weil
 * das die Mannschaft ist, die man sehen will. Mit den Pfeilen links und rechts
 * lässt sich auf das andere Team wechseln — beide Mannschaften stehen nie
 * gleichzeitig, sonst wird das Blatt auf dem Handy unlesbar.
 */
export function LineupBlatt({
  heim,
  gast,
  herkunft,
  vorlaeufig = false,
}: {
  heim: LineupTeam | null;
  gast: LineupTeam | null;
  herkunft?: string;
  vorlaeufig?: boolean;
}) {
  // 0 = Heim, 1 = Gast. Start beim Heimteam.
  const [seite, setSeite] = useState<0 | 1>(0);

  const teams = [heim, gast];
  const aktiv = teams[seite];
  const daten = aufteilen(aktiv);
  const gibtBeide = !!heim?.reihen?.length && !!gast?.reihen?.length;

  if (!heim?.reihen?.length && !gast?.reihen?.length) return null;

  return (
    <section className="app-card">
      <div className="lineup-kopf">
        <h2 className="app-section-title flex items-center gap-2">
          <Shirt size={16} className="text-accent" /> Aufstellung
          {vorlaeufig && (
            <span className="ml-1 rounded-full bg-accent-soft px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-accent">
              voraussichtlich
            </span>
          )}
        </h2>

        {gibtBeide && (
          <div className="lineup-schalter">
            <button
              type="button"
              className="lineup-schalter__pfeil"
              onClick={() => setSeite(0)}
              disabled={seite === 0}
              aria-label={`Aufstellung von ${heim?.team ?? 'Heimteam'} anzeigen`}
              title={heim?.team ?? undefined}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              className="lineup-schalter__pfeil"
              onClick={() => setSeite(1)}
              disabled={seite === 1}
              aria-label={`Aufstellung von ${gast?.team ?? 'Gastteam'} anzeigen`}
              title={gast?.team ?? undefined}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </div>

      <p className="lineup-teamname">{aktiv?.team ?? '—'}</p>

      {daten ? (
        <>
          {/* Torhüter */}
          {daten.torhueter.length > 0 && (
            <div className="lineup-gruppe">
              <span className="lineup-gruppe__marke">T</span>
              <div className="lineup-reihe lineup-reihe--tor">
                {daten.torhueter.map((s) => (
                  <Kachel key={`tw-${s.nummer}`} s={s} herkunft={herkunft} />
                ))}
              </div>
            </div>
          )}

          {/* Sturmreihen S1–S4 */}
          {daten.sturmreihen.map((reihe, i) => (
            <div key={`s${i}`} className="lineup-gruppe">
              <span className="lineup-gruppe__marke">S{i + 1}</span>
              <div className="lineup-reihe">
                {reihe.map((s) => (
                  <Kachel key={`s${i}-${s.nummer}`} s={s} herkunft={herkunft} />
                ))}
              </div>
            </div>
          ))}

          {/* Verteidigerpaare V1–V4 */}
          {daten.verteidigerpaare.map((reihe, i) => (
            <div key={`v${i}`} className="lineup-gruppe">
              <span className="lineup-gruppe__marke lineup-gruppe__marke--v">V{i + 1}</span>
              <div className="lineup-reihe">
                {reihe.map((s) => (
                  <Kachel key={`v${i}-${s.nummer}`} s={s} herkunft={herkunft} />
                ))}
              </div>
            </div>
          ))}
        </>
      ) : (
        <p className="aufstellung-leer">Für dieses Team liegt keine Aufstellung vor.</p>
      )}

      <p className="lineup-fuss">
        {gibtBeide ? 'Mit den Pfeilen wechselst du zum anderen Team. ' : ''}
        Spieler antippen öffnet das Profil.
      </p>
    </section>
  );
}
