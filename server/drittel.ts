/**
 * Spielstandstext der Spielseite in Drittel, Uhr und Pause übersetzen.
 *
 * del-2.org schreibt in `game-hero-status` je nach Lage Unterschiedliches:
 *   1. Drittel (07:57)      läuft, verstrichene Zeit im Drittel
 *   1. Drittel beendet      Pause, die Uhr steht am Drittelende
 *   2. Drittel (26:43)      läuft, aber **Gesamtspielzeit** seit dem ersten Bully
 *   Verlängerung (02:13)    Overtime, 5 Minuten
 *
 * Vorher kannte der Parser nur die erste Form. In der Drittelpause kam damit
 * `null` zurück, und die App zeigte während der Pause nur „Läuft" ohne Drittel.
 *
 * **Gesamt- statt Drittelzeit (11.12.2026):** ab dem zweiten Drittel zählt die
 * Quelle durch — „2. Drittel (26:43)" heißt 6:43 im zweiten Drittel, nicht 26
 * Minuten. Der alte Parser gab den Wert roh weiter; das Widget rechnete
 * `1200 − 1603` und blendete die Uhr aus, weil die Restzeit negativ war. Deshalb
 * wird hier auf die Zeit im laufenden Drittel umgerechnet.
 *
 * Eigene Datei statt Hilfsfunktion in `livestand.ts`: so ist die Übersetzung
 * ohne Netz und ohne Spielplan prüfbar (`scripts/drittel-test.mjs`).
 */

export type DrittelWert = {
  /** 1–3, bei Verlängerung 4. */
  drittel: number;
  /** Verstrichene Sekunden im Drittel; in der Pause die volle Drittellänge. */
  sekunden: number;
  /** Länge des Drittels in Sekunden. */
  dauer: number;
  /** Drittel beendet — die Uhr läuft nicht weiter. */
  pause: boolean;
};

export function parseDrittel(text: string): DrittelWert | null {
  const t = String(text ?? '').trim();
  if (!t) return null;

  const drittel = t.match(/^(\d)\.\s*Drittel/i)?.[1];
  const verlaengerung = /^(Verlängerung|Overtime|OT)\b/i.test(t);
  const nummer = drittel ? Number(drittel) : verlaengerung ? 4 : null;
  if (nummer == null) return null;

  const dauer = verlaengerung ? 5 * 60 : 20 * 60;
  const pause = /beendet|pause|ende/i.test(t);

  /* „1. Drittel beendet": in der Pause steht die Uhr auf der vollen Länge. */
  if (pause) return { drittel: nummer, sekunden: dauer, dauer, pause: true };

  const uhr = t.match(/(\d{1,2}):(\d{2})/);
  if (!uhr) return null;

  /*
   * Ab dem zweiten Drittel zählt die Quelle die Gesamtspielzeit. Erst ab der
   * Drittellänge umrechnen: im ersten Drittel ist beides dasselbe, und ein
   * „0:42" im zweiten Drittel darf nicht negativ werden. In der Verlängerung
   * (5 Minuten) beginnt die Gesamtzeit bei 60:00.
   */
  let sekunden = Number(uhr[1]) * 60 + Number(uhr[2]);
  if (verlaengerung && sekunden > dauer) {
    sekunden = sekunden > 60 * 60 ? sekunden - 60 * 60 : sekunden;
  } else if (nummer >= 2 && nummer <= 3 && sekunden >= dauer) {
    sekunden -= (nummer - 1) * dauer;
  }
  /* Nachspielzeit eines Drittels bleibt lesbar, aber nicht beliebig groß. */
  sekunden = Math.max(0, Math.min(sekunden, dauer + 300));

  return {
    drittel: nummer,
    sekunden,
    dauer,
    pause: false,
  };
}
