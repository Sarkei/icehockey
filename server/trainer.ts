/**
 * Trainer-Informationen aus Wikipedia (de).
 *
 * del-2.org listet auf der Club-Seite unter „Offizielle" nur Name, Rolle,
 * Nationalität und Foto — keinen Werdegang und keine Trainerstatistik. Für den
 * Lebenslauf wird deshalb die deutschsprachige Wikipedia gelesen (freie Lizenz,
 * Quellenangabe steht auf der Seite). Fehlt dort ein Artikel, gibt die Funktion
 * `null` zurück und die App sagt das offen — es wird nichts erfunden.
 */

const UA = 'Icehockey-App/1.0 (privates Projekt)';

export type TrainerInfo = {
  /** Name, wie er in der App steht. */
  name: string;
  /** Titel des Wikipedia-Artikels. */
  titel: string | null;
  /** Einleitungstext — Stationen und aktueller Verein stehen dort meist drin. */
  text: string | null;
  /** Link zum Artikel. */
  url: string | null;
  bild: string | null;
  quelle: string;
};

type Eintrag = { wert: TrainerInfo | null; zeit: number };

const CACHE = new Map<string, Eintrag>();
/** Ein Werdegang ändert sich nicht im Minutentakt. */
const HALTBAR_MS = 24 * 60 * 60 * 1000;

async function holeZusammenfassung(titel: string): Promise<TrainerInfo | null> {
  const url = `https://de.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(titel)}`;
  const antwort = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (!antwort.ok) return null;
  const d = (await antwort.json()) as {
    title?: string;
    extract?: string;
    type?: string;
    content_urls?: { desktop?: { page?: string } };
    thumbnail?: { source?: string };
  };
  if (d.type === 'disambiguation' || !d.extract) return null;
  return {
    name: '',
    titel: d.title ?? null,
    text: d.extract ?? null,
    url: d.content_urls?.desktop?.page ?? null,
    bild: d.thumbnail?.source ?? null,
    quelle: 'Wikipedia (de)',
  };
}

export async function ladeTrainer(name: string): Promise<TrainerInfo | null> {
  const sauber = name.trim().replace(/\s+/g, ' ');
  if (sauber.length < 3) return null;
  const schluessel = sauber.toLowerCase();
  const treffer = CACHE.get(schluessel);
  if (treffer && Date.now() - treffer.zeit < HALTBAR_MS) return treffer.wert;

  const basis = sauber.replace(/\s+/g, '_');
  /*
   * Mehrere Namensformen durchprobieren: Trainer sind teils als Spieler, teils
   * als Trainer geführt, manchmal ohne Zusatz.
   */
  const kandidaten = [
    basis,
    `${basis}_(Eishockeyspieler)`,
    `${basis}_(Eishockeytrainer)`,
    `${basis}_(Eishockey)`,
  ];

  let ergebnis: TrainerInfo | null = null;
  for (const kandidat of kandidaten) {
    try {
      const info = await holeZusammenfassung(kandidat);
      if (info) {
        ergebnis = { ...info, name: sauber };
        break;
      }
    } catch {
      // Netzfehler: nächsten Kandidaten versuchen, am Ende null zurückgeben.
    }
  }

  CACHE.set(schluessel, { wert: ergebnis, zeit: Date.now() });
  return ergebnis;
}
