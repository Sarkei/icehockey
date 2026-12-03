/**
 * Kalender-Routen.
 *
 *   GET   /api/kalender/ich        eigene Einstellungen + Abo-Adresse (angemeldet)
 *   POST  /api/kalender/ich/neu    neues Abo-Geheimnis (angemeldet)
 *   GET   /api/kalender/:token.ics Abo-Feed des Kontos (ohne Anmeldung)
 *   GET   /api/kalender/einzel.ics einzelnes Spiel zum Herunterladen (ohne Anmeldung)
 *
 * Der Feed selbst kann keine Kopfzeilen mit Anmeldung mitschicken — Kalender
 * holen Abos anonym ab. Deshalb steckt das Geheimnis in der Adresse. Wer sie
 * hat, sieht nur den Spielplan des Vereins, keine Kontodaten.
 */

import { Router, type Request, type Response } from 'express';
import { pool, requireKonto, kontoAusKalenderToken, erneuereKalenderToken, type KontoRequest } from './konten.js';
import { spieleFuer, tabelleFuer, type Liga } from './ligen.js';
import { saisonSpiele } from './saison.js';
import {
  baueIcs,
  spieleFuerVerein,
  type KalenderOptionen,
  type SpielFuerKalender,
} from './kalender.js';
import { archivSpiele, archivUebersicht, type ArchivSpiel } from './kalender-archiv.js';

/* --------------------------------------------------------------- Adressen */

/**
 * Basisadresse der App aus der Anfrage ableiten.
 *
 * Hinter dem Cloudflare-Tunnel ist `req.protocol` http; der echte Name steht in
 * `X-Forwarded-Host`. Ohne diesen Schritt stünde im Abo-Link „http://localhost".
 */
function basisUrl(req: Request): string {
  const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '').split(',')[0].trim();
  const proto = String(req.headers['x-forwarded-proto'] ?? req.protocol ?? 'https').split(',')[0].trim();
  if (!host) return 'https://eishockey.nas-timgreen.com';
  return `${proto === 'http' && !host.includes('nas-timgreen') ? 'https' : proto}://${host}`;
}

/** Liga-Kürzel prüfen. */
function alsLiga(wert: string | null | undefined): Liga {
  return wert === 'del' || wert === 'nhl' ? wert : 'del2';
}

/* --------------------------------------------------------- Konto-Abfragen */

/* ----------------------------------------------------------------- Router */

export const kalenderRouter = Router();

/** Einstellungen und Abo-Adresse des angemeldeten Kontos. */
kalenderRouter.get('/ich', requireKonto, async (req: KontoRequest, res: Response) => {
  const r = await pool.query<{
    verein_name: string;
    liga: string;
    kalender_token: string | null;
    kalender_heimspiele_nur: boolean;
    kalender_ergebnis_im_titel: boolean;
    kalender_erinnerung_minuten: number;
  }>(
    `SELECT verein_name, liga, kalender_token, kalender_heimspiele_nur,
            kalender_ergebnis_im_titel, kalender_erinnerung_minuten
       FROM konten WHERE id = $1`,
    [req.kontoId],
  );
  const k = r.rows[0];
  if (!k) return res.status(404).json({ fehler: 'Konto nicht gefunden.' });

  /*
   * Beim ersten Aufruf gleich ein Geheimnis erzeugen. Sonst müsste der Nutzer
   * erst einen Knopf drücken, bevor er den Link sieht — und ohne Link ist die
   * Karte im Profil leer.
   */
  let token = k.kalender_token;
  if (!token) token = await erneuereKalenderToken(req.kontoId!);

  res.json({
    kalender: {
      verein: k.verein_name,
      liga: k.liga,
      token,
      url: `${basisUrl(req)}/api/kalender/${token}.ics`,
      webcal: `webcal://${basisUrl(req).replace(/^https?:\/\//, '')}/api/kalender/${token}.ics`,
      optionen: {
        heimspieleNur: k.kalender_heimspiele_nur,
        ergebnisImTitel: k.kalender_ergebnis_im_titel,
        erinnerungMinuten: k.kalender_erinnerung_minuten,
      },
    },
  });
});

