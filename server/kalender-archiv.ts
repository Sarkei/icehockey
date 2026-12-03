/**
 * Spielplan-Archiv.
 *
 * Warum das gebraucht wird: die Datenquellen liefern immer nur die **laufende**
 * Saison. Bricht im Sommer eine neue an, sind die Spiele der alten aus der
 * Quelle verschwunden — und damit auch aus dem Kalender-Abo, das Handy würde
 * reihenweise Termine löschen. Tim will aber, dass die Saison stehen bleibt und
 * die nächste einfach weiterläuft.
 *
 * Deshalb: jede beendete Partie wird einmal in `kalender_archiv` festgehalten.
 * Der Feed setzt dann Archiv und aktuellen Abruf zusammen. Neue Saisons kommen
 * von selbst dazu, alte bleiben liegen.
 *
 * Die Tabelle wächst langsam: eine Saison DEL2 sind 364 Zeilen, DEL 468, NHL
 * rund 1300. Nach zehn Jahren also ein paar Megabyte — unkritisch.
 */

import pg from 'pg';

let poolFuerArchiv: pg.Pool | null = null;

/** Pool setzen — passiert einmal beim Start aus `server.ts`. */
export function setzeArchivPool(pool: pg.Pool): void {
  poolFuerArchiv = pool;
}

export async function initKalenderArchiv(): Promise<void> {
  if (!poolFuerArchiv) return;
  try {
    await poolFuerArchiv.query(`
      CREATE TABLE IF NOT EXISTS kalender_archiv (
        liga         TEXT NOT NULL,
        spiel_id     TEXT NOT NULL,
        saison       TEXT NOT NULL,
        datum        TEXT NOT NULL,
        zeit         TEXT,
        heim_name    TEXT NOT NULL,
        heim_kurz    TEXT NOT NULL DEFAULT '',
        gast_name    TEXT NOT NULL,
        gast_kurz    TEXT NOT NULL DEFAULT '',
        heim_tore    INTEGER,
        gast_tore    INTEGER,
        spieltag     INTEGER,
        arena        TEXT,
        aktualisiert TIMESTAMPTZ NOT NULL DEFAULT Now(),
        PRIMARY KEY (liga, spiel_id)
      );
    `);
    await poolFuerArchiv.query(
      `CREATE INDEX IF NOT EXISTS kalender_archiv_saison_idx ON kalender_archiv (liga, saison);`,
    );
    console.log('[kalender] Archiv bereit');
  } catch (e) {
    console.error('[kalender] Archiv nicht anlegbar:', e instanceof Error ? e.message : e);
  }
}

/* ------------------------------------------------------------------ Saison */

/**
 * Saison zu einem Datum als „2026/27".
 *
 * Die Saison läuft über den Jahreswechsel: Juli bis Dezember gehört zum Jahr,
 * Januar bis Juni zum Jahr davor. Eishockey beginnt im September, die Grenze im
 * Juli liegt in der Pause und trifft deshalb nie eine Partie.
 */
export function saisonVon(datum: string): string {
  const m = datum.match(/^(\d{4})-(\d{2})/);
  if (!m) return 'unbekannt';
  const jahr = Number(m[1]);
  const monat = Number(m[2]);
  const start = monat >= 7 ? jahr : jahr - 1;
  return `${start}/${String((start + 1) % 100).padStart(2, '0')}`;
}

/* --------------------------------------------------------------- Schreiben */

/** Ein Spiel, wie es in der Tabelle steht. */
export type ArchivSpiel = {
  id: string;
  datum: string | null;
  zeit: string | null;
  heim: { name: string; kurz: string };
  gast: { name: string; kurz: string };
  heimTore: number | null;
  gastTore: number | null;
  beendet: boolean;
  spieltag?: number | null;
  arena?: string | null;
};

/**
 * Beendete Spiele ins Archiv übernehmen.
 *
 * Nur beendete: ein laufendes Spiel ändert seinen Stand und gehört in den
 * aktuellen Abruf, nicht ins Archiv. Der Upsert ist idempotent und läuft bei
 * jedem Spielplan-Abruf (alle 5 Minuten) — dadurch heilt sich das Archiv selbst,
 * auch wenn ein Abruf einmal fehlschlägt.
 */
