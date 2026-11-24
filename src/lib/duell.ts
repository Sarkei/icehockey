/**
 * Kennzahlen für den Team-Vergleich (Duell-Seite).
 *
 * Alles wird aus den Daten berechnet, die die App ohnehin lädt: die
 * Tabellenzeile liefert Rang, Punkte und Tore, die Spiele liefern Siege,
 * Heim-/Auswärtsbilanz, Serie und die letzten Partien. Nichts wird geschätzt —
 * fehlt eine Grundlage, bleibt der Wert `null` und die Seite lässt die Zeile weg.
 */

import type { Spiel, TabellenZeile } from './api';

export type FormZeichen = 'S' | 'N' | 'U';

export type TeamBilanz = {
  name: string;
  kurz: string;
  logo: string | null;
  rang: number | null;
  punkte: number | null;
  spiele: number;
  siege: number;
  niederlagen: number;
  tore: number;
  gegentore: number;
  diff: number;
  toreProSpiel: number | null;
  gegentoreProSpiel: number | null;
  siegQuote: number | null;
  form: FormZeichen[];
  /** Letzte fünf beendete Spiele, neuestes zuerst. */
  letzte: Spiel[];
  serie: { art: 'S' | 'N'; laenge: number } | null;
  heim: { siege: number; spiele: number };
  auswaerts: { siege: number; spiele: number };
};

/** Tore aus Sicht des Vereins. */
export function toreAusSicht(spiel: Spiel, verein: string): { eigene: number | null; fremde: number | null } {
  const v = verein.toLowerCase();
  const istHeim = spiel.heim.name.toLowerCase().includes(v);
  const eigene = istHeim ? spiel.heimTore : spiel.gastTore;
  const fremde = istHeim ? spiel.gastTore : spiel.heimTore;
  return { eigene, fremde };
}

/** Gewonnen, verloren oder (bei Gleichstand) unentschieden. */
export function ergebnis(spiel: Spiel, verein: string): FormZeichen | null {
  const { eigene, fremde } = toreAusSicht(spiel, verein);
  if (eigene == null || fremde == null) return null;
  if (eigene > fremde) return 'S';
  if (eigene < fremde) return 'N';
  return 'U';
}

/** Die letzten `anzahl` beendeten Spiele eines Vereins, neuestes zuerst. */
export function letzteSpieleVon(spiele: Spiel[], verein: string, anzahl = 5): Spiel[] {
  const v = verein.toLowerCase();
  return spiele
    .filter(
      (s) =>
        s.beendet &&
        s.heimTore != null &&
        s.gastTore != null &&
        (s.heim.name.toLowerCase().includes(v) || s.gast.name.toLowerCase().includes(v)),
    )
    .slice()
    .sort((a, b) => {
      const da = a.datum ?? '';
      const db = b.datum ?? '';
      if (da !== db) return db.localeCompare(da);
      return (b.spieltag ?? 0) - (a.spieltag ?? 0);
    })
    .slice(0, anzahl);
}

/** Bilanz eines Vereins aus Tabelle und Spielplan. */
export function bilanz(
  verein: string,
  zeile: TabellenZeile | undefined,
  alleSpiele: Spiel[],
): TeamBilanz {
  const v = verein.toLowerCase();
  const eigene = alleSpiele.filter(
    (s) => s.heim.name.toLowerCase().includes(v) || s.gast.name.toLowerCase().includes(v),
  );
  const fertig = eigene.filter((s) => s.beendet && s.heimTore != null && s.gastTore != null);

  let siege = 0;
  let niederlagen = 0;
  let tore = 0;
  let gegentore = 0;
  const heim = { siege: 0, spiele: 0 };
  const auswaerts = { siege: 0, spiele: 0 };

  for (const s of fertig) {
    const { eigene: e, fremde: f } = toreAusSicht(s, verein);
    if (e == null || f == null) continue;
    tore += e;
    gegentore += f;
    const istHeim = s.heim.name.toLowerCase().includes(v);
    if (istHeim) heim.spiele += 1;
    else auswaerts.spiele += 1;
    if (e > f) {
      siege += 1;
      if (istHeim) heim.siege += 1;
      else auswaerts.siege += 1;
    } else if (e < f) {
      niederlagen += 1;
    }
  }

  const letzte = letzteSpieleVon(alleSpiele, verein, 5);
  const formAusSpielen: FormZeichen[] = letzte
    .map((s) => ergebnis(s, verein))
    .filter((x): x is FormZeichen => x !== null);
  /* Die Tabelle führt die Form autoritativ (auch OT-Niederlagen als N). */
  const formAusTabelle = (zeile?.form ?? '').split('').filter((b) => b === 'S' || b === 'N' || b === 'U') as FormZeichen[];
  const form = (formAusTabelle.length ? formAusTabelle : formAusSpielen).slice(0, 5);

  let serie: TeamBilanz['serie'] = null;
  for (const b of formAusSpielen) {
    if (b === 'U') break;
    if (!serie) serie = { art: b, laenge: 1 };
    else if (serie.art === b) serie.laenge += 1;
    else break;
  }

  const spieleAnzahl = zeile?.spiele ?? fertig.length;
  const punkte = zeile?.punkte ?? null;
  const toreGesamt = zeile?.tore ?? tore;
  const gegentoreGesamt = zeile?.gegentore ?? gegentore;

  return {
    name: verein,
    kurz: zeile?.kurz ?? '',
    logo: zeile?.logo ?? null,
    rang: zeile?.rang ?? null,
    punkte,
    spiele: spieleAnzahl,
    siege,
    niederlagen,
    tore: toreGesamt,
    gegentore: gegentoreGesamt,
    diff: zeile?.diff ?? toreGesamt - gegentoreGesamt,
    toreProSpiel: spieleAnzahl ? Math.round((toreGesamt / spieleAnzahl) * 100) / 100 : null,
    gegentoreProSpiel: spieleAnzahl ? Math.round((gegentoreGesamt / spieleAnzahl) * 100) / 100 : null,
    siegQuote: fertig.length ? Math.round((siege / fertig.length) * 100) : null,
    form,
    letzte,
    serie,
    heim,
    auswaerts,
  };
}

/** Beendete Spiele zwischen zwei Vereinen, neuestes zuerst. */
export function direktduelle(alleSpiele: Spiel[], a: string, b: string): Spiel[] {
  const na = a.toLowerCase();
  const nb = b.toLowerCase();
  return alleSpiele
    .filter((s) => {
      const h = s.heim.name.toLowerCase();
      const g = s.gast.name.toLowerCase();
      return (h.includes(na) && g.includes(nb)) || (h.includes(nb) && g.includes(na));
    })
    .slice()
    .sort((x, y) => String(y.datum ?? '').localeCompare(String(x.datum ?? '')));
}
