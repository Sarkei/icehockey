import { Shirt } from 'lucide-react';

/** Kopfzeile für beide Aufstellungs-Arten. */
export function AufstellungsKopf({ vorlaeufig }: { vorlaeufig: boolean }) {
  return (
    <h2 className="app-section-title flex items-center gap-2">
      <Shirt size={16} className="text-accent" /> Aufstellung
      {vorlaeufig && (
        <span className="ml-1 rounded-full bg-accent-soft px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-accent">
          voraussichtlich
        </span>
      )}
    </h2>
  );
}

type Spieler = { nummer: string; name: string; position: string; bild?: string };
type Reihe = { label: string; art?: 'start' | 'reihe' | 'torhueter'; spieler: Spieler[] };
export type EisTeam = { team: string; reihen: Reihe[] };

/** Nachname für die Anzeige auf dem Eis — der volle Name ist dort zu lang. */
function kurz(name: string): string {
  const teile = name.trim().split(/\s+/);
  return teile.length > 1 ? teile[teile.length - 1] : name;
}

/** Spieler als Kreis mit Bild, Nummer und Name. */
function Eisspieler({ s }: { s: Spieler }) {
  const istTor = /^G$/i.test(s.position);
  return (
    <div className={`eis__spieler ${istTor ? 'eis__spieler--tor' : ''}`}>
      {s.bild ? (
        <img src={s.bild} alt="" className="eis__bild" loading="lazy" />
      ) : (
        <span className="eis__bild eis__bild--leer">{s.nummer}</span>
      )}
      <span className="eis__nummer">#{s.nummer}</span>
      <span className="eis__name">{kurz(s.name)}</span>
    </div>
  );
}

/**
 * Aufstellung auf der Eisfläche.
 *
 * Oben das Heimteam, unten das Gastteam — jeweils Torwart, Verteidigerpaar und
 * Sturmreihe in der Anordnung, in der sie tatsächlich stehen. Grundlage ist die
 * echte Aufstellung von del-2.org. Fehlt sie noch, wird auf die
 * voraussichtliche Aufstellung aus den letzten Spielen zurückgegriffen; dann
 * steht statt der Formation die Gruppierung nach Position.
 */
export function EisAufstellung({
  heim,
  gast,
  vorlaeufig = false,
}: {
  heim: EisTeam | null;
  gast: EisTeam | null;
  vorlaeufig?: boolean;
}) {
  const startReihe = (t: EisTeam | null) => {
    if (!t?.reihen?.length) return null;
    // Die Starting Six: erste Reihe mit art 'start', sonst die erste überhaupt
    return t.reihen.find((r) => r.art === 'start') ?? t.reihen[0];
  };

  /**
   * Für die Eisfläche die Starting Six in ihre Reihen zerlegen: Torwart,
   * Verteidiger, Stürmer. Die echte Aufstellung liefert die Spieler in dieser
   * Ordnung (TW, 2×D, 3×F), deshalb genügt das Aufteilen nach Position.
   */
  const formation = (t: EisTeam | null) => {
    const reihe = startReihe(t);
    if (!reihe) return null;
    const tor = reihe.spieler.filter((s) => /^G$/i.test(s.position));
    const abwehr = reihe.spieler.filter((s) => /^D$/i.test(s.position));
    const sturm = reihe.spieler.filter((s) => !/^G$/i.test(s.position) && !/^D$/i.test(s.position));
    return { tor, abwehr, sturm };
  };

  const heimF = formation(heim);
  const gastF = formation(gast);
  if (!heimF && !gastF) return null;

  /*
   * Aufbau je Hälfte: die Beschriftung steht IMMER oben im eigenen Abschnitt,
   * nur die Spielerreihen werden für den Gast gespiegelt. Vorher wurde die
   * ganze Hälfte gedreht — dadurch stand der Gastname am unteren Rand der
   * Eisfläche und las sich wie eine Bildunterschrift für das ganze Bild.
   */
  const seite = (f: ReturnType<typeof formation>, name: string, klasse: string) =>
    f ? (
      <div className={`eis__seite ${klasse}`}>
        <p className="eis__teamname">{name}</p>
        <div className={`eis__reihen ${klasse === 'eis__seite--gast' ? 'eis__reihen--gespiegelt' : ''}`}>
          {f.tor.length > 0 && (
            <div className="eis__reihe">
              {f.tor.map((s) => <Eisspieler key={s.nummer} s={s} />)}
            </div>
          )}
          {f.abwehr.length > 0 && (
            <div className="eis__reihe">
              {f.abwehr.map((s) => <Eisspieler key={s.nummer} s={s} />)}
            </div>
          )}
          {f.sturm.length > 0 && (
            <div className="eis__reihe">
              {f.sturm.map((s) => <Eisspieler key={s.nummer} s={s} />)}
            </div>
          )}
        </div>
      </div>
    ) : null;

  return (
    <div className="eis">
      {seite(heimF, heim?.team ?? 'Heim', 'eis__seite--heim')}
      {seite(gastF, gast?.team ?? 'Gast', 'eis__seite--gast')}
    </div>
  );
}

/**
 * Alle Reihen als Liste — unter der Eisfläche.
 *
 * Zeigt je Team jede Reihe mit allen Spielern: Starting Six, 2.–4. Reihe und
 * Ersatztorhüter. Bei der voraussichtlichen Aufstellung sind die Gruppen
 * Torhüter/Verteidiger/Stürmer.
 */
export function LinesListe({ teams, vorlaeufig }: { teams: Array<EisTeam | null>; vorlaeufig?: boolean }) {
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
