/**
 * Ganzjahres-Spielplan eines Vereins.
 *
 * Der normale Spielplan-Endpunkt liefert je Liga nur einen Ausschnitt
 * (DEL: derzeitiger Monat, NHL: heute und morgen). Für den Kalender reicht das
 * nicht — dort soll die ganze Saison als Abo stehen und nach dem ersten
 * Eintragen von selbst mitlaufen.
 *
 * Deshalb hier ein eigener Weg pro Liga:
 *  - DEL2: der Ligaspielplan enthält bereits alle Partien der Saison.
 *  - DEL:  penny-del.org führt je Verein eine Spielplan-Seite mit allen 52 Spielen.
 *  - NHL:  api-web.nhle.com hat je Club einen Saisonplan (88 Spiele) als JSON.
 */

import type { Liga } from './ligen.js';
import type { SpielFuerKalender } from './kalender.js';

const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0 Safari/537.36';

const DEL = 'https://www.penny-del.org';
const NHL = 'https://api-web.nhle.com';

/** 6 Stunden Zwischenspeicher — der Spielplan ändert sich höchstens bei Verlegung. */
const SPEICHER_MS = 6 * 60 * 60_000;
const speicher = new Map<string, { zeit: number; spiele: SpielFuerKalender[] }>();

/* ------------------------------------------------------------------ Helfer */

/** HTML-Entities auflösen und Tags entfernen. */
function txt(roh: string): string {
  return String(roh ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&(?:#x([0-9a-f]+)|#(\d+));/gi, (_m, h, d) =>
      String.fromCodePoint(h ? parseInt(h, 16) : Number(d)),
    )
    .replace(/&auml;/g, 'ä')
    .replace(/&ouml;/g, 'ö')
    .replace(/&uuml;/g, 'ü')
    .replace(/&szlig;/g, 'ß')
    .replace(/\s+/g, ' ')
    .trim();
}

async function hole(url: string, akzeptiert = 'text/html,application/xhtml+xml'): Promise<string> {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: akzeptiert },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
}

