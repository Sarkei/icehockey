/**
 * DEL2-Daten von del-2.org lesen.
 *
 * Die Seite hat keine offizielle API — alles kommt aus dem HTML. Zwei Dinge sind
 * dabei entscheidend:
 *
 * 1. **Ein normaler User-Agent ist Pflicht.** Ohne ihn antwortet der Server mit
 *    HTTP 403. Ein leerer Client wird sofort abgewiesen.
 * 2. **Das HTML ist stabil genug**, aber die Struktur ist nicht dokumentiert.
 *    Deshalb wird jede Stelle einzeln geprüft und bei fehlenden Daten lieber
 *    nichts zurückgegeben als geraten.
 */

const BASIS = 'https://www.del-2.org';

/** DEL2-Club-IDs, die in der App vorkommen. */
const VEREIN_NAMEN: Record<number, string> = {
  44: 'Rosenheim',
  16: 'Regensburg',
  3: 'Dresden',
  212: 'Weiden',
  213: 'Düsseldorf',
  14: 'Bietigheim',
};

/** Ohne diesen Header antwortet del-2.org mit 403. */
const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0 Safari/537.36';

export type Team = { name: string; kurz: string };

export type TabellenZeile = {
  rang: number;
  team: string;
  kurz: string;
  spiele: number;
  tore: number;
  gegentore: number;
  punkte: number;
  diff: number;
  /** Form der letzten Spiele als S/S/N-Folge. */
  form: string;
};

export type Spiel = {
  id: string;
  /** Datum als YYYY-MM-DD, falls erkennbar. */
  datum: string | null;
  zeit: string | null;
  heim: Team;
  gast: Team;
  heimTore: number | null;
  gastTore: number | null;
  /** true, wenn das Spiel läuft. */
  live: boolean;
  beendet: boolean;
  spieltag: number | null;
  /** Nur wenn die Seite es hergibt. */
  arena: string | null;
  zuschauer: number | null;
};

export type News = {
  titel: string;
  url: string;
  datum: string | null;
  /** Kurzer Anreißer, falls vorhanden. */
  teiler: string | null;
};

