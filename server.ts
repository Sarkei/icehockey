/**
 * Icehockey-Server mit Benutzerkonten.
 *
 * Aufbau:
 *  - Konten: Registrierung/Login mit JWT, Profil in Postgres (Lieblingsverein, Liga)
 *  - Daten: drei Ligen, im Speicher zwischengespeichert
 *  - News: nativer Volltext, Quelle steht nur als Hinweis darunter
 *  - Benachrichtigungen: Tore und Spielende je Konto (Web Push)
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
  ladeClubInfo,
  ladeSpielerInfo,
  type Liga,
  type Spiel,
  type TabellenZeile,
  type News,
} from './server/ligen.js';
import { zusammenfassen } from './server/zusammenfassung.js';
import { initKonten, kontoRouter, holeKontoMitFavorit, type Konto } from './server/konten.js';
import { ladeSpielDetail, spielSlug, holeGrossesFoto } from './server/spieldetail';
import { wappenUrl } from './server/wappen';
import { pushRouter, sendePushAnNutzer, sendeEreignis, vapidSchluessel } from './server/push-route';
import { benachrichtige, benachrichtigungsRouter } from './server/benachrichtigungen';
import { kalenderRouter } from './server/kalender-route';
import { widgetRouter, initWidgets } from './server/widget-route';
import { ladeLiveStand } from './server/livestand';
import { minutenBisAnpfiff } from './server/zeit';
import { berlinerTag, tabelleMitLage, zoneFuer } from './server/lagetabelle';
import { setzeArchivPool, initKalenderArchiv, archiviereSpiele } from './server/kalender-archiv';

/** Versand an ein Konto in der Form, die `benachrichtige` erwartet. */
const sendeAn =
  (kontoId: number | string) =>
  (n: { titel: string; text: string; url?: string; tag?: string; dringend?: boolean }) =>
    sendePushAnNutzer(pool, kontoId, n);
import { requireKonto, pool } from './server/konten.js';
import { ladeTrainer } from './server/trainer.js';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const app = express();

/* Keine Werbezeile: verrät nur die Technik. */
app.disable('x-powered-by');
app.use(express.json({ limit: '256kb' }));

