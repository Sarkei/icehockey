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
enthaelt(
  'Widget: Paarung mit Wappen, Countdown kleiner (14,5 sp)',
  layout,
  'w_spiel_heim_name',
  'w_spiel_gast_name',
  'w_spiel_heim_logo',
  'w_spiel_gast_logo',
  'android:textSize="14.5sp"',
);
enthaelt(
  'Widget: Vorbericht nutzt die Namen der nächsten Partie',
  widget,
  'naechstesHeimName',
  'naechstesGastName',
  'naechstesHeimLogo',
  'naechstesGastLogo',
);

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
  'Widget: Liga-Zeilen als scrollbare Sammlung',
  gross,
  'setRemoteAdapter(android.R.id.list',
  'TabellenListeDienst',
  'w_z_live',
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
enthaelt(
  'Widget: Marke nur am eigenen Spieltag (live oder Anpfiffzeit)',
  gross,
  'z.bald',
  'widget_zeit_marke',
  'widget_glut_text',
);
/*
 * Die Zuwachs-Spalte muss am Spieltag in jeder Zeile stehen, auch leer —
 * sonst nehmen `GONE`-Zeilen ihr 32dp weg und Spiele/Punkte rutschen nach
 * rechts. Deshalb hängt die Sichtbarkeit am Fenster, der Inhalt an `spieltHeute`.
 */
enthaelt(
  'Widget: Zuwachs-Spalte fluchtet in jeder Zeile',
  gross,
  'spieltHeute',
  'if (fenster) {',
);

/*
 * Am Spieltag trägt das Widget dieselbe Tabelle wie die App: Pfeil für die
 * Platzänderung, Ergebnis der heutigen Partie als Marke, Punkte des Tages und
 * „±" für alle Vereine. Die Felder kommen aus `lagetabelle.ts`.
 */
enthaelt(
  'Widget: Spieltag-Spalten wie in der App',
  gross,
  'z.plaetze',
  'w_z_pfeil',
  'z.ergebnis',
  'z.zeichen',
  'z.diff',
  'w_z_diff',
  'w_lt_kopf_diff',
);
enthaelt('Stand: neue Felder der Spieltags-Zeile', lies(NATIV, 'java/com/sarkei/eishockey/widget/Stand.java'),
  'optInt("plaetze"', 'optInt("diff"', 'optString("ergebnis"', 'optString("zeichen"', 'optBoolean("beendet"');

const zeileLayout = lies(NATIV, 'res/layout/widget_zeile_tabelle.xml');
enthaelt(
  'Layout: Zeile mit Live-Plakette, Pfeil, Zuwachs und Differenz',
  zeileLayout,
  'w_z_rang',
  'w_z_live',
  'w_z_zu',
  'w_z_pfeil',
  'w_z_diff',
  'widget_live_marke',
);

/*
 * Tim: „da werden nur die top 10 abgebildet … ich will immer die volle tabelle
 * oder das widget scrollbar machen". Feste Höhen und `zeilenPlatz` schnitten
 * alles unterhalb der gemeldeten Widget-Höhe ab. Jetzt hängen die Zeilen in
 * einer ListView, die Zeile hat eine feste Höhe, und der Verteiler fordert die
 * Zeilen nach jedem Takt neu an.
 */
