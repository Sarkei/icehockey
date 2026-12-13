/**
 * Spiel-Details von del-2.org lesen.
 *
 * Die Spielseite (`/spiel/<slug>_<id>`) enthält deutlich mehr als die
 * Spielplan-Übersicht: Zuschauer, Arena, Torschützen mit Zeit und Assists,
 * Strafzeiten, Drittelstatistik (Tore, Schüsse, Strafen) und Mannschaftswerte
 * (Faceoffs, Powerplay, Unterzahltore). Das ist der Stoff, aus dem die
 * Spielansicht gebaut wird — ohne diesen Abruf zeigt die App nur ein Ergebnis.
 *
 * Die Seite ist kein JSON: alles wird aus HTML gelesen. Die Struktur ist
 * tabellarisch, deshalb arbeiten die Parser auf den Textzeilen der Tabellen.
 */

import { hole, text } from './del2';

/** Basis für absolute Bild- und Videopfade. */
const BASIS = 'https://www.del-2.org';

/** Ein Tor mit Zeit, Schütze und Assists. */
export type Tor = {
  /** Spielminute als „03:22". */
  zeit: string;
  heim: number;
  gast: number;
  /** Welches Team das Tor erzielt hat. */
  team: 'heim' | 'gast' | null;
  /** Nummer des Torschützen, z. B. „84". */
  schuetzeNr: string | null;
  schuetze: string | null;
  assists: string[];
  /** Spielsituation: EQ (gleich stark), PP1/PP2 (Überzahl), SH (Unterzahl). */
  situation: string | null;
};

/** Eine Strafzeit. */
export type Strafe = {
  zeit: string;
  /** Welches Team die Strafe bekommt. */
  team: 'heim' | 'gast' | null;
  /** Minuten, z. B. 2. */
  minuten: number | null;
  /** Grund, z. B. „Stockschlag". */
  grund: string | null;
  spielerNr: string | null;
  spieler: string | null;
  /** Art, z. B. „Kleine Strafe". */
  art: string | null;
};

/** Ein Drittel mit Toren, Schüssen und Strafen beider Teams. */
export type DrittelWerte = {
  abschnitt: string;
  heimTore: number | null;
  gastTore: number | null;
  heimSchuesse: number | null;
  gastSchuesse: number | null;
  heimStrafen: number | null;
  gastStrafen: number | null;
};

/** Top-Spieler des Spiels. */
export type TopSpieler = {
  nummer: string;
  name: string;
  tore: number;
  assists: number;
  punkte: number;
};

/** Mannschaftsstatistik im Vergleich. */
export type TeamStat = {
  label: string;
  heim: string;
  gast: string;
};

/**
 * Eine Zeile der Spielerstats vom Boxscore.
 *
 * Die Boxscore-Seite führt je Team zwei Tabellen: Feldspieler (Nr, Pos, T, A,
 * P, +/-, FOW, FOL, SOG, SB, TOI, Shifts, PIM) und Torhüter (MIP, SOG, SV, GA,
 * SV%). Beide landen in derselben Form; Felder, die es für die Position nicht
 * gibt, bleiben `null`.
 */
export type SpielerStat = {
  nummer: string;
  name: string;
  /** Spieler-Slug fürs Profil (`/spieler/<slug>`), wenn die Quelle ihn liefert. */
  slug: string | null;
  position: string | null;
  tore: number | null;
  assists: number | null;
  punkte: number | null;
  plusMinus: number | null;
  bullysGewonnen: number | null;
  bullysVerloren: number | null;
  schuesse: number | null;
  /** Eiszeit als „MM:SS" bzw. „HH:MM:SS" — so, wie die Quelle sie schreibt. */
  eiszeit: string | null;
  wechsel: number | null;
  strafminuten: number | null;
  /** Nur Torhüter: gehaltene Schüsse, Gegentore, Fangquote, Schüsse gegen. */
  gehalten: number | null;
  gegentore: number | null;
  fangquote: string | null;
  schuesseGegen: number | null;
};

export type TeamSpielerstats = {
  team: 'heim' | 'gast';
  feld: SpielerStat[];
  torhueter: SpielerStat[];
};

export type SpielDetail = {
  id: string;
  /** Datum YYYY-MM-DD. */
  datum: string | null;
  zeit: string | null;
  /** Statuszeile des Spielkopfs: „2. Drittel (30:57)", „Spiel beendet", „Noch nicht gestartet". */
  status: string | null;
  heim: string;
  gast: string;
  heimKurz: string | null;
  gastKurz: string | null;
  heimTore: number | null;
  gastTore: number | null;
  beendet: boolean;
  live: boolean;
  spieltag: number | null;
  arena: string | null;
  zuschauer: number | null;
  /** Drittelergebnisse in Reihenfolge. */
  drittel: Array<{ heim: number | null; gast: number | null }>;
  tore: Tor[];
  strafen: Strafe[];
  /** Vollständiger Verlauf (Tore + Strafen) mit Teamzuordnung, jüngstes zuerst. */
  verlauf: VerlaufEreignis[];
  topSpieler: TopSpieler[];
  drittelWerte: DrittelWerte[];
  teamStats: TeamStat[];
  /** Überschrift des Spielberichts, falls vorhanden. */
  berichtTitel: string | null;
  /** Erster Absatz des Spielberichts. */
  berichtText: string | null;
  /** Fotos aus dem Spielbericht (nur echte Artikelbilder). */
  bilder: string[];
  /** Videos zum Spiel (DEL-2.TV auf YouTube). */
  videos: Array<{ id: string; titel: string; bild: string }>;
  /** Aufstellung: Reihen mit Spielern (kommt von `/spiel/<slug>/lineup`). */
  lineup: Array<{
    team: string;
    reihen: Array<{
      label: string;
      /** `start` = Starting Six, `reihe` = weitere Reihe, `torhueter` = Ersatz. */
      art?: 'start' | 'reihe' | 'torhueter';
      spieler: Array<{ nummer: string; name: string; position: string; bild?: string; slug?: string }>;
    }>;
  }>;
  /** Spielerstatistiken aus dem Boxscore (`/spiel/<slug>/boxscore`). */
  spielerstats: TeamSpielerstats[];
};

/* --------------------------------------------------------------- Parsing */

/** Zahl aus Text ziehen; leerer String → null. */
function zahl(v: string | undefined | null): number | null {
  const n = Number(String(v ?? '').replace(/[^\d-]/g, ''));
  return Number.isFinite(n) && String(v ?? '').trim() !== '' ? n : null;
}

/** Minutenangabe „03:22" prüfen. */
const ZEIT = /^\d{1,3}:\d{2}$/;

/**
 * Spielbericht-Text und Bilder aus der Seite ziehen.
 *
 * Der Bericht steht unter der Überschrift „Spielbericht"; gesucht wird der
 * erste längere Absatz danach.
 */
function berichtAus(html: string): { titel: string | null; text: string | null } {
  const idx = html.search(/Spielbericht/i);
  if (idx < 0) return { titel: null, text: null };
  const rest = html.slice(idx, idx + 6000);

  const titel =
    text(rest.match(/<h[1-4][^>]*>([\s\S]{10,200}?)<\/h[1-4]>/i)?.[1] ?? '') || null;
  const absatz =
    text(
      rest.match(/<p[^>]*>([\s\S]{80,2000}?)<\/p>/i)?.[1] ??
        rest.match(/<div[^>]*class="[^"]*text[^"]*"[^>]*>([\s\S]{80,2000}?)<\/div>/i)?.[1] ??
        '',
    ) || null;

  return {
    titel,
    text: absatz && absatz.length > 80 ? absatz.slice(0, 600) : null,
  };
}