/*
 * Sicherheitsköpfe. Bewusst ohne `upgrade-insecure-requests`: das bricht den
 * Zugriff über http im LAN. Bilder kommen von del-2.org und aus Spielberichten,
 * Videos von YouTube — beides muss erlaubt bleiben, sonst fehlen Wappen und
 * Fotos. Stile sind inline erlaubt, weil Komponenten `style`-Attribute nutzen.
 */
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https:",
      "font-src 'self'",
      "connect-src 'self'",
      "frame-src https://www.youtube-nocookie.com",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
  );
  next();
});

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
        /*
         * Beendete Partien ins Archiv übernehmen, damit sie beim Saisonwechsel
         * nicht aus dem Kalender-Abo fallen. Idempotent und unkritisch: ein
         * Fehler hier darf den Spielplan nicht blockieren.
         */
        await archiviereSpiele(liga, s).catch(() => 0);
        await pruefePush(liga, s);
        // Tore laufender Spiele melden (Zwischenstaende vergleichen)
        await pruefeTore(liga, s);
        await pruefeSpielRahmen(liga, s);
      }
    } else {
      /*
       * 30 Meldungen statt der Standard-12: Tim wollte mehr Auswahl in der
       * Liga-Übersicht. Angereichert (Titel/Bild aus dem Artikel) werden die
       * ersten 12 — das reicht, der Rest steht schon vollständig in der Liste.
       */
      const n = await newsFuer(liga, undefined, 30);
      if (n.length) {
        CACHE[liga].news = await reicheNewsAn(liga, n, 12);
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
 * Kurzfassungen für eine Liste von Meldungen erzeugen.
 *
 * Reihenfolge: Der Teaser von del-2.org steht sofort da (Feld `anreisser`),
 * die KI-Fassung ersetzt ihn, sobald sie da ist — dann wird `ki` gesetzt, damit
 * dieselbe Meldung nicht bei jedem Abruf erneut zusammengefasst wird.
 */
async function ergaenzeZusammenfassungen(liste: News[]) {
  for (const n of liste) {
    if ((n as { ki?: boolean }).ki) continue;
    try {
      const artikel = await ladeArtikel(ligaFuerUrl(n.url), n.url);
      if (!artikel) continue;
      const text = await zusammenfassen(artikel.titel || n.titel, artikel.absaetze);
      if (text) {
        (n as { anreisser?: string; ki?: boolean }).anreisser = text;
        (n as { ki?: boolean }).ki = true;
      }
    } catch {
      /* nächste Meldung */
    }
  }
}

/** Liga anhand der Artikel-URL bestimmen. */
function ligaFuerUrl(url: string): Liga {
  if (url.includes('penny-del.org')) return 'del';
  if (url.includes('nhl.com')) return 'nhl';
  return 'del2';
}

async function reicheZusammenfassungenAn(liga: Liga) {
  await ergaenzeZusammenfassungen(CACHE[liga].news.slice(0, 6));
}

/* ------------------------------------------------------ Benachrichtigungen */

const gemeldet = new Set<string>();
/*
 * Letzter bekannter Spielstand je Spiel — für die Tor-Benachrichtigung.
 * `gemeldet` merkt sich nur „Spielende", hier wird jeder Zwischenstand
 * verglichen, damit ein Tor sofort gemeldet wird.
 */
const letzterStand = new Map<string, string>();

/**
 * Anpfiff, Vorabend-Erinnerung und Startaufstellung.
 *
 * Drei Ereignisse rund um ein Spiel:
 *   1. **Vorabend**: „Morgen 19:30 gegen X" — rechtzeitig für die Planung.
 *   2. **Anpfiff**: sobald ein Spiel auf live springt.
 *   3. **Startaufstellung**: sobald die Aufstellung abrufbar ist.
 *
 * Doppelte werden über `sendeEreignis` mit der Spiel-ID als Schlüssel
 * verhindert — jede der drei Meldungen kommt pro Spiel genau einmal.
 */
async function pruefeSpielRahmen(liga: Liga, spiele: Spiel[]) {
  const konten = await holeKontoMitFavorit(liga).catch(() => [] as Konto[]);
  if (!konten.length) return;

  const heute = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  const morgen = new Date(Date.now() + 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });

  for (const spiel of spiele) {
    if (spiel.spieltag == null) continue;

    for (const k of konten) {
      const beteiligt =
        spiel.heim.name.toLowerCase().includes(k.verein_name.toLowerCase()) ||
        spiel.gast.name.toLowerCase().includes(k.verein_name.toLowerCase());
      if (!beteiligt) continue;

      const url = `https://icehockey.nas-timgreen.com/#/spiel/${spiel.id}?heim=${encodeURIComponent(spiel.heim.name)}&gast=${encodeURIComponent(spiel.gast.name)}`;
      const paarung = `${spiel.heim.name} – ${spiel.gast.name}`;

      // 1. Vorabend
      if (spiel.datum === morgen && !spiel.beendet) {
        void benachrichtige(pool, sendeAn(k.id), k.id, {
          kategorie: 'spieltag',
          ereignis: 'spiel-morgen',
          schluessel: String(spiel.id),
          titel: `Morgen: ${spiel.heim.kurz} – ${spiel.gast.kurz}`,
          text: `${paarung}${spiel.zeit ? ` um ${spiel.zeit}` : ''}.`,
          url,
          tag: `spiel-${spiel.id}`,
        }).catch(() => undefined);
      }

      /*
       * 1b. Kurz vor dem Anpfiff — 60 Minuten vorher, wenn Tim die App noch
       *     nicht offen hat. Genau diese Erinnerung fehlte: „ich habe keine
       *     bekommen, dass es gleich los geht".
       */
      if (spiel.datum && spiel.zeit && !spiel.beendet) {
        /*
         * `minutenBisAnpfiff` rechnet über Europe/Berlin, nicht mit einem festen
         * Versatz — sonst läge die Erinnerung während der Sommerzeit eine
         * Stunde daneben und käme nach dem Anpfiff.
         */
        const minuten = minutenBisAnpfiff(spiel.datum, spiel.zeit);
        // Fenster 55–65 Minuten: der 5-Minuten-Takt trifft es zuverlässig
        if (minuten != null && minuten > 55 && minuten <= 65) {
          void benachrichtige(pool, sendeAn(k.id), k.id, {
            kategorie: 'anpfiff',
            ereignis: 'spiel-gleich',
            schluessel: String(spiel.id),
            titel: `Gleich geht's los: ${spiel.heim.kurz} – ${spiel.gast.kurz}`,
            text: `${paarung} — Anpfiff um ${spiel.zeit}.`,
            url,
            tag: `spiel-${spiel.id}`,
            dringend: true,
          }).catch(() => undefined);
        }
      }

      /*
       * 1a. Am Spieltag selbst — morgens zwischen 8 und 11 Uhr, damit man
       *     weiß, dass heute gespielt wird. Die Vorabend-Meldung allein reicht
       *     nicht, sie geht am Tag davor raus und ist bis zum Spiel wieder weg.
       */
      if (spiel.datum === heute && !spiel.beendet) {
        const stunde = Number(
          new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Berlin', hour: '2-digit', hour12: false }).slice(11, 13),
        );
        if (stunde >= 8 && stunde <= 11) {
          void benachrichtige(pool, sendeAn(k.id), k.id, {
            kategorie: 'spieltag',
            ereignis: 'spiel-heute',
            schluessel: String(spiel.id),
            titel: `Heute: ${spiel.heim.kurz} – ${spiel.gast.kurz}`,
            text: `${paarung}${spiel.zeit ? ` um ${spiel.zeit}` : ''}.`,
            url,
            tag: `spiel-${spiel.id}`,
          }).catch(() => undefined);
        }
      }

      // 2. Anpfiff
      if (spiel.live) {
        void benachrichtige(pool, sendeAn(k.id), k.id, {
          kategorie: 'anpfiff',
          ereignis: 'spiel-anpfiff',
          schluessel: String(spiel.id),
          titel: `Anpfiff: ${spiel.heim.kurz} – ${spiel.gast.kurz}`,
          text: `${paarung} läuft jetzt.`,
          url,
          tag: `spiel-${spiel.id}`,
          dringend: true,
        }).catch(() => undefined);
      }

      // 3. Startaufstellung — nur bei laufendem Spiel abrufen, das ist teuer.
      if (spiel.live) {
        void (async () => {
          try {
            const detail = await ladeSpielDetail(spiel.id, spielSlug(spiel.heim.name, spiel.gast.name), spiel.live);
            const hatAufstellung = Boolean(detail && Array.isArray((detail as { lineup?: unknown[] }).lineup) && (detail as { lineup?: unknown[] }).lineup!.length);
            if (!hatAufstellung) return;
            await benachrichtige(pool, sendeAn(k.id), k.id, {
              kategorie: 'aufstellung',
              ereignis: 'spiel-aufstellung',
              schluessel: String(spiel.id),
              titel: 'Startaufstellung ist da',
              text: `${paarung} — die Reihen stehen.`,
              url,
              tag: `spiel-${spiel.id}`,
            });
          } catch {
            /* Aufstellung noch nicht veröffentlicht */
          }
        })();
      }
    }
  }
}

/**
 * Nach Spielende benachrichtigen — je Konto nur, wenn der Verein beteiligt ist.
 *
 * Der Versand geht über `benachrichtige` (Web Push, Kategorien, Ruhezeit); ohne
 * angemeldetes Gerät passiert nichts.
 */
async function pruefePush(liga: Liga, spiele: Spiel[]) {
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
      const beteiligt =
        spiel.heim.name.toLowerCase().includes(k.verein_name.toLowerCase()) ||
        spiel.gast.name.toLowerCase().includes(k.verein_name.toLowerCase());
      if (!beteiligt) continue;

      const titel = `${spiel.heim.kurz} ${spiel.heimTore}:${spiel.gastTore} ${spiel.gast.kurz}`;

      /*
       * Tabellenplatz nach dem Spiel mitgeben — die eigentliche Information,
       * die Tim nach einem Spiel sehen will.
       */
      let platzText = '';
      try {
        const z = CACHE[liga]?.tabelle ?? [];
        const eigene = z.find((x) => x.team.toLowerCase().includes(k.verein_name.toLowerCase()));
        if (eigene) platzText = ` · ${eigene.rang}. Platz (${eigene.punkte} Punkte)`;
      } catch {
        /* Tabelle noch nicht geladen */
      }

      const text = `${spiel.heim.name} – ${spiel.gast.name} · Spiel beendet${platzText}`;
      const url = `https://icehockey.nas-timgreen.com/#/spiel/${spiel.id}?heim=${encodeURIComponent(spiel.heim.name)}&gast=${encodeURIComponent(spiel.gast.name)}`;

      await benachrichtige(pool, sendeAn(k.id), k.id, {
        kategorie: 'ergebnis',
        ereignis: 'spiel-ende',
        schluessel: String(spiel.id),
        titel,
        text,
        url,
        tag: `spiel-${spiel.id}`,
        dringend: true,
      }).catch(() => undefined);
    }
  }
}