if (!/android:id="@\+id\/w_z_wurzel"[\s\S]*?android:layout_height="24dp"/.test(zeileLayout)) {
  fehler.push('Layout: Zeile hat keine feste Höhe — in der ListView wäre sie 0dp hoch');
} else {
  geprueft.push('Zeile: feste Höhe für die ListView');
}
if (/layout_weight="1"[\s\S]{0,80}android:orientation="horizontal"/.test(zeileLayout.split('w_z_rang')[0])) {
  fehler.push('Zeile: layout_weight ist zurück — die Zeile würde sich den Platz mit der Liste teilen');
}
enthaelt(
  'Widget: Zeilen aus dem Remotedienst, kein Höhen-Deckel mehr',
  gross,
  'setRemoteAdapter',
  'setPendingIntentTemplate',
  'android.R.id.list',
);
if (/zeilenPlatz|MAX_ZEILEN/.test(gross)) {
  fehler.push('Widget: zeilenPlatz/MAX_ZEILEN ist zurück — die Liste würde wieder bei zehn Vereinen enden');
} else {
  geprueft.push('Widget: keine Zeilen-Obergrenze mehr');
}
enthaelt(
  'Verteiler: Zeilen nach jedem Takt neu anfordern',
  lies(NATIV, 'java/com/sarkei/eishockey/widget/WidgetAktualisierer.java'),
  'notifyAppWidgetViewDataChanged',
  'android.R.id.list',
);

const fabrik = lies(NATIV, 'java/com/sarkei/eishockey/widget/TabellenZeilenFabrik.java');
enthaelt(
  'Dienst: Zeilen aus dem gespeicherten Stand',
  fabrik,
  'onDataSetChanged',
  'WidgetDaten.statusJson',
  'getViewAt',
  'setOnClickFillInIntent',
);
enthaelt(
  'Manifest: Dienst der Liste mit BIND_REMOTEVIEWS',
  manifest,
  '.widget.TabellenListeDienst',
  'android.permission.BIND_REMOTEVIEWS',
);

const grossLayout = lies(NATIV, 'res/layout/widget_live_tabelle.xml');
/*
 * Kein Fuß mehr (Tim wollte die Zeile „Stand …“ weg) und seit 2.17.0 kein
 * fester Zeilenbehälter: Die Zeilen hängen in einer Liste mit eigenem Dienst,
 * sonst kann das Widget nicht scrollen.
 */
enthaelt(
  'Layout: Kopf, ListView für die Zeilen, Zuwachs- und Differenz-Spalte',
  grossLayout,
  '@android:id/list',
  'w_lt_leer',
  'w_lt_kopf_zu',
  'w_lt_kopf_diff',
  'w_lt_meta',
);
if (grossLayout.includes('w_lt_fuss')) fehler.push('Layout: Fußzeile ist zurück');
if (grossLayout.includes('@+id/w_lt_zeilen')) {
  fehler.push('Layout: fester Zeilenbehälter ist zurück — das Widget kann dann nicht scrollen');
}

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

/*
 * Saisonzonen am Rang: dieselben vier Zonen wie in der App-Tabelle. Die
 * Zuordnung Platz → Zone steht serverseitig in `lagetabelle.ts`; hier wird
 * geprüft, dass das Widget sie überhaupt annimmt und die Zeichnungen sowie
 * Farben in beiden Themen vorhanden sind.
 */
enthaelt(
  'Widget: Rang trägt die Saisonzone',
  gross,
  'zone',
  'widget_zone_heimrecht',
  'widget_zone_playoffs',
  'widget_zone_pre',
  'widget_zone_playdown',
);

const standQuelle = lies(NATIV, 'java/com/sarkei/eishockey/widget/Stand.java');
enthaelt('Daten: Zone wird gelesen und geprüft', standQuelle, 'zoneName', '"playdown"', 'eine.zone');
enthaelt('Daten: Spieltag je Verein wird gelesen', standQuelle, 'spieltHeute');
enthaelt(
  'Daten: Marke vor dem Anpfiff und Paarung der nächsten Partie',
  standQuelle,
  'eine.bald',
  'eine.anpfiff',
  'naechstesHeimName',
  'naechstesGastName',
);

const zoneZeichnungen = [
  'widget_zone_heimrecht.xml',
  'widget_zone_playoffs.xml',
  'widget_zone_pre.xml',
  'widget_zone_playdown.xml',
];
for (const datei of zoneZeichnungen) {
  const inhalt = lies(NATIV, 'res/drawable', datei);
  if (!inhalt.includes('<shape')) fehler.push(`Zone: ${datei} ist keine Zeichnung`);
  else geprueft.push(`Zone: ${datei} vorhanden`);
}

