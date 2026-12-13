/**
 * Spielerstats aus der Boxscore-Seite — ohne Netz geprüft.
 *
 * Anlass: Die Boxscore-Seite liefert je Team Tore, Assists, +/−, Bullys,
 * Schüsse, Eiszeit und Strafen. Die App hat sie geholt und weggeworfen
 * (alter `parseBoxscore` schrieb nur „T x · A y · P z" in ein Behelfsfeld).
 * Die Ausschnitte unten sind echte Blöcke der Seite 8637 vom 13.12.2026,
 * inklusive der Kopfzelle mit HTML im `title`-Attribut — genau daran wäre
 * ein naiver Tag-Treffer gescheitert.
 *
 * Aufruf: `npm run test:stats` (bündelt vorher nach tmp/).
 */
import { parseSpielerstats } from '../tmp/spielerstats.mjs';

let fehler = 0;
function pruefe(name, ok, zusatz = '') {
  console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${zusatz ? ' — ' + zusatz : ''}`);
  if (!ok) fehler += 1;
}

const FELD_KOPF = `<thead><tr><th class="text-center" title="(Spielernummer) | <strong>X</strong> = keine Lizenz (aktuelle Saison)">Nr</th><th class="text-start" title="Name des Spielers">Spieler</th><th class="text-center" title="Position/Lizenz des Spieler">Pos</th><th class="text-center" title="Aufstellung / Line">L</th><th class="text-center" title="Tore">T</th><th class="text-center" title="Assists">A</th><th class="text-center" title="Punkte">P</th><th class="text-center" title="Plus/Minus">+/-</th><th class="text-center" title="Bullies gewonnen">FOW</th><th class="text-center" title="Bullies verloren">FOL</th><th class="text-center" title="Schüsse aufs Tor">SOG</th><th class="text-center" title="geblockte Schüsse des Gegners">SB</th><th class="text-center" title="Zeit auf dem Eis">TOI</th><th class="text-center" title="Wechsel">Shifts</th><th class="text-center" title="Strafen">PIM</th></tr></thead>`;

const TOR_KOPF = `<thead><tr><th class="text-center" title="(Spielernummer) | <strong>X</strong> = keine Lizenz (aktuelle Saison)">Nr</th><th class="text-start" title="Name des Torh&uuml;ter">Torh&uuml;ter</th><th class="text-center" title="Minuten im Tor">MIP</th><th class="text-center" title="Schüsse aufs Tor">SOG</th><th class="text-center" title="Schüsse gehalten">SV</th><th class="text-center" title="erhaltene Tore">GA</th><th class="text-center" title="Schüsse gehalten Durchschnitt">SV%</th></tr></thead>`;

const zeile = (nr, name, slug, rest) =>
  `<tr><td class="text-center">${nr}</td><td class="text-start"><a title="${name}" href="/spieler/${slug}"><span class="player-name-full">${name}</span><span class="player-name-short">${name.split(' ')[0][0]}. ${name.split(' ').slice(1).join(' ')}</span></a></td>${rest}</tr>`;

const zelle = (v) => `<td class="text-center">${v}</td>`;

/* Heim: Feldspieler + Goalies, wie auf der Seite. */
const HEIM_FELD = [
  /* Nr, Pos, L, T, A, P, +/-, FOW, FOL, SOG, SB, TOI, Shifts, PIM */
  zeile(18, 'Harrison Blaisdell', 'harrison-blaisdell_6644',
    zelle('F') + zelle(1) + zelle(0) + zelle(2) + zelle(2) + zelle('-3') + zelle(11) + zelle(6) + zelle(1) + zelle(0) + zelle('18:42') + zelle(24) + zelle(2)),
  zeile(9, 'Jordan Knackstedt', 'jordan-knackstedt_3085',
    zelle('F') + zelle(1) + zelle(1) + zelle(0) + zelle(1) + zelle('-3') + zelle(3) + zelle(4) + zelle(0) + zelle(1) + zelle('19:05') + zelle(26) + zelle(0)),
  /* Laufende Partie: Eiszeit steht bei 00:00. */
  zeile(92, 'Brayden Tracey', 'brayden-tracey_7424',
    zelle('F') + zelle(1) + zelle(0) + zelle(0) + zelle(0) + zelle('-2') + zelle(0) + zelle(0) + zelle(2) + zelle(0) + zelle('00:00') + zelle(0) + zelle(0)),
];

const HEIM_TOR = [
  zeile(38, 'Kristian Hufsky', 'kristian-hufsky_5226',
    zelle('36:39') + zelle(18) + zelle(13) + zelle(5) + zelle('72.22%')),
];

const GAST_FELD = [
  zeile(7, 'Cameron Brace', 'cameron-brace_4471',
    zelle('F') + zelle(1) + zelle(1) + zelle(0) + zelle(1) + zelle('+1') + zelle(8) + zelle(5) + zelle(3) + zelle(0) + zelle('17:11') + zelle(21) + zelle(0)),
];

const SEITE = `
<div class="tab-pane show active" id="boxscore-home" role="tabpanel">
  <section class="boxscore-table-section">
    <h3 class="boxscore-table-title">Feldspieler</h3>
    <table id="tabelle" class="table">${FELD_KOPF}<tbody>${HEIM_FELD.join('')}</tbody><tfoot></tfoot></table>
  </section>
  <section class="boxscore-table-section">
    <h3 class="boxscore-table-title">Goalies</h3>
    <table class="table">${TOR_KOPF}<tbody>${HEIM_TOR.join('')}</tbody></table>
  </section>
</div>
<div class="tab-pane" id="boxscore-away" role="tabpanel">
  <section class="boxscore-table-section">
    <h3 class="boxscore-table-title">Feldspieler</h3>
    <table class="table">${FELD_KOPF}<tbody>${GAST_FELD.join('')}</tbody></table>
  </section>
</div>`;

const stats = parseSpielerstats(SEITE);
const heim = stats.find((s) => s.team === 'heim');
const gast = stats.find((s) => s.team === 'gast');

pruefe('beide Teams erkannt', stats.length === 2, `${stats.length}`);
pruefe('Heim: drei Feldspieler', heim?.feld.length === 3, `${heim?.feld.length}`);
pruefe('Heim: ein Torhüter', heim?.torhueter.length === 1, `${heim?.torhueter.length}`);
pruefe('Gast: ein Feldspieler', gast?.feld.length === 1, `${gast?.feld.length}`);

const blaisdell = heim?.feld.find((s) => s.nummer === '18');
pruefe('Name ohne Doppelung', blaisdell?.name === 'Harrison Blaisdell', blaisdell?.name);
pruefe('Spieler-Slug ohne Pfad', blaisdell?.slug === 'harrison-blaisdell_6644', blaisdell?.slug);
pruefe('Punkte = T + A', blaisdell?.punkte === 2 && blaisdell?.tore === 0 && blaisdell?.assists === 2);
pruefe('Plus/Minus negativ', blaisdell?.plusMinus === -3, String(blaisdell?.plusMinus));
pruefe('Bullys 11/6', blaisdell?.bullysGewonnen === 11 && blaisdell?.bullysVerloren === 6);
pruefe('Schüsse 1', blaisdell?.schuesse === 1);
pruefe('Eiszeit als Text', blaisdell?.eiszeit === '18:42', blaisdell?.eiszeit);
pruefe('Wechsel 24', blaisdell?.wechsel === 24);
pruefe('keine Fangquote beim Feldspieler', blaisdell?.fangquote === null);

const tracey = heim?.feld.find((s) => s.nummer === '92');
pruefe('laufende Partie: Eiszeit 00:00 bleibt stehen', tracey?.eiszeit === '00:00', tracey?.eiszeit);

const hufsky = heim?.torhueter[0];
pruefe('Torhüter: Fangquote', hufsky?.fangquote === '72.22%', hufsky?.fangquote);
pruefe('Torhüter: Schüsse gegen', hufsky?.schuesseGegen === 18, String(hufsky?.schuesseGegen));
pruefe('Torhüter: gehalten 13, Gegentore 5', hufsky?.gehalten === 13 && hufsky?.gegentore === 5);
pruefe('Torhüter: Eiszeit aus MIP', hufsky?.eiszeit === '36:39', hufsky?.eiszeit);
pruefe('Torhüter: keine Tore', hufsky?.tore === null);

pruefe('Sortierung nach Punkten', heim?.feld[0].nummer === '18', heim?.feld.map((s) => s.nummer).join(','));
pruefe('leere Seite liefert nichts', parseSpielerstats('').length === 0);

if (fehler) {
  console.log(`\n${fehler} Prüfung(en) fehlgeschlagen`);
  process.exit(1);
}
console.log('\nAlle Prüfungen grün');
