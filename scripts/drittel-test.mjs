/**
 * Übersetzung des Spielstandstextes von del-2.org — ohne Netz.
 *
 * Anlass: In der Drittelpause steht dort „1. Drittel beendet", nicht
 * „1. Drittel (20:00)". Der alte Parser verstand nur die zweite Form und
 * lieferte während jeder Pause `null` — die App zeigte dann nur „Läuft" ohne
 * Drittel. Die Formen unten sind an echten Seiten vom 11.12.2026 abgelesen.
 *
 * Aufruf: `npm run test:drittel` (bündelt vorher nach tmp/).
 */
import { parseDrittel } from '../tmp/drittel.mjs';

let fehler = 0;
function pruefe(name, ok, zusatz = '') {
  console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${zusatz ? ' — ' + zusatz : ''}`);
  if (!ok) fehler += 1;
}

const gleich = (wert, erwartet) => JSON.stringify(wert) === JSON.stringify(erwartet);

pruefe(
  'laufendes Drittel mit Uhr',
  gleich(parseDrittel('1. Drittel (07:57)'), { drittel: 1, sekunden: 477, dauer: 1200, pause: false }),
);
pruefe(
  'Drittelpause',
  gleich(parseDrittel('1. Drittel beendet'), { drittel: 1, sekunden: 1200, dauer: 1200, pause: true }),
);
pruefe(
  'Nachspielzeit über 20 Minuten',
  gleich(parseDrittel('2. Drittel (20:58)'), { drittel: 2, sekunden: 1258, dauer: 1200, pause: false }),
);
pruefe(
  'Verlängerung',
  gleich(parseDrittel('Verlängerung (02:13)'), { drittel: 4, sekunden: 133, dauer: 300, pause: false }),
);
pruefe(
  'Verlängerung beendet',
  gleich(parseDrittel('Verlängerung beendet'), { drittel: 4, sekunden: 300, dauer: 300, pause: true }),
);
pruefe('ohne Uhr und ohne Pause: kein Wert', parseDrittel('2. Drittel') === null);
pruefe('Spiel beendet: kein Wert', parseDrittel('Spiel beendet') === null);
pruefe('leer: kein Wert', parseDrittel('') === null);
pruefe('Unsinn: kein Wert', parseDrittel('Bully gleich') === null);

if (fehler > 0) {
  console.error(`\n${fehler} Prüfungen fehlgeschlagen`);
  process.exit(1);
}
console.log('\nAlle Prüfungen grün.');
