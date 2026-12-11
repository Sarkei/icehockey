import { Shirt } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Eislinien } from './Eislinien';

/** Kopfzeile für beide Aufstellungs-Arten. */
export function AufstellungsKopf({ vorlaeufig }: { vorlaeufig: boolean }) {
  return (
    <h2 className="app-section__title flex items-center gap-2">
      <Shirt size={16} className="text-accent" /> Aufstellung
      {vorlaeufig && (
        <span className="ml-1 rounded-full bg-accent-soft px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-accent">
          voraussichtlich
        </span>
      )}
    </h2>
  );
}

type Spieler = { nummer: string; name: string; position: string; bild?: string; slug?: string };
type Reihe = { label: string; art?: 'start' | 'reihe' | 'torhueter'; spieler: Spieler[] };
export type EisTeam = { team: string; reihen: Reihe[] };

/** Nachname für die Anzeige auf dem Eis — der volle Name ist dort zu lang. */
function kurz(name: string): string {
  const teile = name.trim().split(/\s+/);
  return teile.length > 1 ? teile[teile.length - 1] : name;
}

/**
 * Positionen auf dem Eis, in Prozent der Fläche.
 *
 * Heimteam oben (greift nach unten an): Torwart im eigenen Tor, davor das
 * Verteidigerpaar, an der Mittellinie die Sturmreihe. Gastteam spiegelverkehrt
 * in der unteren Hälfte.
 */
/*
 * AUSWÄRTS oben, HEIM unten — so wie auf dem Mannschaftsbogen, wo das Heimteam
 * unten steht. Vorher war es umgekehrt.
 *
 * Werte in Prozent der Eisfläche (hochkant). Die Torlinie liegt bei ~6,7 %
 * bzw. ~93,3 %; der Torwart steht im Torraum davor.
 */
const GAST = {
  tor: [{ x: 50, y: 12 }],
  abwehr: [
    { x: 32, y: 24 },
    { x: 68, y: 24 },
  ],
  sturm: [
    { x: 21, y: 35 },
    { x: 50, y: 36 },
    { x: 79, y: 35 },
  ],
} as const;

const HEIM = {
  sturm: [
    { x: 21, y: 65 },
    { x: 50, y: 64 },
    { x: 79, y: 65 },
  ],
  abwehr: [
    { x: 32, y: 76 },
    { x: 68, y: 76 },
  ],
  tor: [{ x: 50, y: 88 }],
} as const;

/**
 * Rahmen um die Eisfläche: Begegnung, Anpfiff und Legende.
 *
 * Reine Zugabe — die Aufstellung selbst funktioniert auch ohne. `kinder` ist
 * die Eisgrafik.
 */
export function EisRahmen({
  heimName,
  gastName,
  zeit,
  datum,
  kinder,
}: {
  heimName: string;
  gastName: string;
  zeit?: string | null;
  datum?: string | null;
  kinder: React.ReactNode;
}) {
  const tag = datum
    ? new Date(`${datum}T12:00:00`).toLocaleDateString('de-DE', {
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
      })
    : null;

  return (
    <div className="eis-rahmen">
      <div className="eis-rahmen__kopf">
        <p className="eis-rahmen__paarung">
          <span>{heimName}</span>
          <span className="eis-rahmen__vs">vs</span>
          <span>{gastName}</span>
        </p>
        {(tag || zeit) && (
          <p className="eis-rahmen__meta">
            {tag}
            {tag && zeit ? ' · ' : ''}
            {zeit ? `${zeit} Uhr` : ''}
          </p>
        )}
      </div>
      {kinder}
      <div className="eis-legende">
        <span>
          <i className="eis-legende__punkt eis-legende__punkt--tor" />
          Torwart
        </span>
        <span>
          <i className="eis-legende__punkt" />
          Feldspieler
        </span>
        <span>Starting Six · Spieler antippen für das Profil</span>
      </div>
    </div>
  );
}

/** Ein Spieler auf dem Eis: Bild im Kreis, Nummer am Trikot, Name darunter. */
function Eisspieler({
  s,
  pos,
  seite,
  herkunft,
}: {
  s: Spieler;
  pos: { x: number; y: number };
  seite: 'heim' | 'gast';
  herkunft?: string;
}) {
  const istTor = /^G$/i.test(s.position);
  const inneres = (
    <>
      <div className="eis__figur" data-nummer={s.nummer}>
        {s.bild ? (
          <img src={s.bild} alt={s.name} className="eis__bild" loading="lazy" />
        ) : (
          <span className="eis__bild eis__bild--leer">{s.nummer}</span>
        )}
        <span className="eis__nummer">{s.nummer}</span>
      </div>
      <span className="eis__name">{kurz(s.name)}</span>
    </>
  );

  const klasse = `eis__spieler eis__spieler--${seite} ${istTor ? 'eis__spieler--tor' : ''}`;
  const stil = { left: `${pos.x}%`, top: `${pos.y}%` };

  /*
   * Mit Slug führt der Spieler zum Profil — die Bildunterschrift in der Legende
   * sagt das auch, also muss es stimmen. Ohne Slug bleibt es ein reiner Anzeiger.
   */
  if (s.slug) {
    return (
      <Link
        to={`/spieler/${encodeURIComponent(s.slug)}`}
        state={herkunft ? { von: herkunft } : undefined}
        className={`${klasse} eis__spieler--link`}
        style={stil}
        title={s.name}
      >
        {inneres}
      </Link>
    );
  }

  return (
    <div className={klasse} style={stil}>
      {inneres}
    </div>
  );
}