/**
 * Tore melden, sobald sie fallen.
 *
 * Vergleicht den aktuellen Spielstand mit dem zuletzt gesehenen. Jede Änderung
 * ist ein Tor (oder eine Korrektur) und geht an alle Konten, deren Verein
 * beteiligt ist. Läuft im selben Takt wie die Spiele selbst — bei einem
 * laufenden Spiel alle 15 Sekunden.
 *
 * Doppelte werden über `letzterStand` verhindert: Beim ersten Durchlauf wird
 * nur gespeichert, nicht gemeldet — sonst kämen beim Start alle alten Tore.
 */
async function pruefeTore(liga: Liga, spiele: Spiel[]) {
  const laufend = spiele.filter((s) => s.live && s.heimTore != null && s.gastTore != null);
  if (!laufend.length) return;

  const konten = await holeKontoMitFavorit(liga).catch(() => [] as Konto[]);
  if (!konten.length) return;

  for (const spiel of laufend) {
    const marke = `${liga}:${spiel.id}`;
    const stand = `${spiel.heimTore}:${spiel.gastTore}`;
    const vorher = letzterStand.get(marke);

    // Erster Durchlauf: nur merken, nicht melden.
    if (vorher === undefined) {
      letzterStand.set(marke, stand);
      continue;
    }
    if (vorher === stand) continue;
    letzterStand.set(marke, stand);

    // Nur echte Tore melden, keine Rücknahme einer Korrektur.
    const [vh, vg] = vorher.split(':').map(Number);
    const [nh, ng] = [spiel.heimTore ?? 0, spiel.gastTore ?? 0];
    if (nh < vh || ng < vg) continue;

    for (const k of konten) {
      const beteiligt =
        spiel.heim.name.toLowerCase().includes(k.verein_name.toLowerCase()) ||
        spiel.gast.name.toLowerCase().includes(k.verein_name.toLowerCase());
      if (!beteiligt) continue;

      /*
       * Wer hat getroffen? Der Vergleich der Zwischenstände sagt es:
       * mehr Heimtore → Heimmannschaft, mehr Gasttore → Gastmannschaft.
       */
      const heimTraegt = k.verein_name && spiel.heim.name.toLowerCase().includes(k.verein_name.toLowerCase());
      const heimHatGetroffen = nh > vh;
      const gastHatGetroffen = ng > vg;

      /*
       * Der eigene Verein bekommt ein ausgerufenes „Tooooor!", der Gegner nur
       * ein knappes „Tor". So sieht Tim am Titel sofort, für wen es fiel —
       * ohne die Nachricht zu öffnen.
       */
      const eigenesTor = (heimHatGetroffen && heimTraegt) || (gastHatGetroffen && !heimTraegt);
      const titel = eigenesTor
        ? `Tooooor! ${spiel.heim.kurz} ${nh}:${ng} ${spiel.gast.kurz}`
        : `Tor ${spiel.heim.kurz} ${nh}:${ng} ${spiel.gast.kurz}`;

      const url = `https://icehockey.nas-timgreen.com/#/spiel/${spiel.id}?heim=${encodeURIComponent(spiel.heim.name)}&gast=${encodeURIComponent(spiel.gast.name)}`;

      /*
       * Torschütze und Zeit aus der Spielseite holen — nur bei einem echten
       * Tor, nicht bei jedem Takt. Schlägt es fehl (Seite noch nicht
       * aktualisiert), bleibt der Text beim Spielstand.
       */
      let schuetzeText = '';
      try {
        const detail = await ladeSpielDetail(spiel.id, spielSlug(spiel.heim.name, spiel.gast.name), spiel.live);
        const tore = (detail as { tore?: Array<{ heim: number; gast: number; schuetze?: string | null; zeit?: string }> })?.tore ?? [];
        const letztes = [...tore].reverse().find((t) => t.heim === nh && t.gast === ng);
        if (letztes?.schuetze) {
          schuetzeText = `${letztes.zeit ? `${letztes.zeit} · ` : ''}${letztes.schuetze}`;
        }
      } catch {
        /* Spielseite noch nicht aktualisiert */
      }

      const wer = heimHatGetroffen ? spiel.heim.name : spiel.gast.name;
      const text = [
        schuetzeText || wer,
        `${spiel.heim.name} – ${spiel.gast.name}${spiel.zeit ? ` · ${spiel.zeit}` : ''}`,
      ].join('\n');

      // Spielereignis: geht auch in der Ruhezeit durch.
      /*
       * Spielereignis: geht auch in der Ruhezeit durch. Der Schlüssel enthält
       * den Spielstand — so wird jedes Tor einzeln gemeldet, aber dasselbe Tor
       * nicht doppelt.
       */
      await benachrichtige(pool, sendeAn(k.id), k.id, {
        kategorie: 'wettkampf',
        ereignis: 'tor',
        schluessel: `${spiel.id}-${spiel.heimTore}-${spiel.gastTore}`,
        titel,
        text,
        url,
        tag: `tor-${spiel.id}`,
        dringend: true,
      }).catch(() => undefined);
    }
  }
}

