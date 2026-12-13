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
  /**
   * Punkte, die die heutige Partie einbringt — auch nach dem Abpfiff. `zuwachs`
   * ist dagegen die Verschiebung gegenüber der Basistabelle und damit nach dem
   * Spiel wieder 0; angezeigt wird am Spieltag `punkteHeute`.
   */
  punkteHeute: number;
  /** Ergebnis der heutigen Partie aus Sicht des Vereins, z. B. „3:2". */
  ergebnis: string;
  /** S / N / U der heutigen Partie — leer, solange sie nicht beendet ist. */
  zeichen: 'S' | 'N' | 'U' | '';
  /** Heutige Partie ist beendet. */
  beendet: boolean;
  /**
   * Platzänderung gegenüber dem Stand vor dem Spieltag: positiv heißt
   * aufgestiegen, negativ abgestiegen, 0 unverändert.
   */
  plaetze: number;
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
export function berlinerTag(jetzt: number): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date(jetzt));
}

/**
 * Steht der laufende Spieltag in seinem Live-Fenster?
 *
 * Das Fenster öffnet eine Stunde vor dem ersten Anpfiff und bleibt bis
 * Mitternacht offen — Tim: „bei der tabelle danach noch in ruhe den ganzen
 * spieltag lang sehen kann wie jeder gespielt hat und wie sich demnach die
 * tabelle geändert hat". Vorher schloss es mit dem letzten Abpfiff, dann
 * sprang die Tabelle auf den Stand von vor dem Tag zurück und die Ergebnisse
 * des Abends waren weg. Mit Mitternacht endet es von selbst, weil die Partien
 * dann nicht mehr „heute" sind.
 */
export function spieltagFenster(spiele: Spiel[], jetzt: number, laeuft: boolean): boolean {
  if (laeuft) return true;
  const heuteBerlin = berlinerTag(jetzt);
  const heuteSpiele = spiele.filter((s) => String(s.datum ?? '').slice(0, 10) === heuteBerlin);
  if (heuteSpiele.length === 0) return false;
  const erster = heuteSpiele
    .map((s) => beginnAus(s.datum, s.zeit))
    .filter((d): d is Date => d != null)
    .sort((a, b) => a.getTime() - b.getTime())[0];
  return erster != null && jetzt >= erster.getTime() - 60 * 60_000;
}

/**
 * Punkte, die eine beendete Partie beiden Teams bringt.
 *
 * DEL2 vergibt drei Punkte für einen Sieg in der regulären Spielzeit, zwei für
 * einen Sieg nach Verlängerung oder Penaltyschießen und einen für die
 * Niederlage danach. Ob es über 60 Minuten hinausging, verrät der Spielplan
 * indirekt: stehen die drei Drittel im Titel und ergeben sie zusammen nicht den
 * Endstand, wurde verlängert.
 */
export function punkteAusPartie(s: Spiel): { heim: number; gast: number } | null {
  if (s.heimTore == null || s.gastTore == null) return null;
  if (s.heimTore === s.gastTore) return { heim: 1, gast: 1 };
  const drittel = s.drittel;
  const nachVerlaengerung =
    Array.isArray(drittel) && drittel.length === 3
      ? drittel.reduce((summe, d) => summe + d.heim + d.gast, 0) !== s.heimTore + s.gastTore
      : false;
  const siege = s.heimTore > s.gastTore;
  if (nachVerlaengerung) return siege ? { heim: 2, gast: 1 } : { heim: 1, gast: 2 };
  return siege ? { heim: 3, gast: 0 } : { heim: 0, gast: 3 };
}

/**
 * Die Tabelle von **vor** dem Spieltag: die Basistabelle ohne die Partien, die
 * an diesem Tag schon beendet sind.
 *
 * Warum das nicht einfach `z.rang` ist: die Basistabelle von del-2.org wird
 * laufend nachgezogen. Mal enthält sie die Partie von 18:30 schon, mal noch
 * nicht. Für den Pfeil „aufgestiegen/abgestiegen" muss aber beides derselbe
 * Ausgangspunkt sein, sonst zeigt sie mitten am Abend Sprünge, die nur vom
 * Aktualisierungsstand der Quelle kommen.
 *
 * Erkannt wird der Stand am Feld `spiele`: zählt die Tabelle für einen Verein
 * schon alle beendeten Partien des Plans, sind die heutigen darin enthalten und
 * werden abgezogen. Zählt sie eine weniger, ist sie noch auf dem Stand von
 * vorhin — dann ist sie selbst der Ausgangspunkt. Alles andere (Quelle und Plan
 * uneinig) bleibt ohne Abzug, dann zeigt der Verein keinen Pfeil.
 */
