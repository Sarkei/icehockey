/**
 * Icehockey-Server.
 *
 * Datenquelle ist del-2.org (kostenlos, kein Abo). Der Server hält alles im
 * Speicher und aktualisiert im Hintergrund:
 *
 *  - Tabelle: alle 10 Minuten
 *  - Spiele/News: alle 5 Minuten
 *  - Live-Spiele: alle 15 Sekunden — aber nur, solange ein Spiel läuft
 *
 * Warum 15 Sekunden, obwohl die Quelle nur im Minutentakt schreibt: Tim will
 * möglichst schnell dran sein, und die Quelle aktualisiert unregelmäßig. Wenn
 * kein Spiel läuft, wird nicht gepollt — das spart Anfragen.
 */

import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ladeTabelle,
  ladeLiveSpiele,
  ladeSpielplan,
  ladeNews,
  ladeSpielDetail,
  rechneLiveTabelle,
  type TabellenZeile,
  type Spiel,
  type News,
  type SpielDetail,
} from './server/del2.js';
import { pushClient, type PushoverZugang } from './server/pushover.js';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json());

/* --------------------------------------------------------------- Speicher */

type Cache = {
  tabelle: TabellenZeile[];
  tabelleStand: number;
  spiele: Spiel[];
  spieleStand: number;
  news: News[];
  newsStand: number;
  /** Spiel-IDs, für die bereits ein Push rausging (verhindert Doppelmeldungen). */
  gemeldet: Set<string>;
};

const cache: Cache = {
  tabelle: [],
  tabelleStand: 0,
  spiele: [],
  spieleStand: 0,
  news: [],
  newsStand: 0,
  gemeldet: new Set(),
};

/** Laufende Einheiten je Abruf, damit sich Polls nicht überholen. */
let laedtTabelle = false;
let laedtSpiele = false;
let laedtNews = false;

async function aktualisiereTabelle() {
  if (laedtTabelle) return;
  laedtTabelle = true;
  try {
    const t = await ladeTabelle();
    if (t.length) {
      cache.tabelle = t;
      cache.tabelleStand = Date.now();
    }
  } catch (e) {
    console.warn('[tabelle]', e instanceof Error ? e.message : e);
  } finally {
    laedtTabelle = false;
  }
}

async function aktualisiereSpiele() {
  if (laedtSpiele) return;
  laedtSpiele = true;
  try {
    const s = await ladeLiveSpiele();
    if (s.length) {
      cache.spiele = s;
      cache.spieleStand = Date.now();
      await pruefePush(s);
    }
  } catch (e) {
    console.warn('[spiele]', e instanceof Error ? e.message : e);
  } finally {
    laedtSpiele = false;
  }
}

async function aktualisiereNews() {
  if (laedtNews) return;
  laedtNews = true;
  try {
    const n = await ladeNews();
    if (n.length) {
      cache.news = n;
      cache.newsStand = Date.now();
    }
  } catch (e) {
    console.warn('[news]', e instanceof Error ? e.message : e);
  } finally {
    laedtNews = false;
  }
}

/* ------------------------------------------------------------- Pushover */

/**
 * Nach Spielende eine Benachrichtigung schicken.
 *
 * Nur einmal pro Spiel — der Zeitstempel im `gemeldet`-Set verhindert, dass
 * bei jedem Poll erneut gepusht wird.
 */
async function pruefePush(spiele: Spiel[]) {
  if (!pushClient.istKonfiguriert()) return;
  for (const spiel of spiele) {
    if (!spiel.beendet || spiel.heimTore == null || spiel.gastTore == null) continue;
    if (cache.gemeldet.has(spiel.id)) continue;
    cache.gemeldet.add(spiel.id);
    // Nur Spiele der letzten 3 Stunden melden — beim ersten Start sonst 28 alte Ergebnisse.
    const zeit = spiel.datum ? new Date(`${spiel.datum}T12:00:00`) : null;
    if (zeit && Date.now() - zeit.getTime() > 3 * 60 * 60 * 1000) continue;

    await pushClient.sende({
      titel: `${spiel.heim.kurz} ${spiel.heimTore}:${spiel.gastTore} ${spiel.gast.kurz}`,
      text: `${spiel.heim.name} – ${spiel.gast.name} · Spiel beendet`,
      url: `https://icehockey.nas-timgreen.com/#/spiel/${spiel.id}`,
    });
  }
}

/* ------------------------------------------------------------ Endpunkte */

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    tabelle: cache.tabelle.length,
    spiele: cache.spiele.length,
    news: cache.news.length,
    tabelleStand: cache.tabelleStand,
    spieleStand: cache.spieleStand,
    newsStand: cache.newsStand,
    push: pushClient.istKonfiguriert(),
  });
});