/** „Schwenninger Wild Wings" → „schwenninger-wild-wings" (so heißen die DEL-Seiten). */
function delSlug(name: string): string {
  const ersetzt = name
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
  return ersetzt.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** Zeitpunkt in Berliner Ortszeit als „YYYY-MM-DD" / „HH:MM". */
function berlinTeile(datum: Date): { tag: string; zeit: string } {
  const f = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Berlin',
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  const p: Record<string, string> = {};
  for (const teil of f.formatToParts(datum)) p[teil.type] = teil.value;
  return {
    tag: `${p.year}-${p.month}-${p.day}`,
    zeit: `${String(Number(p.hour) % 24).padStart(2, '0')}:${p.minute}`,
  };
}

/* -------------------------------------------------------------------- DEL2 */

/** DEL2: der Ligaspielplan enthält alle Partien — nur durchreichen. */
async function del2Saison(ladeAlle: () => Promise<SpielFuerKalender[]>): Promise<SpielFuerKalender[]> {
  return ladeAlle();
}

/* --------------------------------------------------------------------- DEL */

/**
 * DEL-Spielplan eines Vereins.
 *
 * Aufbau der Seite: eine Tabelle mit den Spalten Datum (mit Uhrzeit in `<br>`),
 * Spieltag und Ergebniszelle. In der Ergebniszelle stehen zuerst Heim-, dann
 * Gastmannschaft (`team-meta__name`), danach die Tore in derselben Reihenfolge.
 */
async function delSaison(verein: string): Promise<SpielFuerKalender[]> {
  const slug = delSlug(verein);
  if (!slug) return [];
  const html = await hole(`${DEL}/teams/${slug}/spielplan`);

  const koerper = html.slice(html.indexOf('<tbody>'));
  const spiele: SpielFuerKalender[] = [];

  for (const tr of koerper.match(/<tr>([\s\S]*?)<\/tr>/g) ?? []) {
    const namen = [...tr.matchAll(/team-meta__name">([^<]+)</g)].map((m) => txt(m[1]));
    if (namen.length < 2) continue;

    const datumRoh = tr.match(/team-result__date">\s*(\d{2})\.(\d{2})\.(\d{4})/);
    if (!datumRoh) continue;
    const [, tag, monat, jahr] = datumRoh;

    // Uhrzeit steht in derselben Zelle hinter einem <br>.
    const zeitRoh = tr.match(/team-result__date">[\s\S]{0,200}?(\d{2}:\d{2})/)?.[1] ?? null;

    const tore = [...tr.matchAll(/team-result__score[^>]*>\s*(\d+)\s*</g)].map((m) => Number(m[1]));

    const spieltag = Number(txt(tr.match(/team-result__mvp">([\s\S]*?)<\/td>/)?.[1] ?? '')) || null;
    const hatErgebnis = /team-result__score/.test(tr);

    spiele.push({
      id: `del_${jahr}${monat}${tag}_${namen[0]}_${namen[1]}`.replace(/\s+/g, '_'),
      datum: `${jahr}-${monat}-${tag}`,
      zeit: zeitRoh,
      heim: { name: namen[0], kurz: namen[0].slice(0, 3).toUpperCase() },
      gast: { name: namen[1], kurz: namen[1].slice(0, 3).toUpperCase() },
      heimTore: hatErgebnis && tore.length >= 2 ? tore[0] : null,
      gastTore: hatErgebnis && tore.length >= 2 ? tore[1] : null,
      live: false,
      beendet: hatErgebnis && tore.length >= 2,
      spieltag,
      arena: null,
    });
  }
  return spiele;
}

/* --------------------------------------------------------------------- NHL */

/**
 * NHL-Saisonplan eines Clubs.
 *
 * Die Schnittstelle liefert `startTimeUTC` — für einen Kalender in Berlin ist
 * das der richtige Wert (Spiele finden oft nachts mitteleuropäischer Zeit
 * statt). Datum und Uhrzeit werden deshalb aus dem UTC-Zeitpunkt in Berliner
 * Ortszeit umgerechnet, nicht aus `gameDate` übernommen.
 */
/** Teamblock der NHL-Schnittstelle — je nach Endpunkt unterschiedlich gefüllt. */
type NhlTeam = {
  abbrev?: string;
  name?: { default?: string };
  commonName?: { default?: string };
  placeName?: { default?: string };
};

async function nhlSaison(kurz: string): Promise<SpielFuerKalender[]> {
  const abk = kurz.trim().toUpperCase();
  if (!/^[A-Z]{2,3}$/.test(abk)) return [];
  const roh = await hole(`${NHL}/v1/club-schedule-season/${abk}/now`, 'application/json');
  const d = JSON.parse(roh) as {
    games?: Array<{
      id: number;
      gameDate: string;
      startTimeUTC?: string;
      gameState?: string;
      venue?: { default?: string };
      homeTeam?: NhlTeam;
      awayTeam?: NhlTeam;
    }>;
  };

  /**
   * Vollen Vereinsnamen bauen.
   *
   * Der Saisonplan liefert nur `commonName` („Maple Leafs") und `placeName`
   * („Toronto"); `name` fehlt dort. Ohne Zusammensetzen stünde im Kalender
   * „Maple Leafs – Canadiens" statt „Toronto Maple Leafs – Montréal Canadiens".
   */
  const nameVon = (t: NhlTeam | undefined): string => {
    if (!t) return '';
    if (t.name?.default) return t.name.default;
    const ort = t.placeName?.default ?? '';
    const spitz = t.commonName?.default ?? '';
    const zusammen = `${ort} ${spitz}`.trim();
    return zusammen || t.abbrev || '';
  };

  const spiele: SpielFuerKalender[] = [];
  for (const g of d.games ?? []) {
    const start = g.startTimeUTC ? new Date(g.startTimeUTC) : null;
    const teile = start ? berlinTeile(start) : { tag: g.gameDate, zeit: '19:30' };
    const zustand = String(g.gameState ?? '').toUpperCase();
    // OFF/FINAL = beendet; LIVE/CRIT = läuft; FUT/PRE = geplant.
    const beendet = zustand === 'OFF' || zustand === 'FINAL';
    const live = /LIVE|CRIT/.test(zustand);

    const heim = nameVon(g.homeTeam);
    const gast = nameVon(g.awayTeam);
    if (!heim || !gast) continue;

    spiele.push({
      id: `nhl_${g.id}`,
      datum: teile.tag,
      zeit: teile.zeit,
      heim: { name: heim, kurz: (g.homeTeam as { abbrev?: string })?.abbrev ?? heim.slice(0, 3) },
      gast: { name: gast, kurz: (g.awayTeam as { abbrev?: string })?.abbrev ?? gast.slice(0, 3) },
      heimTore: null,
      gastTore: null,
      live,
      beendet,
      spieltag: null,
      arena: g.venue?.default ?? null,
    });
  }
  return spiele;
}

/* ------------------------------------------------------------------ Ausgabe */

/**
 * Alle Spiele der Saison für einen Verein.
 *
 * `verein` ist der Name aus dem Konto („Starbulls Rosenheim"), `kurz` das
 * Kürzel aus der Tabelle. Beides wird gebraucht: die NHL kennt nur Kürzel,
 * die DEL nur Namen.
 */
export async function saisonSpiele(
  liga: Liga,
  verein: string,
  kurz: string,
  alleSpiele: () => Promise<SpielFuerKalender[]>,
): Promise<SpielFuerKalender[]> {
  const schluessel = `${liga}:${delSlug(verein)}:${kurz.toLowerCase()}`;
  const jetzt = Date.now();
  const alt = speicher.get(schluessel);
  if (alt && jetzt - alt.zeit < SPEICHER_MS) return alt.spiele;

  let spiele: SpielFuerKalender[] = [];
  try {
    if (liga === 'del2') spiele = await del2Saison(alleSpiele);
    else if (liga === 'del') spiele = await delSaison(verein);
    else spiele = await nhlSaison(kurz);
  } catch (e) {
    console.warn('[saison]', schluessel, e instanceof Error ? e.message : e);
    // Bei Fehlern den letzten Stand behalten, sonst wäre der Kalender leer.
    return alt?.spiele ?? [];
  }

  if (!spiele.length && alt) return alt.spiele;
  speicher.set(schluessel, { zeit: jetzt, spiele });
  return spiele;
}