/** HTML-Entities auflösen und Tags entfernen. */
export function text(roh: string): string {
  return String(roh ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    /*
     * Numerische Entities generisch auflösen: `&#39;`, `&#039;`, `&#x27;` —
     * die feste Liste unten kannte nur `&#39;`, dadurch stand bei Spielern wie
     * „O'Donnell" ein `O&#039;Donnell` in der Anzeige.
     */
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&auml;/g, 'ä')
    .replace(/&ouml;/g, 'ö')
    .replace(/&uuml;/g, 'ü')
    .replace(/&Auml;/g, 'Ä')
    .replace(/&Ouml;/g, 'Ö')
    .replace(/&Uuml;/g, 'Ü')
    .replace(/&szlig;/g, 'ß')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function hole(pfad: string): Promise<string> {
  const res = await fetch(`${BASIS}${pfad}`, {
    headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`del-2.org ${pfad}: HTTP ${res.status}`);
  return res.text();
}

/* ---------------------------------------------------------------- Tabelle */

/**
 * Tabelle lesen.
 *
 * Die Seite liefert eine echte `<table>`; die Spalten sind Rang, Logo, Club,
 * Spiele, Tore, Gegentore, Punkte, Diff, dann Statistiken und Form.
 */
export async function ladeTabelle(): Promise<TabellenZeile[]> {
  const html = await hole('/tabelle/');
  const tabMatch = html.match(/<table[^>]*>([\s\S]*?)<\/table>/i);
  if (!tabMatch) return [];

  const zeilen: TabellenZeile[] = [];
  for (const tr of tabMatch[1].match(/<tr[^>]*>([\s\S]*?)<\/tr>/gi) ?? []) {
    const zellen = [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => text(m[1]));
    if (zellen.length < 8) continue;
    const rang = Number(zellen[0]);
    if (!Number.isFinite(rang) || rang <= 0) continue;

    // Club steht an Index 2, die Kürzel stecken im Logo-Alt oder im Link.
    const clubName = zellen[2] ?? '';
    if (!clubName) continue;

    const zahl = (i: number) => {
      const v = Number(String(zellen[i] ?? '').replace(/[^\d-]/g, ''));
      return Number.isFinite(v) ? v : 0;
    };

    // Form: die letzten Zellen mit S/N-Serien
    const formTeile = zellen.slice(8).join(' ');
    const form = (formTeile.match(/\b[SNU]\b/g) ?? []).join('');

    zeilen.push({
      rang,
      team: clubName,
      kurz: kuerzelAus(clubName, tr),
      spiele: zahl(3),
      tore: zahl(4),
      gegentore: zahl(5),
      punkte: zahl(6),
      diff: zahl(7),
      form,
    });
  }
  return zeilen;
}

/**
 * Kürzel (z. B. SBR) aus der Tabellenzeile ziehen.
 *
 * Die Seite setzt das Kürzel in einen eigenen Span; das Logo hat ein leeres
 * alt-Attribut. Deshalb wird der Text der Zelle nach einem 2–4-stelligen
 * Großbuchstaben-Block durchsucht.
 */
function kuerzelAus(name: string, zeile: string): string {
  const spans = [...zeile.matchAll(/<span[^>]*>\s*([A-ZÄÖÜ]{2,4})\s*<\/span>/g)].map((m) => m[1]);
  const treffer = spans.find((k) => k !== name.toUpperCase());
  if (treffer) return treffer;
  return name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 3);
}

/* ----------------------------------------------------------------- Spiele */

/**
 * Spiele von der Live-Seite lesen.
 *
 * Die Live-Seite zeigt laufende und beendete Spiele oben, danach kommende. Die
 * Blöcke sind gleich aufgebaut: Kürzel, Tore, Kürzel, Status/Zeit.
 */
export async function ladeLiveSpiele(): Promise<Spiel[]> {
  const html = await hole('/live/');
  return parseSpiele(html);
}

/** Spielplan (auch kommende Spieltage). */
export async function ladeSpielplan(club?: number, runde?: number): Promise<Spiel[]> {
  const params = new URLSearchParams();
  if (club) params.set('club', String(club));
  if (runde) params.set('round', String(runde));
  const qs = params.toString();
  const html = await hole(`/spielplan/${qs ? `?${qs}` : ''}`);
  return parseSpiele(html);
}

/**
 * Spiele aus einem HTML-Dokument lesen.
 *
 * Die Seite beschreibt jede Spielkarte vollständig im `aria-label`:
 *   aria-label="Eisbären Regensburg 2 zu 4 Starbulls Rosenheim, Beendet"
 *   aria-label="EC Kassel Huskies - zu - Eisbären Regensburg, 27.11. 19:30 Uhr"
 *
 * Das ist deutlich stabiler als verschachtelte Divs zu durchsuchen, deshalb wird
 * der Text von dort gelesen. Die Kürzel stehen in `.fw-bold`-Spans.
 */
function parseSpiele(html: string): Spiel[] {
  const spiele: Spiel[] = [];
  const gesehen = new Set<string>();

  // Jede Karte: Link mit aria-label und Spiel-ID
  /*
   * Der Spieltag steht als Attribut am Spielblock:
   *   <div class="games-row ..." data-gameday="1" data-status="played" …>
   * Das ist verlässlich. Vorher wurde im Text 4000 Zeichen rückwärts nach
   * „12. Spt" gesucht — dabei bekam fast jedes Spiel den Spieltag 19, weil
   * die Suche über alle Spiele hinweg lief.
   */
  /*
   * Der Spieltag steht am Spielblock (`data-gameday`), der Link mit dem
   * `aria-label` im selben Block. Der Block endet mit dem `</a>` des
   * Spiel-Links — `.` ohne `s`-Flag überschreitet keine Zeile, deshalb wird
   * zeilenweise bis zum Link gesucht.
   */
  const karten = html.matchAll(
    /<div[^>]*data-gameday="(\d{1,2})"[^>]*>[\s\S]{0,2500}?<a[^>]*href="\/spiel\/([a-z0-9-]+)_(\d+)"[^>]*aria-label="([^"]*)"/gi,
  );

  for (const m of karten) {
    const [, spieltagRoh, slug, id, label] = m;
    if (gesehen.has(id)) continue;
    gesehen.add(id);

    /*
     * Label-Form auf del-2.org:
     *   „Spielpaarung: Dresdner Eislöwen gegen EC Kassel Huskies am
     *    18.09.2026, Ergebnis: 3 zu 7"
     *   Bei offenen Spielen fehlt „Ergebnis:", dann steht dort „- zu -".
     */
    const ohnePrefix = label.replace(/^Spielpaarung:\s*/i, '').trim();
    const treffer = ohnePrefix.match(
      /^(.+?)\s+gegen\s+(.+?)\s+am\s+(\d{2}\.\d{2}\.\d{2,4})(?:,(?:\s*Ergebnis:)?\s*(\d+|-)\s+zu\s+(\d+|-))?/i,
    );
    if (!treffer) continue;

    const [, heimName, gastNameRoh, datumRoh, heimTor, gastTor] = treffer;
    const gastName = gastNameRoh;
    const status = '';
    const heimTore = heimTor === '-' ? null : Number(heimTor);
    const gastTore = gastTor === '-' ? null : Number(gastTor);

    // Kürzel aus den fw-bold-Spans der Karte
    const kuerzel = [...m[0].matchAll(/<span class="fw-bold">([A-ZÄÖÜ]{2,4})<\/span>/g)].map((x) => x[1]);

    /*
     * Ob ein Spiel beendet ist, steht als `data-status="played"` am Block.
     * Vorher kam es aus dem Label — das enthält aber nur das Ergebnis.
     */
    const statusRoh = m[0].match(/data-status="([a-z]+)"/i)?.[1] ?? '';
    const beendet = /played|beendet|finished/i.test(statusRoh);

    /*
     * Live erkennen.
     *
     * Die Quelle setzt `data-status="live"`, sobald das Spiel läuft — auch
     * beim Stand von 0:0. Diese Angabe wurde bisher ignoriert, weil ein
     * Kommentar hier behauptete, den Status gäbe es nicht; `live` hing
     * stattdessen an vorhandenen Toren. Folge: In den ersten Minuten und bei
     * jedem 0:0 blieb die App auf „anstehend", obwohl gespielt wurde.
     *
     * Reihenfolge:
     *   1. `data-status="live"` → live
     *   2. nicht beendet, aber Tore eingetragen → live (ältere Spielpläne ohne
     *      Statusangabe)
     */
    const statusLive = /live|running|1st|2nd|3rd|period|drittel/i.test(statusRoh);
    const live = statusLive || (!beendet && heimTore != null && gastTore != null);

    // Datum steht im Label („am 18.09.2026"), die Uhrzeit in der Meta-Zeile.
    const datumLabel = datumRoh.match(/^(\d{2})\.(\d{2})\.(\d{2,4})$/);
    const zeitMatch = null;

    spiele.push({
      id,
      datum: datumLabel
        ? `20${datumLabel[3].slice(-2)}-${datumLabel[2]}-${datumLabel[1]}`
        : null,
      // Uhrzeit steht im Spielblock als „19:30" in .games-meta-time
      zeit: text(m[0].match(/games-meta-time[^>]*>\s*(\d{2}:\d{2})/)?.[1] ?? '') || null,
      heim: { name: text(heimName), kurz: kuerzel[0] ?? '' },
      gast: { name: text(gastName), kurz: kuerzel[1] ?? '' },
      heimTore,
      gastTore,
      live,
      beendet,
      spieltag: Number(spieltagRoh) || null,
      arena: null,
      zuschauer: null,
    });
  }

  return spiele;
}

