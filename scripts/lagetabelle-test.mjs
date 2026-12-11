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
pruefe('Spieltag vorbei: Fenster zu', spieltagFenster([fertig], jetzt, false) === false);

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
