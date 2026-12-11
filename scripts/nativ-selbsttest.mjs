/**
 * Selbsttest der nativen Stufe — läuft ohne Abhängigkeiten in Node.
 *
 * Die Prüfungen sind statisch, weil hier kein Android-Gerät hängt: sie halten
 * fest, dass die Teile der Live-Meldung, die beim Bauen still kaputtgehen
 * können, noch da sind. Was sie nicht können, ist das Verhalten beweisen —
 * dafür gibt es die Probe im Emulator (`twa/app/src/debug/.../LiveProbe.java`).
 *
 * Aufruf: `npm test` (oder `node scripts/nativ-selbsttest.mjs`).
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const WURZEL = new URL('..', import.meta.url).pathname;
const NATIV = join(WURZEL, 'twa', 'app', 'src', 'main');
const fehler = [];
const geprueft = [];

function lies(...teile) {
  const pfad = join(...teile);
  if (!existsSync(pfad)) {
    fehler.push(`fehlt: ${pfad.replace(WURZEL, '')}`);
    return '';
  }
  return readFileSync(pfad, 'utf8');
}

/** Prüft, dass jeder Suchbegriff im Text vorkommt. */
function enthaelt(name, text, ...muster) {
  for (const m of muster) {
    if (!text.includes(m)) fehler.push(`${name}: „${m}" fehlt`);
  }
  geprueft.push(name);
}

/* ------------------------------------------------------------- Manifest */

const manifest = lies(NATIV, 'AndroidManifest.xml');
enthaelt(
  'Manifest: Wecker, Erlaubnis-Fenster, Rechte',
  manifest,
  'android.permission.USE_EXACT_ALARM',
  'android.permission.POST_NOTIFICATIONS',
  '.widget.LiveWecker',
  '.ErlaubnisFenster',
  'android:host="benachrichtigungen"',
);

/* --------------------------------------------------- Benachrichtigung */

const meldung = lies(NATIV, 'java/com/sarkei/eishockey/widget/LiveMeldung.java');
enthaelt(
  'Meldung: dauerhaft, still, mit Uhr',
  meldung,
  'setOngoing(true)',
  'setOnlyAlertOnce(true)',
  'IMPORTANCE_LOW',
  'setUsesChronometer(',
  'R.string.live_ausblenden',
);

/* -------------------------------------------------------------- Takt */

const plan = lies(NATIV, 'java/com/sarkei/eishockey/widget/LivePlan.java');
enthaelt(
  'Takt: exakter Weckruf mit Fenster-Rückfall',
  plan,
  'setExactAndAllowWhileIdle',
  'setWindow(',
  'FENSTER_VOR',
  'LIVE_TAKT',
);

const wecker = lies(NATIV, 'java/com/sarkei/eishockey/widget/LiveWecker.java');
enthaelt('Wecker: Netz, Zeichnen, Nachplanen', wecker, 'goAsync()', 'LiveMeldung.zeigeOderWeg', 'LivePlan.plane');

/* ------------------------------------------------------------- Widget */

const widget = lies(NATIV, 'java/com/sarkei/eishockey/widget/SpielWidget.java');
enthaelt(
  'Widget: Live-Ansicht mit Wappen, Schüssen und Dritteluhr',
  widget,
  'baueLive',
  'widget_spiel_live',
  'w_sl_stand',
  'WidgetBilder.bild',
  'setChronometerCountDown(R.id.w_sl_uhr, true)',
);

const layout = lies(NATIV, 'res/layout/widget_spiel.xml');
enthaelt('Layout: Uhr vorhanden', layout, 'w_spiel_uhr', '<Chronometer');

const liveLayout = lies(NATIV, 'res/layout/widget_spiel_live.xml');
enthaelt(
  'Live-Layout: Wappen außen, Namen innen, Stand mittig, Schüsse und Uhr',
  liveLayout,
  'w_sl_heim_logo',
  'w_sl_heim_name',
  'w_sl_stand',
  'w_sl_gast_name',
  'w_sl_gast_schuss',
  'w_sl_uhr',
  '<Chronometer',
);

const bilder = lies(NATIV, 'java/com/sarkei/eishockey/widget/WidgetBilder.java');
enthaelt('Wappen: Cache und Vorladen', bilder, 'getCacheDir', 'vorladen', 'svg');

/* ------------------------------------------- Großes Tabellen-Widget */

const gross = lies(NATIV, 'java/com/sarkei/eishockey/widget/LiveTabelleWidget.java');
enthaelt(
  'Widget: Liga-Zeilen mit Live-Marke',
  gross,
  'addView(R.id.w_lt_zeilen',
  'MAX_ZEILEN',
  'w_z_live',
  'widget_lt_fuss',
);

enthaelt(
  'Widget: Marke je Lage und Zuwachs-Spalte',
  gross,
  'widget_live_marke_gruen',
  'widget_live_marke_gleich',
  'setBackgroundResource',
  'w_z_zu',
  'ligaFenster',
);

const zeileLayout = lies(NATIV, 'res/layout/widget_zeile_tabelle.xml');
enthaelt(
  'Layout: Zeile mit Live-Plakette und Zuwachs',
  zeileLayout,
  'w_z_rang',
  'w_z_live',
  'w_z_zu',
  'widget_live_marke',
);

const grossLayout = lies(NATIV, 'res/layout/widget_live_tabelle.xml');
enthaelt(
  'Layout: Kopf, Zuwachs-Spalte, Zeilenbehälter, Fuß',
  grossLayout,
  'w_lt_zeilen',
  'w_lt_leer',
  'w_lt_fuss',
  'w_lt_kopf_zu',
);