/** „27.11." in ein Datum mit dem laufenden Jahr umrechnen. */
function datumAusKurz(kurz: string): string | null {
  const m = kurz.match(/^(\d{2})\.(\d{2})$/);
  if (!m) return null;
  const jetzt = new Date();
  // Saison läuft über den Jahreswechsel: Monate 1–7 gehören ins Folgejahr,
  // wenn wir schon im Herbst sind.
  let jahr = jetzt.getFullYear();
  const monat = Number(m[2]);
  if (monat < 6 && jetzt.getMonth() >= 7) jahr += 1;
  return `${jahr}-${m[2]}-${m[1]}`;
}

/** Spieltag aus der Umgebung des Links lesen. */
function spieltagAus(html: string, pos: number): number | null {
  const umgebung = html.slice(Math.max(0, pos - 4000), pos);
  const treffer = [...umgebung.matchAll(/(\d{1,2})\.\s*Spt/gi)];
  const letzte = treffer[treffer.length - 1];
  return letzte ? Number(letzte[1]) : null;
}

/* ------------------------------------------------------------------- News */

/**
 * News der Liga oder eines Vereins.
 *
 * Artikel-Links haben die Form `/news/<slug>_<id>`. Der Titel steckt im
 * `<h2>`/`<h3>` oder im `aria-label` der Karte.
 */
