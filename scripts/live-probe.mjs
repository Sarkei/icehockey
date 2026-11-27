/**
 * Live-Simulation: prüft, wie die App auf ein laufendes Spiel reagiert.
 *
 * Kein Netzwerk, keine Änderung am System — nur die Logik:
 *  1. Wie erkennt der Scraper ein laufendes Spiel?
 *  2. Wann springt das 15-Sekunden-Polling an?
 *  3. Bleiben Tore, Drittel und Endstand in sich stimmig?
 */
const MINUTE = 60_000;

// --- 1. Live-Erkennung (aus server/del2.ts) -------------------------------
function istLive(statusRoh, heimTore, gastTore) {
  const beendet = /played|beendet|finished/i.test(statusRoh);
  const statusLive = /live|running|1st|2nd|3rd|period|drittel/i.test(statusRoh);
  if (!beendet && heimTore != null && gastTore != null) return true;
  return statusLive && heimTore != null && gastTore != null;
}

// --- 2. Polling-Fenster (aus server.ts) -----------------------------------
function pollt(s, jetzt) {
  if (s.live) return true;
  if (s.beendet) return false;
  if (!s.datum) return false;
  const beginn = new Date(`${s.datum}T${s.zeit ?? '19:30'}:00+01:00`).getTime();
  if (Number.isNaN(beginn)) return false;
  return jetzt >= beginn - 10 * MINUTE && jetzt <= beginn + 4 * 60 * MINUTE;
}

// --- 3. Drittel-Logik (aus server/spieldetail.ts) -------------------------
function drittelAusKopf(kopf, endHeim, endGast) {
  const drittel = [];
  for (const m of kopf.matchAll(/([123])\.\s+(\d{1,2}):(\d{1,2})(?:\s|$)/g)) {
    const h = Number(m[2]);
    const g = Number(m[3]);
    if (h > 19 || g > 19) continue;
    if (/^00$/.test(m[3]) && h > 0) continue;
    drittel[Number(m[1]) - 1] = { heim: h, gast: g };
  }
  const ot = kopf.match(/\bOT\s+(\d{1,2}):(\d{1,2})\b/i);
  if (ot) drittel.push({ heim: Number(ot[1]), gast: Number(ot[2]) });
  const so = kopf.match(/\b(?:PEN|PS|Penalty|SO)\s+(\d{1,2}):(\d{1,2})\b/i);
  if (so) drittel.push({ heim: Number(so[1]), gast: Number(so[2]) });

  const s = drittel.reduce((a, x) => a + (x?.heim ?? 0), 0);
  const g = drittel.reduce((a, x) => a + (x?.gast ?? 0), 0);
  if (endHeim != null && endGast != null && drittel.length && (s !== endHeim || g !== endGast)) return [];
  return drittel;
}

console.log('=== 1. Live-Erkennung');
const faelle = [
  ['Spiel steht bevor (keine Tore)', 'upcoming', null, null, false],
  ['Anpfiff, noch 0:0 im HTML', 'upcoming', null, null, false],
  ['Erstes Tor gefallen', 'upcoming', 1, 0, true],
  ['2. Drittel läuft', 'upcoming', 2, 1, true],
  ['Spiel beendet', 'played', 4, 3, false],
  ['Status "live" von der Quelle', 'live', 1, 1, true],
];
for (const [name, status, h, g, soll] of faelle) {
  const ist = istLive(status, h, g);
  console.log(`  ${name.padEnd(34)} -> ${String(ist).padEnd(5)} ${ist === soll ? 'OK' : 'FEHLER'}`);
}

console.log('\n=== 2. Polling-Fenster (Spiel 27.11. 19:30)');
const anpfiff = new Date('2026-11-27T19:30:00+01:00').getTime();
const zeiten = [
  ['15:00 (4,5 h vorher)', -270],
  ['19:15 (15 min vorher)', -15],
  ['19:22 (8 min vorher)', -8],
  ['19:30 Anpfiff', 0],
  ['20:15 (1. Pause)', 45],
  ['21:45 (3. Drittel)', 135],
  ['23:00 (nach Abpfiff)', 210],
  ['23:35 (über 4 h)', 245],
];
for (const [name, min] of zeiten) {
  const p = pollt({ datum: '2026-11-27', zeit: '19:30', live: false, beendet: false }, anpfiff + min * MINUTE);
  console.log(`  ${name.padEnd(26)} -> ${p ? 'pollt (15 s)' : 'aus'}`);
}

console.log('\n=== 3. Drittel: typische Verläufe');
const verlaeufe = [
  ['Normal 3:7', '1. 0:2 2. 2:2 3. 1:3', 3, 7],
  ['Zu-Null 4:0', '1. 1:0 2. 2:0 3. 1:0', 4, 0],
  ['Torlos 1. Drittel', '1. 0:0 2. 1:1 3. 2:1', 3, 2],
  ['Verlängerung 3:4', '1. 2:0 2. 1:1 3. 0:2 OT 0:1', 3, 4],
  ['Shootout 5:6', '1. 2:2 2. 2:1 3. 1:2 SO 0:1', 5, 6],
  ['Strafen im Kopf (Falle)', '1. 15:00 2. 17:00 3. 0:0', null, null],
];
for (const [name, kopf, eh, eg] of verlaeufe) {
  const d = drittelAusKopf(kopf, eh, eg);
  const s = d.reduce((a, x) => a + (x?.heim ?? 0), 0);
  const g = d.reduce((a, x) => a + (x?.gast ?? 0), 0);
  const passt = eh == null ? d.length === 0 : s === eh && g === eg;
  console.log(`  ${name.padEnd(26)} -> ${JSON.stringify(d)} ${passt ? 'OK' : 'FEHLER'}`);
}