/**
 * Tore aus dem Spielverlauf lesen.
 *
 * Format im Text: „0: 1 03:22 #84 C. Wilkie (EQ) #65 H. Garlent , #52 J. Huß"
 * Es kann ein Zwischenstand mit Leerzeichen kommen („0: 1"), deshalb wird der
 * Stand tolerant gelesen.
 */
function toreAus(verlauf: string): Tor[] {
  /*
   * Der Spielverlauf kommt als eine lange Zeile:
   *   „0: 1 03:22 #84 C. Wilkie (EQ) #65 H. Garlent , #52 J. Huß 0: 2 10:46 …"
   * Deshalb wird global gesucht, nicht Zeile für Zeile — sonst findet man nur
   * das erste Tor.
   *
   * Ein Tor endet, sobald der nächste Zwischenstand beginnt. Die Assists sind
   * alles zwischen der Situation-Klammer und dem nächsten Zwischenstand.
   */
  const tore: Tor[] = [];
  const treffer = [
    ...verlauf.matchAll(
      /(\d+)\s*:\s*(\d+)\s+(\d{1,3}:\d{2})\s+(#\d+\s+[^(]+?)\s*\(([A-Z]{2}\d?)\)([\s\S]*?)(?=\s*\d+\s*:\s*\d+\s+\d{1,3}:\d{2}|\s*Strafen|$)/g,
    ),
  ];

  for (const m of treffer) {
    const schuetzeRoh = m[4].trim();
    const sm = schuetzeRoh.match(/^#(\d+)\s+(.+)$/);

    /*
     * Assists stehen hinter der Klammer, getrennt durch Komma:
     *   „#65 H. Garlent , #52 J. Huß"
     * Der Drittel-Trenner („2. Drittel") wird abgeschnitten, sonst landet er
     * als Assist in der Anzeige.
     */
    const assistsRoh = m[6].split(/\d\.\s*Drittel|Strafen/i)[0];
    const assists: string[] = [];
    for (const a of assistsRoh.matchAll(/#(\d+)\s+([^,()]+?)(?=\s*(?:,|\(|$))/g)) {
      const name = a[2].trim();
      if (name && name.length > 1) assists.push(`${a[1]} ${name}`);
    }

    tore.push({
      zeit: m[3],
      team: null,
      heim: Number(m[1]),
      gast: Number(m[2]),
      schuetzeNr: sm?.[1] ?? null,
      schuetze: sm?.[2]?.trim() ?? schuetzeRoh,
      assists,
      situation: m[5],
    });
  }
  return tore;
}

/**
 * Strafen lesen.
 * Format: „09:19 2' - Stockschlag #9 A. LeBlanc (Kleine Strafe)"
 */
function strafenAus(verlauf: string): Strafe[] {
  /*
   * Format: „09:19 2' - Stockschlag #9 A. LeBlanc (Kleine Strafe)".
   * Auch hier global suchen, weil der Verlauf eine Zeile ist.
   */
  const liste: Strafe[] = [];
  for (const m of verlauf.matchAll(
    /(\d{1,3}:\d{2})\s+(\d+)'\s*-\s*([^#()]*?)\s*#(\d+)\s+([^()]+?)\s*\(([^)]+)\)/g,
  )) {
    liste.push({
      zeit: m[1],
      team: null,
      minuten: zahl(m[2]),
      grund: m[3].trim() || null,
      spielerNr: m[4],
      spieler: m[5].trim(),
      art: m[6].trim(),
    });
  }
  return liste;
}

/**
 * Top-3-Spieler lesen.
 * Format: „#65 Hunter Garlent Tore 0 Assists 5 5 Punkte"
 */
function topSpielerAus(text_: string): TopSpieler[] {
  const liste: TopSpieler[] = [];
  for (const m of text_.matchAll(
    /#(\d+)\s+([A-ZÄÖÜ][\wäöüß'.-]+(?:\s+[A-ZÄÖÜ][\wäöüß'.-]+)+)\s+Tore\s+(\d+)\s+Assists\s+(\d+)\s+(\d+)\s+Punkte/g,
  )) {
    liste.push({
      nummer: m[1],
      name: m[2].trim(),
      tore: Number(m[3]),
      assists: Number(m[4]),
      punkte: Number(m[5]),
    });
  }
  return liste;
}

/**
 * Drittelstatistik aus den drei Tabellen (Tore, Schüsse, Strafen).
 *
 * Im Text stehen drei Blöcke hintereinander, jeweils mit „1. Drittel",
 * „2. Drittel", „3. Drittel", „Gesamt". Sie werden der Reihe nach den drei
 * Kennzahlen zugeordnet.
 */
function drittelWerteAus(text_: string): DrittelWerte[] {
  const bloecke = [
    { key: 'tore', start: text_.indexOf('Tore nach Spielabschnitt') },
    { key: 'schuesse', start: text_.indexOf('Schüsse nach Spielabschnitt') },
    { key: 'strafen', start: Math.max(text_.indexOf('Strafminuten (Anzahl'), text_.indexOf('Strafminuten')) },
  ].filter((b) => b.start >= 0);

  const ergebnis = new Map<string, DrittelWerte>();
  const abschnitte = ['1. Drittel', '2. Drittel', '3. Drittel'];

  for (const block of bloecke) {
    // Bereich bis zum nächsten Block (oder 800 Zeichen)
    const ende = Math.min(...[block.start + 800, ...bloecke.map((b) => (b.start > block.start ? b.start : Infinity))]);
    const teil = text_.slice(block.start, ende);

    for (const abschnitt of abschnitte) {
      const m = teil.match(
        new RegExp(`${abschnitt.replace('.', '\\.')}\\s+(\\d+)\\s+(\\d+)`),
      );
      if (!m) continue;
      const vorhanden = ergebnis.get(abschnitt) ?? {
        abschnitt,
        heimTore: null,
        gastTore: null,
        heimSchuesse: null,
        gastSchuesse: null,
        heimStrafen: null,
        gastStrafen: null,
      };
      /*
       * Der Strafen-Block schreibt „1. Drittel 4 (2) 2 (1)" — Minuten und Anzahl.
       * Genommen werden die Minuten, weil sie die Vergleichszahl sind.
       */
      if (block.key === 'tore') {
        vorhanden.heimTore = Number(m[1]);
        vorhanden.gastTore = Number(m[2]);
      } else if (block.key === 'schuesse') {
        vorhanden.heimSchuesse = Number(m[1]);
        vorhanden.gastSchuesse = Number(m[2]);
      } else {
        vorhanden.heimStrafen = Number(m[1]);
        vorhanden.gastStrafen = Number(m[2]);
      }
      ergebnis.set(abschnitt, vorhanden);
    }
  }
  return abschnitte.map((a) => ergebnis.get(a)).filter(Boolean) as DrittelWerte[];
}

/**
 * Mannschaftsstatistik lesen.
 *
 * Im Text: „34 Schüsse auf Tor 22 38% Faceoff % 62% 0% PowerPlay % 66,7%
 * 0/2 2/3 0 Unterzahltore 0 6 Strafminuten 4"
 */
function teamStatsAus(text_: string): TeamStat[] {
  const idx = text_.indexOf('Statistiken');
  if (idx < 0) return [];
  const teil = text_.slice(idx, idx + 600);

  const stats: TeamStat[] = [];
  const muster: Array<[RegExp, string]> = [
    [/(\d+)\s+Schüsse auf Tor\s+(\d+)/, 'Schüsse auf Tor'],
    [/([\d,.]+%B?)\s*Faceoff\s*%\s*([\d,.]+%)/, 'Faceoffs'],
    [/PowerPlay\s*%\s*([\d,.]+%)\s*(\d+\/\d+)/, 'Powerplay'],
    [/(\d+\/\d+)\s+(\d+\/\d+)\s+\d+\s+Unterzahltore/, 'Powerplay-Tore'],
    [/([\d,.]+%)\s*Faceoff/, 'Faceoff-Quote'],
    [/(\d+)\s+Strafminuten\s+(\d+)/, 'Strafminuten'],
  ];

  for (const [re, label] of muster) {
    const m = teil.match(re);
    if (m && m[1] != null && m[2] != null) stats.push({ label, heim: m[1], gast: m[2] });
  }

  // Doppelte Labels entfernen
  const gesehen = new Set<string>();
  return stats.filter((s) => (gesehen.has(s.label) ? false : (gesehen.add(s.label), true)));
}

/* ---------------------------------------------------------------- Abruf */

/**
 * Spielkopf aus dem HTML lesen (`section.game-hero`).
 *
 * Der Kopf trägt Wappen, volle Namen, Stand und Status:
 *
 *   <div class="game-hero-score">1<span>:</span>0</div>
 *   <div class="game-hero-status">2. Drittel (30:57)</div>
 *
 * Bei noch nicht begonnenen Spielen steht `game-hero-score is-vs">vs` und
 * „Noch nicht gestartet". Für laufende Partien nennt der Status das Drittel
 * mit Uhr — früher stand dort „Live", weshalb die Textsuche den Stand
 * mitnahm; seit dem Umbau der Seite tat sie es nicht mehr und die Spielseite
 * zeigte „– : –".
 */
export function spielkopfAus(html: string): {
  heim: string;
  heimKurz: string | null;
  gast: string;
  gastKurz: string | null;
  heimTore: number | null;
  gastTore: number | null;
  status: string | null;
  beendet: boolean;
} | null {
  const block = html.match(/<section[^>]*class="[^"]*game-hero[^"]*"[\s\S]*?<\/section>/i)?.[0];
  if (!block) return null;

  const team = (seite: 'home' | 'away') => {
    const anker = block.match(new RegExp(`game-hero-team-${seite}[^>]*>([\\s\\S]*?)<\\/a>`, 'i'))?.[1] ?? '';
    return {
      name: text(anker.match(/team-name-full">([^<]*)</i)?.[1] ?? ''),
      kurz: (anker.match(/team-name-short">([^<]*)</i)?.[1] ?? '').trim() || null,
    };
  };
  const heimTeam = team('home');
  const gastTeam = team('away');
  const stand = block.match(/game-hero-score[^>]*>\s*(\d{1,2})\s*<span>\s*:\s*<\/span>\s*(\d{1,2})</i);
  const status = (block.match(/game-hero-status">([^<]*)</i)?.[1] ?? '').trim() || null;

  return {
    heim: heimTeam.name,
    heimKurz: heimTeam.kurz,
    gast: gastTeam.name,
    gastKurz: gastTeam.kurz,
    heimTore: stand ? Number(stand[1]) : null,
    gastTore: stand ? Number(stand[2]) : null,
    status,
    beendet: /beendet/i.test(status ?? ''),
  };
}

/**
 * Spiel-Details laden.
 *
 * `slug` wird aus Heim- und Gastname gebaut, wie del-2.org es macht:
 * „dresdner-eislwoewen_eckassel-huskies_8462".
 */
export async function ladeSpielDetail(spielId: string, slug: string, laeuft = false): Promise<SpielDetail | null> {
  try {
    /*
     * Aufstellung und Spielerstats stehen auf eigenen Unterseiten. Sie müssen
     * hier mitgeladen werden — die frühere Fassung holte nur das Hauptdokument
     * und gab `lineup: []` zurück, weshalb die Aufstellung in der App nie
     * erschien, obwohl der Scraper sie lesen konnte.
     */
    const [html, lineupHtml, boxHtml, timelineHtml] = await Promise.all([
      hole(`/spiel/${slug}_${spielId}`),
      hole(`/spiel/${slug}_${spielId}/lineup`).catch(() => ''),
      hole(`/spiel/${slug}_${spielId}/boxscore`).catch(() => ''),
      /*
       * Die Timeline-Seite ist die einzige Quelle für die TEAMZUORDNUNG: im
       * Spielbericht-Text steht bei Tor und Strafe nur „#84 C. Wilkie", nicht
       * welches Team. Auf der Timeline steht `Gast · ECK` bzw. `Heim · DRE`.
       */
      hole(`/spiel/${slug}_${spielId}/timeline`).catch(() => ''),
    ]);

    /*
     * Erst Skripte und Styles entfernen. `text()` lässt sie stehen, und die
     * Werbe-Skripte („AdController.render(…)") schieben den Spielkopf so weit
     * nach hinten, dass ein Blick auf die ersten 3000 Zeichen ihn verfehlt.
     */
    const ohneSkript = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ');
    const ganz = text(ohneSkript);
    const kopfStart = Math.max(0, ganz.search(/Home\s+(?:Spiele|Live|Tabelle)/));
    /*
     * 2500 Zeichen reichten nicht bei jedem Spiel: Bei langen Vereinsnamen und
     * ausführlichen Logos rutschten die Drittel-Ergebnisse aus dem Ausschnitt,
     * sodass die Anzeige leer blieb. 5000 deckt alle geprüften Spiele ab.
     */
    const kopf = ganz.slice(kopfStart, kopfStart + 5000);

    /*
     * Struktur zuerst: `section.game-hero` trägt Namen und Stand unabhängig
     * vom Fließtext. Die Textsuche darunter bleibt als Rückfallebene für
     * ältere Seiten, sie erkennt aber nur „Live"/„Spiel beendet" als Status
     * und lässt bei „2. Drittel (30:57)" den Stand fallen.
     */
    const hero = spielkopfAus(ohneSkript);

    /*
     * Kopfzeile im Text:
     *   „Dresdner Eislöwen DRE 3 : 7 Spiel beendet 1. 0:2 2. 2:2 3. 1:3
     *    EC Kassel Huskies ECK Spieltag: 1 …"
     * Heim und Gast stehen also auf beiden Seiten des Ergebnisses.
     */
    const kopfMatch = kopf.match(
      /(.+?)\s+([A-Z]{2,4})\s+(\d+)\s*:\s*(\d+)\s+(Spiel beendet|Beendet|Live|Spiel läuft)/,
    );
    /*
     * Der Heimname trägt die Navigation vor sich („Home Spiele Live Tabelle
     * Menü Dresdner Eislöwen"). Alles bis einschließlich „Menü" abschneiden.
     */
    const heim =
      hero?.heim ||
      (kopfMatch?.[1]?.trim() ?? '').replace(/^Home\s+Spiele\s+Live\s+Tabelle\s+Menü\s+/i, '').trim();
    const heimKurz = hero?.heimKurz ?? kopfMatch?.[2] ?? null;
    const heimTore = hero ? hero.heimTore : kopfMatch ? Number(kopfMatch[3]) : null;
    const gastTore = hero ? hero.gastTore : kopfMatch ? Number(kopfMatch[4]) : null;
    const beendet = hero ? hero.beendet : /Spiel beendet|Beendet/i.test(kopfMatch?.[5] ?? '');

    // Gast: nach den Drittelergebnissen, direkt vor „Spieltag:"
    const gastMatch = kopf.match(
      /(?:[123]\.\s+\d+:\d+\s*)+([A-ZÄÖÜ][\wäöüß .&'()-]{2,40}?)\s+([A-Z]{2,4})\s+Spieltag:/,
    );
    const gast = (hero?.gast || gastMatch?.[1]?.trim()) ?? '';
    const gastKurz = hero?.gastKurz ?? gastMatch?.[2] ?? null;

    /*
     * Drittel-Ergebnisse aus dem Spielverlauf ableiten.
     *
     * Aufbau auf del-2.org:
     *   <div class="... fw-bold">1. Drittel</div>   ← Überschrift
     *   … je Tor ein Block mit dem ZWISCHENSTAND („0:1") und der Spielminute
     *
     * Der Kopf enthält also keine Drittelergebnisse. Das letzte Tor eines
     * Drittels trägt den Stand am Ende dieses Drittels — daraus wird das
     * Ergebnis gebildet. Die frühere Fassung suchte „1. 15:00" im Kopf und
     * erwischte damit Strafzeiten; deshalb stand dort ein falsches 2:5.
     */
    /*
     * Drittel-Ergebnisse: Der Spielkopf nennt sie direkt und verlässlich.
     *
     *   „EHC Freiburg FRB 4 : 3 Spiel beendet 1. 2:1 2. 2:2 3. 0:0"
     *
     * Das ist die beste Quelle — kein Ableiten nötig. Der frühere Fehler war,
     * dass über den ganzen Kopf nach „1. 15:00" gesucht wurde und dabei die
     * STRAFZEITEN (Drittel + Spielminute) als Ergebnis gelesen wurden. Deshalb
     * wird jetzt genau auf die Form „<Ziffer>. <Zahl>:<Zahl>" geachtet, und
     * Spielminuten (zweiter Wert ≥ 30 oder zweistellig-ab-Schlusspunkt) sind
     * ausgeschlossen.
     */
    const drittel: Array<{ heim: number | null; gast: number | null }> = [];
    const kopfDrittel = [...kopf.matchAll(/([123])\.\s+(\d{1,2}):(\d{1,2})(?:\s|$)/g)];
    /*
     * Nur echte Drittel-Ergebnisse übernehmen.
     *
     * Strafzeiten stehen im HTML als „1. 15:00" (Drittel + Spielminute) und
     * sehen wie „1. 15:0" aus. Ein Eishockey-Drittel endet praktisch nie
     * zweistellig, und der zweite Wert ist bei einer Uhrzeit immer „00".
     * Beides wird ausgeschlossen.
     */
    for (const m of kopfDrittel) {
      const heimTore = Number(m[2]);
      const gastTore = Number(m[3]);
      if (heimTore > 19 || gastTore > 19) continue;
      if (/^00$/.test(m[3]) && heimTore > 0) continue; // „15:00" = Uhrzeit
      drittel[Number(m[1]) - 1] = { heim: heimTore, gast: gastTore };
    }

    /*
     * Verlängerung und Penalty gehören dazu: „… 3. 0:2 OT 0:1" — sonst fehlt
     * ein Tor und die Summe passt nicht zum Endstand.
     */
    const ot = kopf.match(/\bOT\s+(\d{1,2}):(\d{1,2})\b/i);
    if (ot) {
      drittel.push({ heim: Number(ot[1]), gast: Number(ot[2]) });
    }
    const penalty = kopf.match(/\b(?:PEN|PS|Penalty|SO)\s+(\d{1,2}):(\d{1,2})\b/i);
    if (penalty) {
      drittel.push({ heim: Number(penalty[1]), gast: Number(penalty[2]) });
    }

    /*
     * Rückfallebene, falls der Kopf keine Drittel nennt (ältere Spiele): aus
     * den kumulierten Zwischenständen im TORE-Block ableiten — nicht aus den
     * Strafen, die auf derselben Seite einen zweiten Drittel-Block bilden.
     */
    if (!drittel.filter(Boolean).length) {
      const toreStart = ohneSkript.search(/section-header-title">\s*Tore\s*</i);
      const strafenStart = ohneSkript.search(/section-header-title">\s*Strafen\s*</i);
      const toreBereich =
        toreStart >= 0
          ? ohneSkript.slice(toreStart, strafenStart > toreStart ? strafenStart : toreStart + 60_000)
          : ohneSkript;

      const abschnittMuster = /([123])\.\s*Drittel<\/div>([\s\S]{0,20000}?)(?=[123]\.\s*Drittel<\/div>|Verlängerung|Penalty|$)/g;
      const staendeNachDrittel = new Map<number, { heim: number; gast: number }>();
      for (const abschnitt of toreBereich.matchAll(abschnittMuster)) {
        const nummer = Number(abschnitt[1]);
        const staende = [...abschnitt[2].matchAll(/(\d{1,2}):<span[^>]*>\s*(\d{1,2})\s*<\/span>/g)];
        const letzter = staende[staende.length - 1];
        if (letzter) staendeNachDrittel.set(nummer, { heim: Number(letzter[1]), gast: Number(letzter[2]) });
      }

      let vorher = { heim: 0, gast: 0 };
      for (let i = 1; i <= 3; i++) {
        const stand = staendeNachDrittel.get(i);
        if (stand) {
          drittel[i - 1] = { heim: stand.heim - vorher.heim, gast: stand.gast - vorher.gast };
          vorher = stand;
        }
      }
    }

    /*
     * Gegenprobe: Die Summe der Drittel muss den Endstand ergeben. Stimmt sie
     * nicht (Verlängerung, unvollständige Quelle), bleibt die Anzeige leer —
     * falsche Zahlen wären schlimmer als keine.
     *
     * Ohne Endstand (Spiel noch nicht angefangen) gibt es keine Drittel. Diese
     * Prüfung stand früher nur innerhalb von „beide Tore vorhanden" — dadurch
     * blieb bei anstehenden Spielen ein Ergebnis stehen, das der Parser aus der
     * Liste der letzten Spiele am Seitenrand aufgeschnappt hatte
     * (Spiel 8601 zeigte „1. Drittel 2:5" vor dem Anpfiff).
     */
    if (heimTore == null && gastTore == null) {
      drittel.length = 0;
    } else {
      const summeHeim = drittel.reduce((s, x) => s + (x?.heim ?? 0), 0);
      const summeGast = drittel.reduce((s, x) => s + (x?.gast ?? 0), 0);
      if (drittel.length > 0 && (summeHeim !== heimTore || summeGast !== gastTore)) {
        drittel.length = 0;
      }
    }

    // Spieltag, Datum, Uhrzeit, Arena, Zuschauer
    const spieltag = zahl(ganz.match(/Spieltag:\s*(\d+)/i)?.[1]);
    const datumMatch = ganz.match(/(\d{2})\.(\d{2})\.(\d{4}|\d{2})/);
    const datum = datumMatch
      ? `20${datumMatch[3].slice(-2)}-${datumMatch[2]}-${datumMatch[1]}`
      : null;
    const zeit = ganz.match(/(\d{2}:\d{2})\s*Uhr/)?.[1] ?? null;
    /*
     * Zuschauerzahl. Sie steht direkt hinter der Arena: „… 4.552 Zuschauer".
     * Der Tausenderpunkt muss weg, sonst wird aus 4.552 die Zahl 4.
     */
    const zuschauerRoh = ganz.match(/([\d.]{3,7})\s*Zuschauer/i)?.[1] ?? null;
    const zuschauer = zuschauerRoh ? Number(zuschauerRoh.replace(/\./g, '')) : null;

    // Arena: steht zwischen Uhrzeit und Zuschauerzahl
    const arena =
      text(
        html.match(/(?:Uhr\s*<\/?[^>]*>?\s*)<[^>]+>([^<]{3,60}(?:Arena|Stadion|Halle|Center|Dome)[^<]{0,20})/i)?.[1] ??
          ganz.match(/Uhr\s+([^0-9]{3,60}?(?:Arena|Stadion|Halle|Center|Dome))\s/i)?.[1] ??
          '',
      ) || null;

    // Tore und Strafen: der Spielverlauf steht zwischen „Spielverlauf" und „Drittelstatistik"
    const verlaufStart = ganz.indexOf('Spielverlauf');
    const verlaufEnde = ganz.indexOf('Drittelstatistik');
    const verlauf =
      verlaufStart >= 0 && verlaufEnde > verlaufStart
        ? ganz.slice(verlaufStart, verlaufEnde)
        : ganz.slice(0, 8000);

    const tore = toreAus(verlauf);
    const strafen = strafenAus(verlauf);

    /* Vollständiger Verlauf mit Team — direkt aus der Timeline-Seite. */
    const verlaufEreignisse = parseTimeline(timelineHtml);

    /*
     * Teamzuordnung aus der Timeline nachziehen — dort steht sie als
     * `game-timeline-side`: „Heim · DRE" bzw. „Gast · ECK". Ohne sie weiß die
     * Anzeige nicht, wer das Tor geschossen oder die Strafe bekommen hat.
     */
    if (timelineHtml) {
      const seiten = new Map<string, 'heim' | 'gast'>();
      for (const m of timelineHtml.matchAll(
        /game-timeline-event-([a-z]+)[\s\S]{0,900}?game-timeline-clock">(\d{1,3}:\d{2})<[\s\S]{0,600}?game-timeline-side">\s*(Heim|Gast)\b/g,
      )) {
        // Schlüssel: Minute + Seite-Zeit; bei Doppelbelegung gewinnt der erste
        const key = m[2];
        if (!seiten.has(key)) seiten.set(key, m[3] === 'Heim' ? 'heim' : 'gast');
      }
      const setzeTeam = (liste: Array<{ zeit: string; team?: 'heim' | 'gast' | null }>) => {
        for (const e of liste) e.team = seiten.get(e.zeit) ?? null;
      };
      setzeTeam(tore);
      setzeTeam(strafen);
    }

    const topSpieler = topSpielerAus(ganz);
    const drittelWerte = drittelWerteAus(ganz);
    const teamStats = teamStatsAus(ganz);
    const { titel: berichtTitel, text: berichtText } = berichtAus(html);

    /*
     * Fotos: ausschließlich Artikelbilder aus /media/news. Vorher wurden alle
     * <img> der Seite eingesammelt — dadurch landeten das DEL2-Logo und das
     * Vorschaubild des Videos in der Galerie.
     */
    const bilder: string[] = [];
    const og = html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i)?.[1];
    if (og && /\/media\/news\//.test(og) && !bilder.includes(og)) bilder.push(og);
    for (const m of html.matchAll(/<img[^>]+src="(\/media\/news\/[^"]+\.(?:jpg|jpeg|png|webp))"/gi)) {
      const url = `${BASIS}${m[1]}`;
      if (!bilder.includes(url)) bilder.push(url);
      if (bilder.length >= 10) break;
    }

    /*
     * Videos: Der Block „Videos zum Spiel" verlinkt auf /videos/<id>; die ID ist
     * die YouTube-Kennung, das Vorschaubild liegt unter /media/videos/<id>.jpg.
     */
    const videos: Array<{ id: string; titel: string; bild: string }> = [];
    const videoStart = html.indexOf('Videos zum Spiel');
    if (videoStart >= 0) {
      const videoBlock = html.slice(videoStart, videoStart + 12_000);
      for (const m of videoBlock.matchAll(
        /href="\/videos\/([A-Za-z0-9_-]{6,})"[\s\S]{0,900}?<h3[^>]*>([\s\S]{3,200}?)<\/h3>/gi,
      )) {
        const id = m[1];
        if (videos.some((v) => v.id === id)) continue;
        videos.push({ id, titel: text(m[2]), bild: `${BASIS}/media/videos/${id}.jpg` });
        if (videos.length >= 4) break;
      }
    }

    return {
      id: spielId,
      datum,
      zeit,
      status: hero?.status ?? null,
      heim,
      gast,
      heimKurz,
      gastKurz,
      heimTore,
      gastTore,
      beendet,
      /*
       * `live` NICHT aus den Toren ableiten: beim Stand von 0:0 oder in den
       * ersten Minuten steht dort nichts, das Spiel läuft aber. Der Status aus
       * dem Spielplan (`data-status`) ist die verlässliche Quelle — er wird
       * hier übergeben, weil das Detail selbst keinen Status kennt.
       */
      live: laeuft,
      spieltag,
      arena,
      zuschauer,
      drittel: drittel.filter(Boolean),
      tore,
      strafen,
      topSpieler,
      drittelWerte,
      teamStats,
      berichtTitel,
      berichtText,
      bilder,
      videos,
      /*
       * Aufstellung und Boxscore stehen auf eigenen Unterseiten und werden in
       * `ladeSpielDetail` nachgetragen. Hier leer starten, damit die Felder
       * überhaupt im Ergebnis auftauchen — vorher fehlten sie in der API-Antwort
       * komplett, obwohl der Scraper sie geladen hatte.
       */
      verlauf: verlaufEreignisse,
      lineup: parseLineup(lineupHtml),
      spielerstats: parseSpielerstats(boxHtml),
    };
  } catch {
    return null;
  }
}

/**
 * Slug für die Spielseite bauen.
 *
 * del-2.org bildet den Slug aus „<heim>_<gast>_<id>", wobei Umlaute und
 * Sonderzeichen ersetzt werden: „Dresdner Eislöwen" → „dresdner-eislwoewen"
 * (ö → oe, dann alles Nicht-Alphanumerische zu „-").
 */
type AufstellungsSpieler = { nummer: string; name: string; position: string; bild?: string; slug?: string };
/**
 * Eine Reihe. `art` sagt, wie sie dargestellt wird:
 *  - `start`  = Starting Six, steht auf dem Eis
 *  - `reihe`  = weitere Sturmreihe
 *  - `torhueter` = Ersatztorhüter
 */
type AufstellungsReihe = {
  label: string;
  art: 'start' | 'reihe' | 'torhueter';
  spieler: AufstellungsSpieler[];
};

/** Nur die Anzeigefelder übernehmen. */
const schlank = (x: AufstellungsSpieler): AufstellungsSpieler => ({
  nummer: x.nummer,
  name: x.name,
  position: x.position,
  ...(x.bild ? { bild: x.bild } : {}),
  // Slug für den Link zum Spielerprofil („daniel-fiessinger_3092")
  ...(x.slug ? { slug: x.slug } : {}),
});

/**
 * Aufstellung aus der Lineup-Unterseite.
 *
 * Aufbau der Seite (geprüft 27.11.2026):
 *
 *   <div id="pills-0">                        ← eine Reihe je Tab
 *     <div class="lineup-rink">               ← Eisfläche
 *       <div class="lineup-team-label lineup-team-home">…Heim…</div>
 *       <div class="row justify-content-center">      ← Torwart (1 Spieler)
 *         <div class="col-4 col-md-3 text-center">
 *           <a class="lineup-player lineup-player-goalie-home">
 *             <img src="…"> <span class="player-card-jersey">#40</span>
 *             <span class="lineup-player-name …">Fabian <b>Hegmann</b></span>
 *             <span class="lineup-player-position">G</span>
 *
 * Die Reihen sind Bootstrap-Tabs (`pills-0` … `pills-4`). Jeder Tab enthält
 * BEIDE Teams: erst das Heimteam (Torwart, Verteidigung, Sturm, Sturm,
 * Verteidigung), dann das Gastteam in derselben Anordnung — der Torwart des
 * Gasts trägt die Klasse `lineup-player-goalie-away`.
 *
 * Die Zuordnung geschieht über die Reihenfolge der `<div class="row">`-Blöcke,
 * nicht über die Team-Marke: die Marke „away" steht im HTML erst NACH allen
 * Spielern, eine Zuordnung über ihre Position ordnete deshalb alles dem
 * Heimteam zu — der Gast fehlte komplett.
 *
 * `pills-1` wiederholt `pills-0` als „1. Reihe" (Starting Six = 1. Reihe).
 * Doppelte Reihen werden über die Trikotnummern verworfen.
 */
function parseLineup(html: string): SpielDetail['lineup'] {
  if (!html) return [];

  /*
   * Aufbau der Lineup-Seite (am echten HTML geprüft, Spiel 8462):
   *
   * Jeder Tab (pills-0 … pills-4) ist EINE Reihe mit vollständiger
   * Eisaufstellung. Darin stehen die Zeilen (Bootstrap-rows) gespiegelt:
   * das Heimteam oben, das Gastteam unten, dazwischen die Mittellinie.
   *
   *   pills-0  6 Zeilen  1 Heim-TW · 2 Heim-D · 3 Heim-F · 3 Gast-F · 2 Gast-D · 1 Gast-TW
   *   pills-1  6 Zeilen  identisch mit pills-0 („1. Reihe" = Starting Six)
   *   pills-2  6 Zeilen  wie pills-0, andere Besetzung
   *   pills-3  4 Zeilen  2 Heim-D · 3 Heim-F · 3 Gast-F · 2 Gast-D  (ohne Torwart)
   *   pills-4  4 Zeilen  1 Heim-D · 3 Heim-F · 3 Gast-F · 1 Gast-D  (ohne Torwart)
   *
   * Die Zuordnung läuft deshalb über die ZEILENHÄLFTE: die erste Hälfte
   * gehört dem Heimteam, die zweite dem Gast — bei 6 Zeilen also 3/3, bei 4
   * Zeilen 2/2. Eine Zuordnung über die Team-Marke im HTML scheiterte, weil
   * „away" erst nach allen Spielern steht; eine über den Gast-Torwart, weil
   * die Reihen ohne Torwart gar keinen haben.
   */
  /*
   * Die Reihen stehen als Tab-Beschriftung in der Quelle:
   *   pills-0 = „Starting Six", pills-1 … pills-4 = „1.Reihe" … „4.Reihe".
   *
   * Vorher wurde pills-1 als Dublette von pills-0 verworfen und pills-2
   * pauschal „2. Reihe" genannt. Beides war falsch: pills-0 zeigt die
   * Starting Six (Tor, Verteidigerpaar, eine Sturmreihe beider Teams),
   * pills-1 eine ANDERE Sturmreihe derselben Starting Six. Wird pills-1
   * verworfen, fehlt eine komplette Sturmreihe; wird pills-2 „2. Reihe"
   * genannt, stimmt die Nummerierung nicht mehr.
   *
   * Deshalb: Beschriftung aus der Quelle lesen, nichts umbenennen, nichts
   * weglassen.
   */
  const tabs = [...html.matchAll(
    /id="(pills-\d+)-tab"[^>]*>[\s\S]{0,120}?<\/button>/g,
  )]
    .map((m) => {
      // Text aus den beiden Spans („Starting Six" / „Start", „1.Reihe" …)
      /*
       * Der Tab hat zwei Spans: lang („Starting Six", ab sm sichtbar) und
       * kurz („Start"). Beide zusammen ergaben „Starting Six Start".
       * Deshalb nur den Inhalt des ERSTEN Spans nehmen.
       */
      const label = text(
        m[0].match(/<span[^>]*>([\s\S]{0,40}?)<\/span>/)?.[1] ??
          m[0].replace(/^[^>]*>/, '').replace(/<\/button>$/, ''),
      ).trim();
      return { id: m[1], label };
    })
    .filter((t) => t.label);

  /*
   * Fällt die Tab-Erkennung aus (andere Seitenversion), bleibt die feste
   * Zuordnung als Rückfallebene — dann aber vollständig, inklusive pills-1.
   */
  const reihen = tabs.length
    ? tabs.map((t) => ({ id: t.id, label: t.label, art: /starting/i.test(t.label) ? ('start' as const) : ('reihe' as const) }))
    : [
        { id: 'pills-0', label: 'Starting Six', art: 'start' as const },
        { id: 'pills-1', label: '1.Reihe', art: 'reihe' as const },
        { id: 'pills-2', label: '2.Reihe', art: 'reihe' as const },
        { id: 'pills-3', label: '3.Reihe', art: 'reihe' as const },
        { id: 'pills-4', label: '4.Reihe', art: 'reihe' as const },
      ];

  const jeTeam = new Map<string, AufstellungsReihe[]>();

  for (const tab of reihen) {
    const start = html.indexOf(`id="${tab.id}"`);
    if (start < 0) continue;
    const naechster = html.slice(start + 10).search(/id="pills-\d"/);
    const block = html.slice(start, naechster > 0 ? start + 10 + naechster : start + 60_000);

    const heimName = block.match(/lineup-team-home"><span>[^<]*<\/span><strong>([^<]+)<\/strong>/)?.[1];
    const gastName = block.match(/lineup-team-away"><span>[^<]*<\/span><strong>([^<]+)<\/strong>/)?.[1];
    if (!heimName || !gastName) continue;

    // Zeilen mit ihren Spielern einsammeln
    const zeilen: Array<Array<{ nummer: string; name: string; position: string; bild?: string }>> = [];
    for (const m of block.matchAll(/<div class="row([^"]*)">([\s\S]*?)(?=<div class="row|$)/g)) {
      const spieler: Array<{ nummer: string; name: string; position: string; bild?: string; slug?: string }> = [];
      for (const a of m[2].matchAll(/<a class="lineup-player([^"]*)"[^>]*>([\s\S]{0,1200}?)<\/a>/g)) {
        const innen = a[2];
        const nummer = innen.match(/player-card-jersey">#(\d{1,2})</)?.[1] ?? '';
        const namen = [...innen.matchAll(/lineup-player-name[^"]*">\s*([^<]*<b>[^<]*<\/b>[^<]*)/g)];
        const name = text((namen[0]?.[1] ?? '').replace(/<[^>]+>/g, '')).trim();
        const position = innen.match(/lineup-player-position">([^<]{1,4})</)?.[1] ?? '';
        /*
         * Achtung: Manche Spieler haben bei der Quelle nur ein transparentes
         * 100×100-Platzhalterbild (140 Byte). Ob das Bild taugt, lässt sich hier
         * nicht erkennen — deshalb liegt in der Anzeige IMMER ein Nummernkreis
         * hinter dem Foto. Bei einem Platzhalter scheint die Nummer durch.
         */
        const bild = innen.match(/lineup-player-avatar">\s*<img[^>]+src="([^"]+)"/)?.[1];
        // Der Link zum Spielerprofil steht am <a>-Tag: /spieler/name_nummer
        const slug = a[0].match(/href="\/spieler\/([^"?#]+)"/)?.[1];
        if (nummer && name) spieler.push({ nummer, name, position, bild, slug });
      }
      /*
       * Fehlt die Positionsangabe beim Torwart (kommt in der 2. und 4. Reihe
       * vor), steht er als einziger Spieler in seiner Zeile. Ohne diese Regel
       * landete er in der Anzeige bei den Feldspielern und die Reihe zeigte
       * eine falsche Aufteilung.
       */
      if (spieler.length === 1 && !spieler[0].position) spieler[0].position = 'G';
      if (spieler.length) zeilen.push(spieler);
    }

    if (zeilen.length < 2) continue;
    const haelfte = Math.ceil(zeilen.length / 2);

    for (const teamKey of ['heim', 'gast'] as const) {
      const eigeneZeilen = teamKey === 'heim' ? zeilen.slice(0, haelfte) : zeilen.slice(haelfte).reverse();
      const teamName = teamKey === 'heim' ? heimName : gastName;
      const liste = jeTeam.get(teamName) ?? [];

      /*
       * Eine Reihe = alle Spieler dieses Tabs für dieses Team.
       *
       * KEINE Entdopplung über die Trikotnummer: pills-0 (Starting Six) und
       * pills-1 (1.Reihe) enthalten bewusst dieselben Feldspieler — die
       * Starting Six IST die 1. Reihe, nur zusätzlich mit der Aufstellung auf
       * dem Eis. Eine Entdopplung löschte deshalb die komplette 1. Reihe.
       * Doppelte Anzeigen entstehen nicht, weil jede Reihe ihr eigenes Label
       * aus der Quelle trägt.
       */
      const spieler = eigeneZeilen.flat().filter((x) => x.nummer && x.name);
      if (!spieler.length) continue;

      liste.push({ label: tab.label, art: tab.art, spieler: spieler.map(schlank) });
      jeTeam.set(teamName, liste);
    }
  }

  return [...jeTeam.entries()].map(([team, reihen]) => ({ team, reihen }));
}

/**
 * Spielerstatistiken aus der Boxscore-Seite.
 *
 * Aufbau der Seite (geprüft 13.12.2026 an Spiel 8637): zwei Reiter
 * `#boxscore-home` und `#boxscore-away`, je Reiter zwei Abschnitte
 * (`Feldspieler`, `Goalies`) mit eigener `<table>`. Die Spalten unterscheiden
 * sich: Feldspieler haben T/A/P, +/-, FOW/FOL, SOG, TOI, Shifts und PIM,
 * Torhüter MIP, SOG, SV, GA und SV%. Deshalb wird die Zuordnung über die
 * Kopfzeile gebaut und nicht über feste Spaltennummern — eine neue Spalte in
 * der Quelle verschiebt dann nichts.
 */
export function parseSpielerstats(html: string): TeamSpielerstats[] {
  if (!html) return [];

  /*
   * Die Quelle schreibt in die `title`-Attribute der Kopfzellen HTML
   * (`title="(Spielernummer) | <strong>X</strong> = …"`). Ein `>` mitten im
   * Attribut beendet jeden Tag-Treffer zu früh — deshalb fliegen die
   * title-Attribute vor dem Auswerten raus.
   */
  const sauber = html.replace(/\stitle="[^"]*"/gi, '');

  /* Die Reiter in der Reihenfolge, in der die Quelle sie ausgibt. */
  const teile = sauber.split(/id="boxscore-(home|away)"/);
  const ergebnis: TeamSpielerstats[] = [];

  for (let i = 1; i < teile.length; i += 2) {
    const team: 'heim' | 'gast' = teile[i] === 'home' ? 'heim' : 'gast';
    const inhalt = teile[i + 1] ?? '';
    const feld: SpielerStat[] = [];
    const torhueter: SpielerStat[] = [];

    /*
     * Jeder Abschnitt beginnt mit `boxscore-table-title` („Feldspieler" oder
     * „Goalies"); der Inhalt reicht bis zum nächsten Abschnitt.
     */
    const abschnitte = inhalt.split(/class="boxscore-table-title"/).slice(1);
    for (const abschnitt of abschnitte) {
      const titel = text(abschnitt.match(/^[^>]*>([\s\S]*?)<\/h3>/)?.[1] ?? '');
      const istTor = /goal|torhüter|torhueter/i.test(titel);
      const tab = abschnitt.match(/<table[^>]*>([\s\S]*?)<\/table>/i);
      if (!tab) continue;

      /* Spaltennamen aus dem Kopf; ein evtl. vorhandenes `tfoot` zählt nicht. */
      const kopfHtml = tab[1].match(/<thead[^>]*>([\s\S]*?)<\/thead>/i)?.[1] ?? '';
      const kopf = [...kopfHtml.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi)].map((c) => text(c[1]));
      if (kopf.length < 4) continue;

      const rumpf = tab[1].match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i)?.[1] ?? tab[1];
      for (const tr of rumpf.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
        const roh = [...tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => c[1]);
        if (roh.length < 3) continue;
        const werte = roh.map((c) => text(c));
        const nummer = werte[0] ?? '';
        if (!/^\d{1,2}$/.test(nummer)) continue;

        const links = roh[1] ?? '';
        const name =
          links.match(/class="player-name-full"[^>]*>([\s\S]*?)<\/span>/i)?.[1] ??
          werte[1] ??
          '';
        if (!name) continue;
        const pfad = links.match(/\bhref="\/spieler\/([^"?#]+)"/i)?.[1] ?? null;

        /* Spaltenname → Wert. Unbekannte Spalten werden übergangen. */
        const feldWert = (namen: string[]): string | null => {
          for (const n of namen) {
            const idx = kopf.findIndex((k) => k.toLowerCase() === n.toLowerCase());
            if (idx >= 0 && werte[idx] != null && werte[idx] !== '') return werte[idx];
          }
          return null;
        };

        const zeile: SpielerStat = {
          nummer,
          name: text(name),
          slug: pfad,
          position: feldWert(['Pos']),
          tore: zahl(feldWert(['T'])),
          assists: zahl(feldWert(['A'])),
          punkte: zahl(feldWert(['P'])),
          plusMinus: zahl(feldWert(['+/-', '+/−'])),
          bullysGewonnen: zahl(feldWert(['FOW'])),
          bullysVerloren: zahl(feldWert(['FOL'])),
          schuesse: zahl(feldWert(['SOG'])),
          eiszeit: istTor ? feldWert(['MIP']) : feldWert(['TOI']),
          wechsel: zahl(feldWert(['Shifts'])),
          strafminuten: zahl(feldWert(['PIM'])),
          gehalten: istTor ? zahl(feldWert(['SV'])) : null,
          gegentore: istTor ? zahl(feldWert(['GA'])) : null,
          fangquote: istTor ? feldWert(['SV%']) : null,
          schuesseGegen: istTor ? zahl(feldWert(['SOG'])) : null,
        };

        if (istTor) {
          /* Bei Torhütern ist SOG die Zahl der Schüsse gegen sie. */
          zeile.schuesse = null;
          torhueter.push(zeile);
        } else {
          feld.push(zeile);
        }
      }
    }

    /* Nach Punkten, dann Toren sortieren — die Reihenfolge der Quelle ist die Aufstellung. */
    feld.sort((a, b) => (b.punkte ?? 0) - (a.punkte ?? 0) || (b.tore ?? 0) - (a.tore ?? 0));
    if (feld.length || torhueter.length) ergebnis.push({ team, feld, torhueter });
  }

  return ergebnis;
}

/**
 * Großes Spielerfoto nachladen.
 *
 * Der Spielerbogen liefert nur 100 × 133 px — auf der Kaderansicht unscharf.
 * Die Spielerprofilseite hat dasselbe Foto als `og:image` in 200 × 266 px.
 * Diese Funktion holt die größere Variante über den Slug.
 *
 * Ergebnis wird im Speicher gehalten: die Fotos ändern sich nicht, und ohne
 * Cache würde die Kaderansicht bei jedem Aufruf 20 Profilseiten abrufen.
 */
const grosseFotos = new Map<string, string | null>();

/**
 * Ist das Bild ein Platzhalter der Quelle?
 *
 * Manche Spieler haben statt eines Fotos ein 100 × 100-PNG, das vollständig
 * transparent ist (Alpha min = max = 0). Ein `img` mit transparentem Inhalt
 * sieht aus wie ein leerer Kasten. Deshalb wird das Bild geprüft und der
 * Platzhalter verworfen — die Anzeige nutzt dann den Nummernkreis.
 */
async function istPlatzhalter(url: string): Promise<boolean> {
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } });
    if (!r.ok) return true;
    const daten = Buffer.from(await r.arrayBuffer());
    /*
     * Vollständig transparente PNGs sind winzig (unter 2 KB). Das reicht als
     * billige Vorprüfung; echte Fotos liegen bei 20-90 KB.
     */
    if (daten.length < 2000) return true;
    return false;
  } catch {
    return false;
  }
}

export async function holeGrossesFoto(slug: string): Promise<string | null> {
  const zwischen = grosseFotos.get(slug);
  if (zwischen !== undefined) return zwischen;

  try {
    const html = await hole(`/spieler/${slug}`);
    const url = html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i)?.[1] ?? null;
    // Nur echte Portraits übernehmen, nicht das DEL2-Logo o. Ä.
    const taugt = url && /assets\.holema\.de\/core\/image\/[A-Z0-9]{20,}/.test(url);
    // Transparente Platzhalter verwerfen — sonst bleibt ein leerer Kasten.
    const wert = taugt && !(await istPlatzhalter(url)) ? url : null;
    grosseFotos.set(slug, wert);
    return wert;
  } catch {
    grosseFotos.set(slug, null);
    return null;
  }
}

export function spielSlug(heim: string, gast: string): string {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/ß/g, 'ss')
      .replace(/&/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  return `${norm(heim)}_${norm(gast)}`;
}


/* --------------------------------------------------- Spielverlauf (Timeline) */

/**
 * Ein Ereignis aus dem Spielverlauf — Tor oder Strafe.
 *
 * Diese Form kommt direkt von der Timeline-Seite (`/spiel/<slug>_<id>/timeline`)
 * und enthält die Teamzuordnung, die im Spielbericht-Text fehlt.
 */
export type VerlaufEreignis = {
  art: 'tor' | 'strafe';
  /** Spielminute als „52:21". */
  zeit: string;
  /** Welches Team — `Heim`/`Gast` aus der Quelle aufgelöst. */
  team: 'heim' | 'gast';
  /** Kürzel des Teams, z. B. „ECK". */
  teamKurz: string | null;
  /** Nur bei Toren: Zwischenstand. */
  heim: number | null;
  gast: number | null;
  /** Spieler (Nummer und Name, soweit die Quelle sie nennt). */
  spielerNr: string | null;
  spieler: string | null;
  /** Nur bei Toren: Vorlagen. */
  assists: string[];
  /** Nur bei Toren: Spielsituation (EQ, PP1, SH …). */
  situation: string | null;
  /** Nur bei Strafen: Minuten und Grund. */
  minuten: number | null;
  grund: string | null;
};

/**
 * Spielverlauf aus der Timeline-Seite lesen.
 *
 * Aufbau je Ereignis (geprüft 27.11.2026):
 *
 *   <article class="game-timeline-event game-timeline-event-away
 *                   game-timeline-event-goal">
 *     <time class="game-timeline-clock">52:21</time>
 *     <span class="game-timeline-type">TOR</span>
 *     <span class="game-timeline-score">3:<span class="fw-bold">7</span></span>
 *     <div class="game-timeline-side">Gast · ECK</div>
 *     <div class="game-timeline-line1"><a href="/spieler/…">D. Mieszkowski</a></div>
 *     <div class="game-timeline-line2"><a>#97 M. White</a>, <a>#65 H. Garlent</a></div>
 *
 * Der Spielbericht-Text enthält dieselben Ereignisse, aber OHNE Team — deshalb
 * ist die Timeline die bessere Quelle und liefert alles in einem Durchgang.
 */
export function parseTimeline(html: string): VerlaufEreignis[] {
  if (!html) return [];
  const liste: VerlaufEreignis[] = [];

  for (const m of html.matchAll(
    /<article class="game-timeline-event([^"]*)"([\s\S]{0,3000}?)<\/article>/g,
  )) {
    const klassen = m[1];
    const innen = m[2];

    const art: 'tor' | 'strafe' = /event-goal/.test(klassen) ? 'tor' : 'strafe';
    if (!/event-goal|event-penalty/.test(klassen)) continue;

    const team: 'heim' | 'gast' = /event-home/.test(klassen) ? 'heim' : 'gast';

    const zeit = innen.match(/game-timeline-clock">\s*(\d{1,3}:\d{2})\s*</)?.[1];
    if (!zeit) continue;

    // „Heim · DRE" bzw. „Gast · ECK"
    const seiteRoh = innen.match(/game-timeline-side">\s*([^<]{2,40})</)?.[1]?.trim() ?? '';
    const teamKurz = seiteRoh.split('·')[1]?.trim() || null;

    const spielerName =
      text(innen.match(/game-timeline-line1">([\s\S]{0,400}?)<\/div>/)?.[1] ?? '')
        .replace(/\s*\((?:PP\d?|SH\d?|EQ|EN|PS)\)\s*/i, ' ')
        .trim() || null;

    if (art === 'tor') {
      /*
       * Zwischenstand: „3:<span class="fw-bold">7". Die Fettung sitzt mal auf
       * der linken, mal auf der rechten Zahl — deshalb wird ein festes Fenster
       * genommen und daraus die ersten beiden Zahlen gelesen. Ein Muster, das
       * sich an den Span-Tags orientiert, lieferte je nach Spiel immer denselben
       * Wert.
       */
      /*
       * Zwischenstand: „3:<span class="fw-bold">7". Die Fettung sitzt mal auf
       * der linken, mal auf der rechten Zahl. Deshalb wird nur der Inhalt der
       * äußeren Score-Spanne genommen und daraus die ersten beiden Zahlen
       * gelesen — ein festes Zeichenfenster zog Zahlen aus dem nächsten Block
       * mit und zeigte dadurch bei jedem Tor denselben Stand.
       */
      const standRoh =
        innen.match(
          /game-timeline-score">\s*<span[^>]*>([\s\S]{0,120}?)<\/span>\s*<\/span>/,
        )?.[1] ?? '';
      const zahlen = [...standRoh.matchAll(/(\d{1,2})/g)].map((x) => Number(x[1])).slice(0, 2);

      const situation = innen.match(/game-timeline-line1">[\s\S]{0,400}?\((PP\d?|SH\d?|EQ|EN|PS)\)/)?.[1] ?? null;

      // Assists stehen in line2 als „#97 M. White">, #65 H. Garlent"
      const assistsRoh = innen.match(/game-timeline-line2">([\s\S]{0,600}?)<\/div>/)?.[1] ?? '';
      const assists = [...assistsRoh.matchAll(/>([^<>]{2,40})</g)]
        .map((a) => a[1].trim())
        .filter((a) => a && a !== ',' && /#?\d/.test(a));

      // Nummer aus dem Spielerlink/Text ziehen („#84 D. Mieszkowski")
      const nr = spielerName?.match(/#(\d{1,2})/)?.[1] ?? null;

      liste.push({
        art,
        zeit,
        team,
        teamKurz,
        heim: zahlen[0] ?? null,
        gast: zahlen[1] ?? null,
        spielerNr: nr,
        spieler: spielerName ? spielerName.replace(/^#\d+\s*/, '') : null,
        assists,
        situation,
        minuten: null,
        grund: null,
      });
    } else {
      const minuten = innen.match(/game-timeline-duration">\s*(\d{1,2})\s*Min/)?.[1];
      // Grund steht in line1 fett, Spieler in line2
      const grund =
        text(innen.match(/game-timeline-line1">([\s\S]{0,300}?)<\/div>/)?.[1] ?? '')
          .replace(/\([^)]*\)/g, '')
          .trim() || null;
      const spielerZeile = text(innen.match(/game-timeline-line2">([\s\S]{0,400}?)<\/div>/)?.[1] ?? '').trim();
      const nr = spielerZeile.match(/#(\d{1,2})/)?.[1] ?? null;

      liste.push({
        art,
        zeit,
        team,
        teamKurz,
        heim: null,
        gast: null,
        spielerNr: nr,
        spieler: spielerZeile.replace(/^#\d+\s*/, '').trim() || null,
        assists: [],
        situation: null,
        minuten: minuten ? Number(minuten) : null,
        grund,
      });
    }
  }

  // Chronologisch, jüngstes zuerst
  return liste.sort((a, b) => b.zeit.localeCompare(a.zeit));
}
