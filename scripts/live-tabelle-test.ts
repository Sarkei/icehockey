/**
 * Live-Tabelle: Umschalten mit echtem laufendem Spiel.
 *
 * Ohne laufendes Spiel sieht man beim Umschalten keinen Unterschied — das ist
 * richtig, beweist aber nichts. Deshalb hier: echte Tabelle laden, ein laufendes
 * Spiel einsetzen, beide Rechenwege vergleichen.
 */
import { del2Tabelle, rechneLiveTabelle, type Spiel } from '../server/ligen.js';

let fehler = 0;
function pruefe(name: string, ok: boolean, zusatz = '') {
  console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${zusatz ? ' — ' + zusatz : ''}`);
  if (!ok) fehler += 1;
}

const tabelle = await del2Tabelle();
pruefe('Tabelle geladen', tabelle.length === 14, `${tabelle.length} Zeilen`);

const nachKurz = new Map(tabelle.map((z) => [z.kurz, z]));
const rosenheim = nachKurz.get('SBR');
const gegner = nachKurz.get('DEG');
pruefe('Vereine der Tabelle gefunden', Boolean(rosenheim && gegner), `${rosenheim?.team} / ${gegner?.team}`);

/* --------------------------------------------------- ohne laufendes Spiel */

const ohne = rechneLiveTabelle(tabelle, []);
pruefe('ohne Live-Spiel: Punkte unverändert',
  ohne.every((z) => z.livePunkte === z.punkte));
pruefe('ohne Live-Spiel: Reihenfolge = Tabelle',
  ohne.map((z) => z.kurz).join() === [...tabelle].sort((a, b) => b.punkte - a.punkte || b.diff - a.diff).map((z) => z.kurz).join());

/* --------------------------------------------------- mit laufendem Spiel */

// Rosenheim führt gegen Düsseldorf 3:1 — Sieg würde 3 Punkte bringen.
const laufend: Spiel[] = [
  {
    id: 'test-1',
    datum: '2026-12-03',
    zeit: '19:30',
    heim: { name: rosenheim!.team, kurz: rosenheim!.kurz },
    gast: { name: gegner!.team, kurz: gegner!.kurz },
    heimTore: 3,
    gastTore: 1,
    live: true,
    beendet: false,
    spieltag: 22,
  },
];

const mit = rechneLiveTabelle(tabelle, laufend);
const rMit = mit.find((z) => z.kurz === rosenheim!.kurz)!;
const gMit = mit.find((z) => z.kurz === gegner!.kurz)!;

pruefe('Live: führendes Team bekommt 3 Punkte dazu',
  rMit.livePunkte === rosenheim!.punkte + 3,
  `${rosenheim!.punkte} → ${rMit.livePunkte}`);
pruefe('Live: Gegner bekommt nichts dazu',
  gMit.livePunkte === gegner!.punkte,
  `${gegner!.punkte} → ${gMit.livePunkte}`);
pruefe('Live: livePunkte nie kleiner als echte Punkte',
  mit.every((z) => z.livePunkte >= z.punkte));
pruefe('Live: Ränge lückenlos ab 1',
  mit.every((z, i) => z.liveRang === i + 1), mit.map((z) => z.liveRang).join(','));
pruefe('Live: nach livePunkte sortiert',
  mit.every((z, i) => i === 0 || mit[i - 1].livePunkte >= z.livePunkte));

/* --------------------------------------- Führung wechselt während des Spiels */

// Jetzt führt der Gegner 1:4 — die 3 Punkte müssen zum anderen Team wandern.
const gedreht: Spiel[] = [{ ...laufend[0], heimTore: 1, gastTore: 4 }];
const nachDreh = rechneLiveTabelle(tabelle, gedreht);
const rNach = nachDreh.find((z) => z.kurz === rosenheim!.kurz)!;
const gNach = nachDreh.find((z) => z.kurz === gegner!.kurz)!;
pruefe('Dreh: alter Führender wieder auf echten Punkten',
  rNach.livePunkte === rosenheim!.punkte, `${rNach.livePunkte}`);
pruefe('Dreh: neuer Führender bekommt die 3 Punkte',
  gNach.livePunkte === gegner!.punkte + 3, `${gegner!.punkte} → ${gNach.livePunkte}`);

/* ------------------------------------------------------- Gleichstand, 0:0 */

const gleich: Spiel[] = [{ ...laufend[0], heimTore: 2, gastTore: 2 }];
const beiGleich = rechneLiveTabelle(tabelle, gleich);
pruefe('Gleichstand: niemand bekommt Punkte',
  beiGleich.every((z) => z.livePunkte === z.punkte));

const nullNull: Spiel[] = [{ ...laufend[0], heimTore: 0, gastTore: 0 }];
const beiNull = rechneLiveTabelle(tabelle, nullNull);
pruefe('0:0: Tabelle unverändert', beiNull.every((z) => z.livePunkte === z.punkte));

/* ------------------------------------------- beendetes Spiel zählt nicht mit */

const beendet: Spiel[] = [{ ...laufend[0], beendet: true, live: false, heimTore: 5, gastTore: 0 }];
const beiBeendet = rechneLiveTabelle(tabelle, beendet);
pruefe('beendetes Spiel wird nicht doppelt gezählt',
  beiBeendet.every((z) => z.livePunkte === z.punkte));

/* ----------------------------------- laufendes Spiel ohne Stand (0:0-Moment) */

const ohneStand: Spiel[] = [{ ...laufend[0], heimTore: null, gastTore: null }];
pruefe('live ohne Stand: keine Punkte, kein Absturz',
  rechneLiveTabelle(tabelle, ohneStand).every((z) => z.livePunkte === z.punkte));

console.log(fehler === 0 ? '\nAlle Prüfungen bestanden.' : `\n${fehler} Prüfung(en) fehlgeschlagen.`);
process.exit(fehler === 0 ? 0 : 1);
