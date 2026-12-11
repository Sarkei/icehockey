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
  'Widget: Live zeigt Stand und hochzählende Uhr',
  widget,
  'w_spiel_uhr',
  'liveBeginnMillis',
  'setChronometerCountDown(R.id.w_spiel_uhr, false)',
);

const layout = lies(NATIV, 'res/layout/widget_spiel.xml');
enthaelt('Layout: Uhr vorhanden', layout, 'w_spiel_uhr', '<Chronometer');

const texte = lies(NATIV, 'res/values/widget_texte.xml');
enthaelt('Texte: Kanal und Meldungstexte', texte, 'live_kanal', 'live_titel_live', 'live_text_vor_spieltag');

/* ------------------------------------------------------------- Server */

const route = lies(join(WURZEL, 'server'), 'widget-route.ts');
enthaelt('Server: Live-Zweig trägt den Anpfiff', route, 'beginn: beginnAus(laufend.datum, laufend.zeit)');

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
