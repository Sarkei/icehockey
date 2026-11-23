/**
 * Icehockey-Server mit Benutzerkonten.
 *
 * Aufbau:
 *  - Konten: Registrierung/Login mit JWT, Profil in Postgres (Lieblingsverein, Liga)
 *  - Daten: drei Ligen, im Speicher zwischengespeichert
 *  - News: nativer Volltext, Quelle steht nur als Hinweis darunter
 *  - Pushover: Tore und Spielende je Konto
 *
 * Aktualisierung: Tabelle 10 Min, Spiele 5 Min, live alle 15 s.
 */

import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  tabelleFuer,
  spieleFuer,
  newsFuer,
  ladeArtikel,
  reicheNewsAn,
  rechneLiveTabelle,
  ladeClubInfo,
  ladeSpielerInfo,
  type Liga,
  type Spiel,
  type TabellenZeile,
  type News,
} from './server/ligen.js';
import { pushClient, type PushoverZugang } from './server/pushover.js';
import { zusammenfassen } from './server/zusammenfassung.js';
import { initKonten, kontoRouter, holeKontoMitFavorit, type Konto } from './server/konten.js';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: '256kb' }));

/* ---------------------------------------------------------- Zwischenspeicher */

type LigaCache = {
  tabelle: TabellenZeile[];
  tabelleStand: number;
  spiele: Spiel[];
  spieleStand: number;
  news: News[];
  newsStand: number;
};

const CACHE: Record<Liga, LigaCache> = {
  del2: { tabelle: [], tabelleStand: 0, spiele: [], spieleStand: 0, news: [], newsStand: 0 },
  del: { tabelle: [], tabelleStand: 0, spiele: [], spieleStand: 0, news: [], newsStand: 0 },
  nhl: { tabelle: [], tabelleStand: 0, spiele: [], spieleStand: 0, news: [], newsStand: 0 },
};

const laeuft: Record<string, boolean> = {};

async function aktualisiere(liga: Liga, was: 'tabelle' | 'spiele' | 'news') {
  const key = `${liga}:${was}`;
  if (laeuft[key]) return;
  laeuft[key] = true;
  try {
    if (was === 'tabelle') {
      const t = await tabelleFuer(liga);
      if (t.length) {
        CACHE[liga].tabelle = t;
        CACHE[liga].tabelleStand = Date.now();
      }
    } else if (was === 'spiele') {
      const s = await spieleFuer(liga);
      if (s.length) {
        CACHE[liga].spiele = s;
        CACHE[liga].spieleStand = Date.now();
        await pruefePush(liga, s);
      }
    } else {
      const n = await newsFuer(liga);
      if (n.length) {
        // Titel und Bilder aus den Artikeln nachziehen — die Liste allein
        // liefert nur Slug-Reste.
        CACHE[liga].news = await reicheNewsAn(liga, n, 6);
        CACHE[liga].newsStand = Date.now();
        // Zusammenfassungen im Hintergrund nachziehen (nicht blockierend).
        void reicheZusammenfassungenAn(liga).catch(() => {});
      }
    }
  } catch (e) {
    console.warn(`[${key}]`, e instanceof Error ? e.message : e);
  } finally {
    laeuft[key] = false;
  }
}

/* ------------------------------------------------------ Zusammenfassungen */

/**
 * Für die neuesten Meldungen je eine Kurzfassung erzeugen.
 *
 * Läuft nach dem News-Abgleich im Hintergrund — die Liste ist sofort da, die
 * Zusammenfassungen trudeln nach. Fehlt die KI, bleibt das Feld leer.
 */
async function reicheZusammenfassungenAn(liga: Liga) {
  for (const n of CACHE[liga].news.slice(0, 6)) {
    if ('anreisser' in n && (n as { anreisser?: string }).anreisser) continue;
    try {
      const artikel = await ladeArtikel(liga, n.url);
      if (!artikel) continue;
      const text = await zusammenfassen(artikel.titel || n.titel, artikel.absaetze);
      if (text) (n as { anreisser?: string }).anreisser = text;
    } catch {
      /* nächste Meldung */
    }
  }
}

/* --------------------------------------------------------------- Pushover */

const gemeldet = new Set<string>();

/**
 * Nach Spielende benachrichtigen — je Konto nur, wenn der Verein beteiligt ist
 * und Pushover hinterlegt ist.
 */
async function pruefePush(liga: Liga, spiele: Spiel[]) {
  if (!pushClient.istKonfiguriert()) return;
  const fertig = spiele.filter((s) => s.beendet && s.heimTore != null && s.gastTore != null);
  if (!fertig.length) return;

  const konten = await holeKontoMitFavorit(liga).catch(() => [] as Konto[]);
  for (const spiel of fertig) {
    const marke = `${liga}:${spiel.id}`;
    if (gemeldet.has(marke)) continue;
    gemeldet.add(marke);

    // Nur Spiele der letzten 3 Stunden — sonst kommen beim Start 28 alte Ergebnisse.
    if (spiel.datum) {
      const zeit = new Date(`${spiel.datum}T20:00:00`).getTime();
      if (Date.now() - zeit > 3 * 60 * 60 * 1000) continue;
    }

    for (const k of konten) {
      if (!k.pushover_user || !k.pushover_token || !k.push_aktiv) continue;
      const beteiligt =
        spiel.heim.name.toLowerCase().includes(k.verein_name.toLowerCase()) ||
        spiel.gast.name.toLowerCase().includes(k.verein_name.toLowerCase());
      if (!beteiligt) continue;

      await pushClient.sende(
        {
          titel: `${spiel.heim.kurz} ${spiel.heimTore}:${spiel.gastTore} ${spiel.gast.kurz}`,
          text: `${spiel.heim.name} – ${spiel.gast.name} · Spiel beendet`,
          url: 'https://icehockey.nas-timgreen.com/#/spiele',
        },
        { userKey: k.pushover_user, appToken: k.pushover_token },
      );
    }
  }
}

