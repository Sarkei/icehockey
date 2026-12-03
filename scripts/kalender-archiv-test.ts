/**
 * Prüft Saison-Zuordnung und Archiv-Zusammenführung.
 *
 * Kein Netz, keine Datenbank — nur die Logik, die über die Jahre tragen muss.
 */
import { saisonVon } from '../server/kalender-archiv.js';

let fehler = 0;
function pruefe(name: string, ok: boolean, zusatz = '') {
  console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${zusatz ? ' — ' + zusatz : ''}`);
  if (!ok) fehler += 1;
}

/* ------------------------------------------------------- Saison-Zuordnung */

pruefe('September 2026 gehört zu 2026/27', saisonVon('2026-09-18') === '2026/27', saisonVon('2026-09-18'));
pruefe('Dezember 2026 gehört zu 2026/27', saisonVon('2026-12-03') === '2026/27', saisonVon('2026-12-03'));
pruefe('Januar 2027 gehört zu 2026/27 (Jahreswechsel)', saisonVon('2027-01-15') === '2026/27', saisonVon('2027-01-15'));
pruefe('März 2027 gehört zu 2026/27 (Saisonende)', saisonVon('2027-03-07') === '2026/27', saisonVon('2027-03-07'));
pruefe('Juni 2027 gehört zu 2026/27 (letzter Monat)', saisonVon('2027-06-30') === '2026/27', saisonVon('2027-06-30'));
pruefe('Juli 2027 beginnt 2027/28', saisonVon('2027-07-01') === '2027/28', saisonVon('2027-07-01'));
pruefe('September 2027 gehört zu 2027/28', saisonVon('2027-09-20') === '2027/28', saisonVon('2027-09-20'));
pruefe('Jahrhundert-Schnitt korrekt (1999/00)', saisonVon('1999-10-01') === '1999/00', saisonVon('1999-10-01'));
pruefe('Unsinn gibt unbekannt', saisonVon('03.12.2026') === 'unbekannt');

/* ------------------------------------------------------------ Saison-Fenster */

/**
 * Dieselbe Rechnung wie im Feed: ab 1. Juli der laufenden Saison.
 * Geprüft, weil hier ein Jahreswechsel-Fehler die halbe Saison aus dem Kalender
 * werfen würde.
 */
function fensterStart(jetzt: Date): string {
  const jahr = jetzt.getUTCMonth() >= 6 ? jetzt.getUTCFullYear() : jetzt.getUTCFullYear() - 1;
  return `${jahr}-07-01`;
}

pruefe('Dezember 2026 → Fenster ab 2026-07-01', fensterStart(new Date('2026-12-03T12:00:00Z')) === '2026-07-01',
  fensterStart(new Date('2026-12-03T12:00:00Z')));
pruefe('Januar 2027 → Fenster bleibt 2026-07-01', fensterStart(new Date('2027-01-15T12:00:00Z')) === '2026-07-01',
  fensterStart(new Date('2027-01-15T12:00:00Z')));
pruefe('März 2027 → Fenster bleibt 2026-07-01', fensterStart(new Date('2027-03-07T12:00:00Z')) === '2026-07-01',
  fensterStart(new Date('2027-03-07T12:00:00Z')));
pruefe('August 2027 → Fenster ab 2027-07-01', fensterStart(new Date('2027-08-10T12:00:00Z')) === '2027-07-01',
  fensterStart(new Date('2027-08-10T12:00:00Z')));

/* ---------------------------------------------- Archiv-Zusammenführung */

type S = { id: string; datum: string; zeit: string | null; beendet: boolean };

/** So führt der Feed zusammen: aktueller Abruf gewinnt, Archiv ergänzt. */
function zusammen(aktuell: S[], archiv: S[]): S[] {
  const bekannt = new Set(aktuell.map((s) => s.id));
  return [...aktuell, ...archiv.filter((s) => !bekannt.has(s.id))];
}

const aktuell: S[] = [
  { id: 'a', datum: '2026-12-04', zeit: '19:30', beendet: false },
  { id: 'b', datum: '2026-12-06', zeit: '18:30', beendet: false },
];
const archiv: S[] = [
  { id: 'b', datum: '2026-12-06', zeit: '18:30', beendet: true }, // doppelt
  { id: 'alt1', datum: '2026-09-18', zeit: '19:30', beendet: true },
  { id: 'alt2', datum: '2027-03-07', zeit: '17:00', beendet: true },
];

const beide = zusammen(aktuell, archiv);
pruefe('Archiv ergänzt ohne Doppel', beide.length === 4, `${beide.length} Termine`);
pruefe('kein doppelter Eintrag', new Set(beide.map((s) => s.id)).size === beide.length);
pruefe('laufendes Spiel gewinnt gegen Archiv', beide.find((s) => s.id === 'b')?.beendet === false);
pruefe('alte Partie aus dem Archiv ist drin', beide.some((s) => s.id === 'alt1'));

/* ------------------------------- Nächste Saison ohne Datenverlust */

// Saison 26/27 komplett im Archiv, Quelle liefert schon 27/28
const archivVoll: S[] = [
  { id: 's1-1', datum: '2026-09-18', zeit: '19:30', beendet: true },
  { id: 's1-2', datum: '2027-03-07', zeit: '17:00', beendet: true },
];
const neueSaison: S[] = [
  { id: 's2-1', datum: '2027-09-17', zeit: '19:30', beendet: false },
  { id: 's2-2', datum: '2027-09-24', zeit: '19:30', beendet: false },
];
const uebergang = zusammen(neueSaison, archivVoll);
pruefe('beim Saisonwechsel bleiben alte Spiele', uebergang.length === 4, `${uebergang.length} Termine`);
pruefe('alte Saison noch da', uebergang.some((s) => s.id === 's1-1'));
pruefe('neue Saison da', uebergang.some((s) => s.id === 's2-1'));

console.log(fehler === 0 ? '\nAlle Prüfungen bestanden.' : `\n${fehler} Prüfung(en) fehlgeschlagen.`);
process.exit(fehler === 0 ? 0 : 1);