export async function archiviereSpiele(liga: string, spiele: ArchivSpiel[]): Promise<number> {
  if (!poolFuerArchiv) return 0;
  const fertig = spiele.filter((s) => s.beendet && s.datum);
  if (!fertig.length) return 0;

  let anzahl = 0;
  try {
    for (const s of fertig) {
      const r = await poolFuerArchiv.query(
        `INSERT INTO kalender_archiv
           (liga, spiel_id, saison, datum, zeit, heim_name, heim_kurz, gast_name, gast_kurz,
            heim_tore, gast_tore, spieltag, arena, aktualisiert)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13, Now())
         ON CONFLICT (liga, spiel_id) DO UPDATE SET
           datum = EXCLUDED.datum,
           zeit = EXCLUDED.zeit,
           heim_name = EXCLUDED.heim_name,
           heim_kurz = EXCLUDED.heim_kurz,
           gast_name = EXCLUDED.gast_name,
           gast_kurz = EXCLUDED.gast_kurz,
           heim_tore = EXCLUDED.heim_tore,
           gast_tore = EXCLUDED.gast_tore,
           spieltag = EXCLUDED.spieltag,
           arena = EXCLUDED.arena,
           aktualisiert = Now()`,
        [
          liga,
          s.id,
          saisonVon(s.datum!),
          s.datum,
          s.zeit,
          s.heim.name,
          s.heim.kurz,
          s.gast.name,
          s.gast.kurz,
          s.heimTore,
          s.gastTore,
          s.spieltag ?? null,
          s.arena ?? null,
        ],
      );
      anzahl += r.rowCount ?? 0;
    }
  } catch (e) {
    console.warn('[kalender] Archivieren:', e instanceof Error ? e.message : e);
  }
  return anzahl;
}

/* ----------------------------------------------------------------- Lesen */

/** Alle archivierten Spiele einer Liga. */
export async function archivSpiele(liga: string): Promise<ArchivSpiel[]> {
  if (!poolFuerArchiv) return [];
  try {
    const r = await poolFuerArchiv.query<{
      spiel_id: string;
      datum: string;
      zeit: string | null;
      heim_name: string;
      heim_kurz: string;
      gast_name: string;
      gast_kurz: string;
      heim_tore: number | null;
      gast_tore: number | null;
      spieltag: number | null;
      arena: string | null;
    }>(
      `SELECT spiel_id, datum, zeit, heim_name, heim_kurz, gast_name, gast_kurz,
              heim_tore, gast_tore, spieltag, arena
         FROM kalender_archiv WHERE liga = $1 ORDER BY datum`,
      [liga],
    );
    return r.rows.map((z) => ({
      id: z.spiel_id,
      datum: z.datum,
      zeit: z.zeit,
      heim: { name: z.heim_name, kurz: z.heim_kurz },
      gast: { name: z.gast_name, kurz: z.gast_kurz },
      heimTore: z.heim_tore,
      gastTore: z.gast_tore,
      beendet: true,
      spieltag: z.spieltag,
      arena: z.arena,
    }));
  } catch (e) {
    console.warn('[kalender] Archiv lesen:', e instanceof Error ? e.message : e);
    return [];
  }
}

/** Wie viele Spiele je Saison im Archiv liegen — für die Diagnose. */
export async function archivUebersicht(liga: string): Promise<Array<{ saison: string; anzahl: number }>> {
  if (!poolFuerArchiv) return [];
  try {
    const r = await poolFuerArchiv.query<{ saison: string; anzahl: string }>(
      `SELECT saison, COUNT(*) AS anzahl FROM kalender_archiv WHERE liga = $1
        GROUP BY saison ORDER BY saison`,
      [liga],
    );
    return r.rows.map((z) => ({ saison: z.saison, anzahl: Number(z.anzahl) }));
  } catch {
    return [];
  }
}
