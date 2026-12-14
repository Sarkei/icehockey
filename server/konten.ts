/**
 * Benutzerkonten.
 *
 * Tim will, dass mehrere Leute die App nutzen können — also braucht jeder ein
 * eigenes Konto mit eigenem Lieblingsverein und eigener Push-Konfiguration.
 *
 * Passwörter werden mit scrypt gehasht (in Node enthalten, keine extra
 * Abhängigkeit). Die Sitzung läuft über ein signiertes JWT im
 * Authorization-Header; kein Cookie, damit die App auch als PWA sauber läuft.
 */

import crypto from 'node:crypto';
import { Router, type Request, type Response, type NextFunction } from 'express';
import pg from 'pg';
import { neuerToken } from './kalender.js';
import { basisUrl } from './adresse.js';
import {
  RESET_MINUTEN,
  baueResetMail,
  hasheResetToken,
  istTokenForm,
  neuerResetToken,
  resetAdresse,
  sendeResetMail,
} from './passwort-reset.js';

/** Spalten des Kontos — einmal definiert, damit keine Abfrage eine vergisst. */
const KONTO_SPALTEN = `SELECT id, email, name, liga, verein_name, verein_id, push_aktiv,
  kalender_token, kalender_heimspiele_nur, kalender_ergebnis_im_titel,
  kalender_erinnerung_minuten FROM konten`;

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL ?? 'postgres://icehockey:icehockey@icehockey-db:5432/icehockey',
});

const JWT_SECRET = process.env.JWT_SECRET ?? '';
const TOKEN_TAGE = 30;

export type Konto = {
  id: number;
  email: string;
  name: string;
  liga: string;
  verein_name: string;
  verein_id: number | null;
  push_aktiv: boolean;
  /** Geheimnis des ICS-Abo-Links; null = noch kein Kalender erzeugt. */
  kalender_token: string | null;
  kalender_heimspiele_nur: boolean;
  kalender_ergebnis_im_titel: boolean;
  kalender_erinnerung_minuten: number;
};

/* ------------------------------------------------------------ Datenbank */

