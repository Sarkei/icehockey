import { useEffect, useState } from 'react';
import { Timer } from 'lucide-react';

/**
 * Countdown bis zum Anpfiff.
 *
 * Erscheint erst, wenn das Spiel weniger als 24 Stunden entfernt ist, und
 * läuft dann sekundengenau bis zum Start. Nach dem Anpfiff verschwindet er —
 * dann übernimmt die Live-Anzeige.
 *
 * `datum` ist „YYYY-MM-DD", `zeit` „HH:MM" (Ortszeit des Spielorts, also
 * Europe/Berlin). Beides kommt aus dem Spielplan.
 */
export function Countdown({ datum, zeit }: { datum: string | null; zeit: string | null }) {
  const [jetzt, setJetzt] = useState(() => Date.now());

  useEffect(() => {
    const takt = window.setInterval(() => setJetzt(Date.now()), 1000);
    return () => window.clearInterval(takt);
  }, []);

  if (!datum) return null;

  // Uhrzeit fehlt gelegentlich — dann 19:30 als übliche Anstoßzeit annehmen
  const beginn = new Date(`${datum}T${zeit ?? '19:30'}:00+01:00`).getTime();
  if (Number.isNaN(beginn)) return null;

  const rest = beginn - jetzt;
  const TAG = 24 * 60 * 60 * 1000;

  // Erst ab 24 Stunden vorher zeigen, nach dem Anpfiff ausblenden
  if (rest <= 0 || rest > TAG) return null;

  const stunden = Math.floor(rest / 3_600_000);
  const minuten = Math.floor((rest % 3_600_000) / 60_000);
  const sekunden = Math.floor((rest % 60_000) / 1000);

  const zweistellig = (n: number) => String(n).padStart(2, '0');
  const knapp = rest < 60 * 60 * 1000; // letzte Stunde hervorheben

  return (
    <div className={`countdown${knapp ? ' countdown--knapp' : ''}`} role="timer" aria-live="off">
      <Timer size={13} />
      <span className="countdown__label">Anpfiff in</span>
      <span className="countdown__zeit tabular-nums">
        {zweistellig(stunden)}
        <span className="countdown__trenner">:</span>
        {zweistellig(minuten)}
        <span className="countdown__trenner">:</span>
        {zweistellig(sekunden)}
      </span>
    </div>
  );
}
