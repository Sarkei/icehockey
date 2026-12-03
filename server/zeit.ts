/**
 * Zeitpunkte aus Datum + Uhrzeit der Quellen.
 *
 * Die Quellen liefern „2026-09-18" und „19:30" — beides **Ortszeit Berlin**,
 * ohne Zeitzone. Wer daraus mit einem festen Versatz rechnet (`+01:00`), liegt
 * während der Sommerzeit eine Stunde daneben: die DEL2-Saison beginnt im
 * September (Sommerzeit bis Ende Oktober), und die Umstellung liegt mitten in
 * der laufenden Saison.
 *
 * Der Fehler wirkte nicht sofort sichtbar: das Live-Polling sprang eine Stunde
 * zu spät an, der Countdown zeigte eine Stunde zu viel, und die Erinnerung
 * „gleich geht's los" kam erst nach dem Anpfiff.
 *
 * Deshalb hier **einmal** richtig gerechnet und überall von hier benutzt — auch
 * im Frontend (`src/lib/zeit.ts`).
 */

/** Verschiebung von Europe/Berlin gegenüber UTC in Minuten, zum gegebenen Zeitpunkt. */
export function berlinVersatz(datum: Date): number {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Berlin',
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const p: Record<string, string> = {};
  for (const teil of f.formatToParts(datum)) p[teil.type] = teil.value;
  const alsUtc = Date.UTC(
    Number(p.year),
    Number(p.month) - 1,
    Number(p.day),
    Number(p.hour) % 24,
    Number(p.minute),
    Number(p.second),
  );
  return (alsUtc - datum.getTime()) / 60_000;
}

/**
 * „2026-09-18" + „19:30" → echter Zeitpunkt (Europe/Berlin).
 *
 * Ohne Uhrzeit wird 19:30 angenommen — der übliche DEL2-Anpfiff.
 * Gibt `null` zurück, wenn das Datum nicht im erwarteten Format kommt.
 */
export function beginnAus(datum: string | null | undefined, zeit: string | null | undefined): Date | null {
  const d = String(datum ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!d) return null;
  const z = String(zeit ?? '').match(/^(\d{1,2}):(\d{2})$/);
  const stunde = z ? Number(z[1]) : 19;
  const minute = z ? Number(z[2]) : 30;

  const naiv = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), stunde, minute);
  // Zweimal rechnen: der Versatz hängt vom Zeitpunkt selbst ab (Sommerzeit).
  let t = naiv - 60 * 60_000;
  for (let i = 0; i < 3; i += 1) t = naiv - berlinVersatz(new Date(t)) * 60_000;
  return new Date(t);
}

/** Minuten bis zum Anpfiff; `null`, wenn sich der Zeitpunkt nicht bestimmen lässt. */
export function minutenBisAnpfiff(
  datum: string | null | undefined,
  zeit: string | null | undefined,
  jetzt: number = Date.now(),
): number | null {
  const beginn = beginnAus(datum, zeit);
  if (!beginn) return null;
  return (beginn.getTime() - jetzt) / 60_000;
}
