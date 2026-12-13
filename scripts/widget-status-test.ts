/**
 * Widget-Daten für die große Tabelle prüfen.
 *
 * Zwei Dinge sind hier leicht falsch und im Widget schwer zu erkennen:
 *  - die **Lage** je Verein (grün bei Führung, rot bei Rückstand) — sie hängt am
 *    Kürzel, nicht am Namen, und muss aus der Sicht des jeweiligen Teams stehen;
 *  - das **Zeitfenster**: Live-Spalten erst ab einer Stunde vor dem ersten
 *    Anpfiff des Tages, danach wieder die normale Tabelle.
 *
 * Der Live-Teil läuft gegen die echte Quelle (del-2.org). Laufen gerade keine
 * Spiele, prüft das Skript nur das Fenster und sagt das.
 *
 * Aufruf (ohne tsx, per esbuild gebündelt):
 *
 *   node_modules/.bin/esbuild scripts/widget-status-test.ts --bundle \
 *     --platform=node --format=esm --outfile=/tmp/widget-status.mjs
 *   node /tmp/widget-status.mjs
 */
import { del2Spiele, del2Tabelle } from '../server/ligen.js';
import { statusAntwort, type WidgetQuelle } from '../server/widget-route.js';
import type { Spiel } from '../server/ligen.js';

