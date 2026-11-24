/** Sortier-Helfer für Spiele. */

import type { Spiel } from './api';

/**
 * Die letzten `anzahl` beendeten Spiele — neuestes zuerst.
 *
 * Die Quelle (del-2.org) liefert den Spielplan aufsteigend: Spieltag 1 steht
 * vorn, das zuletzt gespielte Spiel ganz hinten. Ein `slice(0, 5)` auf die
 * beendeten Spiele greift deshalb die fünf ÄLTESTEN Partien der Saison.
 * Genau das war der Fehler in den Ansichten „Letzte Spiele".
 *
 * Hier wird nach Datum absteigend sortiert (bei gleichem Datum nach Spieltag,
 * dann nach ID), damit in der Tabelle oben das zuletzt gespielte Spiel steht
 * und unten das fünftletzte.
 */
export function letzteSpiele(spiele: Spiel[], anzahl = 5): Spiel[] {
  return spiele
    .filter((s) => s.beendet && s.heimTore != null && s.gastTore != null)
    .slice()
    .sort((a, b) => {
      const datumA = a.datum ?? '';
      const datumB = b.datum ?? '';
      if (datumA !== datumB) return datumB.localeCompare(datumA);
      const tagA = a.spieltag ?? 0;
      const tagB = b.spieltag ?? 0;
      if (tagA !== tagB) return tagB - tagA;
      return String(b.id).localeCompare(String(a.id));
    })
    .slice(0, anzahl);
}
