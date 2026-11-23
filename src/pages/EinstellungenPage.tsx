/**
 * Einstellungen: Liga, Lieblingsverein und Pushover.
 *
 * Alles bleibt im Browser (localStorage) — es gibt keine Konten. Die
 * Pushover-Keys gehen nur beim Test und beim Server-Push an den Server.
 */

import { useState } from 'react';
import { Bell, Check, Globe, Star } from 'lucide-react';
import {
  api,
  ladeEinstellungen,
  speichereEinstellungen,
  type Einstellungen,
  type Liga,
} from '../lib/api';

const LIGEN: Array<{ id: Liga; label: string; hinweis: string }> = [
  { id: 'del2', label: 'DEL2', hinweis: 'Zweite Liga — volle Daten' },
  { id: 'del', label: 'DEL', hinweis: 'Erste Liga — Quelle folgt' },
  { id: 'nhl', label: 'NHL', hinweis: 'Nordamerika — Quelle folgt' },
];

/** Bekannte DEL2-Vereine für die Auswahl. */
const VEREINE: Array<{ id: number; name: string }> = [
  { id: 44, name: 'Starbulls Rosenheim' },
  { id: 16, name: 'Eisbären Regensburg' },
  { id: 3, name: 'Dresdner Eislöwen' },
  { id: 212, name: 'Blue Devils Weiden' },
  { id: 213, name: 'Düsseldorfer EG' },
  { id: 14, name: 'Bietigheim Steelers' },
];

export default function EinstellungenPage() {
  const [e, setE] = useState<Einstellungen>(() => ladeEinstellungen());
  const [gespeichert, setGespeichert] = useState(false);
  const [pushStatus, setPushStatus] = useState<string | null>(null);

  const setzen = (teil: Partial<Einstellungen>) => {
    const neu = { ...e, ...teil };
    setE(neu);
    speichereEinstellungen(neu);
    setGespeichert(true);
    window.setTimeout(() => setGespeichert(false), 1500);
  };

  const testePush = async () => {
    setPushStatus('wird gesendet …');
    try {
      const r = await api.pushTest(e.pushoverUser.trim(), e.pushoverToken.trim());
      setPushStatus(r.ok ? 'Testnachricht angekommen ✓' : 'Fehlgeschlagen — Keys prüfen');
    } catch {
      setPushStatus('Fehlgeschlagen — Server nicht erreichbar');
    }
  };

  return (
    <div className="space-y-3">
      {/* Liga */}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
        <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
          <Globe size={12} /> Liga
        </p>
        <div className="space-y-1.5">
          {LIGEN.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setzen({ liga: l.id })}
              className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                e.liga === l.id
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--line)]'
              }`}
            >
              <span>
                <span className="block text-[13px] font-semibold">{l.label}</span>
                <span className="block text-[10.5px] text-[var(--muted)]">{l.hinweis}</span>
              </span>
              {e.liga === l.id && <Check size={15} className="shrink-0 text-[var(--accent)]" />}
            </button>
          ))}
        </div>
        {e.liga !== 'del2' && (
          <p className="mt-2 rounded-lg bg-[var(--warn-soft)] px-2.5 py-2 text-[10.5px] leading-relaxed text-[var(--warn)]">
            Für {e.liga.toUpperCase()} ist noch keine Datenquelle angebunden. Die App zeigt weiter
            DEL2-Daten, bis die Quelle ergänzt ist.
          </p>
        )}
      </section>

      {/* Lieblingsverein */}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
        <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
          <Star size={12} /> Lieblingsverein
        </p>
        <ul className="divide-y divide-[var(--line)]">
          {VEREINE.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                onClick={() => setzen({ vereinId: v.id, vereinName: v.name })}
                className="flex w-full items-center justify-between gap-2 py-2 text-left"
              >
                <span className="text-[13px]">{v.name}</span>
                {e.vereinId === v.id && <Check size={15} className="shrink-0 text-[var(--accent)]" />}
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* Pushover */}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
        <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
          <Bell size={12} /> Benachrichtigungen (Pushover)
        </p>
        <p className="mb-3 text-[11px] leading-relaxed text-[var(--muted)]">
          Pushover schickt Tore und Spielenden aufs Handy. Beide Werte stehen in deinem
          Pushover-Konto unter „Your User Key" und in der angelegten Anwendung.
        </p>

        <label className="block">
          <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--muted)]">
            User Key
          </span>
          <input
            value={e.pushoverUser}
            onChange={(ev) => setzen({ pushoverUser: ev.target.value })}
            placeholder="u…"
            className="mt-1 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-mono text-[12px] outline-none focus:border-[var(--accent)]"
          />
        </label>

        <label className="mt-2 block">
          <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--muted)]">
            App-Token
          </span>
          <input
            value={e.pushoverToken}
            onChange={(ev) => setzen({ pushoverToken: ev.target.value })}
            placeholder="a…"
            className="mt-1 w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-mono text-[12px] outline-none focus:border-[var(--accent)]"
          />
        </label>

        <button
          type="button"
          onClick={() => void testePush()}
          disabled={!e.pushoverUser.trim() || !e.pushoverToken.trim()}
          className="mt-3 w-full rounded-xl bg-[var(--accent)] px-3 py-2 text-[12px] font-semibold text-[var(--on-accent)] disabled:opacity-40"
        >
          Testnachricht senden
        </button>

        {pushStatus && (
          <p className="mt-2 text-[11px] font-semibold text-[var(--muted)]">{pushStatus}</p>
        )}
      </section>

      {gespeichert && (
        <p className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[var(--accent)]">
          <Check size={13} /> gespeichert
        </p>
      )}
    </div>
  );
}
