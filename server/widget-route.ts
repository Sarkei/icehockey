/**
 * Datenweg der Android-Widgets.
 *
 * Widgets laufen ohne geöffnete App und ohne Anmeldung im WebView. Sie
 * brauchen deshalb einen eigenen, schmalen Zugang: einen sechsstelligen Code
 * aus der App, den das Gerät einmal gegen ein Token tauscht. In der Datenbank
 * liegt nur der SHA-256 des Tokens — ein Datenbankabzug verrät damit keinen
 * Zugang.
 *
 * Die Zahlen kommen aus demselben Cache wie die App (Tabelle live
 * hochgerechnet, Spielplan derselbe). Ein zweiter Rechenweg wäre genau der
 * Fehler, der beim Fitness-Tracker zu abweichenden Werten im Widget geführt
 * hat.
 */

import { Router } from 'express';
import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { pool, requireKonto, type KontoRequest } from './konten.js';
import { type Liga, type Spiel, type TabellenZeile } from './ligen.js';
import { tabelleMitLage, zoneFuer } from './lagetabelle.js';
import { beginnAus } from './zeit.js';
import { ladeLiveStand } from './livestand.js';
import { wappenUrl } from './wappen.js';

/** Was der Router aus dem Server braucht — bewusst nur lesend. */
export type WidgetQuelle = {
  tabelle: (liga: Liga) => TabellenZeile[];
  spiele: (liga: Liga) => Spiel[];
};

const KODE_GUELTIG_MS = 10 * 60_000;
const TOKEN_PRAEFIX = 'ice_';

