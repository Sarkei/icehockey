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
  pushover_user: string | null;
  pushover_token: string | null;
  push_aktiv: boolean;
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
        pushover_user  TEXT,
        pushover_token TEXT,
        push_aktiv     BOOLEAN NOT NULL DEFAULT false,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    console.log('[konten] Tabelle bereit');
  } catch (e) {
    console.error('[konten] Datenbank nicht erreichbar:', e instanceof Error ? e.message : e);
  }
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
    const r = await pool.query<Konto>(
      `SELECT id, email, name, liga, verein_name, verein_id, pushover_user, pushover_token, push_aktiv
         FROM konten WHERE liga = $1 AND push_aktiv = true`,
      [liga],
    );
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
    pushoverUser: 'pushover_user',
    pushoverToken: 'pushover_token',
    pushAktiv: 'push_aktiv',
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
  const r = await pool.query<Konto>(
    `SELECT id, email, name, liga, verein_name, verein_id, pushover_user, pushover_token, push_aktiv
       FROM konten WHERE id = $1`,
    [id],
  );
  return r.rows[0] ?? null;
}
