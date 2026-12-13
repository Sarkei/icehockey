/**
 * Selbsttest der Gestaltungsschicht — läuft ohne Abhängigkeiten in Node.
 *
 * Prüft die Regeln, die beim Umbau teuer geworden sind:
 *   1. Keine Hex-Farben in Komponenten (alles über var(--…)).
 *   2. Keine Reste der alten Rahmen-Klassen.
 *   3. Die Schicht-Dateien existieren und setzen die Pflicht-Tokens.
 *   4. Inter wird selbst gehostet, nicht von Google geladen.
 *
 * Aufruf: `npm test` (oder `node scripts/design-selbsttest.mjs`).
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const WURZEL = new URL('..', import.meta.url).pathname;
const fehler = [];
const geprueft = [];

function dateien(pfad) {
  return readdirSync(pfad).flatMap((name) => {
    const voll = join(pfad, name);
    return statSync(voll).isDirectory() ? dateien(voll) : [voll];
  });
}

const tsx = dateien(join(WURZEL, 'src')).filter((f) => f.endsWith('.tsx') || f.endsWith('.ts'));

// 1. Hex in Komponenten — Ausnahme: Vereinsfarben-Tabelle (Daten, keine Gestaltung).
const hexAusnahmen = [/vereinsfarben\.ts$/, /Eislinien\.tsx$/];
for (const datei of tsx) {
  if (hexAusnahmen.some((r) => r.test(datei))) continue;
  const text = readFileSync(datei, 'utf8');
  const treffer = text.match(/#[0-9a-fA-F]{6}\b/g);
  if (treffer) fehler.push(`Hex-Farbe in ${datei.replace(WURZEL, '')}: ${treffer.join(', ')}`);
}
geprueft.push('keine Hex-Farben in Komponenten');

// 2. Alte Rahmen-Klassen dürfen nicht zurückkommen.
const alt = ['app-hero', 'app-badge__dot', 'app-section-title', 'app-table '];
for (const datei of tsx) {
  const text = readFileSync(datei, 'utf8');
  for (const name of alt) {
    if (text.includes(name)) fehler.push(`alte Klasse "${name}" in ${datei.replace(WURZEL, '')}`);
  }
}
geprueft.push('keine alten Rahmen-Klassen');

// 3. Tokens und Kit vorhanden, Pflicht-Tokens gesetzt.
const tokens = readFileSync(join(WURZEL, 'src/styles/tokens.css'), 'utf8');
for (const token of ['--bg', '--surface', '--ink', '--accent', '--verein', '--line', '--radius', '--ziel']) {
  if (!tokens.includes(`${token}:`)) fehler.push(`Token ${token} fehlt in tokens.css`);
}
const kit = readFileSync(join(WURZEL, 'src/styles/kit.css'), 'utf8');
for (const klasse of ['.app-tabbar', '.app-rail', '.app-card', '.app-tabelle', '.held', '.skelett']) {
  if (!kit.includes(klasse)) fehler.push(`Baustein ${klasse} fehlt in kit.css`);
}
if (!kit.includes('env(safe-area-inset-bottom')) fehler.push('Safe-Area in kit.css fehlt');
if (!`${kit}${tokens}`.includes('prefers-reduced-motion')) fehler.push('prefers-reduced-motion fehlt');
geprueft.push('Schicht vollständig');

// 4. Schrift lokal, kein Google-Import.
for (const datei of [...tsx, join(WURZEL, 'src/styles/tokens.css'), join(WURZEL, 'src/styles/kit.css')]) {
  const text = readFileSync(datei, 'utf8');
  if (/fonts\.googleapis\.com/.test(text)) fehler.push(`Google-Fonts-Import in ${datei.replace(WURZEL, '')}`);
}
/* Die Quelle trägt einen Versionsstempel (`?v=3`), damit Cloudflare nach einem
   Schriftschnitt die neue Datei holt — geprüft wird deshalb nur der Pfad. */
if (!tokens.includes("url('/fonts/InterVariable.woff2")) fehler.push('Inter wird nicht selbst gehostet');
geprueft.push('Inter selbst gehostet');

// 5. Sitzung wird am Statuscode erkannt, nicht am Antworttext.
//    Der Server schickt „Bitte anmelden." — wer auf „nicht angemeldet" rät,
//    lässt den Nutzer auf einem Fehlerbildschirm sitzen.
for (const datei of tsx) {
  const text = readFileSync(datei, 'utf8');
  if (/\/401\|/.test(text) || /abgelaufen\|ungültig/i.test(text)) {
    fehler.push(`Ablehnung am Text geraten in ${datei.replace(WURZEL, '')}`);
  }
}
const apiQuelle = readFileSync(join(WURZEL, 'src/lib/api.ts'), 'utf8');
if (!apiQuelle.includes('export class ApiFehler')) fehler.push('ApiFehler fehlt in lib/api.ts');
if (!apiQuelle.includes('istAbmeldung')) fehler.push('ApiFehler.istAbmeldung fehlt');
geprueft.push('Sitzung über Statuscode erkannt');

for (const p of geprueft) console.log(`ok  ${p}`);
if (fehler.length) {
  console.error('\nFehler:');
  for (const f of fehler) console.error(` - ${f}`);
  process.exit(1);
}
console.log('\nGestaltungsschicht sauber.');
