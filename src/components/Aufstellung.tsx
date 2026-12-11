import { Shirt } from 'lucide-react';
import { AufstellungsKopf, EisAufstellung, EisRahmen, type EisTeam } from './EisAufstellung';
import { LineupBlatt } from './LineupBlatt';

type Spieler = { nummer: string; name: string; position: string };
type Reihe = { label: string; spieler: Spieler[] };
export type LineupTeam = { team: string; reihen: Reihe[] };

/**
 * Aufstellung beider Mannschaften, sobald del-2.org sie veröffentlicht.
 *
 * Vor dem Anpfiff ist die Liste leer — dann zeigt die Komponente einen Hinweis
 * statt einer leeren Tabelle. Ab etwa einer Stunde vor Spielbeginn füllt die
 * Quelle die Reihen.
 */
export function Aufstellung({
  lineup,
  heim,
  gast,
  zeit,
  datum,
  herkunft,
}: {
  lineup: LineupTeam[] | undefined;
  heim: string;
  gast: string;
  /** Anpfiff, für die Kopfzeile über dem Eis. */
  zeit?: string | null;
  datum?: string | null;
  /** Wo diese Aufstellung steht — Ziel des Zurück-Pfeils im Spielerprofil. */
  herkunft?: string;
}) {
  const eintraege = lineup ?? [];

  /*
   * Die API liefert die echten Teamnamen („Dresdner Eislöwen", „EC Kassel
   * Huskies"), nicht „home"/„away". Deshalb wird hier über den Namen
   * zugeordnet — vorher griff die Prüfung auf „gast|away" ins Leere und beide
   * Mannschaften landeten unter „heim".
   */
  const nachTeam = new Map<'heim' | 'gast', Reihe[]>();
  for (const t of eintraege) {
    if (!t.reihen?.length) continue;
    const istGast = gast && t.team.trim().toLowerCase() === gast.trim().toLowerCase();
    const schluessel: 'heim' | 'gast' = istGast ? 'gast' : 'heim';
    nachTeam.set(schluessel, [...(nachTeam.get(schluessel) ?? []), ...t.reihen]);
  }

  const hatDaten = [...nachTeam.values()].some((r) => r.length > 0);

  /*
   * Echte Aufstellung vorhanden: oben die Eisfläche mit der Starting Six,
   * darunter alle Reihen. Das entspricht der Darstellung auf del-2.org.
   */
  if (hatDaten) {
    const teamA: EisTeam = { team: heim, reihen: nachTeam.get('heim') ?? [] };
    const teamB: EisTeam = { team: gast, reihen: nachTeam.get('gast') ?? [] };
    return (
      <section className="app-card">
        <AufstellungsKopf vorlaeufig={false} />
        <div className="mt-3">
          <EisRahmen
            heimName={heim}
            gastName={gast}
            zeit={zeit}
            datum={datum}
            kinder={<EisAufstellung heim={teamA} gast={teamB} herkunft={herkunft} />}
          />
        </div>
        <div className="mt-4">
          <LineupBlatt heim={teamA} gast={teamB} herkunft={herkunft} />
        </div>
      </section>
    );
  }

  /*
   * Keine Aufstellung in der Quelle: dann steht hier auch keine. Es wird nichts
   * aus früheren Spielen hochgerechnet oder geschätzt.
   */
  return (
    <section className="app-card">
      <h2 className="app-section__title flex items-center gap-2">
        <Shirt size={16} className="text-accent" /> Aufstellung
      </h2>
      <p className="mt-2 text-[12px] text-muted">
        Noch nicht veröffentlicht. del-2.org stellt die Reihen kurz vor dem Anpfiff ein.
      </p>
    </section>
  );
}