export async function ladeNews(club?: number, limit = 12): Promise<News[]> {
  const html = await hole(club ? `/news/?club=${club}` : '/news');

  /*
   * Manche Vereine haben keine eigenen Meldungen — die Seite antwortet dann mit
   * „Keine News gefunden." Statt einer leeren Liste wird in dem Fall auf die
   * Liga-News zurückgefallen, gefiltert nach Vereinsnamen. So bleibt der
   * News-Bereich auch für Vereine ohne Redaktion nützlich.
   */
  if (club && /Keine News gefunden/i.test(html)) {
    const alle = await ladeNews(undefined, 40);
    const verein = VEREIN_NAMEN[club]?.toLowerCase();
    const passend = verein
      ? alle.filter((n) => n.titel.toLowerCase().includes(verein.split(' ')[0].toLowerCase()))
      : [];
    return (passend.length ? passend : alle.slice(0, limit)).slice(0, limit);
  }
  const eintraege = new Map<string, News>();

  for (const m of html.matchAll(/href="(\/news\/[a-z0-9-]+_\d+)"/gi)) {
    const url = m[1];
    if (eintraege.has(url)) continue;

    // Der Titel steht im umgebenden Block — als Überschrift oder aria-label.
    const umgebung = html.slice(m.index ?? 0, (m.index ?? 0) + 1200);
    let titel = '';

    const ueberschrift = umgebung.match(/<h[234][^>]*>([\s\S]{5,200}?)<\/h[234]>/i);
    if (ueberschrift) titel = text(ueberschrift[1]);

    if (!titel) {
      const aria = umgebung.match(/aria-label="([^"]{12,200})"/i);
      if (aria) titel = text(aria[1]);
    }

    // Fallback: längster Text im Block
    if (!titel) {
      const texte = [...umgebung.matchAll(/>([^<>]{20,160})</g)]
        .map((x) => text(x[1]))
        .filter((t) => t.length > 20 && !/^(Weiterlesen|Mehr|Alle|News)$/i.test(t));
      titel = texte[0] ?? '';
    }
    if (!titel || titel.length < 12) continue;

    const datMatch = umgebung.match(/(\d{2})\.(\d{2})\.(\d{4})/);
    eintraege.set(url, {
      titel,
      url: `${BASIS}${url}`,
      datum: datMatch ? `${datMatch[3]}-${datMatch[2]}-${datMatch[1]}` : null,
      teiler: null,
    });
    if (eintraege.size >= limit) break;
  }
  return [...eintraege.values()];
}

/* ---------------------------------------------------------------- Spiel */

export type SpielDetail = {
  id: string;
  heim: Team;
  gast: Team;
  heimTore: number | null;
  gastTore: number | null;
  beendet: boolean;
  datum: string | null;
  arena: string | null;
  zuschauer: number | null;
  spieltag: number | null;
  /** Tore mit Zeit und Schütze. */
  tore: Array<{ zeit: string; team: string; spieler: string; assist: string | null; stand: string }>;
  /** Drittel-Ergebnisse. */
  drittel: Array<{ nummer: number; heim: number; gast: number }>;
  /** Aufstellung: Reihen mit Spielern. */
  lineup: Array<{ team: string; reihen: Array<{ label: string; spieler: Array<{ nummer: string; name: string; position: string }> }> }>;
  /** Statistik-Tabellen, falls die Seite sie liefert. */
  stats: Array<{ label: string; heim: string; gast: string }>;
};

/**
 * Ein Spiel im Detail lesen.
 *
 * Die Detailseite hat eigene Unterseiten: `/spiel/<slug>/lineup` und
 * `/spiel/<slug>/boxscore`. Alle drei werden geholt und zusammengeführt — die
 * Aufstellung und die Spielerstatistiken stehen nicht im Hauptdokument.
 */
export async function ladeSpielDetail(slug: string): Promise<SpielDetail | null> {
  const [haupt, lineupHtml, boxHtml] = await Promise.all([
    hole(`/spiel/${slug}`).catch(() => ''),
    hole(`/spiel/${slug}/lineup`).catch(() => ''),
    hole(`/spiel/${slug}/boxscore`).catch(() => ''),
  ]);
  if (!haupt) return null;

  const detail = parseSpielDetail(haupt, slug);
  if (!detail) return null;
  detail.lineup = parseLineup(lineupHtml);
  detail.stats = parseBoxscore(boxHtml);
  return detail;
}

