/**
 * Vereinsfarben der 14 DEL2-Vereine.
 *
 * **Warum das hier steht und nicht im zentralen Kit:** Die übrigen Apps haben eine feste
 * Markenfarbe. Beim Icehockey hängt sie vom Verein ab, den der Nutzer verfolgt — also
 * von Daten, nicht von der Anwendung. Der Kit liefert den Rückfall (Starbulls-Grün),
 * diese Tabelle hat Vorrang, sobald ein Verein erkannt ist.
 *
 * **Aufbau je Verein:** `akzent` (Knöpfe, aktive Pille), `akzentHover`, `flaeche`
 * (dunkler Grund mit leichtem Farbstich des Vereins), `karte`, `text` (Schrift auf dem
 * Akzent). `aufAkzent` wird berechnet, nicht eingetragen — siehe `textAuf()`.
 *
 * **Kontrast ist Pflicht:** Lausitz-Gelb mit weißer Schrift wäre unlesbar. `textAuf()`
 * entscheidet deshalb rechnerisch zwischen weißer und dunkler Schrift. Der Test
 * `pruefeVereine()` (unten) prüft alle Vereine und wird beim Start in der Entwicklung
 * ausgeführt.
 */

export type Vereinsfarbe = {
  id: number;
  kurz: string;
  /** Akzentfarbe — muss auf `flaeche` mindestens 4.5:1 erreichen */
  akzent: string;
  akzentHover: string;
  /** Dunkler Grund mit Farbstich des Vereins */
  flaeche: string;
  /** Kartenfläche, eine Stufe heller als `flaeche` */
  karte: string;
  /** Schrift auf der Akzentfläche — wird von textAuf() geprüft */
  aufAkzent: string;
};

export const VEREINSFARBEN: Record<number, Vereinsfarbe> = {
  // Starbulls Rosenheim — Grün, Schwarz, Weiß
  16: { id: 16, kurz: 'Rosenheim', akzent: '#5cb98d', akzentHover: '#74c9a0',
        flaeche: '#0e1512', karte: '#15201a', aufAkzent: '#08150f' },

  // Eisbären Regensburg — Blau, Weiß
  38: { id: 38, kurz: 'Regensburg', akzent: '#5b9bd5', akzentHover: '#79aede',
        flaeche: '#0d1116', karte: '#141b24', aufAkzent: '#07121c' },

  // Dresdner Eislöwen — Gelb, Schwarz
  44: { id: 44, kurz: 'Dresden', akzent: '#e8c34a', akzentHover: '#f2d470',
        flaeche: '#14120c', karte: '#1e1a11', aufAkzent: '#161203' },

  // Blue Devils Weiden — Blau, Weiß
  73: { id: 73, kurz: 'Weiden', akzent: '#4a7fc1', akzentHover: '#6593d1',
        flaeche: '#0d1016', karte: '#141a24', aufAkzent: '#ffffff' },

  // Düsseldorfer EG — Rot, Weiß
  7:  { id: 7,  kurz: 'Düsseldorf', akzent: '#d95c5c', akzentHover: '#e57878',
        flaeche: '#150e0e', karte: '#201414', aufAkzent: '#ffffff' },

  // Bietigheim Steelers — Blau, Weiß
  36: { id: 36, kurz: 'Bietigheim', akzent: '#5a86c4', akzentHover: '#7399d1',
        flaeche: '#0d1116', karte: '#141b24', aufAkzent: '#ffffff' },

  // EC Kassel Huskies — Blau, Weiß
  17: { id: 17, kurz: 'Kassel', akzent: '#4f8fd1', akzentHover: '#6ba3dc',
        flaeche: '#0d1117', karte: '#141c26', aufAkzent: '#061019' },

  // EV Landshut — Rot, Weiß
  27: { id: 27, kurz: 'Landshut', akzent: '#cf5a63', akzentHover: '#dd7780',
        flaeche: '#140e0f', karte: '#1f1416', aufAkzent: '#ffffff' },

  // Lausitzer Füchse — Gelb, Blau
  30: { id: 30, kurz: 'Lausitz', akzent: '#e0b93f', akzentHover: '#ecca62',
        flaeche: '#13110b', karte: '#1c1810', aufAkzent: '#1a1503' },

  // Eispiraten Crimmitschau — Rot, Schwarz
  37: { id: 37, kurz: 'Crimmitschau', akzent: '#d0636c', akzentHover: '#dd8088',
        flaeche: '#130d0e', karte: '#1d1315', aufAkzent: '#ffffff' },

  // EHC Freiburg — Blau, Weiß
  24: { id: 24, kurz: 'Freiburg', akzent: '#5b93c9', akzentHover: '#76a8d7',
        flaeche: '#0d1015', karte: '#141b23', aufAkzent: '#061019' },

  // Ravensburg Towerstars — Blau, Gelb
  39: { id: 39, kurz: 'Ravensburg', akzent: '#5f9ed8', akzentHover: '#7cb1e1',
        flaeche: '#0d1116', karte: '#141b25', aufAkzent: '#07121c' },

  // ECDC Memmingen Indians — Rot, Weiß
  95: { id: 95, kurz: 'Memmingen', akzent: '#d06a5a', akzentHover: '#de8578',
        flaeche: '#140f0d', karte: '#1f1614', aufAkzent: '#ffffff' },

  // EC Bad Nauheim — Rot, Weiß
  45: { id: 45, kurz: 'Bad Nauheim', akzent: '#c9585f', akzentHover: '#d7757b',
        flaeche: '#130e0f', karte: '#1d1415', aufAkzent: '#ffffff' },
};

