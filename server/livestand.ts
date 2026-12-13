/**
 * Live-Stand einer laufenden Partie: Drittel, Uhr, Torschüsse.
 *
 * Warum das eine eigene Datei ist: der Spielplan (ligen.ts) kennt nur Stand und
 * „läuft", nicht die Spieluhr. Die steht auf der Spielseite, und die wird hier
 * gezielt für die eine laufende Partie gelesen — nicht für die ganze Liga.
 *
 * Was die Quellen hergeben (geprüft 11.12.2026 an laufenden Spielen):
 *  - DEL2 (del-2.org): Drittel und Spielzeit als „2. Drittel (26:43)" — ab dem
 *    zweiten Drittel die Gesamtspielzeit, `drittel.ts` rechnet um. Torschüsse
 *    stehen live in der Seitenleiste derselben Spielseite („Schüsse auf Tor").
 *  - NHL (api-web.nhle.com): Drittel, Restzeit und Torschüsse je Team (Summe der
 *    `sog` aller Spieler) — die Schnittstelle liefert alles drei.
 */

import { hole } from './del2.js';
import { spielSlug } from './spieldetail.js';
import { parseDrittel } from './drittel.js';
import type { Liga, Spiel } from './ligen.js';

export type LiveStand = {
  /** Laufendes Drittel (1–3, bei Verlängerung 4). */
  drittel: number | null;
  /** Im laufenden Drittel verstrichene Sekunden. */
  uhrSekunden: number | null;
  /** Drittelpause: die Uhr steht, es läuft kein Bully. */
  pause: boolean;
  /** Länge des laufenden Drittels in Sekunden (20 min, Verlängerung 5 min). */
  dauerSekunden: number | null;
  /** Torschüsse je Team, wenn die Quelle sie live liefert. */
  schuesseHeim: number | null;
  schuesseGast: number | null;
  /**
   * Wer gerade in Überzahl spielt — aus den Strafen des Spielverlaufs.
   * `null` heißt: Gleichzahl, Drittelpause oder die Quelle liefert keine
   * Strafen (NHL im Boxscore).
   */
  ueberzahl: 'heim' | 'gast' | null;
  /** Restsekunden der kleinsten laufenden Strafe des Teams in Unterzahl. */
  ueberzahlSekunden: number | null;
  /** Wann der Wert gelesen wurde — Grundlage für die mitlaufende Uhr im Widget. */
  abgerufen: string;
};

/** Eine Strafe aus dem Spielverlauf, mit Beginn auf der Gesamtspieluhr. */
export type Strafe = { team: 'heim' | 'gast'; beginn: number; dauer: number };

/** Gesamtspielzeit in Sekunden aus Drittel und verstrichener Drittelzeit. */
export function gesamtSekunden(drittel: number, sekunden: number): number {
  if (drittel >= 4) return 60 * 60 + sekunden;
  return (drittel - 1) * 20 * 60 + sekunden;
}

/**
 * Strafen aus dem Spielverlauf lesen.
 *
 * del-2.org schreibt jede Strafe als eigenen Block:
 *   <article class="game-timeline-event game-timeline-event-home
 *            game-timeline-event-penalty"> … <span class="game-timeline-type">STRAFE
 *   … <span class="game-timeline-duration">2 Min</span>
 *   … <time class="game-timeline-clock">23:23</time>
 * Die Uhr im Block ist die **Gesamtspielzeit** (2. Drittel = 20:00–40:00), nicht
 * die Zeit im Drittel. Deshalb wird sie hier nicht umgerechnet.
 *
 * Wer eine Überzahl hat, ergibt sich aus den laufenden Strafen: 10- und
 * 20-Minuten-Strafen (Disziplinar, Spieldauer) ändern die Mannschaftsstärke
 * nicht und werden deshalb nicht gezählt.
 */
