import { Shirt } from 'lucide-react';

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
}: {
  lineup: LineupTeam[] | undefined;
  heim: string;
  gast: string;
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

  if (!hatDaten) {
    return (
      <section className="app-card">
        <h2 className="app-section-title flex items-center gap-2">
          <Shirt size={16} className="text-accent" /> Aufstellung
        </h2>
        <p className="mt-2 text-[12px] text-muted">
          Noch nicht veröffentlicht. Die Reihen erscheinen hier, sobald der Verein sie
          kurz vor dem Anpfiff bekannt gibt.
        </p>
      </section>
    );
  }

  const spalten: Array<{ titel: string; reihen: Reihe[] }> = [
    { titel: heim, reihen: nachTeam.get('heim') ?? [] },
    { titel: gast, reihen: nachTeam.get('gast') ?? [] },
  ].filter((s) => s.reihen.length > 0);

  return (
    <section className="app-card">
      <h2 className="app-section-title flex items-center gap-2">
        <Shirt size={16} className="text-accent" /> Aufstellung
      </h2>
      <div className="mt-3 grid gap-5 sm:grid-cols-2">
        {spalten.map((s) => (
          <div key={s.titel}>
            <p className="app-label mb-1.5">{s.titel}</p>
            <div className="space-y-2.5">
              {s.reihen.map((r, i) => (
                <div key={`${r.label}-${i}`}>
                  <p className="text-[10px] uppercase tracking-wide text-muted">{r.label}</p>
                  <ul className="mt-0.5 space-y-0.5">
                    {r.spieler.map((p, j) => (
                      <li key={`${p.nummer}-${j}`} className="flex items-baseline gap-2 text-[12.5px]">
                        <span className="w-6 shrink-0 text-right tabular-nums text-muted">{p.nummer}</span>
                        <span className="truncate">{p.name}</span>
                        {p.position && (
                          <span className="ml-auto shrink-0 text-[10px] uppercase text-muted">{p.position}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
