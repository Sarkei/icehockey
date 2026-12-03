/**
 * Prüft die Saison-Spielpläne gegen die echten Quellen.
 *
 * Ohne Datenbank, ohne Browser: es wird nur geladen und gezählt, was für den
 * Kalender gebraucht wird. Aufruf: `node pruef-saison.mjs`
 */
import { saisonSpiele } from '../server/saison.js';
import { spieleFuer } from '../server/ligen.js';

const faelle = [
  { liga: 'del2', verein: 'Starbulls Rosenheim', kurz: 'SBR' },
  { liga: 'del2', verein: 'EC Kassel Huskies', kurz: 'ECK' },
  { liga: 'del', verein: 'Adler Mannheim', kurz: 'ADL' },
  { liga: 'del', verein: 'Eisbären Berlin', kurz: 'EIS' },
  { liga: 'nhl', verein: 'Toronto Maple Leafs', kurz: 'TOR' },
  { liga: 'nhl', verein: 'Carolina Hurricanes', kurz: 'CAR' },
];

let fehler = 0;
for (const f of faelle) {
  const spiele = await saisonSpiele(f.liga, f.verein, f.kurz, () => spieleFuer(f.liga as never));
  const mitDatum = spiele.filter((s) => s.datum).length;
  /*
   * Vergangene Spiele tragen auf penny-del.org keine Uhrzeit — für einen
   * Kalendereintrag in der Vergangenheit ist das unerheblich, der Bau nimmt
   * dann 19:30 an. Entscheidend ist, dass jedes künftige Spiel eine Zeit hat.
   */
  const heute = new Date().toISOString().slice(0, 10);
  const ohneZeitKuenftig = spiele.filter((s) => s.datum && s.datum >= heute && !s.zeit).length;
  const eigen = spiele.filter(
    (s) =>
      s.heim.name.toLowerCase().includes(f.verein.toLowerCase()) ||
      s.gast.name.toLowerCase().includes(f.verein.toLowerCase()) ||
      s.heim.kurz === f.kurz ||
      s.gast.kurz === f.kurz,
  ).length;
  const erste = spiele[0];
  const letzte = spiele[spiele.length - 1];
  const ok = spiele.length >= 20 && mitDatum === spiele.length && ohneZeitKuenftig === 0;
  if (!ok) fehler += 1;
  console.log(
    `${ok ? 'OK  ' : 'FEHL'} ${f.liga.padEnd(4)} ${f.verein.padEnd(24)} ` +
      `${String(spiele.length).padStart(3)} Spiele, ${mitDatum} mit Datum, ` +
      `${ohneZeitKuenftig} künftige ohne Zeit, ${eigen} eigene` +
      (erste ? ` | ${erste.datum} ${erste.zeit} ${erste.heim.kurz}-${erste.gast.kurz}` : '') +
      (letzte ? ` … ${letzte.datum}` : ''),
  );
}
console.log(fehler === 0 ? '\nAlle Ligen liefern vollständige Spielpläne.' : `\n${fehler} Fall/Fälle fehlerhaft.`);
process.exit(fehler ? 1 : 0);
