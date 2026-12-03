/**
 * Erzeugt aus den echten Quellen eine ICS-Datei — zum Prüfen und Anschauen.
 *
 * Aufruf: `node e2e.mjs <liga> <verein> <kurz> <ausgabe.ics>`
 */
import { writeFileSync } from 'node:fs';
import { saisonSpiele } from '../server/saison.js';
import { spieleFuer } from '../server/ligen.js';
import { baueIcs, spieleFuerVerein } from '../server/kalender.js';

const [liga, verein, kurz, ziel] = process.argv.slice(2);
const alle = await saisonSpiele(liga, verein, kurz, () => spieleFuer(liga));
const eigene = spieleFuerVerein(alle, kurz ? [verein, kurz] : [verein]);

const ics = baueIcs({
  verein,
  liga,
  spiele: eigene,
  optionen: { heimspieleNur: false, ergebnisImTitel: true, erinnerungMinuten: 60 },
  appBasis: 'https://eishockey.nas-timgreen.com',
  abDatum: new Date('2026-07-01T00:00:00Z'),
  stand: new Date(),
});

writeFileSync(ziel, ics, 'utf8');
console.log(`${eigene.length} Spiele → ${ziel} (${Buffer.byteLength(ics)} Bytes)`);
