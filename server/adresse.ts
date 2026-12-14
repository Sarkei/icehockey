/**
 * Basisadresse der App aus einer Anfrage ableiten.
 *
 * Hinter dem Cloudflare-Tunnel ist `req.protocol` http; der echte Name steht in
 * `X-Forwarded-Host`. Ohne diesen Schritt stünde im Abo- oder Reset-Link
 * „http://localhost".
 */

import type { Request } from 'express';

export function basisUrl(req: Request): string {
  const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '').split(',')[0].trim();
  const proto = String(req.headers['x-forwarded-proto'] ?? req.protocol ?? 'https').split(',')[0].trim();
  if (!host) return 'https://eishockey.nas-timgreen.com';
  return `${proto === 'http' && !host.includes('nas-timgreen') ? 'https' : proto}://${host}`;
}
