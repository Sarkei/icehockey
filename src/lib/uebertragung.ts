/**
 * Wo läuft das Spiel, und was kostet es?
 *
 * Die Werte sind je Liga fest hinterlegt, weil die Rechte langfristig vergeben
 * sind und sich die Preise nicht aus einer API abfragen lassen. Stand und
 * Quelle stehen jeweils dabei — bitte nur mit Beleg ändern.
 *
 * Quellen (geprüft 27.11.2026):
 *  DEL2   sporteurope.tv (aktionen.sporteurope.tv/de/del2, …/de/del2-teampass)
 *  DEL    magentasport.de/angebote (Telekom)
 *  NHL    nhl.com/news — Sky Sport ist „Home of the NHL in Germany",
 *         WOW Live Sport für Nicht-Sky-Kunden; RTL/NITRO zeigt einzelne
 *         Monday-Night-Spiele frei.
 */

export type Liga = 'del2' | 'del' | 'nhl';

export type Uebertragung = {
  anbieter: string;
  /** Was man konkret braucht, in einem Satz */
  was: string;
  /** Preis, schon formatiert */
  preis: string;
  /** Einzelspiel, falls es eines gibt */
  einzelspiel?: string;
  /** Link zum Angebot */
  link: string;
  /** true = kostenlos empfangbar */
  frei?: boolean;
  hinweis?: string;
};

const DEL2: Uebertragung[] = [
  {
    anbieter: 'Sporteurope.TV — Einzelspiel',
    was: 'Nur dieses eine Spiel, Pay-per-View',
    preis: 'ab 8,90 €',
    link: 'https://sporteurope.tv/del2',
    hinweis: 'Günstigster Weg für ein einzelnes Spiel',
  },
  {
    anbieter: 'Sporteurope.TV — Spieltagspass',
    was: 'Alle Spiele eines Spieltags',
    preis: '12,90 €',
    link: 'https://sporteurope.tv/del2',
  },
  {
    anbieter: 'Sporteurope.TV — Auswärtspass',
    was: 'Alle Auswärtsspiele deines Teams, Hauptrunde',
    preis: '199 € / Saison',
    link: 'https://aktionen.sporteurope.tv/de/del2-teampass',
  },
  {
    anbieter: 'Sporteurope.TV — Teampass',
    was: 'Alle Spiele deines Clubs, Hauptrunde, live und on Demand',
    preis: '379 € / Saison',
    link: 'https://aktionen.sporteurope.tv/de/del2-teampass',
  },
  {
    anbieter: 'Sporteurope.TV — All-Access',
    was: 'Ganze Saison inkl. Playoffs und Playdowns',
    preis: '34,90 €/Monat oder 409 € einmalig',
    link: 'https://aktionen.sporteurope.tv/de/del2',
  },
  {
    anbieter: 'MagentaSport',
    was: 'Nur Highlights der DEL2-Spiele, kein Live',
    preis: 'enthalten im Sportpaket',
    link: 'https://www.magentasport.de/eishockey',
    hinweis: 'Live-Rechte der DEL2 liegen bei Sporteurope.TV',
  },
];

const DEL: Uebertragung[] = [
  {
    anbieter: 'MagentaSport — Monatsabo',
    was: 'Alle PENNY-DEL-Spiele inkl. Playoffs, monatlich kündbar',
    preis: '14,95 €/Monat mit MagentaTV, sonst 19,95 €',
    link: 'https://www.magentasport.de/angebote',
  },
  {
    anbieter: 'MagentaSport — Jahresabo',
    was: 'Gleiches Paket, 12 Monate Laufzeit',
    preis: '9,95 €/Monat mit MagentaTV, sonst 14,95 €',
    link: 'https://www.magentasport.de/angebote',
    hinweis: 'Aktion bis 21.12.2026: erste 6 Monate kostenlos',
  },
  {
    anbieter: 'MagentaSport',
    was: 'Einzelne Spiele und DEL-Konferenzen',
    preis: 'im Abo enthalten',
    link: 'https://www.magentasport.de/eishockey',
  },
];

const NHL: Uebertragung[] = [
  {
    anbieter: 'WOW Live Sport',
    was: 'Alle Sky-Sport-Übertragungen inkl. NHL, monatlich kündbar',
    preis: 'ab 29,99 €/Monat',
    link: 'https://www.wowtv.de/',
    hinweis: 'Sky zeigt rund 300 NHL-Spiele pro Saison',
  },
  {
    anbieter: 'Sky Sport',
    was: 'Sky-Sport-Paket mit NHL, auch per Satellit/Kabel',
    preis: 'Paketpreis je Vertrag',
    link: 'https://www.sky.de/',
  },
  {
    anbieter: 'RTL / NITRO',
    was: 'NHL Monday Night Hockey, einzelne Spiele',
    preis: 'kostenlos',
    link: 'https://www.rtl.de/',
    frei: true,
    hinweis: 'Nur ausgewählte Montagsspiele, auch über RTL+',
  },
];

export const UEBERTRAGUNGEN: Record<Liga, Uebertragung[]> = {
  del2: DEL2,
  del: DEL,
  nhl: NHL,
};

/** Kurzer Satz für die Startseite. */
export function kurzUebertragung(liga: Liga): string {
  if (liga === 'del2') return 'Sporteurope.TV · Einzelspiel ab 8,90 €';
  if (liga === 'del') return 'MagentaSport · ab 9,95 €/Monat';
  return 'Sky / WOW · ab 29,99 €/Monat';
}
