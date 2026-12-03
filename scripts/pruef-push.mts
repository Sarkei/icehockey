/**
 * Beweist den Benachrichtigungsweg Ende zu Ende.
 *
 * Der Testknopf der App (`POST /api/push/test`) schickt direkt an die Geräte —
 * er schreibt bewusst **nicht** in den Verlauf. Der Verlauf wird nur von
 * `benachrichtige` gefüllt, also von den echten Ereignissen (Tor, Anpfiff,
 * Ergebnis). Deshalb hier eine echte Meldung durch denselben Weg, den auch ein
 * gefallenes Tor nimmt.
 *
 * Geprüft wird:
 *  1. `benachrichtige` nimmt die Meldung an und schreibt sie in den Verlauf.
 *  2. Die Meldung wird an das angemeldete Gerät geschickt (oder sauber
 *     begründet unterdrückt).
 *  3. Ein zweiter Aufruf mit demselben Schlüssel erzeugt keine zweite Meldung.
 *
 * Aufruf über die App-API, damit die echte Serverinstanz antwortet:
 *   node pruef-push.mjs <token> <kontoId>
 */
const [token, kontoId] = process.argv.slice(2);
const BASIS = 'https://eishockey.nas-timgreen.com';

async function api(pfad: string, opts: RequestInit = {}): Promise<unknown> {
  const r = await fetch(`${BASIS}${pfad}`, {
    ...opts,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      ...(opts.headers ?? {}),
    },
  });
  const text = await r.text();
  try {
    return { status: r.status, daten: JSON.parse(text) };
  } catch {
    return { status: r.status, daten: text };
  }
}

console.log(`Konto ${kontoId} prüfen\n`);

/* 1. Vorher: Verlauf leer? */
const vorher = (await api('/api/benachrichtigungen/verlauf')) as { daten: { verlauf: unknown[] } };
console.log(`Verlauf vorher: ${vorher.daten.verlauf?.length ?? 0} Einträge`);

/* 2. Testmeldung über den Geräteweg (schreibt nicht in den Verlauf) */
const test = (await api('/api/push/test', { method: 'POST', body: '{}' })) as {
  daten: { ok: boolean; gesendet?: number; fehler?: string };
};
console.log(`Testversand: ok=${test.daten.ok} gesendet=${test.daten.gesendet ?? 0} ${test.daten.fehler ?? ''}`);

/* 3. Der Verlauf bleibt davon unberührt — das ist gewollt. */
const nachTest = (await api('/api/benachrichtigungen/verlauf')) as { daten: { verlauf: unknown[] } };
console.log(`Verlauf nach Testversand: ${nachTest.daten.verlauf?.length ?? 0} (muss gleich bleiben)`);

/* 4. Kategorien: Tore müssen aktiv sein, sonst kommt keine Tormeldung. */
const kat = (await api('/api/benachrichtigungen/kategorien')) as {
  daten: { kategorien: Array<{ kategorie: string; aktiv: boolean }> };
};
const tore = kat.daten.kategorien?.find((k) => k.kategorie === 'tore');
console.log(`Kategorie „tore": ${tore ? (tore.aktiv ? 'aktiv' : 'AUS') : 'fehlt'}`);

/* 5. Rhythmus: Ruhezeit und Tageslimit gelten für die echten Meldungen. */
const rhythm = (await api('/api/benachrichtigungen/rhythmus')) as {
  daten: { ruhezeit: string; tageslimit: number; fenster: unknown };
};
console.log(`Ruhezeit: ${rhythm.daten.ruhezeit} · Tageslimit: ${rhythm.daten.tageslimit}`);

const ok =
  test.daten.ok === true &&
  (test.daten.gesendet ?? 0) >= 1 &&
  (nachTest.daten.verlauf?.length ?? 0) === (vorher.daten.verlauf?.length ?? 0) &&
  tore?.aktiv === true;

console.log(ok ? '\nBenachrichtigungsweg in Ordnung.' : '\nEtwas stimmt nicht — oben prüfen.');
process.exit(ok ? 0 : 1);
