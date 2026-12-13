/**
 * Live-Lage: eine Rechnung für App und Widget.
 *
 * Prüft ohne Netz, mit erfundenen Partien: Punkte, Marke (Lage), Zuwachs und
 * das Spieltag-Fenster — die vier Dinge, an denen App und Widget
 * auseinanderlaufen könnten.
 */
import { tabelleMitLage, spieltagFenster, zoneFuer } from '../tmp/lagetabelle.mjs';

let fehler = 0;
function pruefe(name, ok, zusatz = '') {
  console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${zusatz ? ' — ' + zusatz : ''}`);
  if (!ok) fehler += 1;
}

function zeile(kurz, team, punkte, diff = 0) {
  return {
    rang: 0,
    team,
    kurz,
    spiele: 10,
    tore: 30,
    gegentore: 30 - diff,
    punkte,
    diff,
    form: 'SSNSN',
  };
}

const tabelle = [
  zeile('AAA', 'Erster Verein AAA', 20, 8),
  zeile('BBB', 'Zweiter Verein BBB', 17, 4),
  zeile('CCC', 'Dritter Verein CCC', 14, 1),
  zeile('DDD', 'Vierter Verein DDD', 11, -5),
];

function spiel(heim, gast, heimTore, gastTore, live, beendet, datum, zeit) {
  return {
    id: `${heim}-${gast}`,
    datum,
    zeit,
    heim: { name: heim, kurz: heim },
    gast: { name: gast, kurz: gast },
    heimTore,
    gastTore,
    live,
    beendet,
    spieltag: 30,
  };
}

const jetzt = new Date('2026-12-11T20:00:00+01:00').getTime();
const tag = '2026-12-11';

/* ------------------------------------------------------------ ohne Spiel */

const leer = tabelleMitLage(tabelle, [], jetzt);
pruefe('ohne Partie: keine Live-Marke', leer.ligaLive === false);
pruefe('ohne Partie: kein Fenster', leer.ligaFenster === false);
pruefe(
  'ohne Partie: Zuwachs überall 0',
  [...leer.felder.values()].every((f) => f.zuwachs === 0 && f.live === false),
);

/* ---------------------------------------------------------- laufendes Spiel */

const laufend = [
  spiel('AAA', 'BBB', 2, 1, true, false, tag, '19:30'),
  spiel('CCC', 'DDD', 1, 3, true, false, tag, '19:30'),
];
const mit = tabelleMitLage(tabelle, laufend, jetzt);
const f = (k) => mit.felder.get(k);

pruefe('live: führendes Team bekommt +3', f('AAA').zuwachs === 3, `${f('AAA').zuwachs}`);
pruefe('live: zurückliegendes Team bekommt 0', f('BBB').zuwachs === 0);
pruefe('live: Lage führt', f('AAA').lage === 'fuehrt' && f('BBB').lage === 'zurueck');
pruefe('live: Stand aus Sicht des Vereins', f('AAA').stand === '2:1' && f('BBB').stand === '1:2');
pruefe('live: Gastgeber hinten ist rot, Gast führt', f('CCC').lage === 'zurueck' && f('DDD').lage === 'fuehrt');
pruefe('live: drei Punkte wandern in die Tabelle', mit.zeilen.find((z) => z.kurz === 'AAA').livePunkte === 23);
pruefe('live: Fenster offen', mit.ligaFenster === true && mit.ligaLive === true);

/* -------------------------------------------------------------- Gleichstand */

const gleich = tabelleMitLage(tabelle, [spiel('AAA', 'BBB', 2, 2, true, false, tag, '19:30')], jetzt);
pruefe('Gleichstand: keine Punkte für niemanden', gleich.felder.get('AAA').zuwachs === 0 && gleich.felder.get('BBB').zuwachs === 0);
pruefe('Gleichstand: Lage neutral', gleich.felder.get('AAA').lage === 'gleich');

/* ------------------------------------------------------------------ Fenster */

const spaeter = spiel('AAA', 'BBB', null, null, false, false, tag, '20:30');
pruefe('30 min vor Anpfiff: Fenster offen', spieltagFenster([spaeter], jetzt, false) === true);

const frueh = spiel('AAA', 'BBB', null, null, false, false, tag, '21:30');
pruefe('90 min vor Anpfiff: Fenster noch zu', spieltagFenster([frueh], jetzt, false) === false);

const fertig = spiel('AAA', 'BBB', 3, 2, false, true, tag, '19:30');
/*
 * Tim: „bei der tabelle danach noch in ruhe den ganzen spieltag lang sehen kann
 * wie jeder gespielt hat". Vorher schloss das Fenster mit dem letzten Abpfiff —
 * die Ergebnisse des Abends waren damit sofort weg.
 */
pruefe('nach dem Abpfiff: Fenster bleibt bis Mitternacht offen', spieltagFenster([fertig], jetzt, false) === true);

const morgen = spiel('AAA', 'BBB', null, null, false, false, '2026-12-12', '19:30');
pruefe('nur morgen ein Spiel: Fenster zu', spieltagFenster([morgen], jetzt, false) === false);

pruefe('laufende Partie hält das Fenster offen, auch nach Mitternacht', spieltagFenster([], jetzt, true) === true);

/* ------------------------------------------------- Marke je Verein */

/*
 * Tim: „auch wenn grad kein aktives spiel ist hat trotzdem jedes team ein live
 * patch drin. Das bitte nur wenn auch ein spieltag ist wo das jeweilige team
 * spielt." Geprüft wird jede der vier Lagen: kein Spiel, Partie weit weg,
 * Partie in einer Stunde, Partie läuft, Partie vorbei.
 */
const marke = (tag, zeit, live, beendet) =>
  tabelleMitLage(tabelle, [spiel('AAA', 'BBB', live ? 2 : null, live ? 1 : null, live, beendet, tag, zeit)], jetzt);

const frei = tabelleMitLage(tabelle, [], jetzt);
pruefe(
  'Marke: ohne Spieltag trägt kein Verein eine Marke',
  [...frei.felder.values()].every((f) => f.marke === 'keine' && f.spieltHeute === false),
);

const weit = marke(tag, '21:30', false, false);
pruefe('Marke: 90 Minuten vor Anpfiff noch keine Marke', weit.felder.get('AAA').marke === 'keine');
pruefe('Marke: Verein steht aber im Plan des Tages', weit.felder.get('AAA').spieltHeute === true);

const nah = marke(tag, '20:30', false, false);
pruefe('Marke: 30 Minuten vor Anpfiff weiche Marke', nah.felder.get('AAA').marke === 'bald');
pruefe('Marke: Anpfiffzeit liegt an der Marke', nah.felder.get('AAA').anpfiff === '20:30');
pruefe('Marke: spielfreier Verein bleibt ohne Marke', nah.felder.get('CCC').marke === 'keine');

const laeuft = marke(tag, '19:30', true, false);
pruefe('Marke: laufende Partie ist live', laeuft.felder.get('AAA').marke === 'live');

const vorbei = marke(tag, '19:30', false, true);
pruefe('Marke: nach dem Abpfiff wieder keine Marke', vorbei.felder.get('BBB').marke === 'keine');

const gestern = marke('2026-12-10', '19:30', false, true);
pruefe('Marke: Partie von gestern zählt nicht als heute', gestern.felder.get('AAA').spieltHeute === false);

/* ------------------------------------------- Spieltag: Ergebnis und Punkte */

/*
 * Ein beendeter Spieltag in der Tabelle: die Basistabelle hat das Ergebnis
 * schon eingerechnet, die Zeile trägt trotzdem Ergebnis, Zeichen und Punkte.
 * `zuwachs` ist dagegen 0 — deshalb liest die App `punkteHeute`.
 */
const mitErgebnis = (punkteAAA, punkteBBB, spieleAAA, spieleBBB) => [
  { ...zeile('AAA', 'Erster Verein AAA', punkteAAA, 8), spiele: spieleAAA },
  { ...zeile('BBB', 'Zweiter Verein BBB', punkteBBB, 4), spiele: spieleBBB },
  zeile('CCC', 'Dritter Verein CCC', 14, 1),
  zeile('DDD', 'Vierter Verein DDD', 11, -5),
];

/* Vor dem Spieltag: AAA 20 (diff 8), BBB 20 (diff 4) → AAA 1., BBB 2. */
const beendet = tabelleMitLage(
  mitErgebnis(20, 23, 10, 10),
  [spiel('AAA', 'BBB', 2, 3, false, true, tag, '19:30')],
  jetzt,
);
pruefe(
  'Spieltag: Sieger bekommt drei Punkte',
  beendet.felder.get('BBB').punkteHeute === 3,
  `${beendet.felder.get('BBB').punkteHeute}`,
);
pruefe('Spieltag: Verlierer bekommt keinen Punkt', beendet.felder.get('AAA').punkteHeute === 0);
pruefe(
  'Spieltag: Ergebnis aus Sicht des Vereins',
  beendet.felder.get('AAA').ergebnis === '2:3' && beendet.felder.get('BBB').ergebnis === '3:2',
);
pruefe(
  'Spieltag: Zeichen S/N nach Abpfiff',
  beendet.felder.get('BBB').zeichen === 'S' && beendet.felder.get('AAA').zeichen === 'N',
);
pruefe(
  'Spieltag: Pfeil nach oben für den Sieger, nach unten für den Verlierer',
  beendet.felder.get('BBB').plaetze === 1 && beendet.felder.get('AAA').plaetze === -1,
  `${beendet.felder.get('BBB').plaetze} / ${beendet.felder.get('AAA').plaetze}`,
);
pruefe(
  'Spieltag: spielfreier Verein ohne Ergebnis und ohne Pfeil',
  beendet.felder.get('CCC').plaetze === 0 &&
    beendet.felder.get('CCC').ergebnis === '' &&
    beendet.felder.get('CCC').spieltHeute === false,
);

/*
 * Hinkt die Basistabelle eine Partie hinterher (`z.spiele` zählt weniger, als
 * der Plan beendet kennt), wird nichts abgezogen: sie ist dann selbst der Stand
 * von vor dem Spieltag, und ein Abzug würde doppelt rechnen.
 */
const hinkt = tabelleMitLage(
  mitErgebnis(20, 20, 9, 9),
  [spiel('AAA', 'BBB', 2, 3, false, true, tag, '19:30')],
  jetzt,
);
pruefe(
  'Spieltag: hinkende Basistabelle ergibt keinen falschen Pfeil',
  hinkt.felder.get('AAA').plaetze === 0 && hinkt.felder.get('BBB').plaetze === 0,
);

/* Verlängerung: drei Drittel ergeben 3:3, Endstand 4:3 → Sieg nach Verlängerung. */
const verlaengert = spiel('AAA', 'BBB', 4, 3, false, true, tag, '19:30');
verlaengert.drittel = [
  { heim: 1, gast: 1 },
  { heim: 1, gast: 2 },
  { heim: 1, gast: 0 },
];
const nachOt = tabelleMitLage(mitErgebnis(20, 21, 10, 10), [verlaengert], jetzt);
pruefe(
  'Spieltag: Sieg nach Verlängerung bringt zwei Punkte',
  nachOt.felder.get('AAA').punkteHeute === 2,
  `${nachOt.felder.get('AAA').punkteHeute}`,
);
pruefe('Spieltag: Niederlage nach Verlängerung bringt einen Punkt', nachOt.felder.get('BBB').punkteHeute === 1);

/* Laufende Partie: der Stand steht als Ergebnis, aber noch ohne Zeichen. */
const laeuftJetzt = tabelleMitLage(
  mitErgebnis(20, 20, 10, 10),
  [spiel('AAA', 'BBB', 2, 1, true, false, tag, '19:30')],
  jetzt,
);
pruefe(
  'Spieltag: laufende Partie zeigt Stand ohne S/N',
  laeuftJetzt.felder.get('AAA').ergebnis === '2:1' && laeuftJetzt.felder.get('AAA').zeichen === '',
);
pruefe('Spieltag: führendes Team hat drei Punkte gut', laeuftJetzt.felder.get('AAA').punkteHeute === 3);

/* ------------------------------------------------------------------- Zonen */

/*
 * Die Einteilung hing bisher nur im Frontend — das Widget hätte sie zweitens
 * nachbauen müssen. Geprüft wird die Grenze jeder Zone und dass DEL/NHL keine
 * Markierung bekommen.
 */
pruefe('Zone: Platz 1 ist Heimrecht', zoneFuer(1, 14, 'del2') === 'heimrecht');
pruefe('Zone: Platz 4 ist Heimrecht', zoneFuer(4, 14, 'del2') === 'heimrecht');
pruefe('Zone: Platz 5 ist Playoffs', zoneFuer(5, 14, 'del2') === 'playoffs');
pruefe('Zone: Platz 6 ist Playoffs', zoneFuer(6, 14, 'del2') === 'playoffs');
pruefe('Zone: Platz 7 ist Pre-Playoff', zoneFuer(7, 14, 'del2') === 'pre');
pruefe('Zone: Platz 10 ist Pre-Playoff', zoneFuer(10, 14, 'del2') === 'pre');
pruefe('Zone: Platz 11 ist Playdown', zoneFuer(11, 14, 'del2') === 'playdown');
pruefe('Zone: Platz 14 ist Playdown', zoneFuer(14, 14, 'del2') === 'playdown');
pruefe('Zone: kein Rang, keine Zone', zoneFuer(0, 14, 'del2') === null);
pruefe('Zone: DEL bekommt keine Markierung', zoneFuer(3, 14, 'del') === null);
pruefe('Zone: NHL bekommt keine Markierung', zoneFuer(3, 32, 'nhl') === null);

console.log(fehler === 0 ? '\nAlle Prüfungen grün' : `\n${fehler} Prüfungen fehlgeschlagen`);
process.exit(fehler === 0 ? 0 : 1);