/* -------------------------------------------------------------- Endpunkte */

/**
 * Welche Fassung läuft? Version und Commit kommen als Build-Arg ins Image.
 * Ohne diese Auskunft lässt sich „ist das Deploy wirklich angekommen?" nur
 * raten — genau das war beim Fitness-Tracker ein wiederkehrender Fehler.
 */
app.get('/api/version', (_req, res) => {
  res.json({
    version: process.env.APP_VERSION ?? '0.0.0-dev',
    sha: process.env.GIT_SHA ?? '',
    gebaut: process.env.BUILD_TIME ?? '',
  });
});

app.get('/api/health', async (_req, res) => {
  res.json({
    ok: true,
    ligen: Object.fromEntries(
      Object.entries(CACHE).map(([l, c]) => [
        l,
        { tabelle: c.tabelle.length, spiele: c.spiele.length, news: c.news.length },
      ]),
    ),
    push: true,
  });
});

/** Tabelle, optional live hochgerechnet. */
app.get('/api/:liga/tabelle', (req, res) => {
  const liga = ligaAus(req.params.liga);
  if (!liga) return res.status(400).json({ fehler: 'Unbekannte Liga.' });
  const live = String(req.query.live ?? '') === '1';
  const c = CACHE[liga];
  const jetzt = Date.now();
  /*
   * Die Lage wird immer gerechnet, nicht nur bei `?live=1`: die App zeigt die
   * normale Tabelle aus derselben Antwort und entscheidet selbst, wann sie auf
   * Live umschaltet. Ohne diese Felder müsste sie raten, ob gerade gespielt
   * wird — genau daran hing die Tabelle bis 2.9.2 fest.
   */
  const lage = tabelleMitLage(c.tabelle, c.spiele, jetzt);
  const quelle = live ? lage.zeilen : c.tabelle;

  /*
   * Wappen in hoher Auflösung einsetzen. Die Tabelle selbst liefert nur
   * 50×50-Bilder, die auf dem Handy unscharf aussehen.
   */
  const mitWappen = quelle.map((z) => {
    const feld = lage.felder.get(z.kurz);
    const liveRang = (z as { liveRang?: number }).liveRang ?? 0;
    const marke = feld?.marke ?? 'keine';
    return {
      ...z,
      logo: wappenUrl((z as { team?: string }).team ?? '') ?? (z as { logo?: string }).logo ?? null,
      live: marke === 'live',
      stand: marke === 'live' ? feld?.stand ?? null : null,
      lage: marke === 'live' ? feld?.lage ?? null : null,
      zuwachs: feld?.zuwachs ?? 0,
      /*
       * Marke je Verein: `live` in der Partie, `bald` ab einer Stunde vor dem
       * eigenen Anpfiff, sonst `keine`. Ein Verein ohne Spiel an diesem Tag
       * bleibt ohne Marke und ohne Zuwachsspalte — Tim: „auch wenn grad kein
       * aktives spiel ist hat trotzdem jedes team ein live patch drin“.
       */
      marke,
      spieltHeute: feld?.spieltHeute ?? false,
      anpfiff: feld?.anpfiff ?? null,
      /*
       * Spieltag in der Zeile: Ergebnis und Punkte der heutigen Partie (auch
       * nach dem Abpfiff) und die Platzänderung gegenüber dem Stand vor dem
       * Spieltag. Tim: „das man immer sieht welches team hat wie gespielt und
       * welches team hat wie viele punkte bekommen".
       */
      punkteHeute: feld?.punkteHeute ?? 0,
      ergebnis: feld?.ergebnis ?? '',
      zeichen: feld?.zeichen ?? '',
      beendet: feld?.beendet ?? false,
      plaetze: feld?.plaetze ?? 0,
      /* Saisonzone der DEL2 — dieselbe Regel wie im Widget (`lagetabelle.ts`). */
      zone: zoneFuer(liveRang || z.rang, quelle.length, liga),
    };
  });

  /*
   * Die Partien des Spieltags selbst — Tim will in der Tabelle „alle Spiele des
   * Tages" sehen, nicht nur die Zeilen der Vereine. Geliefert wird nur, was am
   * selben Tag stattfindet; sonst bleibt das Feld leer und die App zeigt nichts.
   */
  const heute = berlinerTag(jetzt);
  const desTages = lage.ligaFenster
    ? c.spiele
        .filter((s) => String(s.datum ?? '').slice(0, 10) === heute)
        .sort((a, b) => String(a.zeit ?? '').localeCompare(String(b.zeit ?? '')))
    : [];
  const spieltag = desTages.length
    ? {
        nummer: desTages.map((s) => s.spieltag).find((n) => n != null) ?? null,
        spiele: desTages.map((s) => ({
          id: s.id,
          zeit: s.zeit,
          heim: s.heim.name,
          gast: s.gast.name,
          heimKurz: s.heim.kurz,
          gastKurz: s.gast.kurz,
          heimLogo: wappenUrl(s.heim.name),
          gastLogo: wappenUrl(s.gast.name),
          heimTore: s.heimTore,
          gastTore: s.gastTore,
          live: s.live,
          beendet: s.beendet,
        })),
      }
    : null;

  res.json({
    zeilen: mitWappen,
    stand: c.tabelleStand,
    /* Zeitpunkt dieser Rechnung — der Fuß der Live-Tabelle zählt damit sichtbar mit. */
    berechnet: jetzt,
    liveBerechnet: live,
    ligaLive: lage.ligaLive,
    ligaFenster: lage.ligaFenster,
    spieltag,
  });
});

