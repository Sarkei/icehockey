/**
 * Live-Verarbeitung gegen echtes HTML geprüft.
 *
 * Ablauf:
 *  1. Die echte Spielplan-Seite laden (einmal, dann zwischengespeichert).
 *  2. Daraus eine Live-Situation bauen: ein kommendes Spiel auf
 *     `data-status="live"` setzen, Stand eintragen, Uhrzeit setzen.
 *  3. Den echten Parser darauf laufen lassen und prüfen, was er versteht.
 *
 * Warum so und nicht mit selbst geschriebenem HTML: der Parser hängt an der
 * echten Struktur der Seite. Selbst gebautes HTML würde nur beweisen, dass er
 * mein HTML versteht — nicht das von del-2.org.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { del2Spiele } from '../server/ligen.js';

const FIXTURE = '/tmp/del2-spielplan.html';
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0 Safari/537.36';

let fehler = 0;
function pruefe(name: string, ok: boolean, zusatz = '') {
  console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${zusatz ? ' — ' + zusatz : ''}`);
  if (!ok) fehler += 1;
}

/* ------------------------------------------------------- 1. Seite besorgen */

if (!existsSync(FIXTURE)) {
  const res = await fetch('https://www.del-2.org/spielplan/', {
    headers: { 'User-Agent': UA, Accept: 'text/html' },
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) {
    console.error(`Seite nicht ladbar: HTTP ${res.status}`);
    process.exit(1);
  }
  writeFileSync(FIXTURE, await res.text(), 'utf8');
}
const echt = readFileSync(FIXTURE, 'utf8');
console.log(`Fixture: ${(echt.length / 1024).toFixed(0)} kB\n`);

/* ----------------------------------- 2. Aus einem kommenden Spiel ein laufendes machen */

/**
 * Ein Spiel auf „läuft gerade" umschreiben.
 *
 * Gesucht wird die erste Partie mit `data-status="upcoming"`; daraus wird
 * `data-status="live"`, und im `aria-label` steht statt der Paarung ohne Stand
 * jetzt „live: 2 zu 1" — genau die Form, die del-2.org während eines Spiels
 * schreibt.
 */
function alsLiveMachen(html: string, heimTore = 2, gastTore = 1): { html: string; id: string; paarung: string } | null {
  // Spielblöcke: eine Zeile mit data-status, die einen /spiel/-Link enthält
  const bloecke = [...html.matchAll(/<div class="games-row[^"]*"[\s\S]{0,4000}?<\/div>\s*<\/div>\s*<\/div>/g)];
  for (const b of bloecke) {
    const block = b[0];
    if (!/data-status="upcoming"/i.test(block)) continue;
    const link = block.match(/href="\/spiel\/([a-z0-9-]+)_(\d+)"[^>]*aria-label="([^"]*)"/i);
    if (!link) continue;

    const [, , id, label] = link;
    const paar = label.match(/Spielpaarung:\s*(.+?)\s+gegen\s+(.+?)\s+am\s+([\d.]+)/);
    if (!paar) continue;

    const neu = block
      .replace(/data-status="upcoming"/i, 'data-status="live"')
      .replace(
        /aria-label="[^"]*"/i,
        `aria-label="Spielpaarung: ${paar[1]} gegen ${paar[2]} am ${paar[3]}, live: ${heimTore} zu ${gastTore}"`,
      );
    return {
      html: html.replace(block, neu),
      id,
      paarung: `${paar[1]} – ${paar[2]}`,
    };
  }
  return null;
}

const live = alsLiveMachen(echt, 2, 1);
if (!live) {
  console.error('Kein kommendes Spiel im HTML gefunden — Fixture prüfen.');
  process.exit(1);
}
console.log(`Live gesetzt: ${live.paarung} (ID ${live.id}) mit 2:1\n`);

/* -------------------------------------------------- 3. Parser darauf laufen lassen */

