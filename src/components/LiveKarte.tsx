/**
 * Karte „Live-Meldung" für das Profil.
 *
 * Die Dauerbenachrichtigung gehört der Android-App, nicht der Seite: nur die
 * APK darf eine Meldung in die Leiste legen. Deshalb steht in der Karte ein
 * Knopf, der das native Fenster `icehockey://benachrichtigungen` öffnet — dort
 * fragt Android einmal um Erlaubnis.
 *
 * Im Browser bleibt es beim Hinweis: dort gibt es keine Dauerbenachrichtigung,
 * und ein Knopf, der nichts tut, wäre eine Sackgasse.
 */

import { Bell, Smartphone } from 'lucide-react';
import { appFassung } from '../lib/appVersion';

const knopf: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  borderRadius: 8,
  padding: '10px 14px',
  fontSize: 13,
  fontWeight: 600,
  background: 'var(--accent)',
  color: 'var(--on-accent)',
  border: '1px solid var(--accent)',
  cursor: 'pointer',
  marginTop: 12,
};

/** Natives Fenster öffnen; bleibt der Wechsel aus, war es der Browser. */
function erlaubnisOeffnen(): void {
  window.location.href = 'icehockey://benachrichtigungen';
}

export default function LiveKarte() {
  const inApp = appFassung() !== null;

  return (
    <section className="app-card">
      <p className="app-label zeile" style={{ gap: 6 }}>
        <Bell size={12} /> Live-Meldung
      </p>
      <p className="app-lede" style={{ marginTop: 6 }}>
        Eine Stunde vor dem Anpfiff steht die Partie dauerhaft in der
        Benachrichtigungsleiste — mit Paarung und Restzeit. Sobald es losgeht, wechselt sie auf
        Spielstand und eine Spielzeit, die mitläuft. Sie lässt sich nicht wegwischen, nur
        ausblenden; nach dem Abpfiff verschwindet sie von selbst.
      </p>

      {inApp ? (
        <button type="button" style={knopf} onClick={erlaubnisOeffnen}>
          <Bell size={15} /> Benachrichtigungen erlauben
        </button>
      ) : (
        <p className="leise zeile" style={{ gap: 6, marginTop: 10, fontSize: 12 }}>
          <Smartphone size={13} /> Gilt nur in der installierten Android-App.
        </p>
      )}
    </section>
  );
}
