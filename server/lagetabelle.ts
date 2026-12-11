/**
 * Live-Lage einer Liga — eine Rechnung für App und Widget.
 *
 * Beide Oberflächen zeigen dieselbe Tabelle: Rang und Punkte live gerechnet,
 * je Verein eine Marke (grün führt, rot liegt hinten, neutral Gleichstand) und
 * der Zuwachs durch die laufende Partie. Zwei getrennte Rechenwege hatten beim
 * Fitness-Tracker schon einmal abweichende Zahlen erzeugt; deshalb steht die
 * Rechnung hier einmal und wird von `server.ts` (Tabelle der App) und
 * `server/widget-route.ts` (großes Widget) gemeinsam benutzt.
 */

import { rechneLiveTabelle, type Spiel, type TabellenZeile } from './ligen.js';
import { beginnAus } from './zeit.js';

export type Lage = 'fuehrt' | 'zurueck' | 'gleich';

/** Saisonzonen der DEL2 2026/27, wie sie del-2.org im Spielmodus nennt. */
export type Saisonzone = 'heimrecht' | 'playoffs' | 'pre' | 'playdown';

/**
 * Marke, die ein Verein in der Tabelle trägt:
 *  - `live`  — seine Partie läuft gerade
 *  - `bald`  — er spielt heute, der Anpfiff ist höchstens eine Stunde hin
 *  - `keine` — spielfrei, Partie vorbei oder noch weit hin
 *
 * Tim: „auch wenn grad kein aktives spiel ist hat trotzdem jedes team ein live
 * patch drin. Das bitte nur wenn auch ein spieltag ist wo das jeweilige team
 * spielt.“ Deshalb hängt die Marke am Verein und an seiner eigenen Partie,
 * nicht am Liga-Fenster.
 */
export type LiveMarke = 'live' | 'bald' | 'keine';

export type LiveFeld = {
  /** Spielt der Verein gerade? */
  live: boolean;
  /** Stand aus Sicht des Vereins, z. B. „2:1“. */
  stand: string;
  lage: Lage;
  /** Punkte, die die laufende Partie gerade einbringt (0 oder 3). */
  zuwachs: number;
  /** Steht der Verein an diesem Spieltag überhaupt im Plan? */
  spieltHeute: boolean;
  /** Marke am Verein — siehe `LiveMarke`. */
  marke: LiveMarke;
  /** Uhrzeit des heutigen Anpfiffs („19:30"), leer wenn spielfrei. */
  anpfiff: string;
};

export type LageTabelle = {
  zeilen: Array<TabellenZeile & { livePunkte: number; liveRang: number }>;
  /**
   * Kurzname → Feld für **jeden** Verein der Tabelle, auch ohne Partie. Ob eine
   * Marke gezeigt wird, sagt `LiveFeld.marke` — nicht das Vorhandensein des
   * Eintrags. Genau daran hing der Fehler „jedes Team hat ein LIVE".
   */
  felder: Map<string, LiveFeld>;
  /** Wahr, sobald mindestens eine Partie der Liga läuft. */
  ligaLive: boolean;
  /**
   * Wahr ab einer Stunde vor dem ersten Anpfiff des Tages, solange an diesem
   * Spieltag noch etwas offen ist — dann trägt die Tabelle Live-Spalten.
   * Vorher und nach dem letzten Abpfiff ist sie die normale Tabelle.
   */
  ligaFenster: boolean;
};

function lage(eigen: number, gegner: number): Lage {
  if (eigen > gegner) return 'fuehrt';
  if (eigen < gegner) return 'zurueck';
  return 'gleich';
}

/**
 * Zone aus dem Tabellenplatz — die Einteilung steht hier einmal, weil App und
 * Widget dieselben Markierungen tragen. Sie hängt am *angezeigten* Rang, also
 * im Live-Fenster am live gerechneten Platz, nicht am Tabellenstand von heute
 * früh.
 *
 * DEL2 2026/27: 1–4 Playoffs mit Heimrecht, 5–6 Playoffs, 7–10 Pre-Playoffs,
 * 11–14 Playdowns. DEL und NHL spielen ein anderes Format — dort bleibt die
 * Markierung weg, statt eine fremde Zonenlogik zu behaupten.
 */
