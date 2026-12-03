/**
 * Live-Verhalten über die Zeitfenster geprüft.
 *
 * Was hier nachgewiesen wird:
 *  1. Das Polling springt vor dem Anpfiff an — auch in der Sommerzeit.
 *  2. Die Erinnerung „gleich geht's los" fällt in ihr 55–65-Minuten-Fenster,
 *     egal ob Sommer- oder Winterzeit.
 *  3. Ein Spiel wird vom Polling nicht mehr beachtet, wenn es vorbei ist.
 *
 * Kein Netz, keine Datenbank — nur die Rechnung, die im Betrieb den Unterschied
 * macht. Der Fehler vorher: fester Versatz `+01:00`, eine Stunde zu spät.
 */
import { beginnAus, minutenBisAnpfiff } from '../server/zeit.js';

let fehler = 0;
function pruefe(name: string, ok: boolean, zusatz = '') {
  console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${zusatz ? ' — ' + zusatz : ''}`);
  if (!ok) fehler += 1;
}

/* ------------------------------------------ 1. Zeitpunkt korrekt gerechnet */

// 18.09.2026 ist Sommerzeit (Umstellung war am 25.10.2026): 19:30 Ortszeit = 17:30Z
const sommer = beginnAus('2026-09-18', '19:30')!;
pruefe('Sommerzeit: 19:30 Ortszeit = 17:30Z', sommer.toISOString() === '2026-09-18T17:30:00.000Z', sommer.toISOString());

// 03.12.2026 ist Winterzeit: 19:30 Ortszeit = 18:30Z
const winter = beginnAus('2026-12-03', '19:30')!;
pruefe('Winterzeit: 19:30 Ortszeit = 18:30Z', winter.toISOString() === '2026-12-03T18:30:00.000Z', winter.toISOString());

/* ------------------------------------ 2. Polling-Fenster (aus server.ts) */

/**
 * Genau die Bedingung aus `spielLaeuftVielleicht`:
 * 10 Minuten vor dem Anpfiff an, bis 4 Stunden danach.
 */
function pollt(datum: string, zeit: string, jetzt: number): boolean {
  const minuten = minutenBisAnpfiff(datum, zeit, jetzt);
  if (minuten == null) return false;
  return minuten <= 10 && minuten >= -4 * 60;
}

// Sommerzeit-Spiel am 18.09.2026, Anpfiff 19:30 Ortszeit
const anpfiffSommer = beginnAus('2026-09-18', '19:30')!.getTime();
pruefe(
  'Sommer: 15 Min vor Anpfiff wird noch nicht gepollt',
  pollt('2026-09-18', '19:30', anpfiffSommer - 15 * 60_000) === false,
);
pruefe(
  'Sommer: 9 Min vor Anpfiff wird gepollt',
  pollt('2026-09-18', '19:30', anpfiffSommer - 9 * 60_000) === true,
);
pruefe(
  'Sommer: 5 Min vor Anpfiff wird gepollt',
  pollt('2026-09-18', '19:30', anpfiffSommer - 5 * 60_000) === true,
);
pruefe(
  'Sommer: 60 Min vorher noch nicht (zu früh)',
  pollt('2026-09-18', '19:30', anpfiffSommer - 60 * 60_000) === false,
);
pruefe(
  'Sommer: kurz nach Anpfiff wird weiter gepollt',
  pollt('2026-09-18', '19:30', anpfiffSommer + 30 * 60_000) === true,
);
pruefe(
  'Sommer: nach 5 Stunden ist Schluss',
  pollt('2026-09-18', '19:30', anpfiffSommer + 5 * 60 * 60_000) === false,
);

/*
 * Die Gegenprobe: mit dem alten festen Versatz hätte das Polling beim
 * Sommerzeit-Spiel erst 18:20Z angefangen — der Anpfiff war 17:30Z, also
 * 50 Minuten zu spät. Diese Zeile hält den alten Fehler fest, damit er nicht
 * unbemerkt zurückkommt.
 */
const altFalsch = new Date('2026-09-18T19:30:00+01:00').getTime();
const zuSpaet = altFalsch - 10 * 60_000;
pruefe(
  'alter Versatz hätte zu spät angefangen (Gegenprobe)',
  zuSpaet > anpfiffSommer,
  `${Math.round((zuSpaet - anpfiffSommer) / 60_000)} Min nach Anpfiff`,
);

/* ------------------------------- 3. Erinnerung 60 Minuten vorher (Fenster) */

function imErinnerungsfenster(datum: string, zeit: string, jetzt: number): boolean {
  const m = minutenBisAnpfiff(datum, zeit, jetzt);
  if (m == null) return false;
  return m > 55 && m <= 65;
}

// Der 5-Minuten-Takt trifft irgendwann zwischen 55 und 65 Minuten vorher.
for (const [label, datum, zeit] of [
  ['Sommer', '2026-09-18', '19:30'],
  ['Winter', '2026-12-03', '19:30'],
] as const) {
  const start = beginnAus(datum, zeit)!.getTime();
  // Takte wie im Betrieb: alle 5 Minuten, beginnend 70 Minuten vorher
  let getroffen = 0;
  for (let m = 70; m >= 50; m -= 5) {
    if (imErinnerungsfenster(datum, zeit, start - m * 60_000)) getroffen += 1;
  }
  /*
   * Mindestens ein Takt muss treffen. Trifft er zweimal, ist das unschädlich:
   * `benachrichtige` entdoppt über (Nutzer, Ereignis, Schlüssel), die zweite
   * Meldung wird stillschweigend verworfen.
   */
  pruefe(`${label}: Erinnerung trifft im Fenster`, getroffen >= 1, `${getroffen}×`);
}

/*
 * Gegenprobe zum alten festen Versatz: der prüfte `minuten > 55 && <= 65`
 * gegen den verschobenen Zeitpunkt. Im 5-Minuten-Takt traf das bei 60 Minuten
 * nach dem **falschen** Anpfiff zu — der echte Anpfiff war da längst vorbei.
 */
let altGetroffenBei = -1;
for (let m = 70; m >= 50; m -= 5) {
  const jetzt = altFalsch - m * 60_000;
  const mEcht = (anpfiffSommer - jetzt) / 60_000;
  if (mEcht > 55 && mEcht <= 65) altGetroffenBei = mEcht;
}
pruefe(
  'alter Versatz hätte die Erinnerung verpasst (Gegenprobe)',
  altGetroffenBei === -1,
  altGetroffenBei === -1 ? 'kein Takt im richtigen Fenster' : `${Math.round(altGetroffenBei)} Min vor Anpfiff`,
);

/* ------------------------------------------- 4. Ohne Uhrzeit, kaputte Daten */

pruefe('ohne Uhrzeit: 19:30 angenommen', beginnAus('2026-12-03', null)!.toISOString() === '2026-12-03T18:30:00.000Z');
pruefe('kaputtes Datum gibt null', beginnAus('03.12.2026', '19:30') === null);
pruefe('fehlendes Datum gibt null', minutenBisAnpfiff(null, '19:30') === null);
pruefe('kaputte Uhrzeit fällt auf 19:30 zurück', beginnAus('2026-12-03', 'kaputt')!.toISOString() === '2026-12-03T18:30:00.000Z');

console.log(fehler === 0 ? '\nAlle Prüfungen bestanden.' : `\n${fehler} Prüfung(en) fehlgeschlagen.`);
process.exit(fehler === 0 ? 0 : 1);
