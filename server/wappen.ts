/**
 * Hochauflösende Vereinswappen.
 *
 * **Warum diese Tabelle nötig ist:** Der Spielplan auf del-2.org liefert nur
 * 50×50-Pixel-Logos. Auf einem Handy mit 3-facher Pixeldichte sind die sichtbar
 * unscharf. Die Club-Übersicht (`/clubs/`) enthält dagegen je Verein ein
 * Wappen mit 100×100 Pixeln — doppelte Kante, deutlich schärfer.
 *
 * Die IDs sind Holema-Asset-Kennungen und ändern sich nicht mit der Saison.
 * Findet sich ein Verein nicht in der Tabelle, greift das Logo aus dem Spielplan.
 */

/** Vereinsname (klein, ohne Kürzel) → Asset-ID des 100-px-Wappens. */
export const WAPPEN: Record<string, string> = {
  'bietigheim steelers': 'G4ZTAOK7GEYDAX27GM4DCMRWGY',
  'blue devils weiden': 'GY3DINS7GEYDAX27ME4TENLFGQ',
  'dresdner eislöwen': 'GE4DQXZRGAYF6XZTGBTDMYJX',
  'düsseldorfer eg': 'G43DSMS7GEYDAX27HEYTEMZYGA',
  'ec bad nauheim': 'G4ZTAOC7GEYDAX27GRSTAOJWGY',
  'ec kassel huskies': 'G43DSMK7GEYDAX27GIZGEYZUMY',
  'ehc freiburg': 'G42DMOK7GEYDAX27GI3TMYJYGA',
  'ev landshut': 'G42DOMS7GEYDAX27GFTDAMBZMU',
  'eisbären regensburg': 'G4ZTCM27GEYDAX27MY3GKMBSGY',
  'eispiraten crimmitschau': 'G42DOMC7GEYDAX27MQ4GEMLGMY',
  'lausitzer füchse': 'G43DSNC7GEYDAX27GJQTIYLEMI',
  'ravensburg towerstars': 'G43TANS7GEYDAX27HA3GCZTDMM',
  'starbulls rosenheim': 'G42TKMC7GEYDAX27MQZDEYTBHA',
  'ecdc memmingen indians': 'HA3TGNS7GEYDAX27GQ3GEY3GMM',
};

/**
 * Wappen-URL für einen Vereinsnamen.
 *
 * Der Name kommt in verschiedenen Schreibweisen: „Starbulls Rosenheim" aus dem
 * Spielplan, „Starbulls Rosenheim SBR" aus der Tabelle. Verglichen wird über den
 * Anfang, damit beide Formen treffen.
 */
export function wappenUrl(name: string): string | null {
  const n = String(name ?? '').toLowerCase().trim();
  if (!n) return null;
  // Kürzel am Ende entfernen („starbulls rosenheim sbr" → „starbulls rosenheim")
  const ohneKuerzel = n.replace(/\s+[a-z]{2,4}$/, '').trim();

  const id =
    WAPPEN[n] ??
    WAPPEN[ohneKuerzel] ??
    // Anfangssuche: „starbulls rosenheim" beginnt mit „starbulls rosenheim"
    Object.entries(WAPPEN).find(([k]) => n.startsWith(k) || k.startsWith(n))?.[1] ??
    // Letzter Versuch: gemeinsames erstes Wort („kassel" in „ec kassel huskies")
    (() => {
      const worte = ohneKuerzel.split(/\s+/).filter((w) => w.length > 3);
      for (const [k, v] of Object.entries(WAPPEN)) {
        if (worte.some((w) => k.split(/\s+/).includes(w))) return v;
      }
      return null;
    })();

  return id ? `https://assets.holema.de/core/image/${id}` : null;
}
