/**
 * Passwort-Reset per E-Mail.
 *
 * Die App kennt kein SMTP. Sie erzeugt ein Geheimnis, legt es als Hash in der
 * Datenbank ab und schickt dem zentralen Mailer (`http://mailer:8080/send`) den
 * Reset-Link. Absender ist dabei fest `eishockey@nas-timgreen.com` — er steht in
 * `apps.json` des Mailers, nicht hier, damit die App nicht als andere App
 * schreiben kann.
 *
 * Das Klartext-Token verlässt den Server nur in der Mail. In der Datenbank steht
 * ausschließlich der SHA-256-Hash: ein Datenbank-Abzug erlaubt damit keinen
 * Reset.
 */

import crypto from 'node:crypto';

/** Gültigkeit des Links in Minuten — auch der Wert, den die Mail nennt. */
export const RESET_MINUTEN = 60;

/**
 * Pfad der Seite, auf der das neue Passwort gesetzt wird. Die App läuft mit
 * HashRouter — ohne `#/` würde der Server die Adresse ausliefern und der Router
 * landete auf der Anmeldung.
 */
export const RESET_PFAD = '/#/passwort-zuruecksetzen';

/** 32 Byte Zufall als base64url (43 Zeichen). */
export function neuerResetToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

/** Hash des Tokens für die Datenbank. */
export function hasheResetToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/** Sieht aus wie ein von uns ausgegebenes Token? */
export function istTokenForm(wert: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(wert);
}

/** Ablauf prüfen; `bis` darf Date oder ISO-Text aus Postgres sein. */
export function istNochGueltig(bis: Date | string, jetzt: number = Date.now()): boolean {
  const zeit = bis instanceof Date ? bis.getTime() : Date.parse(bis);
  return Number.isFinite(zeit) && zeit > jetzt;
}

/** Vollständige Adresse in der Mail, ohne doppelte Schrägstriche. */
export function resetAdresse(basis: string, token: string): string {
  return `${basis.replace(/\/+$/, '')}${RESET_PFAD}?token=${encodeURIComponent(token)}`;
}

export type ResetMail = {
  to: string;
  template: 'password-reset';
  reset_url: string;
  expires_minutes: number;
};

/** Nutzlast für den Mailer — Vorlage `password-reset` baut Text und HTML. */
export function baueResetMail(email: string, link: string): ResetMail {
  return {
    to: email,
    template: 'password-reset',
    reset_url: link,
    expires_minutes: RESET_MINUTEN,
  };
}

/** Ist der Versand eingerichtet? Ohne Token schickt die App nichts. */
export function mailBereit(): boolean {
  return Boolean(process.env.MAIL_URL && process.env.MAIL_TOKEN);
}

/**
 * Mail an den Mailer übergeben. `true` heißt angenommen (Warteschlange), nicht
 * zugestellt — die Zustellung wiederholt der Mailer selbst.
 */
export async function sendeResetMail(mail: ResetMail): Promise<boolean> {
  if (!mailBereit()) {
    console.warn('[reset] MAIL_URL/MAIL_TOKEN fehlen — keine Mail verschickt');
    return false;
  }
  const ziel = `${String(process.env.MAIL_URL).replace(/\/+$/, '')}/send`;
  try {
    const antwort = await fetch(ziel, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.MAIL_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(mail),
      signal: AbortSignal.timeout(8000),
    });
    if (!antwort.ok) {
      console.error('[reset] Mailer lehnte ab:', antwort.status, (await antwort.text()).slice(0, 200));
      return false;
    }
    return true;
  } catch (e) {
    console.error('[reset] Mailer nicht erreichbar:', e instanceof Error ? e.message : e);
    return false;
  }
}
