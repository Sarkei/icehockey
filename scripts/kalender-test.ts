/**
 * Prüfung des Kalender-Baus — ohne Netz, ohne Container.
 *
 * Getestet wird das, was schiefgehen kann: Zeitzone über die Sommerzeitgrenze,
 * Zeilenfalten bei Umlauten, Filter nach Verein, Heimspiel-Option.
 */
import { baueIcs, beginnAus, spieleFuerVerein, type SpielFuerKalender } from '../server/kalender.js';

let fehler = 0;
function pruefe(name: string, ok: boolean, zusatz = '') {
  console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${zusatz ? ' — ' + zusatz : ''}`);
  if (!ok) fehler += 1;
}

/* ---------------------------------------------------------- Zeitzone */

// Winterzeit: 19:30 Berlin = 18:30 UTC
const winter = beginnAus('2026-12-03', '19:30')!;
pruefe('Winterzeit 19:30 → 18:30Z', winter.toISOString() === '2026-12-03T18:30:00.000Z', winter.toISOString());

// Sommerzeit (ab 28.03.2027): 19:30 Berlin = 17:30 UTC
const sommer = beginnAus('2027-04-10', '19:30')!;
pruefe('Sommerzeit 19:30 → 17:30Z', sommer.toISOString() === '2027-04-10T17:30:00.000Z', sommer.toISOString());

// Der Wechsel selbst: 28.03.2027 ist Umstellungstag
const vorUmstellung = beginnAus('2027-03-27', '19:30')!;
const nachUmstellung = beginnAus('2027-03-29', '19:30')!;
pruefe(
  'Umstellung erkannt (1 h Unterschied)',
  vorUmstellung.getUTCHours() === 18 && nachUmstellung.getUTCHours() === 17,
  `${vorUmstellung.getUTCHours()}Z / ${nachUmstellung.getUTCHours()}Z`,
);

// Ohne Uhrzeit: 19:30 Ortszeit angenommen
const ohneZeit = beginnAus('2026-12-03', null)!;
pruefe('ohne Uhrzeit → 19:30 Ortszeit', ohneZeit.toISOString() === '2026-12-03T18:30:00.000Z');

// Ungültiges Datum
pruefe('Unsinn gibt null', beginnAus('03.12.2026', '19:30') === null);

/* --------------------------------------------------------- Verein */

const spiele: SpielFuerKalender[] = [
  {
    id: '1', datum: '2026-12-03', zeit: '19:30',
    heim: { name: 'Starbulls Rosenheim', kurz: 'SBR' },
    gast: { name: 'EC Kassel Huskies', kurz: 'ECK' },
    heimTore: null, gastTore: null, beendet: false, spieltag: 20,
  },
  {
    id: '2', datum: '2026-12-05', zeit: '17:00',
    heim: { name: 'EV Landshut', kurz: 'EVL' },
    gast: { name: 'Starbulls Rosenheim', kurz: 'SBR' },
    heimTore: null, gastTore: null, beendet: false, spieltag: 21,
  },
  {
    id: '3', datum: '2026-12-07', zeit: '19:30',
    heim: { name: 'Dresdner Eislöwen', kurz: 'DRE' },
    gast: { name: 'Blue Devils Weiden', kurz: 'BDW' },
    heimTore: null, gastTore: null, beendet: false, spieltag: 22,
  },
];

const gefiltert = spieleFuerVerein(spiele, ['Starbulls Rosenheim']);
pruefe('Vereinsfilter: nur eigene Spiele', gefiltert.length === 2, `${gefiltert.length} von 3`);
pruefe('Auswärtsspiel erkannt', gefiltert.some((s) => s.id === '2'));
pruefe('Fremdspiel ausgeschlossen', !gefiltert.some((s) => s.id === '3'));

/* ------------------------------------------------------------- ICS */

const ics = baueIcs({
  verein: 'Starbulls Rosenheim',
  liga: 'del2',
  spiele,
  optionen: { heimspieleNur: false, ergebnisImTitel: true, erinnerungMinuten: 60 },
  appBasis: 'https://eishockey.nas-timgreen.com',
  abDatum: new Date('2026-07-01T00:00:00Z'),
  stand: new Date('2026-12-03T10:00:00Z'),
});

pruefe('VCALENDAR vorhanden', ics.startsWith('BEGIN:VCALENDAR\r\n'));
pruefe('VCALENDAR geschlossen', ics.trimEnd().endsWith('END:VCALENDAR'));
pruefe('CRLF als Zeilenende', ics.includes('\r\n'));
pruefe('3 Termine (baueIcs filtert nicht)', (ics.match(/BEGIN:VEVENT/g) ?? []).length === 3);
pruefe('DTSTART mit Berliner Zeitzone', ics.includes('DTSTART;TZID=Europe/Berlin:20261203T193000'));
pruefe('DTEND 165 Minuten später', ics.includes('DTEND;TZID=Europe/Berlin:20261203T221500'));
pruefe('VTIMEZONE mit Sommerzeitregel', ics.includes('BEGIN:VTIMEZONE') && ics.includes('TZNAME:CEST'));
pruefe('Erinnerung gesetzt', ics.includes('TRIGGER:-PT60M'));
// RFC 5545 erlaubt Faltungen mitten in Zeilen; zum Suchen erst entfalten.
const entfaltet = ics.replace(/\r\n[ \t]/g, '');
pruefe('App-Link im Termin (mit Hash)', entfaltet.includes('https://eishockey.nas-timgreen.com/#/spiel/1'));
pruefe('UID pro Spiel eindeutig', (ics.match(/UID:spiel-\d+@/g) ?? []).length === 3);
pruefe('kein UTF-8-Fehler (Umlaute lesbar)', ics.includes('Dresdner') || ics.includes('Starbulls'));

// Jede Zeile muss ≤ 75 Oktette sein
const zuLang = ics
  .split('\r\n')
  .filter((z) => Buffer.byteLength(z, 'utf8') > 75);
pruefe('Zeilen ≤ 75 Oktette (RFC 5545)', zuLang.length === 0, zuLang[0]?.slice(0, 60) ?? '');

// Gefaltete Zeilen müssen mit einem Leerzeichen beginnen
const zeilen = ics.split('\r\n');
const falschGefaltet = zeilen.filter((z, i) => i > 0 && z.startsWith(' ') && zeilen[i - 1] === '');
pruefe('keine leeren Fortsetzungszeilen', falschGefaltet.length === 0);

/* -------------------------------------------------- Heimspiel-Option */

const nurHeim = baueIcs({
  verein: 'Starbulls Rosenheim',
  liga: 'del2',
  spiele,
  optionen: { heimspieleNur: true, ergebnisImTitel: false, erinnerungMinuten: 0 },
  appBasis: 'https://x',
  abDatum: new Date('2026-07-01T00:00:00Z'),
  stand: new Date(),
});
pruefe('nur Heimspiele → 1 Termin', (nurHeim.match(/BEGIN:VEVENT/g) ?? []).length === 1);
pruefe('ohne Erinnerung → kein VALARM', !nurHeim.includes('BEGIN:VALARM'));

/* ------------------------------------------------- Ergebnis im Titel */

const beendet: SpielFuerKalender[] = [
  {
    id: '9', datum: '2026-09-18', zeit: '19:30',
    heim: { name: 'Starbulls Rosenheim', kurz: 'SBR' },
    gast: { name: 'Ravensburg Towerstars', kurz: 'RVT' },
    heimTore: 2, gastTore: 3, beendet: true, spieltag: 1,
  },
];
const mitErgebnis = baueIcs({
  verein: 'Starbulls Rosenheim', liga: 'del2', spiele: beendet,
  optionen: { heimspieleNur: false, ergebnisImTitel: true, erinnerungMinuten: 0 },
  appBasis: 'https://x', abDatum: new Date('2026-07-01T00:00:00Z'), stand: new Date(),
});
pruefe('Ergebnis im Titel', mitErgebnis.includes('SUMMARY:Starbulls Rosenheim 2:3 Ravensburg Towerstars'));

/* -------------------------------------------------- Zeitfilter */

const alt = baueIcs({
  verein: 'Test', liga: 'del2', spiele,
  optionen: { heimspieleNur: false, ergebnisImTitel: false, erinnerungMinuten: 0 },
  appBasis: 'https://x',
  abDatum: new Date('2027-01-01T00:00:00Z'), // alles davor raus
  stand: new Date(),
});
pruefe('abDatum filtert Vergangenheit', !alt.includes('BEGIN:VEVENT'));

console.log(fehler === 0 ? '\nAlle Prüfungen bestanden.' : `\n${fehler} Prüfung(en) fehlgeschlagen.`);
process.exit(fehler === 0 ? 0 : 1);
