/**
 * Strafen und Überzahl aus dem Spielverlauf — ohne Netz geprüft.
 *
 * Der Verlauf von del-2.org schreibt je Strafe einen Block mit Typ, Dauer,
 * Seite und Uhr. Geprüft wird, dass genau die Strafen erkannt werden, die
 * wirklich in Unterzahl spielen lassen (2 und 5 Minuten), und dass die
 * Überzahl nur läuft, solange die Strafe auf der Spieluhr noch offen ist.
 */
import { strafenAusVerlauf, ueberzahlAus, gesamtSekunden } from '../tmp/livestand.mjs';

let fehler = 0;
function pruefe(name, ok, zusatz = '') {
  console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${zusatz ? ' — ' + zusatz : ''}`);
  if (!ok) fehler += 1;
}

/** Ein Block wie auf der Spielseite, nur mit den Feldern, die zählen. */
function block(seite, art, uhr, minuten) {
  return `<article class="game-timeline-event game-timeline-event-${seite} game-timeline-event-${art.toLowerCase()}">` +
    `<div class="game-timeline-card"><div class="game-timeline-card-heading">` +
    `<span class="game-timeline-type">${art}</span>` +
    (minuten == null ? '' : `<span class="game-timeline-duration">${minuten} Min</span>`) +
    `</div></div>` +
    `<div class="game-timeline-spacer"><div class="game-timeline-marker">` +
    `<time class="game-timeline-clock">${uhr}</time></div></div>` +
    `</article>`;
}

const html =
  block('home', 'STRAFE', '11:56', 2) +
  block('away', 'TOR', '13:38') +
  block('away', 'STRAFE', '23:23', 2) +
  block('home', 'STRAFE', '19:58', 5) +
  block('home', 'STRAFE', '22:00', 10);

const strafen = strafenAusVerlauf(html);
pruefe('Drei zählende Strafen erkannt', strafen.length === 3, `${strafen.length}`);
pruefe(
  'Seite und Beginn stimmen',
  strafen[0].team === 'heim' && strafen[0].beginn === 11 * 60 + 56,
  `${strafen[0].team} ${strafen[0].beginn}`,
);
pruefe('Zweite Strafe ist Gast', strafen[1].team === 'gast' && strafen[1].beginn === 23 * 60 + 23);
pruefe(
  'Disziplinarstrafe (10 Min) zählt nicht als Unterzahl',
  strafen.every((s) => s.dauer <= 5 * 60),
);
pruefe('Fünf-Minuten-Strafe zählt', strafen.some((s) => s.dauer === 5 * 60));
pruefe('Tor wird nicht als Strafe gelesen', !strafen.some((s) => s.beginn === 13 * 60 + 38));

/* ------------------------------------------------------------- Überzahl */

/* Gesamtspieluhr: 2. Drittel (26:00) ist 20:00 + 6:00. */
pruefe('Gesamtspieluhr im 2. Drittel', gesamtSekunden(2, 6 * 60) === 26 * 60);
pruefe('Gesamtspieluhr in der Verlängerung', gesamtSekunden(4, 2 * 60) === 62 * 60);

const nurGast = [{ team: 'gast', beginn: 23 * 60 + 23, dauer: 2 * 60 }];
const laufend = ueberzahlAus(nurGast, 2, 4 * 60 + 10, false);
pruefe(
  'Strafe des Gasts: Heim in Überzahl',
  laufend.ueberzahl === 'heim',
  `${laufend.ueberzahl}`,
);
pruefe('Restsekunden der Strafe', laufend.sekunden === 23 * 60 + 23 + 120 - (24 * 60 + 10), `${laufend.sekunden}`);

const vorbei = ueberzahlAus(nurGast, 2, 10 * 60, false);
pruefe('Abgelaufene Strafe: keine Überzahl', vorbei.ueberzahl === null);

const gleich = ueberzahlAus(
  [
    { team: 'gast', beginn: 23 * 60, dauer: 120 },
    { team: 'heim', beginn: 23 * 60 + 30, dauer: 120 },
  ],
  2,
  4 * 60 + 5,
  false,
);
pruefe('4 gegen 4 ist keine Überzahl', gleich.ueberzahl === null);

const doppelt = ueberzahlAus(
  [
    { team: 'gast', beginn: 23 * 60, dauer: 120 },
    { team: 'gast', beginn: 23 * 60 + 30, dauer: 120 },
  ],
  2,
  4 * 60,
  false,
);
pruefe('Zwei Strafen des Gasts: Heim in doppelter Überzahl', doppelt.ueberzahl === 'heim');
pruefe('Restzeit ist die kleinste laufende Strafe', doppelt.sekunden === 2 * 60 - 60, `${doppelt.sekunden}`);

const pause = ueberzahlAus(nurGast, 2, 20 * 60, true);
pruefe('Drittelpause: keine Überzahl', pause.ueberzahl === null);

const ohneUhr = ueberzahlAus(nurGast, null, null, false);
pruefe('Ohne Spieluhr: keine Überzahl statt geraten', ohneUhr.ueberzahl === null);

console.log(fehler === 0 ? '\nAlle Prüfungen grün' : `\n${fehler} Prüfungen fehlgeschlagen`);
process.exit(fehler === 0 ? 0 : 1);