export function strafenAusVerlauf(html: string): Strafe[] {
  const liste: Strafe[] = [];
  const bloecke = html.matchAll(
    /<article class="game-timeline-event game-timeline-event-(home|away)[^"]*">([\s\S]*?)<\/article>/g,
  );
  for (const [, seite, block] of bloecke) {
    if (!/game-timeline-type">\s*STRAFE/i.test(block)) continue;
    const uhr = block.match(/game-timeline-clock">\s*(\d{1,3}):(\d{2})/i);
    const minuten = block.match(/game-timeline-duration">\s*(\d{1,2})\s*Min/i);
    if (!uhr || !minuten) continue;
    const dauer = Number(minuten[1]) * 60;
    /* Nur Strafen, die in Unterzahl spielen lassen (2 und 5 Minuten). */
    if (dauer <= 0 || dauer > 5 * 60) continue;
    liste.push({
      team: seite === 'home' ? 'heim' : 'gast',
      beginn: Number(uhr[1]) * 60 + Number(uhr[2]),
      dauer,
    });
  }
  return liste;
}

/**
 * Wer ist in Überzahl — und wie lange noch?
 *
 * Verglichen wird die Anzahl laufender Strafen. 4 gegen 4 ist keine Überzahl,
 * ebenso wenig die Drittelpause: dort steht die Uhr, und es spielt niemand.
 */
export function ueberzahlAus(
  strafen: Strafe[],
  drittel: number | null,
  uhrSekunden: number | null,
  pause: boolean,
): { ueberzahl: 'heim' | 'gast' | null; sekunden: number | null } {
  if (pause || drittel == null || uhrSekunden == null) return { ueberzahl: null, sekunden: null };
  const jetzt = gesamtSekunden(drittel, uhrSekunden);
  const laufend = strafen.filter((s) => s.beginn <= jetzt && jetzt < s.beginn + s.dauer);
  const heim = laufend.filter((s) => s.team === 'heim');
  const gast = laufend.filter((s) => s.team === 'gast');
  if (heim.length === gast.length) return { ueberzahl: null, sekunden: null };
  const unterzahl = heim.length > gast.length ? heim : gast;
  const rest = Math.min(...unterzahl.map((s) => s.beginn + s.dauer - jetzt));
  return { ueberzahl: heim.length > gast.length ? 'gast' : 'heim', sekunden: rest };
}

const NHL = 'https://api-web.nhle.com';

/** 20 s: die Widgets fragen alle 45 s, die App beim Öffnen. Reicht und schont die Quelle. */
const TTL = 20_000;

const cache = new Map<string, { zeit: number; wert: LiveStand | null }>();

export async function ladeLiveStand(liga: Liga, spiel: Spiel): Promise<LiveStand | null> {
  const schluessel = `${liga}|${spiel.id}`;
  const treffer = cache.get(schluessel);
  if (treffer && Date.now() - treffer.zeit < TTL) return treffer.wert;

  let wert: LiveStand | null = null;
  try {
    if (liga === 'nhl') wert = await nhlStand(spiel);
    else if (liga === 'del2') wert = await del2Stand(spiel);
  } catch {
    /* Kein Live-Stand ist kein Fehler: das Widget zeigt dann nur den Stand. */
    wert = null;
  }
  cache.set(schluessel, { zeit: Date.now(), wert });
  return wert;
}

async function del2Stand(spiel: Spiel): Promise<LiveStand | null> {
  const slug = `${spielSlug(spiel.heim.name, spiel.gast.name)}_${spiel.id}`;
  const html = await hole(`/spiel/${slug}`);
  const status = html.match(/game-hero-status[^>]*>\s*([^<]*)</i)?.[1] ?? '';
  const gelesen = parseDrittel(status);

  /*
   * Torschüsse stehen live in der Seitenleiste derselben Seite:
   *   <strong>14</strong><span>Schüsse auf Tor</span><strong>9</strong>
   * Das war bisher als „gibt es erst nach dem Spiel" abgehakt — falsch, die
   * Werte wandern während der Partie. Fehlt der Block, bleibt es bei `null`.
   */
  const schuss =
    html.match(
      /<strong>(\d{1,3})<\/strong>\s*<span>\s*Sch(?:ü|ue)sse auf Tor\s*<\/span>\s*<strong>(\d{1,3})<\/strong>/i,
    ) ?? null;

  /*
   * Überzahl aus den Strafen des Verlaufs. Die Seite lädt sich selbst alle 30
   * Sekunden neu, ein Cache von 20 s ist also frisch genug.
   */
  const ueberzahl = ueberzahlAus(
    strafenAusVerlauf(html),
    gelesen?.drittel ?? null,
    gelesen?.sekunden ?? null,
    gelesen?.pause ?? false,
  );

  return {
    drittel: gelesen?.drittel ?? null,
    uhrSekunden: gelesen?.sekunden ?? null,
    pause: gelesen?.pause ?? false,
    dauerSekunden: gelesen?.dauer ?? null,
    schuesseHeim: schuss ? Number(schuss[1]) : null,
    schuesseGast: schuss ? Number(schuss[2]) : null,
    ueberzahl: ueberzahl.ueberzahl,
    ueberzahlSekunden: ueberzahl.sekunden,
    abgerufen: new Date().toISOString(),
  };
}

async function nhlStand(spiel: Spiel): Promise<LiveStand | null> {
  const id = String(spiel.id).replace(/^nhl_/, '');
  const res = await fetch(`${NHL}/v1/gamecenter/${id}/boxscore`, {
    headers: { 'User-Agent': 'icehockey-widget/1.0', Accept: 'application/json' },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) return null;
  const d = (await res.json()) as {
    periodDescriptor?: { number?: number; periodType?: string };
    clock?: { secondsRemaining?: number; inIntermission?: boolean };
    playerByGameStats?: {
      homeTeam?: { forwards?: Array<{ sog?: number }>; defense?: Array<{ sog?: number }> };
      awayTeam?: { forwards?: Array<{ sog?: number }>; defense?: Array<{ sog?: number }> };
    };
  };

  const drittel = d.periodDescriptor?.number ?? null;
  const typ = String(d.periodDescriptor?.periodType ?? 'REG');
  const dauer = /OT|SO/i.test(typ) ? 5 * 60 : 20 * 60;
  /* In der Pause steht die Uhr: `secondsRemaining` bleibt dann auf 0 bzw. 1200. */
  const rest = d.clock?.secondsRemaining;
  const sekunden = typeof rest === 'number' ? Math.max(0, dauer - rest) : null;

  const schuesse = (seite: 'homeTeam' | 'awayTeam'): number | null => {
    const team = d.playerByGameStats?.[seite];
    if (!team) return null;
    const spieler = [...(team.forwards ?? []), ...(team.defense ?? [])];
    if (spieler.length === 0) return null;
    return spieler.reduce((summe, p) => summe + (p.sog ?? 0), 0);
  };

  return {
    drittel,
    uhrSekunden: sekunden,
    pause: d.clock?.inIntermission === true,
    dauerSekunden: sekunden == null ? null : dauer,
    schuesseHeim: schuesse('homeTeam'),
    schuesseGast: schuesse('awayTeam'),
    /* Der Boxscore der NHL führt Strafen je Spieler, aber nicht den Stand der
       Mannschaftsstärke — hier bleibt es deshalb bei „unbekannt". */
    ueberzahl: null,
    ueberzahlSekunden: null,
    abgerufen: new Date().toISOString(),
  };
}