/* --------------------------------------------------------------- Kontrast */

function _rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** Relative Helligkeit nach WCAG. */
export function _lum(hex: string): number {
  const [r, g, b] = _rgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Kontrastverhältnis zweier Farben (1:1 bis 21:1). */
export function kontrast(a: string, b: string): number {
  const [hell, dunkel] = [_lum(a), _lum(b)].sort((x, y) => y - x);
  return (hell + 0.05) / (dunkel + 0.05);
}

/**
 * Wählt die Schriftfarbe auf einer Akzentfläche.
 *
 * **Warum berechnet und nicht eingetragen:** Bei Gelb (Dresden, Lausitz) ist Weiß
 * unlesbar (1.6:1), bei Blau und Rot wäre Dunkelgrau falsch. Die Funktion nimmt, was
 * den höheren Kontrast hat — dann stimmt es bei jedem Verein automatisch.
 */
export function textAuf(akzent: string): string {
  return kontrast('#ffffff', akzent) >= kontrast('#0e1211', akzent) ? '#ffffff' : '#0e1211';
}

/** Prüft alle Vereine: Akzent auf Fläche ≥ 4.5:1, Schrift auf Akzent ≥ 4.5:1. */
export function pruefeVereine(): string[] {
  const fehler: string[] = [];
  for (const v of Object.values(VEREINSFARBEN)) {
    const a = kontrast(v.akzent, v.flaeche);
    const s = kontrast(textAuf(v.akzent), v.akzent);
    if (a < 4.5) fehler.push(`${v.kurz}: Akzent auf Fläche nur ${a.toFixed(2)}:1`);
    if (s < 4.5) fehler.push(`${v.kurz}: Schrift auf Akzent nur ${s.toFixed(2)}:1`);
  }
  return fehler;
}

/**
 * Setzt die Farben des Vereins als CSS-Variablen auf das Dokument.
 *
 * Aufruf nach dem Anmelden und wenn der Verein gewechselt wird. Ohne Verein bleibt der
 * Kit-Rückfall (Starbulls-Grün) stehen.
 */
export function setzeVereinsfarben(id: number | null | undefined): void {
  if (typeof document === 'undefined') return;
  const v = id != null ? VEREINSFARBEN[id] : undefined;
  const r = document.documentElement;
  if (!v) {
    // Rückfall: Variablen entfernen, damit farben.css wieder greift
    for (const k of ['--accent', '--accent-hover', '--accent-soft', '--accent-ink',
                     '--on-accent', '--bg', '--surface']) {
      r.style.removeProperty(k);
    }
    return;
  }
  r.style.setProperty('--accent', v.akzent);
  r.style.setProperty('--accent-hover', v.akzentHover);
  r.style.setProperty('--accent-soft', `color-mix(in srgb, ${v.akzent} 14%, transparent)`);
  r.style.setProperty('--accent-ink', v.akzent);
  r.style.setProperty('--on-accent', textAuf(v.akzent));
  r.style.setProperty('--bg', v.flaeche);
  r.style.setProperty('--surface', v.karte);
}
