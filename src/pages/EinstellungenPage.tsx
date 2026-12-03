/**
 * Einstellungen: Liga und Lieblingsverein als Auswahllisten, Kalender-Abo,
 * Benachrichtigungen für dieses Gerät. Alles wird im Konto gespeichert, damit es
 * auf jedem Gerät gilt.
 */

import { useState } from 'react';
import { Check, Globe } from 'lucide-react';
import { api, LIGA_LABEL, VEREINE, type Konto, type Liga } from '../lib/api';
import PushKarte from '../components/PushKarte';
import KalenderKarte from '../components/KalenderKarte';

export default function EinstellungenPage({
  konto,
  onKonto,
}: {
  konto: Konto;
  onKonto: (k: Konto) => void;
}) {
  const [speichert, setSpeichert] = useState(false);
  const [gespeichert, setGespeichert] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);

  const sichere = async (teil: Record<string, unknown>) => {
    setSpeichert(true);
    setFehler(null);
    try {
      const r = await api.speichern(teil);
      onKonto(r.konto);
      setGespeichert(true);
      window.setTimeout(() => setGespeichert(false), 1500);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : 'Speichern fehlgeschlagen.');
    } finally {
      setSpeichert(false);
    }
  };

  const vereine = VEREINE[konto.liga] ?? [];

  return (
    <>
      <header className="app-hero">
        <div className="app-container">
          <p className="app-badge">
            <span className="app-badge__dot" />
            {konto.email}
          </p>
          <h1 className="app-title">Einstellungen</h1>
          <p className="app-lede">
            Liga, Lieblingsverein und Benachrichtigungen — gilt für dein Konto auf jedem Gerät.
          </p>
        </div>
      </header>

      <section className="app-container space-y-4 pb-12">
        {/* Liga */}
        <div className="app-card">
          <p className="app-label"><Globe size={12} /> Liga</p>
          <select
            value={konto.liga}
            onChange={(e) => {
              const liga = e.target.value as Liga;
              const ersterVerein = VEREINE[liga][0];
              void sichere({
                liga,
                vereinName: ersterVerein.name,
                vereinId: ersterVerein.id ?? null,
              });
            }}
            className="mt-2 w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm outline-none focus:border-accent"
          >
            {(Object.keys(LIGA_LABEL) as Liga[]).map((l) => (
              <option key={l} value={l}>{LIGA_LABEL[l]}</option>
            ))}
          </select>
        </div>

        {/* Lieblingsverein als Dropdown */}
        <div className="app-card">
          <p className="app-label">Lieblingsverein</p>
          <select
            value={konto.verein_name}
            onChange={(e) => {
              const v = vereine.find((x) => x.name === e.target.value);
              void sichere({ vereinName: e.target.value, vereinId: v?.id ?? null });
            }}
            className="mt-2 w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm outline-none focus:border-accent"
          >
            {vereine.map((v) => (
              <option key={v.name} value={v.name}>{v.name}</option>
            ))}
          </select>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            Bestimmt Startseite, Hervorhebung in der Tabelle und welche Spiele als Push kommen.
          </p>
        </div>

        <KalenderKarte
          onGespeichert={() => {
            // Optionen liegen im Konto — nach dem Speichern neu lesen, damit die
            // Anzeige oben (Lieblingsverein, Liga) stimmt.
            api.ich().then((r) => onKonto(r.konto)).catch(() => {});
          }}
        />

        <PushKarte beschreibung="Spielenden und Tore aufs Handy, auch wenn die App geschlossen ist." />

        {fehler && (
          <p className="rounded-xl bg-danger-soft px-3 py-2 text-[11.5px] font-medium text-danger">{fehler}</p>
        )}
        {gespeichert && (
          <p className="flex items-center justify-center gap-1.5 text-[11.5px] font-semibold text-accent">
            <Check size={13} /> gespeichert
          </p>
        )}
      </section>
    </>
  );
}
