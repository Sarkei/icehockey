/**
 * Bildprüfung: rendert die gebaute App in Chromium und legt Screenshots ab.
 *
 * Läuft im Playwright-Container, nicht auf dem NAS — dort gibt es keinen
 * Browser. Aufruf (Beispiel):
 *
 *   docker run --rm --network ice-pruef -v "$PWD:/app" -v ice_pw:/pw -w /pw \
 *     -e NODE_PATH=/pw/node_modules mcr.microsoft.com/playwright:v1.52.0-jammy \
 *     node /app/scripts/bildpruefung.mjs http://ice-test:3000 /app/tmp/bilder
 *
 * Prüft nebenbei: keine `pageerror`, keine `console.error` (außer erwartbaren),
 * und dass jede Seite wirklich Inhalt hat (Screenshot != leer).
 */

import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const BASE = process.argv[2] ?? 'http://ice-test:3000';
const ZIEL = process.argv[3] ?? '/app/tmp/bilder';

const SEITEN = [
  { pfad: '/', name: 'start' },
  { pfad: '/tabelle', name: 'tabelle' },
  { pfad: '/spiele', name: 'spiele' },
  { pfad: '/news', name: 'news' },
  { pfad: '/einstellungen', name: 'profil' },
];

/** Unterseiten aus echten Daten ableiten, damit sie nicht 404 zeigen. */
async function unterseiten() {
  const raus = [];
  try {
    const t = await (await fetch(`${BASE}/api/del2/tabelle`)).json();
    const verein = t.zeilen?.[3]?.team;
    if (verein) raus.push({ pfad: `/verein/${encodeURIComponent(verein)}`, name: 'verein' });

    const s = await (await fetch(`${BASE}/api/del2/spiele`)).json();
    const beendet = (s.spiele ?? []).find((x) => x.beendet && x.heimTore != null);
    if (beendet) {
      raus.push({
        pfad: `/spiel/${beendet.id}?heim=${encodeURIComponent(beendet.heim.name)}&gast=${encodeURIComponent(beendet.gast.name)}`,
        name: 'spiel',
      });
      raus.push({
        pfad: `/duell/${encodeURIComponent(beendet.heim.name)}/${encodeURIComponent(beendet.gast.name)}`,
        name: 'duell',
      });
    }

    const k = await (await fetch(`${BASE}/api/del2/club/16`)).json();
    const spieler = [...(k.kader?.stuermer ?? []), ...(k.kader?.verteidiger ?? [])].find((x) => x.slug);
    if (spieler) raus.push({ pfad: `/spieler/${spieler.slug}`, name: 'spieler' });
  } catch (e) {
    console.warn('Unterseiten nicht ermittelbar:', e.message);
  }
  return raus;
}

async function konto() {
  const r = await fetch(`${BASE}/api/konto/registrieren`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: `pruef-${Date.now()}@example.invalid`,
      passwort: 'pruefzwecke-123',
      name: 'Prüf',
    }),
  });
  if (!r.ok) throw new Error(`Registrieren fehlgeschlagen: ${r.status} ${await r.text()}`);
  return (await r.json()).token;
}

async function main() {
  await mkdir(ZIEL, { recursive: true });
  const token = await konto();
  const extra = await unterseiten();
  const alle = [...SEITEN, ...extra];
  const browser = await chromium.launch();
  const meldungen = [];

  for (const geraet of [
    { breite: 390, hoehe: 844, name: '390' },
    { breite: 1440, hoehe: 900, name: '1440' },
  ]) {
    const ctx = await browser.newContext({
      viewport: { width: geraet.breite, height: geraet.hoehe },
      deviceScaleFactor: 2,
      isMobile: geraet.breite < 600,
      hasTouch: geraet.breite < 600,
    });

    for (const thema of ['dark', 'light']) {
      const page = await ctx.newPage();
      page.on('pageerror', (e) => meldungen.push(`[${geraet.name}/${thema}] pageerror: ${e.message}`));
      page.on('console', (m) => {
        if (m.type() === 'error') meldungen.push(`[${geraet.name}/${thema}] console: ${m.text()}`);
      });

      await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(([t, th]) => {
        localStorage.setItem('icehockey.token', t);
        localStorage.setItem('icehockey.theme', th);
      }, [token, thema]);
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForTimeout(500);

      for (const s of alle) {
        await page.goto(`${BASE}/#${s.pfad}`, { waitUntil: 'networkidle' });
        await page.waitForTimeout(s.pfad.includes('?') || s.name === 'duell' || s.name === 'verein' || s.name === 'spieler' ? 3500 : 800);
        const datei = `${ZIEL}/${s.name}-${geraet.name}-${thema}.png`;
        await page.screenshot({ path: datei, fullPage: true });
        const text = await page.evaluate(() => document.body.innerText.trim().length);
        if (text < 40) meldungen.push(`[${geraet.name}/${thema}] ${s.pfad}: fast leer (${text} Zeichen)`);
      }
      await page.close();
    }
    await ctx.close();
  }

  await browser.close();
  if (meldungen.length) {
    console.log('MELDUNGEN:');
    for (const m of meldungen) console.log(' -', m);
    process.exitCode = 1;
  } else {
    console.log('Bildprüfung sauber.');
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
