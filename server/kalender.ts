/**
 * Kalender-Export.
 *
 * Die App läuft als PWA/TWA — ein echter Schreibzugriff auf den Handy-Kalender
 * ist von dort aus nicht möglich (keine Kalender-Berechtigung im Browser). Der
 * Weg, der auf iPhone und Android zuverlässig funktioniert, ist ein
 * **Abo-Link (ICS)**: einmal im Handy-Kalender hinzufügen, Zielkalender wählen,
 * fertig. Der Kalender holt sich die Spiele danach selbst nach.
 *
 * Weil Abo-Links keine Anmelde-Header mitschicken können, ist der Link selbst
 * das Geheimnis: 32 Byte Zufall pro Konto, jederzeit neu erzeugbar. Wer den
 * Link hat, sieht nur den Spielplan des Vereins — keine Kontodaten.
 */

import crypto from 'node:crypto';

/**
 * Was der Kalender von einem Spiel braucht.
 *
 * Bewusst strukturell und nicht `Spiel` aus einer bestimmten Liga: DEL2, DEL und
 * NHL liefern jeweils eigene Typen mit leicht anderen Feldern. Alles, was hier
 * steht, hat jede Quelle.
 */
export type SpielFuerKalender = {
  id: string;
  datum: string | null;
  zeit: string | null;
  heim: { name: string; kurz: string };
  gast: { name: string; kurz: string };
  heimTore: number | null;
  gastTore: number | null;
  beendet: boolean;
  live?: boolean;
  spieltag?: number | null;
  arena?: string | null;
};

/** Einstellungen, die Tim pro Konto umschalten kann. */
export type KalenderOptionen = {
  /** Nur Heimspiele in den Kalender. */
  heimspieleNur: boolean;
  /** Ergebnis beendeter Spiele im Termintitel (z. B. „SBR 3:2 RVT"). */
  ergebnisImTitel: boolean;
  /** Erinnerung vor dem Spiel in Minuten, 0 = keine. */
  erinnerungMinuten: number;
};

export const STANDARD_OPTIONEN: KalenderOptionen = {
  heimspieleNur: false,
  ergebnisImTitel: true,
  erinnerungMinuten: 60,
};

/** Zufälliges Abo-Geheimnis. */
export function neuerToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

/* ---------------------------------------------------------------- Zeiten */

/**
 * Verschiebung von Europe/Berlin gegenüber UTC in Minuten.
 *
 * Wird gebraucht, um aus „2026-12-03 19:30" einen echten Zeitpunkt zu machen.
 * Eishockey wird zwischen Oktober und April gespielt; die Sommerzeitgrenze liegt
 * mitten in der Saison, deshalb darf hier nichts fest verdrahtet werden.
 */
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

/** „2026-12-03" + „19:30" → echter Zeitpunkt (Europe/Berlin). */
export function beginnAus(datum: string, zeit: string | null): Date | null {
  const d = datum.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!d) return null;
  const z = (zeit ?? '').match(/^(\d{1,2}):(\d{2})$/);
  // 19:30 ist der übliche DEL2-Anpfiff; ohne Uhrzeit wird davon ausgegangen.
  const stunde = z ? Number(z[1]) : 19;
  const minute = z ? Number(z[2]) : 30;

  const naiv = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), stunde, minute);
  // Zweimal rechnen: der Versatz hängt vom Zeitpunkt selbst ab (Sommerzeit).
  let t = naiv - 60 * 60_000;
  for (let i = 0; i < 3; i += 1) t = naiv - berlinVersatz(new Date(t)) * 60_000;
  return new Date(t);
}

/** Zeitpunkt als „20261203T183000Z" in UTC (für DTSTAMP). */
function utcStamp(datum: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return (
    `${datum.getUTCFullYear()}${p(datum.getUTCMonth() + 1)}${p(datum.getUTCDate())}` +
    `T${p(datum.getUTCHours())}${p(datum.getUTCMinutes())}${p(datum.getUTCSeconds())}Z`
  );
}