export function plaetzeVorSpieltag(
  tabelle: TabellenZeile[],
  spiele: Spiel[],
  jetzt: number,
): Map<string, number> {
  const heute = berlinerTag(jetzt);
  const bisHeute = spiele.filter((s) => s.beendet && String(s.datum ?? '').slice(0, 10) <= heute);
  const heuteBeendet = bisHeute.filter((s) => String(s.datum ?? '').slice(0, 10) === heute);

  const gezaehlt = new Map<string, number>();
  for (const s of bisHeute) {
    for (const team of [s.heim.kurz, s.gast.kurz]) {
      gezaehlt.set(team, (gezaehlt.get(team) ?? 0) + 1);
    }
  }

  const vorher = tabelle.map((z) => {
    const zeile = { ...z };
    const eigene = heuteBeendet.filter((s) => s.heim.kurz === z.kurz || s.gast.kurz === z.kurz);
    const enthalten = z.spiele >= (gezaehlt.get(z.kurz) ?? 0);
    if (eigene.length > 0 && enthalten) {
      for (const s of eigene) {
        const punkte = punkteAusPartie(s);
        if (!punkte) continue;
        const heim = s.heim.kurz === z.kurz;
        const eigen = heim ? s.heimTore! : s.gastTore!;
        const gegner = heim ? s.gastTore! : s.heimTore!;
        zeile.punkte -= heim ? punkte.heim : punkte.gast;
        zeile.spiele -= 1;
        zeile.tore -= eigen;
        zeile.gegentore -= gegner;
        zeile.diff -= eigen - gegner;
      }
    }
    return zeile;
  });

  vorher.sort((a, b) => b.punkte - a.punkte || b.diff - a.diff || b.tore - a.tore);
  const raenge = new Map<string, number>();
  vorher.forEach((z, i) => raenge.set(z.kurz, i + 1));
  return raenge;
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

  /* Ausgangspunkt für den Pfeil: die Tabelle ohne die Partien von heute. */
  const vorher = plaetzeVorSpieltag(tabelle, spiele, jetzt);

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
    const zuwachs = z.livePunkte - z.punkte;

    /*
     * Ergebnis und Punkte der heutigen Partie. Sie stehen bis Mitternacht in
     * der Zeile, damit man den Spieltag in Ruhe nachlesen kann — Tim: „das man
     * immer sieht welches team hat wie gespielt und welches team hat wie viele
     * punkte bekommen". Punkte aus einer beendeten Partie kommen aus der
     * Punkteregel, nicht aus dem Unterschied zur Basistabelle: die hat das
     * Ergebnis nach ein paar Minuten selbst schon eingerechnet.
     */
    let ergebnis = '';
    let zeichen: LiveFeld['zeichen'] = '';
    let punkteHeute = 0;
    if (eigene && eigene.heimTore != null && eigene.gastTore != null) {
      const heim = eigene.heim.kurz === z.kurz;
      const eigen = heim ? eigene.heimTore : eigene.gastTore;
      const gegner = heim ? eigene.gastTore : eigene.heimTore;
      ergebnis = `${eigen}:${gegner}`;
      if (eigene.beendet) {
        zeichen = eigen > gegner ? 'S' : eigen < gegner ? 'N' : 'U';
        const punkte = punkteAusPartie(eigene);
        punkteHeute = punkte ? (heim ? punkte.heim : punkte.gast) : 0;
      } else if (eigene.live) {
        punkteHeute = Math.max(0, zuwachs);
      }
    }

    felder.set(z.kurz, {
      live: Boolean(info),
      stand: info?.stand ?? '',
      lage: info?.lage ?? 'gleich',
      zuwachs,
      spieltHeute: eigene != null,
      marke: info ? 'live' : bald ? 'bald' : 'keine',
      anpfiff: eigene?.zeit ?? '',
      punkteHeute,
      ergebnis,
      zeichen,
      beendet: eigene?.beendet === true,
      plaetze: (vorher.get(z.kurz) ?? z.liveRang) - z.liveRang,
    });
  }
  return {
    zeilen,
    felder,
    ligaLive: staende.size > 0,
    ligaFenster: spieltagFenster(spiele, jetzt, staende.size > 0),
  };
}
