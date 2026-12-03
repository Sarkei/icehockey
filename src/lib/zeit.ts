/**
 * Zeitpunkte aus Datum + Uhrzeit der Quellen — für die Oberfläche.
 *
 * Gleiche Rechnung wie `server/zeit.ts`: die Quellen liefern Berliner Ortszeit
 * ohne Zeitzone. Ein fest angeschriebener Versatz (`+01:00`) wäre die ganze
 * Sommerzeit über eine Stunde falsch — der Countdown hätte dann eine Stunde zu
 * viel angezeigt und wäre erst nach dem Anpfiff verschwunden.
 */

/** Verschiebung von Europe/Berlin gegenüber UTC in Minuten, zum gegebenen Zeitpunkt. */
function berlinVersatz(datum: Date): number {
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

/** „2026-09-18" + „19:30" → echter Zeitpunkt (Europe/Berlin). */
export function beginnAus(datum: string | null, zeit: string | null): number | null {
  const d = String(datum ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!d) return null;
  const z = String(zeit ?? '').match(/^(\d{1,2}):(\d{2})$/);
  const stunde = z ? Number(z[1]) : 19;
  const minute = z ? Number(z[2]) : 30;

  const naiv = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), stunde, minute);
  let t = naiv - 60 * 60_000;
  for (let i = 0; i < 3; i += 1) t = naiv - berlinVersatz(new Date(t)) * 60_000;
  return t;
}