/**
 * Diagnose: was liegt im Archiv, wie viele Termine entstehen daraus.
 * Nur mit Anmeldung, damit die Zahlen nicht öffentlich stehen.
 */
kalenderRouter.get('/ich/archiv', requireKonto, async (req: KontoRequest, res: Response) => {
  const r = await pool.query<{ liga: string; verein_name: string }>(
    `SELECT liga, verein_name FROM konten WHERE id = $1`,
    [req.kontoId],
  );
  const k = r.rows[0];
  if (!k) return res.status(404).json({ fehler: 'Konto nicht gefunden.' });

  const liga = alsLiga(k.liga);
  res.json({
    liga,
    verein: k.verein_name,
    saison: await archivUebersicht(liga),
  });
});

/** Neues Geheimnis — der alte Link wird damit ungültig. */
kalenderRouter.post('/ich/neu', requireKonto, async (req: KontoRequest, res: Response) => {
  const token = await erneuereKalenderToken(req.kontoId!);
  if (!token) return res.status(500).json({ fehler: 'Konnte den Link nicht erneuern.' });
  res.json({
    url: `${basisUrl(req)}/api/kalender/${token}.ics`,
    webcal: `webcal://${basisUrl(req).replace(/^https?:\/\//, '')}/api/kalender/${token}.ics`,
  });
});

/**
 * Einzelnes Spiel als ICS-Datei.
 *
 * Weg zum „in den Kalender legen": die Datei wird heruntergeladen und beim
 * Öffnen fragt das Handy, in welchen Kalender der Termin soll. Anders als beim
 * Abo landet der Termin wirklich im gewählten Kalender.
 */
kalenderRouter.get('/einzel.ics', async (req: Request, res: Response) => {
  const heim = String(req.query.heim ?? '').trim();
  const gast = String(req.query.gast ?? '').trim();
  const datum = String(req.query.datum ?? '').trim();
  const zeit = String(req.query.zeit ?? '').trim() || null;
  const id = String(req.query.id ?? '').trim() || `einzel-${datum}-${heim}-${gast}`;
  const liga = alsLiga(String(req.query.liga ?? ''));
  const arena = String(req.query.arena ?? '').trim() || null;

  if (!heim || !gast || !/^\d{4}-\d{2}-\d{2}$/.test(datum)) {
    return res.status(400).json({ fehler: 'heim, gast und datum (YYYY-MM-DD) sind nötig.' });
  }

  const spiel = {
    id,
    datum,
    zeit,
    heim: { name: heim, kurz: heim.slice(0, 3).toUpperCase() },
    gast: { name: gast, kurz: gast.slice(0, 3).toUpperCase() },
    heimTore: null,
    gastTore: null,
    live: false,
    beendet: false,
    spieltag: null,
    arena,
    zuschauer: null,
  };

  const ics = baueIcs({
    verein: heim,
    liga,
    spiele: [spiel],
    optionen: { heimspieleNur: false, ergebnisImTitel: false, erinnerungMinuten: 60 },
    appBasis: basisUrl(req),
    // Kein Datumsfilter: das Spiel könnte auch in der Vergangenheit liegen.
    abDatum: new Date(0),
    stand: new Date(),
  });

  const dateiname = `${datum}-${heim}-${gast}`.replace(/[^a-zA-Z0-9-]+/g, '_');
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${dateiname}.ics"`);
  res.send(ics);
});

/**
 * Der eigentliche Abo-Feed.
 *
 * `:datei` enthält `<token>.ics`. Bewusst nicht als eigene Route mit Endung:
 * Express wertet den Punkt sonst als Format und die Route greift nicht.
 */