/** Tabelle, optional schon mit laufenden Spielen hochgerechnet. */
app.get('/api/tabelle', (req, res) => {
  const live = String(req.query.live ?? '') === '1';
  if (live) {
    res.json({
      zeilen: rechneLiveTabelle(cache.tabelle, cache.spiele),
      stand: cache.tabelleStand,
      liveBerechnet: true,
    });
    return;
  }
  res.json({ zeilen: cache.tabelle, stand: cache.tabelleStand, liveBerechnet: false });
});

/** Spiele: laufende, beendete und kommende. */
app.get('/api/spiele', (req, res) => {
  const nurLive = String(req.query.live ?? '') === '1';
  const verein = String(req.query.verein ?? '').toLowerCase();
  let liste = cache.spiele;
  if (nurLive) liste = liste.filter((s) => s.live);
  if (verein) {
    liste = liste.filter(
      (s) =>
        s.heim.name.toLowerCase().includes(verein) ||
        s.gast.name.toLowerCase().includes(verein) ||
        s.heim.kurz.toLowerCase() === verein ||
        s.gast.kurz.toLowerCase() === verein,
    );
  }
  res.json({ spiele: liste, stand: cache.spieleStand });
});

/** News, optional für einen Verein (DEL2-Club-ID). */
app.get('/api/news', async (req, res) => {
  const club = Number(req.query.club);
  if (Number.isFinite(club) && club > 0) {
    try {
      res.json({ news: await ladeNews(club, 12), verein: club });
    } catch (e) {
      res.json({ news: cache.news, fehler: e instanceof Error ? e.message : 'Fehler' });
    }
    return;
  }
  res.json({ news: cache.news, stand: cache.newsStand });
});

/** Spielplan für einen Verein. */
app.get('/api/spielplan', async (req, res) => {
  const club = Number(req.query.club);
  try {
    res.json({ spiele: await ladeSpielplan(Number.isFinite(club) ? club : undefined) });
  } catch (e) {
    res.status(500).json({ fehler: e instanceof Error ? e.message : 'Spielplan nicht lesbar.' });
  }
});

/** Ein Spiel im Detail (Drittel, Aufstellung, Boxscore). */
app.get('/api/spiel/:slug', async (req, res) => {
  try {
    const detail: SpielDetail | null = await ladeSpielDetail(String(req.params.slug));
    if (!detail) {
      res.status(404).json({ fehler: 'Spiel nicht gefunden.' });
      return;
    }
    res.json(detail);
  } catch (e) {
    res.status(500).json({ fehler: e instanceof Error ? e.message : 'Spiel nicht lesbar.' });
  }
});

/** Pushover-Zugang setzen (kommt aus der App, wird nur im Speicher gehalten). */
app.post('/api/push/test', async (req, res) => {
  const zugang = req.body as PushoverZugang;
  if (!zugang?.userKey || !zugang?.appToken) {
    res.status(400).json({ fehler: 'userKey und appToken angeben.' });
    return;
  }
  const ok = await pushClient.sende(
    { titel: 'Icehockey', text: 'Testnachricht — die Verbindung funktioniert.' },
    zugang,
  );
  res.json({ ok });
});

/* -------------------------------------------------------------- Ausliefern */

const DIST = path.join(HIER, 'dist');
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST));
  // Alles, was keine API ist, geht an die Single-Page-App.
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(path.join(DIST, 'index.html'));
  });
}

/* ------------------------------------------------------------- Zeitpläne */

const MINUTE = 60_000;

/** Prüft, ob gerade ein Spiel läuft. */
function spielLaeuft(): boolean {
  return cache.spiele.some((s) => s.live);
}

// Tabelle: alle 10 Minuten
setInterval(() => void aktualisiereTabelle(), 10 * MINUTE);
// Spiele: alle 5 Minuten die Liste, alle 15 Sekunden wenn etwas läuft
setInterval(() => void aktualisiereSpiele(), 5 * MINUTE);
setInterval(() => {
  if (spielLaeuft()) void aktualisiereSpiele();
}, 15_000);
// News: alle 10 Minuten
setInterval(() => void aktualisiereNews(), 10 * MINUTE);

// Erster Abruf beim Start, damit die App sofort Daten hat.
void aktualisiereTabelle();
void aktualisiereSpiele();
void aktualisiereNews();

const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, () => {
  console.log(`[icehockey] laeuft auf Port ${PORT}`);
});
