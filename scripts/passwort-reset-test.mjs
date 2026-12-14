/**
 * Selbsttest der Passwort-Reset-Logik (ohne Datenbank und ohne Mailer).
 *
 * Geprüft wird, was still kaputtgehen kann: Tokenform und Einmaligkeit, der
 * Hash, die Ablaufrechnung (auch mit dem Text, den Postgres liefert), der Link
 * und die Nutzlast, die der Mailer erwartet.
 *
 * Aufruf: `npm run test:reset`.
 */

import assert from 'node:assert/strict';
import {
  RESET_MINUTEN,
  baueResetMail,
  hasheResetToken,
  istNochGueltig,
  istTokenForm,
  mailBereit,
  neuerResetToken,
  resetAdresse,
} from '../tmp/passwort-reset.mjs';

const geprueft = [];
const pruefe = (name, fn) => {
  fn();
  geprueft.push(name);
};

pruefe('Token ist base64url mit 43 Zeichen', () => {
  const t = neuerResetToken();
  assert.equal(t.length, 43);
  assert.ok(istTokenForm(t), `Form abgelehnt: ${t}`);
  assert.ok(!t.includes('=') && !t.includes('+') && !t.includes('/'));
});

pruefe('Zwei Tokens unterscheiden sich', () => {
  const menge = new Set(Array.from({ length: 50 }, () => neuerResetToken()));
  assert.equal(menge.size, 50);
});

pruefe('Fremde Eingaben gelten nicht als Token', () => {
  for (const falsch of ['', 'abc', 'a'.repeat(42), 'a'.repeat(44), '<script>', 'a'.repeat(43) + '=']) {
    assert.equal(istTokenForm(falsch), false, `durchgelassen: ${JSON.stringify(falsch)}`);
  }
});

pruefe('Hash ist SHA-256 in Hex und stabil', () => {
  const t = neuerResetToken();
  const h = hasheResetToken(t);
  assert.match(h, /^[0-9a-f]{64}$/);
  assert.equal(h, hasheResetToken(t));
  assert.notEqual(h, hasheResetToken(neuerResetToken()));
});

pruefe('Der Hash enthält das Token nicht', () => {
  const t = neuerResetToken();
  assert.ok(!hasheResetToken(t).includes(t.slice(0, 12)));
});

pruefe('Ablauf: Date und ISO-Text aus Postgres', () => {
  const jetzt = Date.parse('2026-12-14T12:00:00Z');
  assert.equal(istNochGueltig(new Date(jetzt + 60_000), jetzt), true);
  assert.equal(istNochGueltig(new Date(jetzt - 1_000), jetzt), false);
  assert.equal(istNochGueltig('2026-12-14T12:30:00.000Z', jetzt), true);
  assert.equal(istNochGueltig('2026-12-14T11:59:00.000Z', jetzt), false);
  assert.equal(istNochGueltig('kein datum', jetzt), false);
});

pruefe('Link zeigt auf die Reset-Seite, auch mit Schrägstrich am Ende', () => {
  const token = neuerResetToken();
  const a = resetAdresse('https://eishockey.nas-timgreen.com', token);
  const b = resetAdresse('https://eishockey.nas-timgreen.com/', token);
  assert.equal(a, b);
  // HashRouter: ohne `#/` landet die Adresse auf der Anmeldung.
  assert.equal(a, `https://eishockey.nas-timgreen.com/#/passwort-zuruecksetzen?token=${token}`);
  assert.ok(a.includes('/#/passwort-zuruecksetzen?token='));
});

pruefe('Nutzlast passt zur Mailer-Vorlage', () => {
  const mail = baueResetMail('nutzer@example.com', 'https://x/passwort-zuruecksetzen?token=abc');
  assert.deepEqual(mail, {
    to: 'nutzer@example.com',
    template: 'password-reset',
    reset_url: 'https://x/passwort-zuruecksetzen?token=abc',
    expires_minutes: RESET_MINUTEN,
  });
  assert.equal(RESET_MINUTEN, 60);
});

pruefe('Ohne MAIL_URL und MAIL_TOKEN wird nicht gesendet', () => {
  const altUrl = process.env.MAIL_URL;
  const altToken = process.env.MAIL_TOKEN;
  delete process.env.MAIL_URL;
  delete process.env.MAIL_TOKEN;
  assert.equal(mailBereit(), false);
  process.env.MAIL_URL = 'http://mailer:8080';
  assert.equal(mailBereit(), false);
  process.env.MAIL_TOKEN = 'x';
  assert.equal(mailBereit(), true);
  delete process.env.MAIL_URL;
  delete process.env.MAIL_TOKEN;
  if (altUrl !== undefined) process.env.MAIL_URL = altUrl;
  if (altToken !== undefined) process.env.MAIL_TOKEN = altToken;
});

console.log(`[reset-test] ${geprueft.length} Prüfungen grün:`);
for (const name of geprueft) console.log(`  - ${name}`);
