/**
 * Zustandswechsel der eigenen Partie — ohne Netz, ohne Browser.
 *
 * Was hier nachgewiesen wird:
 *  1. Der Vorbericht beginnt genau 60 Minuten vor dem Anpfiff, nicht früher.
 *  2. „Live" kommt aus dem Spielplan, nicht aus der Uhr — ein Spiel, dessen
 *     Anpfiff laut Plan vorbei ist und das die Quelle noch nicht als laufend
 *     meldet, bleibt im Vorbericht (kein erfundenes 0:0).
 *  3. Die Spieluhr zählt zwischen zwei Abrufen weiter, gedeckelt am
 *     Drittelende, und wird als Restzeit angezeigt (00:00 am Drittelende).
 *  4. Sommer- und Winterzeit stimmen, weil beide Seiten `beginnAus` nutzen.
 *  5. Die Kopfzeile der Spielseite läuft sekündlich rückwärts und steht in der
 *     Drittelpause still; ohne Live-Stand bleibt der Text der Quelle.
 *
 * Aufruf: `npm run test:zustand` (bündelt vorher nach tmp/).
 */
import { drittelZeile, spieluhr, spieluhrRest, spielzustand, uhrText } from '../tmp/spielzustand.mjs';

let fehler = 0;
function pruefe(name, ok, zusatz = '') {
  console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${zusatz ? ' — ' + zusatz : ''}`);
  if (!ok) fehler += 1;
}

const spiel = (over = {}) => ({
  live: false,
  beendet: false,
  datum: '2026-12-11',
  zeit: '19:30',
  ...over,
});

// 11.12.2026 ist Winterzeit: 19:30 Ortszeit = 18:30Z
const anpfiff = Date.parse('2026-12-11T18:30:00.000Z');
const minuten = (m) => anpfiff - m * 60_000;

pruefe('90 Minuten vorher: fern', spielzustand(spiel(), minuten(90)) === 'fern');
pruefe('61 Minuten vorher: fern', spielzustand(spiel(), minuten(61)) === 'fern');
pruefe('genau 60 Minuten: vorbericht', spielzustand(spiel(), minuten(60)) === 'vorbericht');
pruefe('30 Minuten vorher: vorbericht', spielzustand(spiel(), minuten(30)) === 'vorbericht');
pruefe('1 Minute vorher: vorbericht', spielzustand(spiel(), minuten(1)) === 'vorbericht');
pruefe(
  '5 Minuten nach geplantem Anpfiff, Quelle noch nicht live: vorbericht',
  spielzustand(spiel(), minuten(-5)) === 'vorbericht',
);
pruefe('live im Spielplan: live', spielzustand(spiel({ live: true }), minuten(5)) === 'live');
pruefe('live gewinnt gegen die Uhrzeit', spielzustand(spiel({ live: true }), minuten(90)) === 'live');
pruefe(
  'beendet: fern (kein Live-Rest)',
  spielzustand(spiel({ beendet: true }), anpfiff + 3 * 60 * 60_000) === 'fern',
);
pruefe('ohne Datum: fern', spielzustand(spiel({ datum: null }), anpfiff) === 'fern');

// 18.09.2026 ist Sommerzeit: 19:30 Ortszeit = 17:30Z
const sommer = Date.parse('2026-09-18T17:30:00.000Z');
pruefe(
  'Sommerzeit: 30 Minuten vorher ist vorbericht',
  spielzustand(spiel({ datum: '2026-09-18' }), sommer - 30 * 60_000) === 'vorbericht',
);
pruefe(
  'Sommerzeit: 90 Minuten vorher ist fern',
  spielzustand(spiel({ datum: '2026-09-18' }), sommer - 90 * 60_000) === 'fern',
);

const stand = {
  uhrSekunden: 300,
  dauerSekunden: 1200,
  abgerufen: '2026-12-11T18:35:00.000Z',
};
const gelesen = Date.parse(stand.abgerufen);
pruefe('Uhr zählt zwischen Abrufen weiter', spieluhr(stand, gelesen + 9_000) === 309);
pruefe('Uhr deckelt am Drittelende', spieluhr(stand, gelesen + 3_600_000) === 1200);
pruefe('Uhr ohne Wert: null', spieluhr({ ...stand, uhrSekunden: null }, gelesen) === null);
pruefe('Uhr ohne Stand: null', spieluhr(null, gelesen) === null);
pruefe('Format mm:ss', uhrText(446) === '07:26');
pruefe('Format unter zehn Minuten', uhrText(62) === '01:02');

// 4b. Angezeigt wird die Restzeit — die Uhr läuft auf 00:00 zu.
pruefe('Restzeit läuft ab', spieluhrRest(stand, gelesen + 9_000) === 891, String(spieluhrRest(stand, gelesen + 9_000)));
pruefe('Restzeit beginnt beim Abruf bei 15:00', spieluhrRest(stand, gelesen) === 900);
pruefe('Restzeit endet bei 00:00', spieluhrRest(stand, gelesen + 3_600_000) === 0);
pruefe('Restzeit ohne Drittellänge nimmt 20 Minuten', spieluhrRest({ ...stand, dauerSekunden: null }, gelesen + 60_000) === 840);
pruefe('Restzeit ohne Wert: null', spieluhrRest({ ...stand, uhrSekunden: null }, gelesen) === null);

// 5. Kopfzeile der Spielseite: Sekunden laufen zwischen zwei Abrufen mit.
const live = { ...stand, drittel: 2 };
pruefe(
  'Drittelzeile läuft rückwärts',
  drittelZeile(live, gelesen + 9_000) === '2. Drittel · 14:51',
  drittelZeile(live, gelesen + 9_000),
);
pruefe(
  'Drittelzeile steht in der Pause still',
  drittelZeile({ ...live, pause: true }, gelesen + 60_000) === '2. Drittel · Drittelpause',
);
pruefe(
  'Drittelzeile ohne Live-Stand nimmt den Quelltext',
  drittelZeile(null, gelesen, '2. Drittel (32:12)') === '2. Drittel (32:12)',
);
pruefe('Drittelzeile ohne alles: null', drittelZeile(null, gelesen) === null);

if (fehler > 0) {
  console.error(`\n${fehler} Prüfungen fehlgeschlagen`);
  process.exit(1);
}
console.log('\nAlle Prüfungen grün.');
