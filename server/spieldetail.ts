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

export type SpielDetail = {
  id: string;
  /** Datum YYYY-MM-DD. */
  datum: string | null;
  zeit: string | null;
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
 * Spiel-Details laden.
 *
 * `slug` wird aus Heim- und Gastname gebaut, wie del-2.org es macht:
 * „dresdner-eislwoewen_eckassel-huskies_8462".
 */
export async function ladeSpielDetail(spielId: string, slug: string): Promise<SpielDetail | null> {
  try {
    const html = await hole(`/spiel/${slug}_${spielId}`);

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
    const kopf = ganz.slice(kopfStart, kopfStart + 2500);

    // „Dresdner Eislöwen DRE 3 : 7 Spiel beendet 1. 0:2 2. 2:2 3. 1:3 EC Kassel Huskies ECK"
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
    const heim = (kopfMatch?.[1]?.trim() ?? '').replace(/^Home\s+Spiele\s+Live\s+Tabelle\s+Menü\s+/i, '').trim();
    const heimKurz = kopfMatch?.[2] ?? null;
    const heimTore = kopfMatch ? Number(kopfMatch[3]) : null;
    const gastTore = kopfMatch ? Number(kopfMatch[4]) : null;
    const beendet = /Spiel beendet|Beendet/i.test(kopfMatch?.[5] ?? '');

    // Gast: nach den Drittelergebnissen, direkt vor „Spieltag:"
    const gastMatch = kopf.match(
      /(?:[123]\.\s+\d+:\d+\s*)+([A-ZÄÖÜ][\wäöüß .&'()-]{2,40}?)\s+([A-Z]{2,4})\s+Spieltag:/,
    );
    const gast = gastMatch?.[1]?.trim() ?? '';
    const gastKurz = gastMatch?.[2] ?? null;

    // Drittel: „1. 0:2 2. 2:2 3. 1:3"
    const drittel: Array<{ heim: number | null; gast: number | null }> = [];
    for (const m of kopf.matchAll(/([123])\.\s+(\d+):(\d+)/g)) {
      drittel[Number(m[1]) - 1] = { heim: Number(m[2]), gast: Number(m[3]) };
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
      heim,
      gast,
      heimKurz,
      gastKurz,
      heimTore,
      gastTore,
      beendet,
      live: !beendet && heimTore != null,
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
