/**
 * Kurz-Zusammenfassung eines Artikels für die News-Liste.
 *
 * Tim will in ein bis zwei Sätzen sehen, worum es in einer Meldung geht, damit
 * er entscheiden kann, ob er sie öffnet. Die Zusammenfassung wird einmal
 * berechnet und im Speicher gehalten — nicht bei jedem Seitenaufruf neu.
 */

const CACHE = new Map<string, { text: string; zeit: number }>();
const HALTBAR_MS = 24 * 60 * 60 * 1000;

/** Anzahl paralleler KI-Aufrufe begrenzen — sonst hagelt es Rate-Limits. */
let laufend = 0;
const MAX_GLEICHZEITIG = 2;

function ausUmgebung() {
  const key = process.env.DEEPSEEK_API_KEY?.trim();
  const base = (process.env.DEEPSEEK_BASE_URL?.trim() || 'https://api.deepseek.com').replace(/\/$/, '');
  return key ? { key, base } : null;
}

export function zusammenfassungMoeglich(): boolean {
  return ausUmgebung() != null;
}

/**
 * Zusammenfassung erzeugen oder aus dem Speicher liefern.
 *
 * Gibt null zurück, wenn keine KI konfiguriert ist oder der Aufruf scheitert —
 * dann zeigt die App einfach keine Zusammenfassung. Ein fehlender Text darf
 * nie die News-Liste blockieren.
 */
export async function zusammenfassen(titel: string, absaetze: string[]): Promise<string | null> {
  const schluessel = `${titel.slice(0, 80)}|${absaetze[0]?.slice(0, 60) ?? ''}`;
  const treffer = CACHE.get(schluessel);
  if (treffer && Date.now() - treffer.zeit < HALTBAR_MS) return treffer.text;

  const cfg = ausUmgebung();
  if (!cfg) return null;
  if (laufend >= MAX_GLEICHZEITIG) return null;

  const text = absaetze.slice(0, 6).join(' ').slice(0, 3000);
  if (text.length < 80) return null;

  laufend += 1;
  try {
    const res = await fetch(`${cfg.base}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.key}` },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          {
            role: 'system',
            content:
              'Du fasst Eishockey-Meldungen zusammen. Antworte mit EINEM deutschen Satz, ' +
              'maximal 22 Wörter, keine Einleitung, keine Anführungszeichen, kein Aufzählen. ' +
              'Nenne das Wichtigste: wer, was, Ergebnis oder Folge.',
          },
          { role: 'user', content: `Titel: ${titel}\n\nText: ${text}` },
        ],
        temperature: 0.2,
        max_tokens: 90,
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return null;
    const d = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const roh = d.choices?.[0]?.message?.content?.trim() ?? '';
    if (!roh) return null;
    /*
     * Auf einen Satz begrenzen. Wichtig: nicht an „19." oder „599." trennen —
     * Abkürzungen und Zahlen mit Punkt würden den Satz zerschneiden. Deshalb
     * erst ab einer Mindestlänge suchen.
     */
    const sauber = roh.replace(/^["„]|["“]$/g, '').trim();
    let ergebnis = sauber;
    const punkt = sauber.search(/\.\s+(?=[A-ZÄÖÜ])/g);
    if (punkt > 40) ergebnis = sauber.slice(0, punkt + 1);
    ergebnis = ergebnis.slice(0, 220);
    CACHE.set(schluessel, { text: ergebnis, zeit: Date.now() });
    return ergebnis;
  } catch {
    return null;
  } finally {
    laufend -= 1;
  }
}