app.get('/api/:liga/spiele', (req, res) => {
  const liga = ligaAus(req.params.liga);
  if (!liga) return res.status(400).json({ fehler: 'Unbekannte Liga.' });
  const nurLive = String(req.query.live ?? '') === '1';
  const verein = String(req.query.verein ?? '').toLowerCase();
  /*
   * Sparabfrage: die App schickt den zuletzt gesehenen Stand mit. Solange der
   * Cache nicht neuer ist, bleibt die Antwort ein Zweizeiler statt des ganzen
   * Saisonplans. Der Client behält seine Liste und fragt in 20 s erneut.
   */
  const seit = Number(req.query.seit ?? 0);
  if (seit && CACHE[liga].spiele.length && CACHE[liga].spieleStand <= seit) {
    return res.json({ spiele: [], stand: CACHE[liga].spieleStand, unveraendert: true });
  }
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
  /*
   * Logos ergänzen. Der Spielplan liefert nur Namen, die Tabelle dagegen Logos.
   * Ohne diesen Schritt müsste jede Ansicht ihre eigenen Logos suchen — und die
   * Startseite hätte welche, die Spieltagsansicht nicht.
   */
  /*
   * Die Namen unterscheiden sich: die Tabelle führt „Dresdner Eislöwen DRE",
   * der Spielplan nur „Dresdner Eislöwen". Deshalb wird über den Anfang
   * gematcht, nicht über Gleichheit.
   */
  const eintraege: Array<{ name: string; kurz: string; logo: string }> = [];
  for (const z of CACHE[liga].tabelle ?? []) {
    const l = (z as { logo?: string | null }).logo;
    const team = (z as { team?: string }).team ?? '';
    const kurz = (z as { kurz?: string }).kurz ?? '';
    if (!l) continue;
    // Kürzel am Ende entfernen: „Dresdner Eislöwen DRE" → „Dresdner Eislöwen"
    const name = kurz && team.endsWith(kurz) ? team.slice(0, -kurz.length).trim() : team;
    eintraege.push({ name: name.toLowerCase(), kurz: kurz.toLowerCase(), logo: l });
  }

  const logoFuer = (name: string, kurz: string): string | null => {
    const n = name.toLowerCase();
    const k = kurz.toLowerCase();
    // 1) exakter Name oder Kürzel
    const direkt = eintraege.find((e) => e.name === n || (k && e.kurz === k));
    if (direkt) return direkt.logo;
    // 2) Anfang passt („Starbulls Rosenheim" in „Starbulls Rosenheim SBR")
    const anfang = eintraege.find((e) => e.name.startsWith(n) || n.startsWith(e.name));
    if (anfang) return anfang.logo;
    // 3) erstes Wort gleich („EC Kassel Huskies" vs. „Kassel Huskies")
    const erstes = n.split(' ')[0];
    const wort = eintraege.find((e) => e.name.split(' ').includes(erstes) && erstes.length > 3);
    return wort?.logo ?? null;
  };

  const mitLogo = liste.map((sp) => {
    /*
     * Erste Wahl ist das hochauflösende Wappen (100×100). Die Logos aus der
     * Tabelle haben nur 50×50 und wirken auf dem Handy unscharf.
     */
    const h = wappenUrl(sp.heim.name) ?? logoFuer(sp.heim.name, sp.heim.kurz);
    const g = wappenUrl(sp.gast.name) ?? logoFuer(sp.gast.name, sp.gast.kurz);
    return {
      ...sp,
      heim: { ...sp.heim, logo: h },
      gast: { ...sp.gast, logo: g },
    };
  });

  res.json({ spiele: mitLogo, stand: CACHE[liga].spieleStand });
});

/**
 * Drittel, Spieluhr und Torschüsse der laufenden Partie.
 *
 * Der Spielplan kennt nur Stand und „läuft" — die Uhr steht auf der Spielseite
 * (DEL2) bzw. im Boxscore (NHL). Deshalb ein eigener, schmaler Endpunkt statt
 * eines Feldes an der ganzen Spielplan-Antwort: gelesen wird nur die eine
 * Partie, die gerade läuft, und `livestand.ts` hält sie 20 s im Cache.
 */