let fehler = 0;
function pruefe(name: string, ok: boolean, zusatz = ''): void {
  console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${zusatz ? ' — ' + zusatz : ''}`);
  if (!ok) fehler += 1;
}

type Zeile = {
  rang: number;
  team: string;
  kurz: string;
  punkte: number;
  zuwachs: number;
  spieltHeute: boolean;
  lage: string | null;
  live: boolean;
  bald: boolean;
  anpfiff: string | null;
  marke: string;
  /** Tore-Differenz für die Spalte „±" am Spieltag. */
  diff: number;
  /** Plätze gegenüber dem Stand vor dem Spieltag — Grundlage des Pfeils. */
  plaetze: number;
  ergebnis: string;
  zeichen: string;
  beendet: boolean;
};

type Antwort = {
  ligaFenster: boolean;
  ligaLive: boolean;
  tabelleZeilen: Zeile[];
};

/* Der Server reicht den Cache durch — deshalb hier feste Listen statt Funktionen. */
const tabelle = await del2Tabelle();
const spiele = await del2Spiele();
const quelle: WidgetQuelle = { tabelle: () => tabelle, spiele: () => spiele };
const laufend = spiele.filter((s) => s.live && s.heimTore != null && s.gastTore != null);

const antwort = (await statusAntwort(quelle, 'del2', 'Starbulls Rosenheim', 'SBR')) as Antwort;
const zeilen = antwort.tabelleZeilen;

pruefe('Tabelle kommt vollständig', zeilen.length === 14, `${zeilen.length} Zeilen`);
pruefe('Fenster offen, solange gespielt wird', !laufend.length || antwort.ligaFenster === true);

/* ------------------------------------------------------------- Lage je Verein */

if (laufend.length > 0) {
  const live = zeilen.filter((z) => z.live);
  pruefe(
    'jede laufende Partie markiert zwei Vereine',
    live.length === Math.min(laufend.length * 2, 14),
    `${live.length} markierte Zeilen bei ${laufend.length} Partien`,
  );

  /* Aus der Sicht des Vereins: 1:3 heißt „zurueck", 3:1 heißt „fuehrt". */
  const erwartet = new Map<string, string>();
  for (const s of laufend) {
    const lage = (a: number, b: number) => (a > b ? 'fuehrt' : a < b ? 'zurueck' : 'gleich');
    erwartet.set(s.heim.kurz, lage(s.heimTore!, s.gastTore!));
    erwartet.set(s.gast.kurz, lage(s.gastTore!, s.heimTore!));
  }
  const falsch = live.filter((z) => z.lage !== erwartet.get(z.kurz));
  pruefe('Lage stimmt mit dem Stand überein', falsch.length === 0,
    falsch.map((z) => `${z.kurz}:${z.lage}`).join(', '));

  const fuehrende = live.filter((z) => z.lage === 'fuehrt');
  pruefe('führende Vereine bekommen +3', fuehrende.every((z) => z.zuwachs === 3),
    fuehrende.map((z) => `${z.kurz}+${z.zuwachs}`).join(', '));
  pruefe('andere laufende Vereine bekommen 0',
    live.filter((z) => z.lage !== 'fuehrt').every((z) => z.zuwachs === 0));
} else {
  console.log('Kein laufendes Spiel — Lage nicht prüfbar, nur das Fenster.');
  pruefe('ohne Live-Spiel keine Live-Marken', zeilen.every((z) => !z.live));
}

/* ------------------------------------------------------------------- Fenster */

function spielZu(beginn: Date, beendet: boolean, tore?: [number, number]): Spiel {
  const iso = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(beginn);
  const uhr = new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(beginn);
  return {
    id: `test-${iso}-${uhr}`,
    datum: iso,
    zeit: uhr,
    heim: { name: 'Starbulls Rosenheim', kurz: 'SBR' },
    gast: { name: 'Dresdner Eislöwen', kurz: 'DRE' },
    heimTore: tore ? tore[0] : null,
    gastTore: tore ? tore[1] : null,
    live: false,
    beendet,
    spieltag: 24,
  };
}

const leer: WidgetQuelle = { tabelle: () => tabelle, spiele: () => [] };

const ohneSpiel = (await statusAntwort(leer, 'del2', 'Starbulls Rosenheim', 'SBR')) as Antwort;
pruefe('ohne Spieltag: Fenster zu', ohneSpiel.ligaFenster === false);
/* `felder` enthält jeden Verein — „live" darf daraus nicht abgeleitet werden. */
pruefe('ohne Spieltag: kein „live" im Kopf', ohneSpiel.ligaLive === false);

const spieleZu = (beginn: Date, beendet: boolean, tore?: [number, number]): WidgetQuelle => ({
  tabelle: () => tabelle,
  spiele: () => [spielZu(beginn, beendet, tore)],
});

const in90 = new Date(Date.now() + 90 * 60_000);
const in40 = new Date(Date.now() + 40 * 60_000);
const heuteTag = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());
const in40Tag = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(in40);
/* Kurz vor Mitternacht fällt „in 40 Minuten" auf den nächsten Tag — dann tut es eine Partie, die vor fünf Minuten angestoßen wurde. */
const knappStart = in40Tag === heuteTag ? in40 : new Date(Date.now() - 5 * 60_000);

const frueh = (await statusAntwort(
  spieleZu(in90, false), 'del2', 'Starbulls Rosenheim', 'SBR',
)) as Antwort;
pruefe('90 Minuten vor dem Anpfiff: Fenster noch zu', frueh.ligaFenster === false);

const knapp = (await statusAntwort(
  spieleZu(knappStart, false), 'del2', 'Starbulls Rosenheim', 'SBR',
)) as Antwort;
pruefe('kurz vor oder nach dem Anpfiff: Fenster offen', knapp.ligaFenster === true);

const fertig = (await statusAntwort(
  spieleZu(new Date(Date.now() - 20 * 60_000), true, [3, 2]),
  'del2',
  'Starbulls Rosenheim',
  'SBR',
)) as Antwort;
/*
 * Seit 2.13.5 bleibt das Fenster bis Mitternacht offen — Tim: „bei der tabelle
 * danach noch in ruhe den ganzen spieltag lang sehen kann wie jeder gespielt
 * hat". Vorher schloss es mit dem letzten Abpfiff.
 */
pruefe('nach dem Abpfiff: Fenster bleibt bis Mitternacht offen', fertig.ligaFenster === true);

const gestern = (await statusAntwort(
  spieleZu(new Date(Date.now() - 26 * 60 * 60_000), true, [1, 4]),
  'del2',
  'Starbulls Rosenheim',
  'SBR',
)) as Antwort;
pruefe('am nächsten Tag: Fenster zu, normale Tabelle', gestern.ligaFenster === false);

const zeileVon = (a: Antwort, kurz: string) => a.tabelleZeilen.find((z) => z.kurz === kurz);

/*
 * Ergebnis des Spieltags: Bis Mitternacht trägt jede Zeile das Ergebnis der
 * heutigen Partie, die Punkte des Tages und — für alle Vereine — die
 * Tore-Differenz. Genau diese drei Spalten zeigt das Widget am Spieltag.
 */
pruefe(
  'Abpfiff: Ergebnis und Zeichen stehen in der Zeile',
  zeileVon(fertig, 'SBR')?.ergebnis === '3:2' &&
    zeileVon(fertig, 'SBR')?.zeichen === 'S' &&
    zeileVon(fertig, 'SBR')?.beendet === true &&
    zeileVon(fertig, 'DRE')?.ergebnis === '2:3' &&
    zeileVon(fertig, 'DRE')?.zeichen === 'N',
);
pruefe(
  'Abpfiff: drei Punkte für den Sieger, keine für den Verlierer',
  zeileVon(fertig, 'SBR')?.zuwachs === 3 && zeileVon(fertig, 'DRE')?.zuwachs === 0,
);
pruefe(
  'Tore-Differenz steht bei allen Vereinen',
  antwort.tabelleZeilen.every((z) => Number.isFinite(z.diff)),
  `${antwort.tabelleZeilen.filter((z) => Number.isFinite(z.diff)).length} von ${antwort.tabelleZeilen.length}`,
);
pruefe(
  'Platzänderung ist für jede Zeile eine Zahl',
  antwort.tabelleZeilen.every((z) => Number.isFinite(z.plaetze)),
);

/*
 * Marke je Verein — Tim: „auch wenn grad kein aktives spiel ist hat trotzdem
 * jedes team ein live patch drin. Das bitte nur wenn auch ein spieltag ist wo
 * das jeweilige team spielt."
 */
const marke = (a: Antwort, kurz: string) => a.tabelleZeilen.find((z) => z.kurz === kurz);

pruefe(
  'ohne Spieltag: kein Verein trägt eine Marke',
  ohneSpiel.tabelleZeilen.every((z) => z.marke === 'keine' && !z.bald),
);

pruefe(
  'kurz vor dem Anpfiff: nur die beiden Vereine tragen die Anpfiffzeit',
  knapp.tabelleZeilen.filter((z) => z.bald).length === 2 &&
    marke(knapp, 'SBR')?.bald === true &&
    marke(knapp, 'DRE')?.bald === true &&
    knapp.tabelleZeilen.filter((z) => z.marke === 'keine').length === 12,
);
pruefe('Marke nennt die Anpfiffzeit', Boolean(marke(knapp, 'SBR')?.anpfiff));

/*
 * Zuwachs-Spalte: Sie bleibt am Spieltag in jeder Zeile stehen, sonst rutschen
 * Spiele und Punkte nach rechts (Tim: „alles in den richtigen spalten").
 * Gefüllt wird sie nur für Vereine, die an diesem Tag auch spielen.
 */
pruefe(
  'ohne Spieltag: niemand spielt heute — Spalte bleibt leer',
  ohneSpiel.tabelleZeilen.every((z) => z.spieltHeute === false),
);

pruefe(
  'am Spieltag: nur die beiden Vereine tragen einen Zuwachs',
  knapp.tabelleZeilen.filter((z) => z.spieltHeute).length === 2 &&
    marke(knapp, 'SBR')?.spieltHeute === true &&
    marke(knapp, 'DRE')?.spieltHeute === true,
);

if (fehler > 0) {
  console.error(`\n${fehler} Prüfungen fehlgeschlagen`);
  process.exit(1);
}
console.log('\nWidget-Daten sauber.');