/**
 * Aufstellung auf der Eisfläche.
 *
 * Heimteam in der oberen Hälfte, Gastteam in der unteren — jeweils Torwart im
 * Tor, Verteidigerpaar davor, Sturmreihe an der Mittellinie. Jeder Spieler mit
 * Bild, Trikotnummer und Nachname.
 *
 * Grundlage ist die echte Aufstellung von del-2.org. Fehlt sie noch, kommt die
 * voraussichtliche aus den letzten Spielen — dann nach Position gruppiert, weil
 * die Reihen zwischen den Spielen nicht übereinstimmen.
 */
export function EisAufstellung({
  heim,
  gast,
  herkunft,
}: {
  heim: EisTeam | null;
  gast: EisTeam | null;
  /**
   * Wo die Aufstellung steht, damit der Zurück-Pfeil im Spielerprofil hierher
   * führt und nicht auf die Vereinsseite. Wird als `state.von` mitgegeben.
   */
  herkunft?: string;
}) {
  /**
   * Die Starting Six in Torwart, Verteidiger und Stürmer zerlegen. Die echte
   * Aufstellung liefert die Spieler in dieser Ordnung (TW, 2×D, 3×F).
   */
  const formation = (t: EisTeam | null) => {
    if (!t?.reihen?.length) return null;

    /*
     * Aus ALLEN Reihen den Kader ziehen, nicht nur aus der ersten.
     *
     * Die echte Aufstellung liefert „Starting Six" als erste Reihe mit sechs
     * Spielern — dort passte das Abgreifen der ersten Reihe. Die
     * voraussichtliche Aufstellung gruppiert aber nach Position (Reihe 1 =
     * Torhüter, Reihe 2 = Verteidiger, Reihe 3 = Stürmer). Griff man nur die
     * erste Reihe, standen deshalb nur die zwei Torhüter auf dem Eis.
     */
    const alle = t.reihen.flatMap((r) => r.spieler ?? []);
    if (!alle.length) return null;

    const tor = alle.filter((s) => /^G$/i.test(s.position));
    const abwehr = alle.filter((s) => /^D$/i.test(s.position));
    const stuermer = alle.filter((s) => !/^G$/i.test(s.position) && !/^D$/i.test(s.position));

    /*
     * Fehlt die Position (alte Datensätze), die Starting Six der Reihe nach
     * aufteilen: 1 Torwart, 2 Verteidiger, 3 Stürmer.
     */
    if (!tor.length && !abwehr.length) {
      const start = t.reihen.find((r) => r.art === 'start')?.spieler ?? alle;
      return { tor: start.slice(0, 1), abwehr: start.slice(1, 3), sturm: start.slice(3, 6) };
    }

    return { tor, abwehr, sturm: stuermer };
  };

  const heimF = formation(heim);
  const gastF = formation(gast);
  if (!heimF && !gastF) return null;

  const setze = (f: ReturnType<typeof formation>, seite: 'heim' | 'gast') => {
    if (!f) return null;
    const pos = seite === 'heim' ? HEIM : GAST;
    const gruppe = (spieler: Spieler[], punkte: ReadonlyArray<{ x: number; y: number }>, praefix: string) =>
      spieler.slice(0, punkte.length).map((s, i) => (
        <Eisspieler
          key={`${praefix}-${s.nummer}`}
          s={s}
          pos={punkte[i]}
          seite={seite}
          herkunft={herkunft}
        />
      ));

    return (
      <>
        {gruppe(f.tor, pos.tor, 'tw')}
        {gruppe(f.abwehr, pos.abwehr, 'd')}
        {gruppe(f.sturm, pos.sturm, 'f')}
      </>
    );
  };

  return (
    /*
     * Teamnamen stehen AUSSERHALB der Eisfläche: Auswärts oben, Heim unten.
     * Vorher lagen sie als Chip auf dem Eis und überdeckten dort Spieler und
     * Linien. Die Zuordnung bleibt eindeutig, weil Heim unten steht.
     */
    <div className="eis-block">
      {gast?.team && <p className="eis-block__team eis-block__team--gast">{gast.team}</p>}
      <div className="eis">
        <div className="eis__flaeche">
          <Eislinien />
          {setze(heimF, 'heim')}
          {setze(gastF, 'gast')}
        </div>
      </div>
      {heim?.team && <p className="eis-block__team eis-block__team--heim">{heim.team}</p>}
    </div>
  );
}

/**
 * Alle Reihen als Liste — unter der Eisfläche.
 *
 * Zeigt je Team jede Reihe mit allen Spielern: Starting Six, 2.–4. Reihe und
 * Ersatztorhüter.
 */
export function LinesListe({
  teams,
  vorlaeufig = false,
}: {
  teams: Array<EisTeam | null>;
  vorlaeufig?: boolean;
}) {
  const vorhanden = teams.filter((t): t is EisTeam => !!t?.reihen?.length);
  if (!vorhanden.length) return null;

  return (
    <div className="aufstellung-tendenz mt-3">
      {vorhanden.map((t) => (
        <div key={t.team} className="aufstellung-team">
          <div className="aufstellung-team__kopf">
            <span className="aufstellung-team__name">{t.team}</span>
            {vorlaeufig && <span className="aufstellung-team__basis">voraussichtlich</span>}
          </div>
          {t.reihen.map((r) => (
            <div key={r.label} className="aufstellung-gruppe">
              <p className="aufstellung-gruppe__titel">
                {r.label} · {r.spieler.length}
              </p>
              {r.spieler.map((s) => (
                <div key={`${r.label}-${s.nummer}`} className="aufstellung-spieler">
                  <span className="aufstellung-spieler__nummer">{s.nummer}</span>
                  <span className="aufstellung-spieler__name">{s.name}</span>
                  <span className="aufstellung-spieler__position">{s.position}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
