/**
 * Profil: Liga, Lieblingsverein, Kalender-Abo, Benachrichtigungen. Alles wird
 * im Konto gespeichert, damit es auf jedem Gerät gilt.
 */

import { useState } from 'react';
import { Check, Globe } from 'lucide-react';
import { api, LIGA_LABEL, VEREINE, type Konto, type Liga } from '../lib/api';
import PushKarte from '../components/PushKarte';
import KalenderKarte from '../components/KalenderKarte';
import WidgetKarte from '../components/WidgetKarte';
import LiveKarte from '../components/LiveKarte';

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
    <div className="seite">
      <header className="seite__kopf">
        <span className="app-eyebrow">Konto · {LIGA_LABEL[konto.liga]}</span>
        <h1 className="app-title">Profil</h1>
        <p className="app-lede">
          Liga, Lieblingsverein und Benachrichtigungen gelten für dein Konto auf jedem Gerät.
        </p>
        <p className="leise" style={{ margin: 0, fontSize: 12 }}>{konto.email}</p>
      </header>

      <section className="app-card">
        <p className="app-label zeile" style={{ gap: 6 }}><Globe size={12} /> Liga</p>
        <select
          className="app-select"
          style={{ marginTop: 8 }}
          value={konto.liga}
          disabled={speichert}
          onChange={(e) => {
            const liga = e.target.value as Liga;
            const ersterVerein = VEREINE[liga][0];
            void sichere({
              liga,
              vereinName: ersterVerein.name,
              vereinId: ersterVerein.id ?? null,
            });
          }}
        >
          {(Object.keys(LIGA_LABEL) as Liga[]).map((l) => (
            <option key={l} value={l}>{LIGA_LABEL[l]}</option>
          ))}
        </select>
      </section>

      <section className="app-card">
        <p className="app-label">Lieblingsverein</p>
        <select
          className="app-select"
          style={{ marginTop: 8 }}
          value={konto.verein_name}
          disabled={speichert}
          onChange={(e) => {
            const v = vereine.find((x) => x.name === e.target.value);
            void sichere({ vereinName: e.target.value, vereinId: v?.id ?? null });
          }}
        >
          {vereine.map((v) => (
            <option key={v.name} value={v.name}>{v.name}</option>
          ))}
        </select>
        <p className="leise" style={{ margin: '8px 0 0', fontSize: 11.5, lineHeight: 1.5 }}>
          Bestimmt Startseite, Hervorhebung in der Tabelle und welche Spiele als Push kommen.
        </p>
      </section>

      <KalenderKarte
        onGespeichert={() => {
          api.ich().then((r) => onKonto(r.konto)).catch(() => {});
        }}
      />

      <WidgetKarte />

      <LiveKarte />

      <PushKarte beschreibung="Spielenden und Tore aufs Handy, auch wenn die App geschlossen ist." />

      {fehler && (
        <p
          role="alert"
          style={{ margin: 0, padding: '9px 12px', borderRadius: 'var(--radius-sm)', background: 'var(--danger-soft)', color: 'var(--danger)', fontSize: 12 }}
        >
          {fehler}
        </p>
      )}
      {gespeichert && (
        <p className="zeile" style={{ justifyContent: 'center', gap: 6, color: 'var(--accent)', fontSize: 12, fontWeight: 600, margin: 0 }}>
          <Check size={13} /> gespeichert
        </p>
      )}
    </div>
  );
}