/*
 * Die Markierung der eigenen Zeile muss von Rand zu Rand laufen. Das geht nur,
 * wenn der seitliche Rand auf der Zeile sitzt und nicht auf der Widget-Wurzel —
 * sonst endet die Fläche eine fingerbreit vor dem Rand und wirkt abgeschnitten.
 */
const zeilenRand = /paddingStart="14dp"/.test(zeileLayout) && /paddingEnd="12dp"/.test(zeileLayout);
if (!zeilenRand) {
  fehler.push('Zeile: seitlicher Rand fehlt — die Markierung endet vor dem Widget-Rand');
} else {
  geprueft.push('Zeile: seitlicher Rand auf der Zeile (Markierung bis zum Rand)');
}
const wurzelRand = grossLayout.match(/android:id="@\+id\/w_lt_wurzel"[\s\S]*?>/);
if (wurzelRand && /padding(Start|Left|End|Right)/.test(wurzelRand[0])) {
  fehler.push('Widget: seitlicher Rand liegt noch auf der Wurzel — Markierung wird abgeschnitten');
} else {
  geprueft.push('Widget: Wurzel ohne seitlichen Rand');
}

const grossInfo = lies(NATIV, 'res/xml/widget_live_tabelle_info.xml');
enthaelt(
  'Anbieter: senkrecht mitwachsend, mit eigener Vorschau',
  grossInfo,
  'horizontal|vertical',
  'targetCellHeight="5"',
  'previewLayout="@layout/widget_live_tabelle_vorschau"',
);

enthaelt(
  'Manifest: Anbieter des großen Widgets',
  manifest,
  '.widget.LiveTabelleWidget',
  '@xml/widget_live_tabelle_info',
);

const verteiler = lies(NATIV, 'java/com/sarkei/eishockey/widget/WidgetAktualisierer.java');
enthaelt(
  'Verteiler zeichnet auch das große Widget und plant den Takt',
  verteiler,
  'LiveTabelleWidget.baue',
  'LivePlan.plane(c)',
);

/*
 * Jedes Widget einzeln zeichnen und einzeln absichern. Vorher brach die
 * Schleife beim ersten Fehler ab — ein kaputtes Spiel-Widget fror damit auch
 * die Tabelle ein, ohne dass irgendwo etwas stand.
 */
enthaelt(
  'Verteiler: ein Fehler beim einen Widget blockiert die anderen nicht',
  verteiler,
  'nicht gezeichnet',
  'Log.w(TAG',
);

enthaelt(
  'Takt: Live alle 15 Sekunden statt 45',
  plan,
  'TAKT_LIVE = 15L * 1000',
);

enthaelt(
  'Widget: Fuß zeigt am Spieltag Sekunden',
  gross,
  'HH:mm:ss',
  'mitSekunden',
);

enthaelt('Takt: Herzschlag und Liga-Anpfiff', plan, 'TAKT_HERZ', 'ligaAnpfiffMillis', 'grosseTabelleSteht');

const planteGradle = lies(join(WURZEL, 'twa', 'app'), 'build.gradle');
enthaelt(
  'Gradle: eigene Adresse statt Fitness-Rest',
  planteGradle,
  'eishockey.nas-timgreen.com/manifest.webmanifest',
);
if (planteGradle.includes('fitness.nas-timgreen.com')) {
  fehler.push('Gradle: Fitness-Adresse steckt noch in der Eishockey-App');
}

const texte = lies(NATIV, 'res/values/widget_texte.xml');
enthaelt('Texte: Kanal und Meldungstexte', texte, 'live_kanal', 'live_titel_live', 'live_text_vor_spieltag');

/* ------------------------------------------------------------- Server */

const route = lies(join(WURZEL, 'server'), 'widget-route.ts');
enthaelt(
  'Server: Live-Zweig trägt den Anpfiff',
  route,
  'beginn: beginnAus(laufend.datum, laufend.zeit)',
  'tabelleZeilen:',
  'ligaLive:',
  'ligaAnpfiff:',
);
enthaelt(
  'Server: Lage, Zuwachs und Zeitfenster der Tabelle',
  route,
  'zuwachs:',
  'lage:',
  'ligaFenster',
);
/* Die Rechnung selbst liegt seit 2.9.3 in einer Datei — App und Widget teilen sie. */
const lagetabelle = lies(join(WURZEL, 'server'), 'lagetabelle.ts');
enthaelt(
  'Server: eine Rechnung für App und Widget',
  lagetabelle,
  "'fuehrt'",
  "'zurueck'",
  'ligaFenster',
  'tabelleMitLage',
);

const drittel = lies(join(WURZEL, 'server'), 'drittel.ts');
enthaelt(
  'Server: Gesamtspielzeit wird auf das Drittel umgerechnet',
  drittel,
  'nummer - 1) * dauer',
);

/* --------------------------------------------------------- Erlaubnis */

const erlaubnis = lies(NATIV, 'java/com/sarkei/eishockey/ErlaubnisFenster.java');
enthaelt('Erlaubnis-Fenster schließt erst nach der Antwort', erlaubnis, 'onRequestPermissionsResult', 'finish()');

const karte = lies(join(WURZEL, 'src'), 'components/LiveKarte.tsx');
enthaelt('Profil-Karte öffnet das native Fenster', karte, 'icehockey://benachrichtigungen');

/* ------------------------------------------------------------- Ausgabe */

if (fehler.length) {
  for (const f of fehler) console.log(`FEHL ${f}`);
  console.log(`\n${fehler.length} Fehler in der nativen Stufe.`);
  process.exit(1);
}
console.log(`Native Stufe: ${geprueft.length} Prüfungen grün.`);