for (const thema of ['values', 'values-night']) {
  enthaelt(
    `Zone: Farben im Thema ${thema}`,
    lies(NATIV, 'res', thema, 'widget_farben.xml'),
    'widget_zone_heimrecht',
    'widget_zone_playoffs_weich',
    'widget_zone_pre_weich',
    'widget_zone_playdown_weich',
  );
}

enthaelt('Layout: Rang trägt das Abzeichen zentriert', zeileLayout, 'w_z_rang', 'android:gravity="center"');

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
  'Widget: Überzahl im Live-Spiel',
  lies(NATIV, 'res/layout/widget_spiel_live.xml'),
  'w_sl_pp',
);
enthaelt('Widget: Überzahl-Text', widget, 'widget_pp', 'liveUeberzahl');

enthaelt('Takt: Herzschlag und Liga-Anpfiff', plan, 'TAKT_HERZ', 'ligaAnpfiffMillis', 'ligaWidgetSteht');

const planteGradle = lies(join(WURZEL, 'twa', 'app'), 'build.gradle');
enthaelt(
  'Gradle: eigene Adresse statt Fitness-Rest',
  planteGradle,
  'eishockey.nas-timgreen.com/manifest.webmanifest',
);
if (planteGradle.includes('fitness.nas-timgreen.com')) {
  fehler.push('Gradle: Fitness-Adresse steckt noch in der Eishockey-App');
}

/* --------------------------------------------- Vordergrunddienst */

/*
 * 15 Sekunden im Hintergrund gehen nur mit einem Vordergrunddienst: Android
 * drosselt exakte Wecker im Doze-Schlaf auf einen pro neun Minuten. Am
 * 2026-12-11 gemessen: Tims Telefon fragte während laufender Partien alle 45
 * bis 136 Sekunden ab statt alle 15.
 */
const dienst = lies(NATIV, 'java/com/sarkei/eishockey/widget/LiveDienst.java');
enthaelt(
  'Dienst: Vordergrund mit eigenem Takt, Wachhalten und Neustart',
  dienst,
  'startForeground(',
  'FOREGROUND_SERVICE_TYPE_SPECIAL_USE',
  'PARTIAL_WAKE_LOCK',
  'START_STICKY',
  'stopForeground(',
);

enthaelt(
  'Manifest: Dienst angemeldet, Rechte vorhanden',
  manifest,
  'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
  'android.permission.WAKE_LOCK',
  '.widget.LiveDienst',
  'foregroundServiceType="specialUse"',
);

enthaelt('Takt: Dienst übernimmt im heißen Fenster', plan, 'LiveDienst.starte(c)', 'TAKT_WACHE');
enthaelt('Takt: Kette reißt nicht ab (Rückfallwecker)', plan, 'nachholZeit', 'widgetSteht');
enthaelt('Takt: Dienst-Takt live und im Vorfenster', plan, 'static long takt(', 'TAKT_KNAPP');

const taktWeg = lies(NATIV, 'java/com/sarkei/eishockey/widget/LiveTakt.java');
enthaelt('Ein Weg für Wecker, Dienst und Verteiler', taktWeg, 'static Stand einmal(', 'WidgetBilder.vorladen');

enthaelt('Meldung: Dienstmeldung immer vorhanden', meldung, 'dienstMeldung', 'live_dienst_titel');

/*
 * Der nächste Weckruf muss VOR dem Netzaufruf stehen: Android beendet
 * Empfänger nach wenigen Sekunden, ein hängender Abruf tötete sonst die Kette.
 */
const planePos = wecker.indexOf('LivePlan.plane(c)');
const asyncPos = wecker.indexOf('goAsync()');
if (planePos < 0 || asyncPos < 0 || planePos > asyncPos) {
  fehler.push('Wecker: nächster Takt erst nach dem Abruf — die Kette kann abreißen');
} else {
  geprueft.push('Wecker: nächster Takt vor dem Abruf gestellt');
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