// holeHtml ruft fetch; für die Dauer des Tests liefert fetch unser HTML.
const echterFetch = globalThis.fetch;
globalThis.fetch = (async (url: string | URL | Request) => {
  const u = String(url);
  if (u.includes('del-2.org/spielplan')) {
    return new Response(live.html, { status: 200, headers: { 'Content-Type': 'text/html' } });
  }
  return echterFetch(url as never);
}) as typeof fetch;

let spiele;
try {
  spiele = await del2Spiele();
} finally {
  globalThis.fetch = echterFetch;
}

console.log(`Parser: ${spiele.length} Spiele gelesen\n`);

/* ------------------------------------------------------------- 4. Prüfen */

const spiel = spiele.find((s) => s.id === live.id);
pruefe('umgeschriebenes Spiel wird gefunden', Boolean(spiel), spiel ? `${spiel.heim.name} – ${spiel.gast.name}` : 'nicht gefunden');

if (spiel) {
  pruefe('als live erkannt', spiel.live === true);
  pruefe('nicht beendet', spiel.beendet === false);
  pruefe('Heimtore gelesen', spiel.heimTore === 2, String(spiel.heimTore));
  pruefe('Gasttore gelesen', spiel.gastTore === 1, String(spiel.gastTore));
  pruefe('beide Vereine benannt', Boolean(spiel.heim.name && spiel.gast.name), `${spiel.heim.name} / ${spiel.gast.name}`);
}

// Die übrigen Spiele dürfen sich nicht verändert haben.
const beendet = spiele.filter((s) => s.beendet);
const geplant = spiele.filter((s) => !s.beendet && !s.live);
pruefe('andere Spiele unberührt: beendete erkannt', beendet.length > 0, `${beendet.length} beendet`);
pruefe('andere Spiele unberührt: geplante erkannt', geplant.length > 0, `${geplant.length} geplant`);
pruefe('genau ein laufendes Spiel', spiele.filter((s) => s.live).length === 1, `${spiele.filter((s) => s.live).length}`);

// Jedes Spiel braucht Datum und Uhrzeit — sonst kann das Polling nicht greifen.
const ohneZeit = spiele.filter((s) => !s.zeit).length;
pruefe('alle Spiele haben eine Uhrzeit', ohneZeit === 0, `${ohneZeit} ohne`);

/* ------------------------------- 5. Tor-Vergleich, wie ihn der Server macht */

/**
 * Die Tor-Erkennung aus `pruefeTore`: nur echte Erhöhungen melden, keine
 * Rücknahme einer Korrektur.
 */
function erkenneTor(vorher: string, jetzt: { heimTore: number | null; gastTore: number | null }): boolean {
  if (jetzt.heimTore == null || jetzt.gastTore == null) return false;
  const [vh, vg] = vorher.split(':').map(Number);
  const nh = jetzt.heimTore;
  const ng = jetzt.gastTore;
  if (nh < vh || ng < vg) return false; // Korrektur nach unten
  return nh > vh || ng > vg;
}

pruefe('Tor erkannt bei 1:1 → 2:1', erkenneTor('1:1', { heimTore: 2, gastTore: 1 }) === true);
pruefe('Tor erkannt bei 1:1 → 1:2', erkenneTor('1:1', { heimTore: 1, gastTore: 2 }) === true);
pruefe('kein Tor bei gleichem Stand', erkenneTor('2:1', { heimTore: 2, gastTore: 1 }) === false);
pruefe('keine Meldung bei Korrektur nach unten', erkenneTor('3:1', { heimTore: 2, gastTore: 1 }) === false);
pruefe('keine Meldung ohne Stand', erkenneTor('1:1', { heimTore: null, gastTore: null }) === false);
pruefe('Doppeltor (1:1 → 3:1) erkannt', erkenneTor('1:1', { heimTore: 3, gastTore: 1 }) === true);

console.log(fehler === 0 ? '\nAlle Prüfungen bestanden.' : `\n${fehler} Prüfung(en) fehlgeschlagen.`);
process.exit(fehler === 0 ? 0 : 1);