kalenderRouter.get('/:datei', async (req: Request, res: Response) => {
  const datei = String(req.params.datei ?? '');
  if (!datei.endsWith('.ics')) return res.status(404).json({ fehler: 'Nicht gefunden.' });
  const token = datei.slice(0, -4);

  const konto = await kontoAusKalenderToken(token);
  if (!konto) return res.status(404).json({ fehler: 'Dieser Kalender-Link ist ungültig.' });

  const liga = alsLiga(konto.liga);
  const optionen: KalenderOptionen = {
    heimspieleNur: konto.kalender_heimspiele_nur,
    ergebnisImTitel: konto.kalender_ergebnis_im_titel,
    erinnerungMinuten: konto.kalender_erinnerung_minuten ?? 60,
  };

  /*
   * Ab dem Saisonbeginn, nicht ab heute. Wer den Kalender zum ersten Mal
   * abonniert, will den Spielplan auch rückwirkend sehen — und das Handy zeigt
   * ohnehin nur, was in seinem Zeitfenster liegt.
   *
   * Die Grenze liegt am 1. Juli, also in der Sommerpause: damit ist die erste
   * Partie der neuen Saison (September) sicher drin und die letzte der alten
   * (März/April) auch.
   */
  const jetzt = new Date();
  const saisonStartJahr = jetzt.getUTCMonth() >= 6 ? jetzt.getUTCFullYear() : jetzt.getUTCFullYear() - 1;
  const saisonStart = new Date(`${saisonStartJahr}-07-01T00:00:00Z`);

  /*
   * Kürzel des Vereins aus der Tabelle. Die DEL2 nennt ihn im Spielplan aus,
   * die NHL dagegen nur als „TOR" / „CAR" — ohne Kürzel bliebe dort der halbe
   * Spielplan außen vor. Wird auch für den Archiv-Filter gebraucht.
   */
  let kurz = '';
  try {
    const zeilen = await tabelleFuer(liga);
    const gesucht = konto.verein_name.toLowerCase();
    const treffer = zeilen.find((z) => {
      const team = z.team.toLowerCase();
      return team.includes(gesucht) || gesucht.includes(team) || z.kurz.toLowerCase() === gesucht;
    });
    kurz = treffer?.kurz ?? '';
  } catch {
    /* Ohne Tabelle wird über den Namen gefiltert — das reicht für DEL2/DEL. */
  }

  let spiele: SpielFuerKalender[];
  try {
    const alle = await saisonSpiele(liga, konto.verein_name, kurz, () => spieleFuer(liga));
    spiele = spieleFuerVerein(alle, kurz ? [konto.verein_name, kurz] : [konto.verein_name]);
  } catch (e) {
    console.warn('[kalender] Feed', e instanceof Error ? e.message : e);
    spiele = [];
  }

  /*
   * Archiv dazu.
   *
   * Die Quelle kennt nur die laufende Saison; sobald die nächste anbricht,
   * wären die alten Partien aus dem Abo verschwunden und das Handy würde sie
   * löschen. Das Archiv hält sie fest. Ein Spiel aus dem aktuellen Abruf hat
   * Vorrang — dort stehen der neue Stand und die Uhrzeit.
   */
  try {
    const alt = await archivSpiele(liga);
    if (alt.length) {
      const eigene = spieleFuerVerein(alt as ArchivSpiel[], kurz ? [konto.verein_name, kurz] : [konto.verein_name]);
      const bekannt = new Set(spiele.map((s) => s.id));
      spiele = [...spiele, ...eigene.filter((s) => !bekannt.has(s.id))];
    }
  } catch (e) {
    console.warn('[kalender] Archiv im Feed:', e instanceof Error ? e.message : e);
  }

  const ics = baueIcs({
    verein: konto.verein_name,
    liga,
    spiele,
    optionen,
    appBasis: basisUrl(req),
    abDatum: saisonStart,
    stand: new Date(),
  });

  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=1800');
  res.send(ics);
});
