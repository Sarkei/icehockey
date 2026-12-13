/**
 * Welche Gestalt hat die eigene Partie auf der Startseite?
 *
 * Vorher standen zwei Blöcke nebeneinander: „Läuft gerade" und „Nächstes
 * Spiel". Beide zeigten dieselbe Partie, sobald sie lief — der nächste
 * Spielplan-Eintrag wird ja erst nach dem Abpfiff als beendet markiert.
 *
 * Jetzt entscheidet eine Stelle, was zu sehen ist:
 *   fern        mehr als 60 Minuten bis zum Anpfiff — Karte wie bisher
 *   vorbericht  60 Minuten vorher bis zum ersten Bully — Aufstellung, Reihen
 *   live        ab dem Anpfiff — Stand, Drittel, Uhr, Torschüsse
 *
 * Die Grenze liegt bewusst bei 60 Minuten: genau dann stellt del-2.org die
 * Reihen ein, und genau dann geht auch die Erinnerung raus.
 */

import { beginnAus } from './zeit';

export type Spielzustand = 'fern' | 'vorbericht' | 'live';

/** Ab wann der Vorbericht mit Aufstellung erscheint. */
export const VORBERICHT_MINUTEN = 60;

export type ZustandsSpiel = {
  live: boolean;
  beendet: boolean;
  datum: string | null;
  zeit: string | null;
};

/**
 * Zustand der Partie zum Zeitpunkt `jetzt`.
 *
 * `live` aus dem Spielplan gewinnt: die Quelle weiß, ob der Puck läuft. Die
 * Uhrzeit entscheidet nur, wann der Vorbericht beginnt. Ein Spiel, dessen
 * Anpfiff laut Plan vorbei ist und das die Quelle noch nicht als laufend
 * meldet, bleibt im Vorbericht — dann steht dort „Anpfiff" ohne Countdown,
 * statt fälschlich ein 0:0 als Live-Stand zu zeigen.
 */
export function spielzustand(spiel: ZustandsSpiel, jetzt: number = Date.now()): Spielzustand {
  if (spiel.live && !spiel.beendet) return 'live';
  if (spiel.beendet) return 'fern';

  const beginn = beginnAus(spiel.datum, spiel.zeit);
  if (beginn == null) return 'fern';

  return beginn - jetzt <= VORBERICHT_MINUTEN * 60_000 ? 'vorbericht' : 'fern';
}

export type StandFuerUhr = {
  uhrSekunden: number | null;
  dauerSekunden: number | null;
  abgerufen: string;
  drittel?: number | null;
  pause?: boolean;
};

/**
 * Verstrichene Spielzeit im Drittel zum Zeitpunkt `jetzt`.
 *
 * Der Server liefert die verstrichene Zeit im Drittel und den Lesezeitpunkt.
 * Zwischen zwei Abrufen zählt der Wert selbst weiter, gedeckelt auf die
 * Drittellänge — sonst stünde in der Pause „21:14" im ersten Drittel.
 *
 * Angezeigt wird die Restzeit (`spieluhrRest`), nicht dieser Wert: die Uhr
 * läuft wie im Widget und auf der Anzeigetafel rückwärts.
 */
export function spieluhr(stand: StandFuerUhr | null, jetzt: number = Date.now()): number | null {
  if (!stand || stand.uhrSekunden == null) return null;
  const gelesen = Date.parse(stand.abgerufen);
  const vergangen = Number.isFinite(gelesen) ? Math.max(0, (jetzt - gelesen) / 1000) : 0;
  const sekunden = stand.uhrSekunden + vergangen;
  const dauer = stand.dauerSekunden ?? 20 * 60;
  return Math.max(0, Math.min(dauer, Math.floor(sekunden)));
}

/**
 * Restzeit im Drittel zum Zeitpunkt `jetzt` — die Uhr läuft auf 00:00 zu.
 *
 * Grundlage ist dieselbe Rechnung wie `spieluhr`; ohne bekannte Drittellänge
 * gilt das reguläre Drittel von 20 Minuten.
 */
export function spieluhrRest(stand: StandFuerUhr | null, jetzt: number = Date.now()): number | null {
  const gespielt = spieluhr(stand, jetzt);
  if (gespielt == null) return null;
  const dauer = stand!.dauerSekunden ?? 20 * 60;
  return Math.max(0, dauer - gespielt);
}

/** „07:26" — Spielzeit als mm:ss. */
export function uhrText(sekunden: number): string {
  const s = Math.max(0, Math.floor(sekunden));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Zeile für eine laufende Überzahl: „Überzahl SBR · 01:12".
 *
 * Die Restzeit kommt aus dem Abruf und läuft hier selbst weiter — sonst stünde
 * zwischen zwei Abrufen 15 Sekunden lang dieselbe Sekunde da. Ist die Strafe
 * abgelaufen, verschwindet die Zeile von selbst; der nächste Abruf bestätigt es.
 */
export function ueberzahlText(
  stand: { ueberzahl?: 'heim' | 'gast' | null; ueberzahlSekunden?: number | null; abgerufen?: string } | null,
  jetzt: number,
  heimKurz: string,
  gastKurz: string,
): string | null {
  if (!stand?.ueberzahl) return null;
  const team = stand.ueberzahl === 'heim' ? heimKurz : gastKurz;
  let rest = stand.ueberzahlSekunden ?? null;
  if (rest != null && stand.abgerufen) {
    const ab = Date.parse(stand.abgerufen);
    if (Number.isFinite(ab)) rest = Math.max(0, rest - Math.round((jetzt - ab) / 1000));
  }
  if (rest != null && rest <= 0) return null;
  return rest != null ? `Überzahl ${team} · ${uhrText(rest)}` : `Überzahl ${team}`;
}

/**
 * Kopfzeile der laufenden Partie: „2. Drittel · 06:43".
 *
 * Der Text der Quelle („2. Drittel (32:12)") friert die Sekunde des Abrufs ein.
 * Mit dem Live-Stand läuft die Uhr im Sekundentakt rückwärts (Restzeit im
 * Drittel), gedeckelt bei 00:00; in der Pause steht sie still. Ohne Live-Stand
 * bleibt es beim Text der Quelle — lieber alt als erfunden.
 */
export function drittelZeile(
  stand: StandFuerUhr | null,
  jetzt: number = Date.now(),
  rueckfall: string | null = null,
): string | null {
  if (!stand) return rueckfall;
  const drittel = stand.drittel ? `${stand.drittel}. Drittel` : 'Läuft';
  if (stand.pause) return `${drittel} · Drittelpause`;
  const rest = spieluhrRest(stand, jetzt);
  return rest == null ? drittel : `${drittel} · ${uhrText(rest)}`;
}
