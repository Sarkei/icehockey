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
  /** Wann der Wert gelesen wurde — Grundlage für die mitlaufende Uhr im Widget. */
  abgerufen: string;
};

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

  return {
    drittel: gelesen?.drittel ?? null,
    uhrSekunden: gelesen?.sekunden ?? null,
    pause: gelesen?.pause ?? false,
    dauerSekunden: gelesen?.dauer ?? null,
    schuesseHeim: schuss ? Number(schuss[1]) : null,
    schuesseGast: schuss ? Number(schuss[2]) : null,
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
    abgerufen: new Date().toISOString(),
  };
}