export async function initKonten(): Promise<void> {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS konten (
        id             SERIAL PRIMARY KEY,
        email          TEXT NOT NULL UNIQUE,
        passwort_hash  TEXT NOT NULL,
        name           TEXT NOT NULL DEFAULT '',
        liga           TEXT NOT NULL DEFAULT 'del2',
        verein_name    TEXT NOT NULL DEFAULT 'Starbulls Rosenheim',
        verein_id      INTEGER,
        push_aktiv     BOOLEAN NOT NULL DEFAULT false,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    /*
     * Kalender-Abo. Als ALTER TABLE statt in CREATE TABLE, weil die Tabelle auf
     * dem NAS schon existiert und ihre Konten behalten soll.
     */
    await pool.query(`
      ALTER TABLE konten
        ADD COLUMN IF NOT EXISTS kalender_token TEXT,
        ADD COLUMN IF NOT EXISTS kalender_heimspiele_nur BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS kalender_ergebnis_im_titel BOOLEAN NOT NULL DEFAULT true,
        ADD COLUMN IF NOT EXISTS kalender_erinnerung_minuten INTEGER NOT NULL DEFAULT 60;
    `);
    await pool.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS konten_kalender_token_idx
         ON konten (kalender_token) WHERE kalender_token IS NOT NULL;`,
    );
    /*
     * Passwort-Reset. Gespeichert wird nur der Hash des Tokens; das Klartext-
     * Geheimnis geht ausschließlich per Mail raus.
     */
    await pool.query(`
      CREATE TABLE IF NOT EXISTS passwort_resets (
        id           SERIAL PRIMARY KEY,
        konto_id     INTEGER NOT NULL REFERENCES konten(id) ON DELETE CASCADE,
        token_hash   TEXT NOT NULL UNIQUE,
        gueltig_bis  TIMESTAMPTZ NOT NULL,
        benutzt_am   TIMESTAMPTZ,
        erstellt_am  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await pool.query(
      `CREATE INDEX IF NOT EXISTS passwort_resets_konto_idx ON passwort_resets (konto_id);`,
    );
    console.log('[konten] Tabelle bereit');
  } catch (e) {
    console.error('[konten] Datenbank nicht erreichbar:', e instanceof Error ? e.message : e);
  }
}

/* ------------------------------------------------------------- Kalender */

/** Konto anhand des Abo-Geheimnisses finden. */
export async function kontoAusKalenderToken(token: string): Promise<Konto | null> {
  if (!/^[a-f0-9]{32,80}$/i.test(token)) return null;
  const r = await pool.query<Konto>(`${KONTO_SPALTEN} WHERE kalender_token = $1`, [token]);
  return r.rows[0] ?? null;
}

/** Neues Abo-Geheimnis setzen und zurückgeben. */
export async function erneuereKalenderToken(id: number): Promise<string | null> {
  const token = neuerToken();
  const r = await pool.query<{ kalender_token: string }>(
    `UPDATE konten SET kalender_token = $2, updated_at = NOW() WHERE id = $1
     RETURNING kalender_token`,
    [id, token],
  );
  return r.rows[0]?.kalender_token ?? null;
}

/* ------------------------------------------------------------- Passwort */

/** scrypt-Hash mit eigenem Salt, Format `salt:hash`. */
function hashe(passwort: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(passwort, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function pruefeHash(passwort: string, gespeichert: string): boolean {
  const [salt, hash] = gespeichert.split(':');
  if (!salt || !hash) return false;
  const versuch = crypto.scryptSync(passwort, salt, 64);
  const original = Buffer.from(hash, 'hex');
  // Zeitkonstanter Vergleich — kein Rückschluss über die Laufzeit.
  return versuch.length === original.length && crypto.timingSafeEqual(versuch, original);
}

/* ---------------------------------------------------------------- Token */

function base64url(b: Buffer): string {
  return b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function tokenBauen(kontoId: number): string {
  const kopf = base64url(Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const jetzt = Math.floor(Date.now() / 1000);
  const inhalt = base64url(
    Buffer.from(JSON.stringify({ sub: kontoId, iat: jetzt, exp: jetzt + TOKEN_TAGE * 86_400 })),
  );
  const signatur = base64url(
    crypto.createHmac('sha256', JWT_SECRET).update(`${kopf}.${inhalt}`).digest(),
  );
  return `${kopf}.${inhalt}.${signatur}`;
}

function tokenLesen(token: string): number | null {
  const teile = token.split('.');
  if (teile.length !== 3) return null;
  const [kopf, inhalt, signatur] = teile;
  const erwartet = base64url(
    crypto.createHmac('sha256', JWT_SECRET).update(`${kopf}.${inhalt}`).digest(),
  );
  if (signatur !== erwartet) return null;
  try {
    const d = JSON.parse(Buffer.from(inhalt, 'base64').toString()) as { sub?: number; exp?: number };
    if (!d.sub || !d.exp || d.exp * 1000 < Date.now()) return null;
    return Number(d.sub);
  } catch {
    return null;
  }
}

/* --------------------------------------------------------- Middleware */

export type KontoRequest = Request & { kontoId?: number };

export function requireKonto(req: KontoRequest, res: Response, next: NextFunction): void {
  const kopf = String(req.headers.authorization ?? '');
  const token = kopf.startsWith('Bearer ') ? kopf.slice(7) : '';
  const id = token ? tokenLesen(token) : null;
  if (!id) {
    res.status(401).json({ fehler: 'Bitte anmelden.' });
    return;
  }
  req.kontoId = id;
  next();
}

/** Alle Konten einer Liga mit aktivem Push — für die Tor-Benachrichtigung. */
export async function holeKontoMitFavorit(liga: string): Promise<Konto[]> {
  try {
    const r = await pool.query<Konto>(`${KONTO_SPALTEN} WHERE liga = $1 AND push_aktiv = true`, [
      liga,
    ]);
    return r.rows;
  } catch {
    return [];
  }
}

/* -------------------------------------------------------------- Routen */

export const kontoRouter = Router();

/** Registrierung. */
kontoRouter.post('/registrieren', async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const passwort = String(req.body?.passwort ?? '');
  const name = String(req.body?.name ?? '').trim();

  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) {
    return res.status(400).json({ fehler: 'Bitte eine gültige E-Mail angeben.' });
  }
  if (passwort.length < 8) {
    return res.status(400).json({ fehler: 'Das Passwort braucht mindestens 8 Zeichen.' });
  }

  try {
    const r = await pool.query<{ id: number }>(
      `INSERT INTO konten (email, passwort_hash, name) VALUES ($1,$2,$3) RETURNING id`,
      [email, hashe(passwort), name],
    );
    const id = r.rows[0].id;
    res.json({ token: tokenBauen(id), konto: await ladeKonto(id) });
  } catch (e) {
    const doppelt = e && typeof e === 'object' && 'code' in e && (e as { code?: string }).code === '23505';
    res.status(doppelt ? 409 : 500).json({
      fehler: doppelt ? 'Diese E-Mail ist schon registriert.' : 'Registrierung fehlgeschlagen.',
    });
  }
});

/**
 * Demo-Zugang für die Portfolio-Vorschau: meldet das Beispielkonto ohne Passwort an.
 * Nur auf `demo-*`-Domains, mit `?demo=1` oder wenn DEMO_LOGIN=1 gesetzt ist.
 */
kontoRouter.get('/demo', async (req, res) => {
  const host = String(req.headers.host ?? '').toLowerCase();
  const demoHost = host.startsWith('demo-') || host.startsWith('demo.');
  const willDemo = String(req.query.demo ?? '') === '1';
  if (!demoHost && !willDemo && process.env.DEMO_LOGIN !== '1') {
    return res.status(404).json({ fehler: 'Demo ist nicht verfügbar.' });
  }
  try {
    const vorhanden = await pool.query<{ id: number }>(
      `SELECT id FROM konten WHERE email = 'demo@example.com' LIMIT 1`,
    );
    let id = vorhanden.rows[0]?.id;
    if (!id) {
      const angelegt = await pool.query<{ id: number }>(
        `INSERT INTO konten (email, passwort_hash, name, liga, verein_name)
         VALUES ('demo@example.com', $1, 'Max Muster', 'del2', 'Starbulls Rosenheim')
         ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
         RETURNING id`,
        [hashe(crypto.randomBytes(24).toString('hex'))],
      );
      id = angelegt.rows[0].id;
    }
    res.json({ token: tokenBauen(id), konto: await ladeKonto(id) });
  } catch {
    res.status(500).json({ fehler: 'Demo konnte nicht geladen werden.' });
  }
});

/** Anmeldung. */
kontoRouter.post('/anmelden', async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const passwort = String(req.body?.passwort ?? '');

  try {
    const r = await pool.query<{ id: number; passwort_hash: string }>(
      `SELECT id, passwort_hash FROM konten WHERE email = $1`,
      [email],
    );
    const zeile = r.rows[0];
    // Bewusst dieselbe Meldung für „kein Konto" und „falsches Passwort".
    if (!zeile || !pruefeHash(passwort, zeile.passwort_hash)) {
      return res.status(401).json({ fehler: 'E-Mail oder Passwort stimmt nicht.' });
    }
    res.json({ token: tokenBauen(zeile.id), konto: await ladeKonto(zeile.id) });
  } catch {
    res.status(500).json({ fehler: 'Anmeldung fehlgeschlagen.' });
  }
});

/* ------------------------------------------------------ Passwort vergessen */

/**
 * Anfragen drosseln: höchstens zehn je Absender in 15 Minuten. Das ist eine
 * Bremse gegen Mail-Bomben, keine Sicherheitsgrenze — es zählt nur die IP.
 */
const resetVersuche = new Map<string, number[]>();
const VERSUCHE_FENSTER = 15 * 60_000;

/**
 * Adresse des Anfragenden. `req.ip` ist hinter dem Cloudflare-Tunnel immer der
 * Tunnel-Container, also eine gemeinsame IP für alle Nutzer — die Bremse traf
 * damit die ganze App statt den einzelnen Absender. Cloudflare setzt am Rand
 * `CF-Connecting-IP`; die ist hier maßgeblich.
 */
function absenderIp(req: Request): string {
  const cf = String(req.headers['cf-connecting-ip'] ?? '').trim();
  if (cf) return cf;
  const xff = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
  if (xff) return xff;
  return req.ip ?? '';
}

function zuVieleVersuche(ip: string): boolean {
  const jetzt = Date.now();
  const liste = (resetVersuche.get(ip) ?? []).filter((t) => t > jetzt - VERSUCHE_FENSTER);
  liste.push(jetzt);
  resetVersuche.set(ip, liste);
  /* Ohne Aufräumen wächst die Map mit jeder neuen IP weiter. */
  if (resetVersuche.size > 5000) {
    for (const [schluessel, zeiten] of resetVersuche) {
      if (!zeiten.some((t) => t > jetzt - VERSUCHE_FENSTER)) resetVersuche.delete(schluessel);
    }
  }
  return liste.length > 10;
}

/**
 * Adresse für Links in Mails. `APP_URL` gewinnt, weil der Link unabhängig davon
 * stimmen muss, wie die Anfrage hereinkam: ein Aufruf von Container zu Container
 * trägt `Host: icehockey:3000`, und daraus wurde `https://icehockey:3000/…`.
 * Ohne `APP_URL` gilt die Adresse aus der Anfrage, sofern sie öffentlich aussieht.
 */
function oeffentlicheBasis(req: Request): string {
  const fest = String(process.env.APP_URL ?? '').trim();
  if (fest) return fest.replace(/\/+$/, '');
  const basis = basisUrl(req);
  const host = basis.replace(/^https?:\/\//, '').split(':')[0];
  return host.includes('.') ? basis : 'https://eishockey.nas-timgreen.com';
}

/**
 * Reset anfordern. Die Antwort ist immer dieselbe, egal ob das Konto existiert —
 * sonst ließe sich die Nutzerliste abfragen.
 */
kontoRouter.post('/passwort-vergessen', async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) {
    return res.status(400).json({ fehler: 'Bitte eine gültige E-Mail angeben.' });
  }

  const ip = absenderIp(req);
  if (ip && zuVieleVersuche(ip)) {
    return res.status(429).json({ fehler: 'Zu viele Anfragen. Bitte in ein paar Minuten erneut.' });
  }

  const ok = {
    ok: true,
    meldung: 'Wenn ein Konto mit dieser Adresse existiert, ist die Mail unterwegs.',
  };

  try {
    const r = await pool.query<{ id: number }>('SELECT id FROM konten WHERE email = $1', [email]);
    const konto = r.rows[0];
    if (!konto) return res.json(ok);

    /* Zweite Anfrage innerhalb einer Minute: keine zweite Mail. */
    const frisch = await pool.query(
      `SELECT 1 FROM passwort_resets
        WHERE konto_id = $1 AND erstellt_am > NOW() - INTERVAL '60 seconds' LIMIT 1`,
      [konto.id],
    );
    if (frisch.rowCount) return res.json(ok);

    const token = neuerResetToken();
    await pool.query(
      `INSERT INTO passwort_resets (konto_id, token_hash, gueltig_bis)
       VALUES ($1, $2, NOW() + make_interval(mins => $3))`,
      [konto.id, hasheResetToken(token), RESET_MINUTEN],
    );

    const link = resetAdresse(oeffentlicheBasis(req), token);
    if (!(await sendeResetMail(baueResetMail(email, link)))) {
      return res.status(502).json({ fehler: 'Die Mail konnte nicht verschickt werden. Bitte später erneut.' });
    }
    return res.json(ok);
  } catch (e) {
    console.error('[konten] Reset-Anfrage fehlgeschlagen:', e instanceof Error ? e.message : e);
    return res.status(500).json({ fehler: 'Die Anfrage ist fehlgeschlagen.' });
  }
});

/** Ist der Link aus der Mail noch brauchbar? Die Seite fragt das beim Öffnen. */
kontoRouter.get('/passwort-reset/pruefen', async (req, res) => {
  const token = String(req.query.token ?? '');
  if (!istTokenForm(token)) return res.json({ gueltig: false });
  try {
    const r = await pool.query(
      `SELECT 1 FROM passwort_resets
        WHERE token_hash = $1 AND benutzt_am IS NULL AND gueltig_bis > NOW() LIMIT 1`,
      [hasheResetToken(token)],
    );
    return res.json({ gueltig: Boolean(r.rowCount) });
  } catch {
    return res.json({ gueltig: false });
  }
});

/** Neues Passwort mit dem Token aus der Mail setzen. Der Link gilt einmal. */
kontoRouter.post('/passwort-reset', async (req, res) => {
  const token = String(req.body?.token ?? '');
  const passwort = String(req.body?.passwort ?? '');

  if (passwort.length < 8) {
    return res.status(400).json({ fehler: 'Das Passwort braucht mindestens 8 Zeichen.' });
  }
  if (!istTokenForm(token)) {
    return res.status(400).json({ fehler: 'Der Link ist ungültig oder abgelaufen.' });
  }

  try {
    /*
     * Ein UPDATE statt SELECT + UPDATE: zwei gleichzeitige Aufrufe mit demselben
     * Link können so nicht beide durchkommen — nur einer bekommt die Zeile.
     */
    const r = await pool.query<{ konto_id: number }>(
      `UPDATE passwort_resets SET benutzt_am = NOW()
        WHERE token_hash = $1 AND benutzt_am IS NULL AND gueltig_bis > NOW()
        RETURNING konto_id`,
      [hasheResetToken(token)],
    );
    const zeile = r.rows[0];
    if (!zeile) {
      return res.status(400).json({ fehler: 'Der Link ist ungültig oder abgelaufen.' });
    }

    await pool.query('UPDATE konten SET passwort_hash = $2, updated_at = NOW() WHERE id = $1', [
      zeile.konto_id,
      hashe(passwort),
    ]);
    /* Alle offenen Links des Kontos verfallen mit dem neuen Passwort. */
    await pool.query(
      `UPDATE passwort_resets SET benutzt_am = NOW() WHERE konto_id = $1 AND benutzt_am IS NULL`,
      [zeile.konto_id],
    );
    return res.json({ ok: true });
  } catch (e) {
    console.error('[konten] Passwort-Reset fehlgeschlagen:', e instanceof Error ? e.message : e);
    return res.status(500).json({ fehler: 'Das Passwort konnte nicht gespeichert werden.' });
  }
});

/** Eigenes Konto lesen. */
kontoRouter.get('/ich', requireKonto, async (req: KontoRequest, res) => {
  res.json({ konto: await ladeKonto(req.kontoId!) });
});

/** Einstellungen speichern: Liga, Verein, Push. */
kontoRouter.patch('/ich', requireKonto, async (req: KontoRequest, res) => {
  const erlaubt: Record<string, string> = {
    name: 'name',
    liga: 'liga',
    vereinName: 'verein_name',
    vereinId: 'verein_id',
    pushAktiv: 'push_aktiv',
    kalenderHeimspieleNur: 'kalender_heimspiele_nur',
    kalenderErgebnisImTitel: 'kalender_ergebnis_im_titel',
    kalenderErinnerungMinuten: 'kalender_erinnerung_minuten',
  };
  const felder: string[] = [];
  const werte: unknown[] = [];

  for (const [js, spalte] of Object.entries(erlaubt)) {
    if (req.body?.[js] === undefined) continue;
    felder.push(`${spalte} = $${werte.length + 2}`);
    werte.push(req.body[js]);
  }
  if (!felder.length) return res.json({ konto: await ladeKonto(req.kontoId!) });

  try {
    await pool.query(
      `UPDATE konten SET ${felder.join(', ')}, updated_at = NOW() WHERE id = $1`,
      [req.kontoId, ...werte],
    );
    res.json({ konto: await ladeKonto(req.kontoId!) });
  } catch {
    res.status(500).json({ fehler: 'Speichern fehlgeschlagen.' });
  }
});

/** Konto löschen. */
kontoRouter.delete('/ich', requireKonto, async (req: KontoRequest, res) => {
  await pool.query('DELETE FROM konten WHERE id = $1', [req.kontoId]);
  res.json({ ok: true });
});

async function ladeKonto(id: number): Promise<Konto | null> {
  const r = await pool.query<Konto>(`${KONTO_SPALTEN} WHERE id = $1`, [id]);
  return r.rows[0] ?? null;
}