app.get('/api/:liga/live/:id', async (req, res) => {
  const liga = ligaAus(req.params.liga);
  if (!liga) return res.status(400).json({ fehler: 'Unbekannte Liga.' });
  const id = String(req.params.id);
  const spiel = CACHE[liga].spiele.find((s) => String(s.id) === id);
  if (!spiel || !spiel.live) return res.json({ live: false, stand: null });
  const stand = await ladeLiveStand(liga, spiel);
  res.json({ live: true, stand });
});

/**
 * Meldungen — optional auf einen Verein gefiltert (`?club=44`).
 *
 * Ohne `club` kommt der Liga-Mix aus dem Cache. Mit `club` wird die
 * Vereinsseite von del-2.org gelesen; das Ergebnis liegt 10 Minuten im Cache,
 * damit nicht jede Ansicht neu scrape-t.
 */
const newsCache = new Map<string, { zeit: number; wert: News[] }>();

app.get('/api/:liga/news', async (req, res) => {
  const liga = ligaAus(req.params.liga);
  if (!liga) return res.status(400).json({ fehler: 'Unbekannte Liga.' });
  const club = Number(req.query.club ?? 0);
  if (!club || !Number.isFinite(club) || liga !== 'del2') {
    return res.json({ news: CACHE[liga].news, stand: CACHE[liga].newsStand, gefiltert: false });
  }
  const schluessel = `${liga}:${club}`;
  const treffer = newsCache.get(schluessel);
  if (treffer && Date.now() - treffer.zeit < 10 * MINUTE) {
    /* Fehlt noch die eine oder andere KI-Fassung, im Hintergrund nachziehen. */
    if (treffer.wert.some((n) => !n.ki)) void ergaenzeZusammenfassungen(treffer.wert);
    return res.json({ news: treffer.wert, stand: treffer.zeit, gefiltert: true });
  }
  try {
    const news = await newsFuer(liga, club, 12);
    newsCache.set(schluessel, { zeit: Date.now(), wert: news });
    /* Teaser stehen sofort, die KI-Kurzfassungen trudeln im Hintergrund nach. */
    void ergaenzeZusammenfassungen(news);
    res.json({ news, stand: Date.now(), gefiltert: true });
  } catch {
    // Quelle nicht erreichbar: lieber Liga-News als gar nichts.
    res.json({ news: CACHE[liga].news, stand: CACHE[liga].newsStand, gefiltert: false });
  }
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

/**
 * Trainer-Werdegang aus Wikipedia (de).
 *
 * del-2.org führt zu Trainern nur Name, Rolle und Foto — keinen Lebenslauf.
 * Deshalb dieser eigene Endpunkt: er liest die Zusammenfassung des
 * Wikipedia-Artikels und cached sie einen Tag. Ohne Artikel kommt `null`
 * zurück, die App sagt das dann offen.
 */
app.get('/api/trainer', async (req, res) => {
  const name = String(req.query.name ?? '').trim();
  if (name.length < 3) return res.status(400).json({ fehler: 'Name fehlt.' });
  try {
    res.json(await ladeTrainer(name));
  } catch {
    res.json(null);
  }
});

/** Club-Daten: Kader, Offizielle, Arena, Gründung (nur DEL2 liefert das). */
app.get('/api/:liga/club/:id', async (req, res) => {
  const liga = ligaAus(req.params.liga);
  if (!liga) return res.status(400).json({ fehler: 'Unbekannte Liga.' });
  if (liga !== 'del2') return res.json(null);
  const id = Number(req.params.id);
  if (!Number.isFinite(id) || id <= 0) return res.json(null);
  const info = await ladeClubInfo(id);
  res.json(info);
});

/**
 * Spiel-Details: Tore, Strafen, Drittel, Statistiken, Zuschauer.
 *
 * Ein laufendes Spiel ändert sich ständig, ein beendetes nie. Deshalb kurzer
 * Cache für laufende Spiele, langer für beendete.
 */
const spielDetailCache = new Map<string, { zeit: number; wert: unknown }>();

/**
 * Spiel-Detail für DEL und NHL.
 *
 * Beide Quellen liefern keine Unterseite mit Aufstellung, Toren und Dritteln —
 * dort gibt es nur die Spielliste. Damit die Spielseite trotzdem funktioniert,
 * wird das Detail aus dem bereits geladenen Spielplan gebaut. Fehlende Teile
 * (Tore, Aufstellung) bleiben leer; die Oberfläche zeigt dann ihren Hinweis.
 *
 * Vorher gab es nur `/api/del2/spiel/:id` — Tippen auf ein DEL- oder NHL-Spiel
 * endete mit „Spiel konnte nicht geladen werden."
 */
app.get('/api/:liga(del|nhl)/spiel/:id', (req, res) => {
  const liga = req.params.liga as Liga;
  const id = String(req.params.id);
  const spiel = CACHE[liga]?.spiele.find((s) => String(s.id) === id);
  if (!spiel) return res.status(404).json({ fehler: 'Spiel nicht gefunden.' });

  res.json({
    id: spiel.id,
    datum: spiel.datum,
    zeit: spiel.zeit,
    heim: spiel.heim?.name ?? '',
    gast: spiel.gast?.name ?? '',
    heimKurz: spiel.heim?.kurz ?? null,
    gastKurz: spiel.gast?.kurz ?? null,
    heimTore: spiel.heimTore,
    gastTore: spiel.gastTore,
    beendet: spiel.beendet,
    live: spiel.live,
    spieltag: spiel.spieltag,
    arena: null,
    zuschauer: null,
    drittel: spiel.drittel ?? [],
    tore: [],
    strafen: [],
    topSpieler: [],
    drittelWerte: [],
    teamStats: [],
    berichtTitel: null,
    berichtText: null,
    bilder: [],
    videos: [],
    lineup: [],
    stats: [],
    hinweis: 'Für diese Liga liefert die Quelle keine Einzelheiten zu Aufstellung und Toren.',
  });
});

/**
 * Großes Spielerfoto (200 × 266 statt 100 × 133).
 *
 * Der Spielerbogen liefert nur die kleine Variante — in der Kaderansicht war
 * das unscharf. Die Profilseite hat dasselbe Bild größer; hier wird nur die
 * URL durchgereicht, das Bild lädt der Browser direkt bei der Quelle.
 */
app.get('/api/del2/spielerfoto/:slug', async (req, res) => {
  const slug = String(req.params.slug);
  /*
   * Slug-Muster: Namen mit Akzenten sind erlaubt — „kevin-norén_7265" wurde
   * von der alten Prüfung `[a-z0-9-]` abgelehnt, das Foto fehlte dadurch.
   */
  if (!/^[\p{L}\p{N}-]+_\d+$/u.test(slug)) return res.status(400).json({ fehler: 'Ungültiger Spieler.' });
  const url = await holeGrossesFoto(slug);
  res.json({ url });
});

app.get('/api/del2/spiel/:id', async (req, res) => {
  const id = String(req.params.id);
  if (!/^\d{1,8}$/.test(id)) return res.status(400).json({ fehler: 'Ungültige Spiel-ID.' });

  const heim = String(req.query.heim ?? '');
  const gast = String(req.query.gast ?? '');
  const slug = heim && gast ? spielSlug(heim, gast) : String(req.query.slug ?? '');

  const schluessel = `${id}|${slug}`;
  const jetzt = Date.now();
  const alt = spielDetailCache.get(schluessel);
  // 30 s bei laufenden Spielen (live), 10 min bei beendeten
  const maxAlter = req.query.live === '1' ? 30_000 : 600_000;
  if (alt && jetzt - alt.zeit < maxAlter) return res.json(alt.wert);

  /*
   * Live-Status aus dem Spielplan mitgeben. Das Detail selbst kennt keinen
   * Status — ohne diese Übergabe blieb ein laufendes Spiel auf „Anstehend",
   * solange kein Tor gefallen war.
   */
  const imPlan = CACHE.del2?.spiele.find((s) => String(s.id) === id);
  const detail = await ladeSpielDetail(id, slug, imPlan?.live ?? false);
  if (!detail) return res.status(404).json({ fehler: 'Spiel nicht gefunden.' });

  /*
   * Fehlt im HTML ein Mannschaftsname (bei manchen Spielen steht der Gast nicht
   * im Kopftext), kommt er aus den Query-Parametern der App. Ohne diesen Schritt
   * blieb `gast` leer — und die App griff beim Wappen auf den ersten
   * Tabelleneintrag zurück, sodass beide Teams dasselbe Logo zeigten.
   */
  if (!detail.heim && heim) detail.heim = heim;
  if (!detail.gast && gast) detail.gast = gast;

  /*
   * Letzte Rettung: Namen aus dem bereits geladenen Spielplan ziehen.
   *
   * Aufrufe ohne Query-Parameter (Direktlink, Lesezeichen, geteilter Link)
   * hatten sonst leere Namen und die Seite brach ab. Der Spielplan liegt
   * ohnehin im Cache, also kostet das keinen zusätzlichen Abruf.
   */
  if (!detail.heim || !detail.gast) {
    const geplant = CACHE.del2.spiele.find((s) => String(s.id) === id);
    if (geplant) {
      if (!detail.heim) detail.heim = geplant.heim?.name ?? '';
      if (!detail.gast) detail.gast = geplant.gast?.name ?? '';
    }
  }
  const zeile = CACHE.del2.tabelle;
  const kurzFuer = (name: string): string | null => {
    const n = name.toLowerCase();
    const treffer = zeile.find((z) => {
      const t = z.team.toLowerCase();
      return t === n || t.startsWith(n) || n.startsWith(t.replace(/\s+[a-z]{2,4}$/, ''));
    });
    return treffer?.kurz ?? null;
  };
  if (!detail.heimKurz) detail.heimKurz = kurzFuer(detail.heim);
  if (!detail.gastKurz) detail.gastKurz = kurzFuer(detail.gast);

  spielDetailCache.set(schluessel, { zeit: jetzt, wert: detail });
  // Cache nicht unbegrenzt wachsen lassen
  if (spielDetailCache.size > 300) {
    const aeltester = [...spielDetailCache.entries()].sort((a, b) => a[1].zeit - b[1].zeit)[0];
    if (aeltester) spielDetailCache.delete(aeltester[0]);
  }
  res.json(detail);
});

/** Spieler-Details: Werte, Saisonhistorie. */
app.get('/api/del2/spieler/:slug', async (req, res) => {
  const slug = String(req.params.slug);
  /*
   * Slug-Muster: Namen mit Akzenten sind erlaubt — „kevin-norén_7265" wurde
   * von der alten Prüfung `[a-z0-9-]` abgelehnt, das Foto fehlte dadurch.
   */
  if (!/^[\p{L}\p{N}-]+_\d+$/u.test(slug)) return res.status(400).json({ fehler: 'Ungültiger Spieler.' });
  res.json(await ladeSpielerInfo(slug));
});


function ligaAus(roh: string): Liga | null {
  return roh === 'del2' || roh === 'del' || roh === 'nhl' ? roh : null;
}

/* -------------------------------------------------------------- Ausliefern */

/*
 * Web Push: Gerät anmelden, abmelden, testen.
 * Die Nutzerkennung ist die Konto-ID (das Spieler-Konto, nicht der Verein).
 */
app.use(
  '/api/push',
  requireKonto,
  pushRouter(pool as never, (req) => (req as { kontoId?: number }).kontoId ?? null, 'Icehockey'),
);

/* Kategorien, Ruhezeit und Verlauf der Benachrichtigungen. */
app.use(
  '/api/benachrichtigungen',
  requireKonto,
  benachrichtigungsRouter(pool as never, (req) => (req as { kontoId?: number }).kontoId ?? null),
);

app.use('/api/konto', kontoRouter);

/*
 * Android-Widgets: Kopplung und Status. Die Zahlen kommen aus demselben
 * Cache wie die App — ein zweiter Rechenweg wäre eine zweite Wahrheit.
 */
app.use(
  '/api/widget',
  widgetRouter({
    tabelle: (liga) => CACHE[liga].tabelle,
    spiele: (liga) => CACHE[liga].spiele,
  }),
);

/*
 * Kalender: Abo-Feed und Einzelspiel-Export.
 *
 * Steht vor dem Catch-all, weil der Feed eine `.ics`-Datei ausliefert und nicht
 * die Single-Page-App.
 */
app.use('/api/kalender', kalenderRouter);

const DIST = path.join(HIER, 'dist');
if (fs.existsSync(DIST)) {
  app.use(
    express.static(DIST, {
      index: false,
      /* Gehashte Bundles ein Jahr, Schrift und Symbole 30 Tage, Rest prüfen. */
      setHeaders: (res, datei) => {
        if (/(^|[\\/])assets[\\/]/.test(datei)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (/(^|[\/])(fonts|icons)[\/]/.test(datei) || /\.(png|webp|svg|ico)$/i.test(datei)) {
          /* Schrift und Symbole: kein Hash, aber praktisch unveraendert. */
          res.setHeader('Cache-Control', 'public, max-age=2592000');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
        }
      },
    }),
  );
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

/**
 * Läuft gerade ein Spiel — oder steht eines unmittelbar bevor?
 *
 * **Warum das nicht `s.live` allein sein darf:** del-2.org setzt im Spielplan
 * nur `data-status="played"` und `data-status="upcoming"`; einen `live`-Wert
 * gibt es dort nicht. Damit wurde `s.live` nie wahr und der 15-Sekunden-Takt
 * lief nie an — die App blieb während des ganzen Spiels auf dem Stand davor.
 *
 * Jetzt wird zusätzlich über die Uhrzeit entschieden: ein Spiel, das vor
 * höchstens 4 Stunden begonnen hat und noch nicht beendet ist, gilt als
 * laufend. So springt das Polling rechtzeitig an, auch wenn die Quelle den
 * Status erst spät nachzieht.
 */
function spielLaeuftVielleicht(s: Spiel): boolean {
  if (s.live) return true;
  if (s.beendet) return false;
  // Mit Berliner Ortszeit gerechnet — ein fester Versatz wäre im September
  // und im März eine Stunde falsch, das Polling spränge zu spät an.
  const minuten = minutenBisAnpfiff(s.datum, s.zeit);
  if (minuten == null) return false;
  // 10 Minuten vor Anpfiff anfangen, 4 Stunden danach aufhören
  return minuten <= 10 && minuten >= -4 * 60;
}

setInterval(() => {
  for (const l of ['del2', 'del', 'nhl'] as Liga[]) {
    if (CACHE[l].spiele.some(spielLaeuftVielleicht)) void aktualisiere(l, 'spiele');
  }
}, 15_000);

/**
 * Am Spieltag wandert die Basistabelle, sobald eine Partie abgepfiffen wird.
 * Der Zehn-Minuten-Takt war dafür zu grob: der Abpfiff von 20:25 stand erst um
 * 20:35 in der Tabelle. Solange an diesem Tag überhaupt gespielt wird, wird sie
 * alle zwei Minuten nachgezogen — nur dann, sonst bliebe es beim ruhigen Takt.
 */
function spieltagAktiv(spiele: Spiel[]): boolean {
  const heute = berlinerTag(Date.now());
  return spiele.some((s) => String(s.datum ?? '').slice(0, 10) === heute);
}

setInterval(() => {
  for (const l of ['del2', 'del', 'nhl'] as Liga[]) {
    if (spieltagAktiv(CACHE[l].spiele)) void aktualisiere(l, 'tabelle');
  }
}, 2 * MINUTE);

setInterval(() => {
  for (const l of ['del2', 'del', 'nhl'] as Liga[]) void aktualisiere(l, 'news');
}, 10 * MINUTE);

const PORT = Number(process.env.PORT) || 3000;

async function start() {
  setzeArchivPool(pool);
  await initKonten();
  await initKalenderArchiv();
  await initWidgets();
  // Erster Abruf, damit die App sofort Daten hat.
  for (const l of ['del2', 'del', 'nhl'] as Liga[]) {
    void aktualisiere(l, 'tabelle');
    void aktualisiere(l, 'spiele');
    void aktualisiere(l, 'news');
  }
  /*
   * Ohne VAPID-Schlüssel ist jeder Push still tot: `/api/push/key` antwortet
   * 503, kein Gerät meldet sich an, und in der App sieht es nach einem
   * Berechtigungsproblem aus. Genau das blieb unbemerkt, bis Tim fragte.
   * Deshalb steht der Zustand beim Start im Log.
   */
  const push = vapidSchluessel();
  console.log(
    push
      ? `[push] VAPID geladen (${push.publicKey.slice(0, 12)}…), Versand bereit`
      : '[push] VAPID-Schluessel fehlen — Benachrichtigungen bleiben stumm',
  );
  app.listen(PORT, () => console.log(`[icehockey] laeuft auf Port ${PORT}`));
}

void start();
