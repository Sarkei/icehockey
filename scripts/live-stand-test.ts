/**
 * Live-Stand gegen die echte Quelle prüfen.
 *
 * Der Parser für Drittel und Spieluhr hängt an der Struktur von del-2.org
 * („1. Drittel (07:57)" in `game-hero-status`). Selbst geschriebenes HTML würde
 * nur beweisen, dass er mein HTML versteht — deshalb wird hier die echte
 * Spielplan-Seite geladen und die laufenden Partien damit geprüft.
 *
 * Aufruf (ohne tsx, per esbuild gebündelt):
 *
 *   node_modules/.bin/esbuild scripts/live-stand-test.ts --bundle \
 *     --platform=node --format=esm --outfile=/tmp/live-stand.mjs
 *   node /tmp/live-stand.mjs
 *
 * Laufen gerade keine Spiele, endet der Test mit Hinweis und Rückgabewert 0 —
 * ein fehlendes Spiel ist kein Fehler im Code.
 */
import { del2Spiele } from '../server/ligen.js';
import { ladeLiveStand } from '../server/livestand.js';

let fehler = 0;
function pruefe(name: string, ok: boolean, zusatz = ''): void {
  console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${zusatz ? ' — ' + zusatz : ''}`);
  if (!ok) fehler += 1;
}

const spiele = await del2Spiele();
const laufend = spiele.filter((s) => s.live && s.heimTore != null && s.gastTore != null);
console.log(`Spielplan: ${spiele.length} Spiele, davon ${laufend.length} live\n`);

if (laufend.length === 0) {
  console.log('Kein laufendes Spiel — Parser nicht prüfbar. Später erneut laufen lassen.');
  process.exit(0);
}

for (const spiel of laufend.slice(0, 4)) {
  const stand = await ladeLiveStand('del2', spiel);
  const name = `${spiel.heim.kurz || spiel.heim.name} – ${spiel.gast.kurz || spiel.gast.name}`;
  pruefe(`${name}: Antwort vorhanden`, stand != null);
  if (!stand) continue;

  const drittelOk = stand.drittel == null || (stand.drittel >= 1 && stand.drittel <= 5);
  pruefe(`${name}: Drittel plausibel`, drittelOk, `Drittel ${stand.drittel}`);

  const uhrOk =
    stand.uhrSekunden == null ||
    (stand.uhrSekunden >= 0 && stand.uhrSekunden <= (stand.dauerSekunden ?? 1200));
  pruefe(
    `${name}: Spieluhr plausibel`,
    uhrOk,
    `verstrichen ${stand.uhrSekunden} s von ${stand.dauerSekunden} s`,
  );

  const wann = Date.parse(stand.abgerufen);
  pruefe(
    `${name}: Abrufzeit lesbar und frisch`,
    Number.isFinite(wann) && Date.now() - wann < 60_000,
    stand.abgerufen,
  );

  /* DEL2 veröffentlicht Torschüsse erst nach dem Abpfiff — hier bewusst null. */
  const schuesseOk = stand.schuesseHeim == null || stand.schuesseHeim >= 0;
  pruefe(`${name}: Schüsse nicht negativ`, schuesseOk);
}

console.log(fehler === 0 ? '\nLive-Parser sauber.' : `\n${fehler} Prüfungen fehlgeschlagen.`);
process.exit(fehler === 0 ? 0 : 1);