/* -------------------------------------------------------------- Endpunkte */

app.get('/api/health', async (_req, res) => {
  res.json({
    ok: true,
    ligen: Object.fromEntries(
      Object.entries(CACHE).map(([l, c]) => [
        l,
        { tabelle: c.tabelle.length, spiele: c.spiele.length, news: c.news.length },
      ]),
    ),
    push: pushClient.istKonfiguriert(),
  });
});

/** Tabelle, optional live hochgerechnet. */
app.get('/api/:liga/tabelle', (req, res) => {
  const liga = ligaAus(req.params.liga);
  if (!liga) return res.status(400).json({ fehler: 'Unbekannte Liga.' });
  const live = String(req.query.live ?? '') === '1';
  const c = CACHE[liga];
  res.json({
    zeilen: live ? rechneLiveTabelle(c.tabelle, c.spiele) : c.tabelle,
    stand: c.tabelleStand,
    liveBerechnet: live,
  });
});

app.get('/api/:liga/spiele', (req, res) => {
  const liga = ligaAus(req.params.liga);
  if (!liga) return res.status(400).json({ fehler: 'Unbekannte Liga.' });
  const nurLive = String(req.query.live ?? '') === '1';
  const verein = String(req.query.verein ?? '').toLowerCase();
  let liste = CACHE[liga].spiele;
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
  res.json({ spiele: liste, stand: CACHE[liga].spieleStand });
});

app.get('/api/:liga/news', (req, res) => {
  const liga = ligaAus(req.params.liga);
  if (!liga) return res.status(400).json({ fehler: 'Unbekannte Liga.' });
  res.json({ news: CACHE[liga].news, stand: CACHE[liga].newsStand });
});

/** Artikel im Volltext — damit die News in der App gelesen werden können. */
app.get('/api/:liga/artikel', async (req, res) => {
  const liga = ligaAus(req.params.liga);
  if (!liga) return res.status(400).json({ fehler: 'Unbekannte Liga.' });
  const url = String(req.query.url ?? '');
  if (!/^https:\/\/(www\.(del-2\.org|penny-del\.org)|www\.nhl\.com)\//.test(url)) {
    return res.status(400).json({ fehler: 'Nur Quellen der drei Ligen erlaubt.' });
  }
  const artikel = await ladeArtikel(liga, url);
  if (!artikel) return res.status(404).json({ fehler: 'Artikel nicht lesbar.' });
  res.json(artikel);
});

/** Club-Daten: Kader, Arena, Gründung (nur DEL2 liefert das). */
app.get('/api/:liga/club/:id', async (req, res) => {
  const liga = ligaAus(req.params.liga);
  if (!liga) return res.status(400).json({ fehler: 'Unbekannte Liga.' });
  if (liga !== 'del2') return res.json(null);
  const id = Number(req.params.id);
  if (!Number.isFinite(id) || id <= 0) return res.json(null);
  const info = await ladeClubInfo(id);
  res.json(info);
});

/** Spieler-Details: Werte, Saisonhistorie. */
app.get('/api/del2/spieler/:slug', async (req, res) => {
  const slug = String(req.params.slug);
  if (!/^[a-z0-9-]+_\d+$/.test(slug)) return res.status(400).json({ fehler: 'Ungültiger Spieler.' });
  res.json(await ladeSpielerInfo(slug));
});

/** Push-Test mit den Keys des angemeldeten Kontos. */
app.post('/api/push/test', async (req, res) => {
  const zugang = req.body as PushoverZugang;
  if (!zugang?.userKey || !zugang?.appToken) {
    return res.status(400).json({ fehler: 'userKey und appToken angeben.' });
  }
  const ok = await pushClient.sende(
    { titel: 'Icehockey', text: 'Testnachricht — die Verbindung funktioniert.' },
    zugang,
  );
  res.json({ ok });
});

function ligaAus(roh: string): Liga | null {
  return roh === 'del2' || roh === 'del' || roh === 'nhl' ? roh : null;
}

/* -------------------------------------------------------------- Ausliefern */

app.use('/api/konto', kontoRouter);

const DIST = path.join(HIER, 'dist');
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST));
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(path.join(DIST, 'index.html'));
  });
}

/* ------------------------------------------------------------- Zeitpläne */

const MINUTE = 60_000;

setInterval(() => {
  for (const l of ['del2', 'del', 'nhl'] as Liga[]) void aktualisiere(l, 'tabelle');
}, 10 * MINUTE);

setInterval(() => {
  for (const l of ['del2', 'del', 'nhl'] as Liga[]) void aktualisiere(l, 'spiele');
}, 5 * MINUTE);

setInterval(() => {
  for (const l of ['del2', 'del', 'nhl'] as Liga[]) {
    if (CACHE[l].spiele.some((s) => s.live)) void aktualisiere(l, 'spiele');
  }
}, 15_000);

setInterval(() => {
  for (const l of ['del2', 'del', 'nhl'] as Liga[]) void aktualisiere(l, 'news');
}, 10 * MINUTE);

const PORT = Number(process.env.PORT) || 3000;

async function start() {
  await initKonten();
  // Erster Abruf, damit die App sofort Daten hat.
  for (const l of ['del2', 'del', 'nhl'] as Liga[]) {
    void aktualisiere(l, 'tabelle');
    void aktualisiere(l, 'spiele');
    void aktualisiere(l, 'news');
  }
  app.listen(PORT, () => console.log(`[icehockey] laeuft auf Port ${PORT}`));
}

void start();