function parseSpielDetail(html: string, slug: string): SpielDetail | null {
  const idMatch = slug.match(/_(\d+)$/);
  const id = idMatch ? idMatch[1] : slug;

  /*
   * Drittel-Ergebnisse stehen als `<small>1.</small>2:0` im Markup — genau drei
   * Stück. Das ist die zuverlässigste Stelle für das Ergebnis.
   */
  const drittel: SpielDetail['drittel'] = [];
  for (const m of html.matchAll(/<small>(\d)\.<\/small>\s*(\d{1,2})\s*:\s*(\d{1,2})/g)) {
    const nummer = Number(m[1]);
    if (nummer < 1 || nummer > 5) continue;
    if (drittel.some((d) => d.nummer === nummer)) continue;
    drittel.push({ nummer, heim: Number(m[2]), gast: Number(m[3]) });
  }
  drittel.sort((a, b) => a.nummer - b.nummer);

  const heimTore = drittel.length ? drittel.reduce((a, d) => a + d.heim, 0) : null;
  const gastTore = drittel.length ? drittel.reduce((a, d) => a + d.gast, 0) : null;

  // Teams aus dem Titel: „DEL2 | Eisbären Regensburg vs Starbulls Rosenheim"
  const titelMatch = html.match(/<title>[^|]*\|\s*([^<]+)<\/title>/i);
  const titel = titelMatch ? text(titelMatch[1]) : '';
  const teams = titel.split(/\s+vs\.?\s+/i);
  const heimName = teams[0] ? text(teams[0]) : '';
  const gastName = teams[1] ? text(teams[1]) : '';

  // Kürzel aus der Seite (die Logos tragen keine Alt-Texte)
  const kuerzel = [...html.matchAll(/<span class="[^"]*team-short[^"]*"[^>]*>\s*([A-ZÄÖÜ]{2,4})\s*<\/span>/g)].map((m) => m[1]);

  const zuschauerMatch = html.match(/([\d.]+)\s*Zuschauer/i);
  const arenaMatch = html.match(/([A-ZÄÖÜ][\wäöüß.\-\s]{3,40}(?:Arena|Stadion|Halle|Dome))\s*\|/);
  const spieltagMatch = html.match(/Spieltag:\s*(\d+)/i);
  const datumMatch = html.match(/(\d{2})\.(\d{2})\.(\d{2})\s+(\d{2}:\d{2})/);

  /*
   * Tore im Spielverlauf sind im Hauptdokument NICHT als Daten vorhanden — die
   * Seite zeigt dort nur „Top 3 Spieler" mit Toren/Assists. Ein Tor-für-Tor-
   * Verlauf mit Minute gibt es erst mit einer bezahlten Live-Quelle (SportStatsAPI
   * ab Stufe 3). Deshalb: Top-Spieler lesen, keine Tore erfinden.
   */
  const tore: SpielDetail['tore'] = [];
  const topBlock = html.match(/Top 3 Spieler([\s\S]{0,2500}?)(?:VIDEOS|Spieltagsbericht|SPIELBERICHT|$)/i);
  if (topBlock) {
    for (const m of topBlock[1].matchAll(/#(\d{1,2})[\s\S]{0,40}?>([A-ZÄÖÜ][\wäöüß.\-\s]{2,30})<[\s\S]{0,120}?Tore\s*(\d+)[\s\S]{0,60}?Assists\s*(\d+)/gi)) {
      tore.push({
        zeit: '',
        team: '',
        spieler: text(m[2]),
        assist: `Tore ${m[3]}, Assists ${m[4]}`,
        stand: '',
      });
    }
  }

  return {
    id,
    heim: { name: heimName, kurz: kuerzel[0] ?? '' },
    gast: { name: gastName, kurz: kuerzel[1] ?? '' },
    heimTore,
    gastTore,
    beendet: /Spiel beendet|Beendet/i.test(html),
    datum: datumMatch ? `20${datumMatch[3]}-${datumMatch[2]}-${datumMatch[1]}` : null,
    arena: arenaMatch ? text(arenaMatch[1]) : null,
    zuschauer: zuschauerMatch ? Number(zuschauerMatch[1].replace(/\./g, '')) : null,
    spieltag: spieltagMatch ? Number(spieltagMatch[1]) : null,
    tore,
    drittel,
    lineup: [],
    stats: [],
  };
}

/** Ein Spieler in der Aufstellung. */
type AufstellungsSpieler = { nummer: string; name: string; position: string };
/** Eine Reihe (Starting Six, 1.–4. Reihe, Torhüter). */
type AufstellungsReihe = { label: string; spieler: AufstellungsSpieler[] };

/** Aufstellung: Reihen mit Nummer, Name und Position. */
function parseLineup(html: string): SpielDetail['lineup'] {
  if (!html) return [];

  /*
   * Aufbau der Lineup-Seite (geprüft 27.11.2026):
   *
   *   <div id="pills-0">  … Starting Six …
   *     <div class="lineup-team-label lineup-team-home"><span>Heim</span>
   *          <strong>Dresdner Eislöwen</strong></div>
   *     <a class="lineup-player lineup-player-goalie-home" href="…">
   *        <span class="player-card-jersey">#40</span>
   *        <span class="lineup-player-name d-md-block d-none">Fabian <b>Hegmann</b></span>
   *        <span class="lineup-player-position">G</span>
   *
   * Die Reihen sind Bootstrap-Tabs (pills-0 … pills-4). Jeder Container enthält
   * BEIDE Teams, getrennt über `lineup-team-home` / `lineup-team-away`.
   *
   * Frühere Fassung suchte „Starting Six" im Fließtext und fand dort nur die
   * Tab-Beschriftungen — die Aufstellung blieb deshalb immer leer.
   */
  const reihenLabels: Record<string, string> = {
    'pills-0': 'Starting Six',
    'pills-1': '1. Reihe',
    'pills-2': '2. Reihe',
    'pills-3': '3. Reihe',
    'pills-4': '4. Reihe',
  };

  const jeTeam = new Map<string, AufstellungsReihe[]>();

  for (const [id, label] of Object.entries(reihenLabels)) {
    const start = html.indexOf(`id="${id}"`);
    if (start < 0) continue;
    // Block bis zum nächsten pill-Container
    const naechster = html.slice(start + 10).search(/id="pills-\d"/);
    const block = html.slice(start, naechster > 0 ? start + 10 + naechster : start + 60_000);

    // Teamnamen aus den Labels
    const heimName = block.match(/lineup-team-home"><span>[^<]*<\/span><strong>([^<]+)<\/strong>/)?.[1];
    const gastName = block.match(/lineup-team-away"><span>[^<]*<\/span><strong>([^<]+)<\/strong>/)?.[1];

    // Position jedes Team-Labels im Block, um Spieler zuzuordnen
    const marken: Array<{ pos: number; team: 'heim' | 'gast' }> = [];
    for (const mm of block.matchAll(/lineup-team-label lineup-team-(home|away)/g)) {
      marken.push({ pos: mm.index ?? 0, team: mm[1] === 'home' ? 'heim' : 'gast' });
    }
    marken.sort((a, b) => a.pos - b.pos);

    const spieler: Array<{ pos: number; team: 'heim' | 'gast'; s: AufstellungsSpieler }> = [];
    for (const pm of block.matchAll(/<a class="lineup-player[^"]*"[^>]*>([\s\S]{0,900}?)<\/a>/g)) {
      const inhalt = pm[1];
      const nummer = inhalt.match(/player-card-jersey">#(\d{1,2})</)?.[1];
      // Der lange Name (ab md) steht zuerst, danach die Kurzform — den ersten nehmen
      const namen = [...inhalt.matchAll(/lineup-player-name[^"]*">\s*([^<]*<b>[^<]*<\/b>[^<]*)/g)];
      const nameRoh = namen[0]?.[1] ?? '';
      const name = text(nameRoh.replace(/<[^>]+>/g, ''));
      const position = inhalt.match(/lineup-player-position">([^<]{1,4})</)?.[1] ?? '';

      // Zugehörigkeit: letzte Marke vor diesem Spieler
      let team: 'heim' | 'gast' = 'heim';
      for (const mk of marken) if (mk.pos <= (pm.index ?? 0)) team = mk.team;

      if (nummer && name) spieler.push({ pos: pm.index ?? 0, team, s: { nummer, name, position } });
    }

    if (!spieler.length) continue;

    // Heim und Gast sammeln; Spieler nach ihrer Position im Block sortieren
    for (const teamKey of ['heim', 'gast'] as const) {
      const eigene = spieler.filter((x) => x.team === teamKey).sort((a, b) => a.pos - b.pos);
      if (!eigene.length) continue;
      const teamName = teamKey === 'heim' ? heimName : gastName;
      if (!teamName) continue;
      // Torhüter stehen in pills-0 vor den Feldspielern — als eigene Reihe führen
      const torhueter = eigene.filter((x) => /^G$/i.test(x.s.position));
      const feld = eigene.filter((x) => !/^G$/i.test(x.s.position));
      const liste = jeTeam.get(teamName) ?? [];
      if (/pills-0/.test(id)) {
        if (torhueter.length) liste.push({ label: 'Torhüter', spieler: torhueter.map((x) => x.s) });
        if (feld.length) liste.push({ label, spieler: feld.map((x) => x.s) });
      } else {
        liste.push({ label, spieler: eigene.map((x) => x.s) });
      }
      jeTeam.set(teamName, liste);
    }
  }

  return [...jeTeam.entries()].map(([team, reihen]) => ({ team, reihen }));
}

/** Spielerstatistiken aus der Boxscore-Tabelle. */
function parseBoxscore(html: string): SpielDetail['stats'] {
  if (!html) return [];
  const ergebnis: SpielDetail['stats'] = [];

  for (const tabelle of html.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/gi)) {
    for (const tr of tabelle[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const zellen = [...tr[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => text(c[1]));
      if (zellen.length < 6) continue;
      // Zeilen mit Nummer, Name, Position und Punkten
      const nummer = zellen[0];
      if (!/^\d{1,2}$/.test(nummer)) continue;
      const name = zellen[1] ?? '';
      if (!name) continue;
      ergebnis.push({
        label: `#${nummer} ${name}`,
        heim: `T ${zellen[4] ?? 0} · A ${zellen[5] ?? 0} · P ${zellen[6] ?? 0}`,
        gast: zellen[3] ?? '',
      });
    }
  }
  return ergebnis.slice(0, 40);
}

/* ---------------------------------------------------------- Live-Tabelle */

export type LiveTabellenZeile = TabellenZeile & {
  /** Punkte, die sich durch laufende Spiele noch ändern würden. */
  livePunkte: number;
  liveRang: number;
};

/**
 * Tabelle hochrechnen, als wären die laufenden Spiele schon entschieden.
 *
 * Eishockey: Sieg = 3 Punkte, Sieg nach Verlängerung/Penalty = 2, Niederlage
 * danach = 1, Niederlage = 0. Solange ein Spiel läuft, wird der aktuelle Stand
 * als Sieg/Niederlage gewertet — genau das will Tim in der Live-Tabelle sehen.
 */
export function rechneLiveTabelle(
  tabelle: TabellenZeile[],
  laufende: Spiel[],
): LiveTabellenZeile[] {
  const punkte = new Map<string, number>();
  const tore = new Map<string, { plus: number; minus: number }>();
  for (const z of tabelle) {
    punkte.set(z.kurz, z.punkte);
    tore.set(z.kurz, { plus: z.tore, minus: z.gegentore });
  }

  for (const spiel of laufende) {
    if (!spiel.live || spiel.heimTore == null || spiel.gastTore == null) continue;
    const h = spiel.heim.kurz;
    const g = spiel.gast.kurz;
    if (!punkte.has(h) || !punkte.has(g)) continue;

    // Bei Gleichstand gibt es noch keinen Sieger — dann keine Punkte vergeben.
    if (spiel.heimTore > spiel.gastTore) punkte.set(h, (punkte.get(h) ?? 0) + 3);
    else if (spiel.gastTore > spiel.heimTore) punkte.set(g, (punkte.get(g) ?? 0) + 3);

    const th = tore.get(h)!;
    th.plus += spiel.heimTore;
    th.minus += spiel.gastTore;
    const tg = tore.get(g)!;
    tg.plus += spiel.gastTore;
    tg.minus += spiel.heimTore;
  }

  const neu = tabelle.map((z) => {
    const t = tore.get(z.kurz) ?? { plus: z.tore, minus: z.gegentore };
    return {
      ...z,
      livePunkte: punkte.get(z.kurz) ?? z.punkte,
      liveRang: 0,
      // Tabelle sortiert nach Punkten, dann Tordifferenz
      diff: t.plus - t.minus,
    };
  });

  neu.sort((a, b) => b.livePunkte - a.livePunkte || b.diff - a.diff);
  neu.forEach((z, i) => {
    z.liveRang = i + 1;
  });
  return neu;
}
