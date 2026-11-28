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
 * Zeigt **genau die Reihen, die die Quelle liefert** — „Starting Six",
 * „1.Reihe", „2.Reihe" … mit der Besetzung, die dort steht. Es wird nichts
 * umgruppiert, nichts zusammengefasst und keine Reihe erfunden. Fehlt eine
 * Reihe in der Quelle, fehlt sie auch hier.
 *
 * Vorher wurden aus den Positionen eigene Blöcke gebildet (S1–S4 für den Sturm,
 * V1–V4 für die Abwehr). Das war eine Schätzung — del-2.org nennt die
 * tatsächlichen Reihen aber selbst.
 *
 * Es ist immer nur ein Team sichtbar; die Pfeile wechseln zwischen Heim und
 * Gast.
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

      {aktiv?.reihen?.length ? (
        aktiv.reihen
          .filter((r) => (r.spieler ?? []).length > 0)
          .map((r, i) => (
            <div key={`${r.label}-${i}`} className="lineup-gruppe">
              <span className="lineup-gruppe__marke">{r.label}</span>
              <div className="lineup-reihe">
                {r.spieler.map((s) => (
                  <Kachel key={`${r.label}-${s.nummer}`} s={s} herkunft={herkunft} />
                ))}
              </div>
            </div>
          ))
      ) : (
        <p className="aufstellung-leer">Für dieses Team liegt keine Aufstellung vor.</p>
      )}

      <p className="lineup-fuss">
        {gibtBeide ? 'Mit den Pfeilen wechselst du zum anderen Team. ' : ''}
        Reihen und Besetzung wie von del-2.org veröffentlicht. Spieler antippen öffnet das Profil.
      </p>
    </section>
  );
}