/** Zeitpunkt als „20261203T193000" in Berliner Ortszeit. */
function lokal(datum: Date): string {
  const f = new Intl.DateTimeFormat('en-GB', {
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
  const std = String(Number(p.hour) % 24).padStart(2, '0');
  return `${p.year}${p.month}${p.day}T${std}${p.minute}${p.second}`;
}

/* ------------------------------------------------------------------ Text */

/** Sonderzeichen nach RFC 5545 maskieren. */
function esc(roh: string): string {
  return String(roh ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/**
 * Zeilen auf 75 Oktette falten (RFC 5545).
 *
 * Gezählt wird in Bytes, nicht in Zeichen — sonst zerreißt ein Umlaut mitten in
 * der Sequenz und der Kalender zeigt an der Stelle Müll.
 */
function falten(zeile: string): string {
  const bytes = Buffer.from(zeile, 'utf8');
  if (bytes.length <= 75) return zeile;

  const stuecke: string[] = [];
  let start = 0;
  let grenze = 75;
  while (start < bytes.length) {
    // Nicht mitten in einem UTF-8-Zeichen schneiden (Fortsetzungsbytes 10xxxxxx).
    let ende = Math.min(grenze, bytes.length);
    while (ende > start && ende < bytes.length && (bytes[ende] & 0xc0) === 0x80) ende -= 1;
    stuecke.push(bytes.subarray(start, ende).toString('utf8'));
    start = ende;
    grenze = start + 74; // Folgezeilen beginnen mit einem Leerzeichen
  }
  return stuecke.join('\r\n ');
}

/* ------------------------------------------------------------------ ICS */

/**
 * Spiele des Lieblingsvereins heraussuchen.
 *
 * `kurznamen` enthält alles, worunter der Verein in der Quelle auftaucht
 * („Starbulls Rosenheim", „SBR", „Toronto Maple Leafs" → „TOR"). Verglichen wird
 * ohne Rücksicht auf Groß-/Kleinschreibung, Umlaute bleiben stehen.
 */
export function spieleFuerVerein(spiele: SpielFuerKalender[], namen: string[]): SpielFuerKalender[] {
  const gesucht = namen
    .map((n) => n.trim().toLowerCase())
    .filter((n) => n.length >= 2);
  if (!gesucht.length) return [];

  const passt = (team: { name: string; kurz: string }): boolean => {
    const felder = [team.name ?? '', team.kurz ?? ''].map((x) => x.trim().toLowerCase());
    return gesucht.some((g) =>
      felder.some((f) => f && (f === g || f.includes(g) || g.includes(f))),
    );
  };

  return spiele.filter((s) => passt(s.heim) || passt(s.gast));
}

export type IcsEingabe = {
  /** Titel des Kalenders, z. B. „Starbulls Rosenheim". */
  verein: string;
  liga: string;
  spiele: SpielFuerKalender[];
  optionen: KalenderOptionen;
  /** Absolute Adresse der Spiele-Seite in der App. */
  appBasis: string;
  /** Nur Spiele ab diesem Zeitpunkt aufnehmen. */
  abDatum: Date;
  /** Einheitlicher Zeitstempel für DTSTAMP/LAST-MODIFIED. */
  stand: Date;
};

const DAUER_MINUTEN = 165; // 2:45 — DEL2-Spiele laufen knapp drei Stunden mit Pause

/**
 * ICS-Datei mit den Spielen eines Vereins bauen.
 *
 * `METHOD:PUBLISH` ohne `METHOD:REQUEST`: es ist ein Abo, kein Termin, der
 * eine Antwort erwartet.
 */
export function baueIcs(e: IcsEingabe): string {
  const zeilen: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Eishockey//Spielplan//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(`Eishockey ${e.verein}`)}`,
    `X-WR-CALDESC:${esc(`Spielplan ${e.verein} (${e.liga.toUpperCase()}) aus der Eishockey-App`)}`,
    'X-WR-TIMEZONE:Europe/Berlin',
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
    'X-PUBLISHED-TTL:PT6H',
    // Zeitzone einmal mitliefern — sonst raten einzelne Kalender die Uhrzeit.
    'BEGIN:VTIMEZONE',
    'TZID:Europe/Berlin',
    'X-LIC-LOCATION:Europe/Berlin',
    'BEGIN:DAYLIGHT',
    'TZOFFSETFROM:+0100',
    'TZOFFSETTO:+0200',
    'TZNAME:CEST',
    'DTSTART:19700329T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
    'END:DAYLIGHT',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:+0200',
    'TZOFFSETTO:+0100',
    'TZNAME:CET',
    'DTSTART:19701025T030000',
    'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];

  const stamp = utcStamp(e.stand);
  let anzahl = 0;

  for (const s of e.spiele) {
    if (!s.datum) continue;
    const start = beginnAus(s.datum, s.zeit);
    if (!start) continue;
    if (start.getTime() < e.abDatum.getTime()) continue;
    if (e.optionen.heimspieleNur) {
      // Heimspiel = der Lieblingsverein steht auf der linken Seite.
      const gesucht = e.verein.trim().toLowerCase();
      if (!s.heim.name.toLowerCase().includes(gesucht)) continue;
    }

    const ende = new Date(start.getTime() + DAUER_MINUTEN * 60_000);
    const heim = s.heim.name;
    const gast = s.gast.name;
    const ergebnis =
      e.optionen.ergebnisImTitel && s.beendet && s.heimTore != null && s.gastTore != null
        ? `${s.heimTore}:${s.gastTore}`
        : null;

    const titel = ergebnis ? `${heim} ${ergebnis} ${gast}` : `${heim} – ${gast}`;

    const beschreibung = [
      s.spieltag ? `${s.spieltag}. Spieltag` : null,
      `${e.liga.toUpperCase()} · Eishockey`,
      s.arena ? `Arena: ${s.arena}` : null,
      // Die App routet über den Hash (HashRouter) — ohne `#` landet der Link auf der Startseite.
      `In der App: ${e.appBasis}/#/spiel/${encodeURIComponent(s.id)}?heim=${encodeURIComponent(heim)}&gast=${encodeURIComponent(gast)}`,
    ]
      .filter(Boolean)
      .join('\n');

    zeilen.push('BEGIN:VEVENT');
    zeilen.push(`UID:spiel-${s.id}@eishockey.nas-timgreen.com`);
    zeilen.push(`DTSTAMP:${stamp}`);
    zeilen.push(`LAST-MODIFIED:${stamp}`);
    zeilen.push(`SEQUENCE:${ergebnis ? 1 : 0}`);
    zeilen.push(`DTSTART;TZID=Europe/Berlin:${lokal(start)}`);
    zeilen.push(`DTEND;TZID=Europe/Berlin:${lokal(ende)}`);
    zeilen.push(`SUMMARY:${esc(titel)}`);
    zeilen.push(`DESCRIPTION:${esc(beschreibung)}`);
    zeilen.push(`LOCATION:${esc(s.arena ?? (heim.includes(e.verein) ? 'Heimspiel' : 'Auswärts'))}`);
    zeilen.push(`STATUS:${s.beendet ? 'CONFIRMED' : 'TENTATIVE'}`);
    // Sport blockiert keinen Arbeitstag.
    zeilen.push('TRANSP:TRANSPARENT');
    zeilen.push('CATEGORIES:Eishockey');
    if (e.optionen.erinnerungMinuten > 0 && !s.beendet) {
      zeilen.push('BEGIN:VALARM');
      zeilen.push('ACTION:DISPLAY');
      zeilen.push(`DESCRIPTION:${esc(`${heim} – ${gast} beginnt bald`)}`);
      zeilen.push(`TRIGGER:-PT${Math.round(e.optionen.erinnerungMinuten)}M`);
      zeilen.push('END:VALARM');
    }
    zeilen.push('END:VEVENT');
    anzahl += 1;
  }

  zeilen.push('END:VCALENDAR');
  if (!anzahl) {
    // Leerer Kalender ist gültig, aber die App soll es merken.
    console.log('[kalender] Feed ohne Termine gebaut');
  }
  return `${zeilen.map(falten).join('\r\n')}\r\n`;
}
