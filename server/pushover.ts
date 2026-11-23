/**
 * Pushover-Benachrichtigungen.
 *
 * Pushover schickt Nachrichten aufs Handy — Tim kann damit über Tore und
 * Spielenden informiert werden, ohne die App offen zu haben.
 *
 * Zugangsdaten kommen aus der App (Einstellungen) oder aus der Umgebung.
 * Der User-Key ist persönlich, der App-Token gehört zur Anwendung.
 */

export type PushoverZugang = { userKey: string; appToken: string };

export type PushNachricht = {
  titel: string;
  text: string;
  /** Wird beim Antippen geöffnet. */
  url?: string;
  /** -2 = leise, 2 = wichtig. Standard 0. */
  prioritaet?: number;
};

const API = 'https://api.pushover.net/1/messages.json';

/**
 * Zugang aus der Umgebung, falls in der App keiner hinterlegt ist.
 * So kann Tim die Keys auch als Container-Variablen setzen.
 */
function ausUmgebung(): PushoverZugang | null {
  const userKey = process.env.PUSHOVER_USER_KEY?.trim();
  const appToken = process.env.PUSHOVER_APP_TOKEN?.trim();
  if (userKey && appToken) return { userKey, appToken };
  return null;
}

export const pushClient = {
  istKonfiguriert(): boolean {
    return ausUmgebung() != null;
  },

  /**
   * Nachricht senden.
   *
   * Gibt false zurück, wenn kein Zugang vorhanden ist oder Pushover ablehnt —
   * ein fehlgeschlagener Push darf nie die App oder den Datenabruf stören.
   */
  async sende(nachricht: PushNachricht, zugang?: PushoverZugang): Promise<boolean> {
    const z = zugang ?? ausUmgebung();
    if (!z?.userKey || !z?.appToken) return false;

    try {
      const form = new URLSearchParams({
        token: z.appToken,
        user: z.userKey,
        title: nachricht.titel,
        message: nachricht.text,
        priority: String(nachricht.prioritaet ?? 0),
      });
      if (nachricht.url) {
        form.set('url', nachricht.url);
        form.set('url_title', 'In der App öffnen');
      }

      const res = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        console.warn('[pushover]', res.status, text.slice(0, 200));
        return false;
      }
      return true;
    } catch (e) {
      console.warn('[pushover]', e instanceof Error ? e.message : e);
      return false;
    }
  },
};