export function zoneFuer(rang: number, gesamt: number, liga: string): Saisonzone | null {
  if (liga !== 'del2') return null;
  if (!Number.isFinite(rang) || rang <= 0) return null;
  if (rang <= 4) return 'heimrecht';
  if (rang <= 6) return 'playoffs';
  if (rang <= 10) return 'pre';
  if (rang <= gesamt) return 'playdown';
  return null;
}

/** Stand und Lage je Verein aus den laufenden Partien. */
export function liveStaende(spiele: Spiel[]): Map<string, { stand: string; lage: Lage }> {
  const karte = new Map<string, { stand: string; lage: Lage }>();
  for (const s of spiele) {
    if (!s.live || s.heimTore == null || s.gastTore == null) continue;
    karte.set(s.heim.kurz, {
      stand: `${s.heimTore}:${s.gastTore}`,
      lage: lage(s.heimTore, s.gastTore),
    });
    karte.set(s.gast.kurz, {
      stand: `${s.gastTore}:${s.heimTore}`,
      lage: lage(s.gastTore, s.heimTore),
    });
  }
  return karte;
}

/** Heutiges Datum in Berlin als `YYYY-MM-DD`. */
function berlinerTag(jetzt: number): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date(jetzt));
}

/** Steht der laufende Spieltag in seinem Live-Fenster? */
export function spieltagFenster(spiele: Spiel[], jetzt: number, laeuft: boolean): boolean {
  if (laeuft) return true;
  const heuteBerlin = berlinerTag(jetzt);
  const heuteSpiele = spiele.filter((s) => String(s.datum ?? '').slice(0, 10) === heuteBerlin);
  const offen = heuteSpiele.some((s) => !s.beendet);
  if (!offen) return false;
  const erster = heuteSpiele
    .map((s) => beginnAus(s.datum, s.zeit))
    .filter((d): d is Date => d != null)
    .sort((a, b) => a.getTime() - b.getTime())[0];
  return erster != null && jetzt >= erster.getTime() - 60 * 60_000;
}

/** Tabelle samt Live-Rang, Live-Punkten, Marken und Zuwachs. */
export function tabelleMitLage(
  tabelle: TabellenZeile[],
  spiele: Spiel[],
  jetzt: number = Date.now(),
): LageTabelle {
  const zeilen = rechneLiveTabelle(tabelle, spiele);
  const staende = liveStaende(spiele);

  /*
   * Heutige Partien je Verein: eine Marke gehört nur dorthin, wo an diesem
   * Spieltag wirklich gespielt wird. Sie beginnt eine Stunde vor dem eigenen
   * Anpfiff und endet mit dem Abpfiff der eigenen Partie.
   */
  const heute = berlinerTag(jetzt);
  const heuteSpiele = spiele.filter((s) => String(s.datum ?? '').slice(0, 10) === heute);
  const heuteJeVerein = new Map<string, Spiel>();
  for (const s of heuteSpiele) {
    for (const kurz of [s.heim.kurz, s.gast.kurz]) {
      /* Läuft eine Partie, hat sie Vorrang vor einer späteren am selben Tag. */
      const vorher = heuteJeVerein.get(kurz);
      if (!vorher || (s.live && !vorher.live)) heuteJeVerein.set(kurz, s);
    }
  }

  const felder = new Map<string, LiveFeld>();
  for (const z of zeilen) {
    const info = staende.get(z.kurz);
    const eigene = heuteJeVerein.get(z.kurz) ?? null;
    const beginn = eigene ? beginnAus(eigene.datum, eigene.zeit) : null;
    const bald =
      Boolean(eigene) &&
      !eigene?.live &&
      !eigene?.beendet &&
      beginn != null &&
      jetzt >= beginn.getTime() - 60 * 60_000;
    felder.set(z.kurz, {
      live: Boolean(info),
      stand: info?.stand ?? '',
      lage: info?.lage ?? 'gleich',
      zuwachs: z.livePunkte - z.punkte,
      spieltHeute: eigene != null,
      marke: info ? 'live' : bald ? 'bald' : 'keine',
      anpfiff: eigene?.zeit ?? '',
    });
  }
  return {
    zeilen,
    felder,
    ligaLive: staende.size > 0,
    ligaFenster: spieltagFenster(spiele, jetzt, staende.size > 0),
  };
}
