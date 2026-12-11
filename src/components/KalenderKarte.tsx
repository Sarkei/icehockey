/**
 * Kalender-Karte in den Einstellungen.
 *
 * Warum ein Abo-Link und kein direkter Kalender-Zugriff: die App ist eine
 * PWA/TWA. Aus dem Browser heraus gibt es keine Kalender-Berechtigung — ein
 * „trag das in den Kalender ein" wie bei einer nativen App ist technisch nicht
 * möglich. Der Weg, der auf iPhone und Android gleich funktioniert, ist ein
 * Abo: einmal eintragen, Zielkalender wählen, danach holt der Kalender die
 * Spiele selbst.
 */
import { useEffect, useState } from 'react';
import { CalendarDays, Check, Copy, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { api, type KalenderAbo } from '../lib/api';

/** Erinnerungszeiten, die angeboten werden. */
const ERINNERUNGEN = [
  { minuten: 0, label: 'keine' },
  { minuten: 30, label: '30 Min. vorher' },
  { minuten: 60, label: '1 Std. vorher' },
  { minuten: 120, label: '2 Std. vorher' },
  { minuten: 1440, label: 'am Vortag' },
];

export default function KalenderKarte({
  onGespeichert,
}: {
  /** Wird nach jeder Änderung gerufen, damit das Konto oben nachgezogen wird. */
  onGespeichert?: () => void;
}) {
  const [abo, setAbo] = useState<KalenderAbo | null>(null);
  const [laedt, setLaedt] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);
  const [kopiert, setKopiert] = useState(false);
  const [neuLaedt, setNeuLaedt] = useState(false);

  useEffect(() => {
    let ab = false;
    api
      .kalender()
      .then((r) => {
        if (!ab) setAbo(r.kalender);
      })
      .catch((e) => {
        if (!ab) setFehler(e instanceof Error ? e.message : 'Kalender konnte nicht geladen werden.');
      })
      .finally(() => {
        if (!ab) setLaedt(false);
      });
    return () => {
      ab = true;
    };
  }, []);

  /** Optionen speichern — gilt ab dem nächsten Abruf des Kalenders. */
  const stelle = async (teil: Partial<KalenderAbo['optionen']>) => {
    if (!abo) return;
    const neu = { ...abo, optionen: { ...abo.optionen, ...teil } };
    setAbo(neu);
    try {
      await api.speichern({
        kalenderHeimspieleNur: neu.optionen.heimspieleNur,
        kalenderErgebnisImTitel: neu.optionen.ergebnisImTitel,
        kalenderErinnerungMinuten: neu.optionen.erinnerungMinuten,
      });
      onGespeichert?.();
    } catch (e) {
      setFehler(e instanceof Error ? e.message : 'Speichern fehlgeschlagen.');
    }
  };

  const kopiere = async () => {
    if (!abo) return;
    try {
      await navigator.clipboard.writeText(abo.url);
      setKopiert(true);
      window.setTimeout(() => setKopiert(false), 1800);
    } catch {
      setFehler('Kopieren ging nicht — Adresse von Hand markieren.');
    }
  };

  const erneuere = async () => {
    setNeuLaedt(true);
    setFehler(null);
    try {
      const r = await api.kalenderNeu();
      setAbo((alt) => (alt ? { ...alt, url: r.url, webcal: r.webcal } : alt));
    } catch (e) {
      setFehler(e instanceof Error ? e.message : 'Erneuern fehlgeschlagen.');
    } finally {
      setNeuLaedt(false);
    }
  };

  /** Auf iOS/Android direkt an den Kalender übergeben. */
  const oeffne = () => {
    if (abo) window.location.href = abo.webcal;
  };

  return (
    <div className="app-card">
      <p className="app-label">
        <CalendarDays size={12} /> Kalender
      </p>
      <p className="mt-2 text-[12px] leading-relaxed text-muted">
        Deine Spiele landen in dem Kalender, den du auf dem Handy auswählst — einmal einrichten,
        danach kommen neue Spieltage von selbst dazu.
      </p>

      {laedt && (
        <p className="mt-3 flex items-center gap-2 text-[12px] text-muted">
          <Loader2 size={13} className="animate-spin" /> wird geladen …
        </p>
      )}

      {fehler && (
        <p className="mt-3 rounded-xl bg-danger-soft px-3 py-2 text-[11.5px] font-medium text-danger">
          {fehler}
        </p>
      )}

      {abo && !laedt && (
        <>
          {/* Adresse */}
          <div className="mt-3">
            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
              Abo-Adresse für {abo.verein}
            </span>
            <div className="mt-1 flex items-stretch gap-2">
              <code className="min-w-0 flex-1 truncate rounded-xl border border-line bg-surface px-3 py-2 font-mono text-[10.5px] text-muted">
                {abo.url}
              </code>
              <button
                type="button"
                onClick={() => void kopiere()}
                className="shrink-0 rounded-xl border border-line px-3 text-[11px] font-semibold text-muted"
                aria-label="Adresse kopieren"
              >
                {kopiert ? <Check size={14} className="text-accent" /> : <Copy size={14} />}
              </button>
            </div>
          </div>

          {/* Direkt öffnen */}
          <button
            type="button"
            onClick={oeffne}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-accent px-4 py-2.5 text-[11.5px] font-semibold text-on-accent"
          >
            <ExternalLink size={13} /> In den Kalender übernehmen
          </button>

          {/* Anleitung — kurz, weil der Weg je System anders heißt */}
          <details className="mt-3 rounded-xl border border-line px-3 py-2">
            <summary className="cursor-pointer text-[11.5px] font-semibold text-muted">
              Von Hand eintragen (falls der Knopf nichts tut)
            </summary>
            <div className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-muted">
              <p>
                <strong className="text-ink">iPhone:</strong> Einstellungen → Kalender → Accounts →
                Account hinzufügen → Andere → Kalenderabo hinzufügen → Adresse einsetzen. Danach
                unter „Kalender" den Zielkalender wählen.
              </p>
              <p>
                <strong className="text-ink">Android:</strong> Google Kalender öffnen → weitere
                Kalender → „Per URL hinzufügen" → Adresse einsetzen. Der Kalender erscheint in der
                Liste und lässt sich einem Gerätekalender zuordnen.
              </p>
              <p>
                <strong className="text-ink">Outlook / Thunderbird:</strong> „Kalender abonnieren" →
                Adresse einsetzen.
              </p>
            </div>
          </details>

          {/* Optionen */}
          <div className="mt-3 space-y-2 border-t border-line pt-3">
            <label className="flex items-center justify-between gap-3">
              <span className="text-[11.5px] text-muted">Nur Heimspiele</span>
              <input
                type="checkbox"
                checked={abo.optionen.heimspieleNur}
                onChange={(e) => void stelle({ heimspieleNur: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </label>
            <label className="flex items-center justify-between gap-3">
              <span className="text-[11.5px] text-muted">Ergebnis im Termin-Titel</span>
              <input
                type="checkbox"
                checked={abo.optionen.ergebnisImTitel}
                onChange={(e) => void stelle({ ergebnisImTitel: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </label>
            <label className="flex items-center justify-between gap-3">
              <span className="text-[11.5px] text-muted">Erinnerung</span>
              <select
                value={abo.optionen.erinnerungMinuten}
                onChange={(e) => void stelle({ erinnerungMinuten: Number(e.target.value) })}
                className="rounded-lg border border-line bg-surface px-2 py-1.5 text-[11.5px] outline-none focus:border-accent"
              >
                {ERINNERUNGEN.map((x) => (
                  <option key={x.minuten} value={x.minuten}>
                    {x.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <button
            type="button"
            onClick={() => void erneuere()}
            disabled={neuLaedt}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full border border-line px-4 py-2 text-[11px] font-semibold text-muted disabled:opacity-40"
          >
            {neuLaedt ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
            Neuen Link erzeugen
          </button>
          <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted">
            Der alte Link funktioniert danach nicht mehr — im Kalender neu eintragen.
          </p>
        </>
      )}
    </div>
  );
}