function hashe(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function zufallstoken(): string {
  return TOKEN_PRAEFIX + crypto.randomBytes(24).toString('base64url');
}

function zufallscode(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

export async function initWidgets(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS widget_kodes (
      id          SERIAL PRIMARY KEY,
      konto_id    INTEGER NOT NULL REFERENCES konten(id) ON DELETE CASCADE,
      code        TEXT NOT NULL,
      gueltig_bis TIMESTAMPTZ NOT NULL,
      verbraucht  BOOLEAN NOT NULL DEFAULT FALSE,
      erstellt    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS widget_geraete (
      id         SERIAL PRIMARY KEY,
      konto_id   INTEGER NOT NULL REFERENCES konten(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      geraet     TEXT NOT NULL DEFAULT 'Android',
      erstellt   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      zuletzt    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS widget_kodes_konto ON widget_kodes (konto_id)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS widget_geraete_konto ON widget_geraete (konto_id)`);
}

type TokenRequest = Request & { kontoId?: number; geraetId?: number };

/** Token aus `Authorization: Bearer …` prüfen und Konto daranhängen. */
function tokenAuth(quelle: WidgetQuelle) {
  return async (req: TokenRequest, res: Response, next: NextFunction): Promise<void> => {
    const kopf = String(req.headers.authorization ?? '');
    const token = kopf.startsWith('Bearer ') ? kopf.slice(7).trim() : '';
    if (!token.startsWith(TOKEN_PRAEFIX)) {
      res.status(401).json({ fehler: 'Nicht gekoppelt.' });
      return;
    }
    const r = await pool.query<{ id: number; konto_id: number }>(
      `SELECT id, konto_id FROM widget_geraete WHERE token_hash = $1`,
      [hashe(token)],
    );
    const zeile = r.rows[0];
    if (!zeile) {
      res.status(401).json({ fehler: 'Nicht gekoppelt.' });
      return;
    }
    await pool.query(`UPDATE widget_geraete SET zuletzt = NOW() WHERE id = $1`, [zeile.id]);
    req.kontoId = zeile.konto_id;
    req.geraetId = zeile.id;
    void quelle;
    next();
  };
}

type LiveZeile = TabellenZeile & { livePunkte?: number; liveRang?: number };

/** Verein aus dem Konto in der Tabelle finden — dieselbe Regel wie die Startseite. */
function tabellenzeile(tabelle: LiveZeile[], verein: string): LiveZeile | null {
  const gesucht = verein.trim().toLowerCase();
  if (!gesucht) return null;
  return (
    tabelle.find((z) => {
      const n = z.team.toLowerCase();
      return n.includes(gesucht) || gesucht.includes(n.replace(/\s+[a-z]{2,4}$/i, '').trim());
    }) ?? null
  );
}

/** Spielt der Verein in dieser Partie? */
function beteiligt(spiel: Spiel, verein: string): boolean {
  const gesucht = verein.trim().toLowerCase();
  return (
    spiel.heim.name.toLowerCase().includes(gesucht) ||
    spiel.gast.name.toLowerCase().includes(gesucht)
  );
}

export async function statusAntwort(
  quelle: WidgetQuelle,
  liga: Liga,
  verein: string,
  kurz: string,
): Promise<unknown> {
  const jetzt = Date.now();
  const lageTabelle = tabelleMitLage(quelle.tabelle(liga), quelle.spiele(liga), jetzt);
  const tabelle = lageTabelle.zeilen;
  const zeile = tabellenzeile(tabelle, verein);
  const heute = new Date(jetzt).toISOString().slice(0, 10);

  const eigene = quelle
    .spiele(liga)
    .filter((s) => beteiligt(s, verein) || (kurz !== '' && beteiligt(s, kurz)));

  const laufend = eigene.find((s) => s.live && s.heimTore != null && s.gastTore != null) ?? null;
  /*
   * Drittel, Spieluhr und Torschüsse stehen nicht im Spielplan — dafür wird die
   * Spielseite der laufenden Partie einmal gelesen (in `livestand.ts` 20 s
   * zwischengespeichert).
   */
  const detail = laufend ? await ladeLiveStand(liga, laufend) : null;

  /*
   * Wer spielt gerade in der Liga? Kurzname → Stand und Lage. Kommt aus
   * `lagetabelle.ts`, also aus derselben Rechnung wie die Tabelle der App —
   * ein zweiter Rechenweg wäre genau der Fehler, der beim Fitness-Tracker
   * zu abweichenden Zahlen geführt hat.
   */
  const ligaSpiele = quelle.spiele(liga);
  const liveStand = lageTabelle.felder;
  /*
   * Wann die große Tabelle die Live-Spalten trägt (ab einer Stunde vor dem
   * ersten Anpfiff bis zum letzten Abpfiff), steht in `lagetabelle.ts` —
   * dieselbe Regel für App und Widget.
   */
  const ligaFenster = lageTabelle.ligaFenster;

  /* Nächster Anpfiff der Liga: damit der Wecker der Widgets pünktlich in den
     Live-Takt springt statt auf den halbstündlichen Launcher-Takt zu warten. */
  const naechsterAnpfiff = ligaSpiele
    .filter((s) => !s.beendet && !s.live && s.heimTore == null)
    .map((s) => ({ beginn: beginnAus(s.datum, s.zeit), spiel: s }))
    .filter((x) => x.beginn && x.beginn.getTime() > jetzt)
    .sort((a, b) => a.beginn!.getTime() - b.beginn!.getTime())[0];

  /*
   * `!s.live` ist wichtig: ein laufendes Spiel ist nicht beendet und stand
   * deshalb zusätzlich unter „nächstes Spiel" — im Widget und in der App
   * dieselbe Partie zweimal. Läuft sie, liefert der `live`-Zweig.
   */
  const kommend = eigene
    .filter((s) => !s.beendet && !s.live)
    .sort(
      (a, b) =>
        String(a.datum ?? '9999').localeCompare(String(b.datum ?? '9999')) ||
        String(a.zeit ?? '').localeCompare(String(b.zeit ?? '')),
    )[0];

  const fertig = eigene
    .filter((s) => s.beendet && s.heimTore != null && s.gastTore != null)
    .sort((a, b) => String(b.datum ?? '').localeCompare(String(a.datum ?? '')));

  let siege = 0;
  let niederlagen = 0;
  for (const s of fertig) {
    const heim = s.heim.name.toLowerCase().includes(verein.toLowerCase());
    const eigen = heim ? s.heimTore! : s.gastTore!;
    const gegner = heim ? s.gastTore! : s.heimTore!;
    if (eigen > gegner) siege += 1;
    else if (eigen < gegner) niederlagen += 1;
  }

  const naechstes = kommend
    ? (() => {
        const heim = kommend.heim.name.toLowerCase().includes(verein.toLowerCase());
        const gegner = heim ? kommend.gast : kommend.heim;
        return {
          spielId: kommend.id,
          gegner: gegner.name,
          gegnerKurz: gegner.kurz,
          zuhause: heim,
          datum: kommend.datum,
          zeit: kommend.zeit,
          spieltag: kommend.spieltag,
          beginn: beginnAus(kommend.datum, kommend.zeit)?.toISOString() ?? null,
          wettbewerb: liga.toUpperCase(),
          /*
           * Beide Seiten mit Namen und Wappen: das Widget zeigt die Paarung
           * als zwei Zeilen mit Vereinswappen. Vorher stand dort nur
           * „SBR – DRE" in Grau, Tim: „die teams wieder schöner darstellen".
           */
          heimName: kommend.heim.name,
          gastName: kommend.gast.name,
          heimLogo: wappenUrl(kommend.heim.name) ?? kommend.heim.logo ?? null,
          gastLogo: wappenUrl(kommend.gast.name) ?? kommend.gast.logo ?? null,
        };
      })()
    : null;

  const letztes = fertig[0]
    ? (() => {
        const heim = fertig[0].heim.name.toLowerCase().includes(verein.toLowerCase());
        const eigen = heim ? fertig[0].heimTore! : fertig[0].gastTore!;
        const gegner = heim ? fertig[0].gastTore! : fertig[0].heimTore!;
        return {
          datum: fertig[0].datum,
          text: `${eigen}:${gegner} ${heim ? 'gegen' : 'bei'} ${
            heim ? fertig[0].gast.name : fertig[0].heim.name
          }`,
          sieg: eigen > gegner,
        };
      })()
    : null;

  return {
    verbunden: true,
    /*
     * `beginn` gehört auch in den Live-Zweig, nicht nur zu `naechstes`: die
     * Widgets zählen während der Partie die Spielzeit hoch und brauchen dafür
     * den Anpfiff. Ohne den Wert stünde dort nur der Stand ohne Uhr.
     */
    live: laufend
      ? {
          spielId: laufend.id,
          heim: laufend.heim.kurz,
          gast: laufend.gast.kurz,
          heimName: laufend.heim.name,
          gastName: laufend.gast.name,
          /*
           * Wappen fürs Widget: die Spielplan-Logos sind 50 px groß und im
           * Widget unscharf. `wappenUrl` liefert die 100-px-Fassung, fallend
           * auf das Logo der Quelle.
           */
          heimLogo: wappenUrl(laufend.heim.name) ?? laufend.heim.logo ?? null,
          gastLogo: wappenUrl(laufend.gast.name) ?? laufend.gast.logo ?? null,
          heimTore: laufend.heimTore,
          gastTore: laufend.gastTore,
          /* Drittel aus der Spielseite, sonst die Anzahl der Drittel-Ergebnisse. */
          drittel: detail?.drittel ?? laufend.drittel?.length ?? 0,
          uhrSekunden: detail?.uhrSekunden ?? null,
          dauerSekunden: detail?.dauerSekunden ?? null,
          abgerufen: detail?.abgerufen ?? null,
          schuesseHeim: detail?.schuesseHeim ?? null,
          schuesseGast: detail?.schuesseGast ?? null,
          /* Wer gerade in Überzahl spielt („heim"/„gast") und wie lange noch. */
          ueberzahl: detail?.ueberzahl ?? null,
          ueberzahlSekunden: detail?.ueberzahlSekunden ?? null,
          beginn: beginnAus(laufend.datum, laufend.zeit)?.toISOString() ?? null,
          spieltag: laufend.spieltag,
          zuhause: laufend.heim.name.toLowerCase().includes(verein.toLowerCase()),
        }
      : null,
    verein: { name: verein, kurz },
    liga,
    heute,
    naechstes,
    letztes,
    tabelle: zeile
      ? {
          platz: zeile.liveRang || zeile.rang,
          teams: tabelle.length,
          punkte: zeile.livePunkte ?? zeile.punkte,
          spiele: zeile.spiele,
          diff: zeile.diff,
          form: (zeile.form ?? '').split('').slice(0, 5),
          bilanz: { siege, niederlagen, gesamt: fertig.length },
          spitze: Math.max(...tabelle.map((z) => z.livePunkte ?? z.punkte), 0),
        }
      : null,
    /* Die ganze Liga für das große Widget — Rang und Punkte live gerechnet. */
    tabelleZeilen: tabelle.map((z) => {
      /* Das Kürzel hängt in der Quelle am Namen („Düsseldorfer EG DEG“); im
         Widget steht es nirgends, also weg damit — sonst kürzt die Ellipse
         genau den Teil ab, den man lesen will. */
      const ohneKuerzel =
        z.kurz && z.team.endsWith(z.kurz) ? z.team.slice(0, -z.kurz.length).trim() : z.team;
      const info = liveStand.get(z.kurz);
      const livePunkte = z.livePunkte ?? z.punkte;
      const rang = z.liveRang || z.rang;
      /*
       * `info` existiert für jeden Verein — leer heißt nur „keine Partie".
       * Die Marke selbst steht in `marke`; `Boolean(info)` war der Fehler, der
       * jedem Team ein LIVE gab.
       */
      const marke = info?.marke ?? 'keine';
      return {
        rang,
        team: ohneKuerzel || z.team,
        kurz: z.kurz,
        spiele: z.spiele,
        punkte: livePunkte,
        /*
         * Punkte der heutigen Partie: bei laufender Partie +3 bei Führung,
         * nach dem Abpfiff die tatsächlich geholten — Tim will in der Tabelle
         * „den ganzen Spieltag lang" sehen, wer wie viele Punkte bekommen hat.
         * `livePunkte - z.punkte` wäre nach dem Abpfiff 0, weil die
         * Basistabelle das Ergebnis längst selbst zählt.
         */
        zuwachs: info?.punkteHeute ?? 0,
        /*
         * Spielt der Verein am heutigen Spieltag? Das Widget hält die
         * Zuwachs-Spalte in jeder Zeile frei, damit Spiele und Punkte nicht
         * verrutschen — gefüllt wird sie nur hier.
         */
        spieltHeute: info?.spieltHeute ?? false,
        /*
         * Tore-Differenz für die Spalte „±": sie steht am Spieltag bei jedem
         * Verein, auch bei spielfreien — Tim: „hinten bei +/- bei allen Teams".
         * Dieselbe Zahl wie „Differenz" in den Details der App-Tabelle.
         */
        diff: z.diff,
        /* Pfeil neben dem Rang: Plätze gegenüber dem Stand vor dem Spieltag. */
        plaetze: info?.plaetze ?? 0,
        /*
         * Ergebnis der heutigen Partie („3:2") samt S/N/U. Es bleibt bis
         * Mitternacht stehen, damit man den Spieltag im Widget nachlesen kann.
         */
        ergebnis: info?.ergebnis ?? '',
        zeichen: info?.zeichen ?? '',
        beendet: info?.beendet ?? false,
        lage: marke === 'live' ? info?.lage ?? null : null,
        live: marke === 'live',
        bald: marke === 'bald',
        marke,
        stand: marke === 'live' ? info?.stand ?? null : null,
        /* Anpfiff der heutigen Partie („19:30") — steht in der Marke vor dem Spiel. */
        anpfiff: marke === 'bald' ? info?.anpfiff ?? null : null,
        /* Saisonzone für die Markierung am Rang — dieselbe Regel wie in der App. */
        zone: zoneFuer(rang, tabelle.length, liga),
        eigen:
          z.team.toLowerCase().includes(verein.toLowerCase()) ||
          (kurz !== '' && z.kurz.toLowerCase() === kurz.toLowerCase()),
      };
    }),
    /*
     * `liveStand` ist `lageTabelle.felder` und enthält jeden Verein — `size > 0`
     * war deshalb immer wahr und das Widget schrieb „1 live", auch wenn längst
     * niemand mehr spielte. Ob wirklich gespielt wird, sagt die Rechnung.
     */
    ligaLive: lageTabelle.ligaLive,
    /* Ab einer Stunde vor dem ersten Anpfiff trägt die Tabelle Live-Spalten. */
    ligaFenster,
    ligaAnpfiff: naechsterAnpfiff?.beginn?.toISOString() ?? null,
    stand: jetzt,
  };
}

export function widgetRouter(quelle: WidgetQuelle): Router {
  const router = Router();

  /** In der App: Code erzeugen (nur angemeldet). */
  router.post('/kopplung', requireKonto, async (req: KontoRequest, res) => {
    const code = zufallscode();
    await pool.query(
      `INSERT INTO widget_kodes (konto_id, code, gueltig_bis) VALUES ($1,$2,$3)`,
      [req.kontoId, code, new Date(Date.now() + KODE_GUELTIG_MS)],
    );
    res.json({ code, gueltigBis: new Date(Date.now() + KODE_GUELTIG_MS).toISOString() });
  });

  /** Im Widget: Code gegen Token tauschen (ohne Anmeldung). */
  router.post('/paar', async (req: Request, res) => {
    const code = String(req.body?.code ?? '').replace(/\D/g, '');
    const geraet = String(req.body?.geraet ?? 'Android').slice(0, 60);
    if (code.length !== 6) {
      res.status(400).json({ fehler: 'Code braucht sechs Ziffern.' });
      return;
    }
    const r = await pool.query<{ id: number; konto_id: number }>(
      `SELECT id, konto_id FROM widget_kodes
        WHERE code = $1 AND verbraucht = FALSE AND gueltig_bis > NOW()
        ORDER BY erstellt DESC LIMIT 1`,
      [code],
    );
    const kode = r.rows[0];
    if (!kode) {
      res.status(404).json({ fehler: 'Code unbekannt oder abgelaufen.' });
      return;
    }
    await pool.query(`UPDATE widget_kodes SET verbraucht = TRUE WHERE id = $1`, [kode.id]);

    const token = zufallstoken();
    await pool.query(
      `INSERT INTO widget_geraete (konto_id, token_hash, geraet) VALUES ($1,$2,$3)`,
      [kode.konto_id, hashe(token), geraet],
    );
    res.json({ token, geraet });
  });

  /** Widgets: alles, was sie anzeigen dürfen. */
  router.get('/status', tokenAuth(quelle), async (req: TokenRequest, res) => {
    const r = await pool.query<{ liga: Liga; verein_name: string; verein_id: number | null }>(
      `SELECT liga, verein_name, verein_id FROM konten WHERE id = $1`,
      [req.kontoId],
    );
    const konto = r.rows[0];
    if (!konto) {
      res.status(401).json({ fehler: 'Konto nicht gefunden.' });
      return;
    }
    const kurz = konto.verein_name
      .split(' ')
      .filter((w) => w.length > 2)
      .slice(-1)[0] ?? '';
    res.json(await statusAntwort(quelle, konto.liga, konto.verein_name, kurz));
  });

  /** Profil: gekoppelte Geräte anzeigen und trennen. */
  router.get('/geraete', requireKonto, async (req: KontoRequest, res) => {
    const r = await pool.query(
      `SELECT id, geraet, erstellt, zuletzt FROM widget_geraete
        WHERE konto_id = $1 ORDER BY zuletzt DESC`,
      [req.kontoId],
    );
    res.json({ geraete: r.rows });
  });

  router.delete('/geraete/:id', requireKonto, async (req: KontoRequest, res) => {
    await pool.query(`DELETE FROM widget_geraete WHERE id = $1 AND konto_id = $2`, [
      Number(req.params.id),
      req.kontoId,
    ]);
    res.json({ ok: true });
  });

  return router;
}
