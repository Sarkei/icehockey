/**
 * Einstellungen: Liga und Lieblingsverein als Auswahllisten, Pushover-Zugang.
 * Alles wird im Konto gespeichert, damit es auf jedem Gerät gilt.
 */

import { useState } from 'react';
import { Bell, Check, Globe } from 'lucide-react';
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
  const [pushStatus, setPushStatus] = useState<string | null>(null);

  const [userKey, setUserKey] = useState(konto.pushover_user ?? '');
  const [token, setToken] = useState(konto.pushover_token ?? '');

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

  const testePush = async () => {
    setPushStatus('wird gesendet …');
    try {
      await sichere({ pushoverUser: userKey.trim(), pushoverToken: token.trim(), pushAktiv: true });
      const r = await api.pushTest(userKey.trim(), token.trim());
      setPushStatus(r.ok ? 'Testnachricht angekommen ✓' : 'Fehlgeschlagen — Keys prüfen');
    } catch {
      setPushStatus('Fehlgeschlagen');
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

                {/* Pushover */}
        <div className="app-card">
          <p className="app-label"><Bell size={12} /> Benachrichtigungen (Pushover)</p>
          <p className="mt-2 text-[12px] leading-relaxed text-muted">
            Pushover schickt Spielenden aufs Handy. Beide Werte stehen in deinem Pushover-Konto.
          </p>

          <label className="mt-3 block">
            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">User Key</span>
            <input
              value={userKey}
              onChange={(e) => setUserKey(e.target.value)}
              placeholder="u…"
              className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 font-mono text-[12px] outline-none focus:border-accent"
            />
          </label>
          <label className="mt-2 block">
            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">App-Token</span>
            <input
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="a…"
              className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 font-mono text-[12px] outline-none focus:border-accent"
            />
          </label>

          <button
            type="button"
            onClick={() => void testePush()}
            disabled={!userKey.trim() || !token.trim() || speichert}
            className="mt-3 w-full rounded-full bg-accent px-4 py-2.5 text-[11.5px] font-semibold text-on-accent disabled:opacity-40"
          >
            Testnachricht senden
          </button>
          {pushStatus && <p className="mt-2 text-[11.5px] font-semibold text-muted">{pushStatus}</p>}
        </div>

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
