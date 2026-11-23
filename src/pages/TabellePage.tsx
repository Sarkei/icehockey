/**
 * Tabelle mit Umschalter auf die Live-Tabelle.
 *
 * Die Live-Tabelle rechnet laufende Spiele mit ein: der aktuelle Spielstand
 * zählt wie ein Sieg, die Tabelle wird neu sortiert. So sieht man, wie sie
 * aussähe, wenn jetzt Schluss wäre.
 */

import { useEffect, useState } from 'react';
import { Radio, Table2 } from 'lucide-react';
import { api, ladeEinstellungen, type TabellenZeile } from '../lib/api';

export default function TabellePage() {
  const [einst] = useState(() => ladeEinstellungen());
  const [zeilen, setZeilen] = useState<TabellenZeile[]>([]);
  const [live, setLive] = useState(false);
  const [laedt, setLaedt] = useState(true);
  const [stand, setStand] = useState<number>(0);

  useEffect(() => {
    let abgebrochen = false;
    setLaedt(true);
    api
      .tabelle(live)
      .then((r) => {
        if (abgebrochen) return;
        setZeilen(r.zeilen ?? []);
        setStand(r.stand ?? 0);
      })
      .catch(() => {})
      .finally(() => {
        if (!abgebrochen) setLaedt(false);
      });
    return () => {
      abgebrochen = true;
    };
  }, [live]);

  // Bei Live-Ansicht alle 15 Sekunden nachziehen
  useEffect(() => {
    if (!live) return;
    const takt = window.setInterval(() => {
      void api.tabelle(true).then((r) => setZeilen(r.zeilen ?? [])).catch(() => {});
    }, 15_000);
    return () => window.clearInterval(takt);
  }, [live]);

  const eigener = einst.vereinName.toLowerCase();

  return (
    <div className="space-y-3">
      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={() => setLive(false)}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition ${
            !live
              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
              : 'border-[var(--line)] text-[var(--muted)]'
          }`}
        >
          <Table2 size={13} /> Tabelle
        </button>
        <button
          type="button"
          onClick={() => setLive(true)}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition ${
            live
              ? 'border-[var(--danger)] bg-[var(--danger)] text-white'
              : 'border-[var(--line)] text-[var(--muted)]'
          }`}
        >
          <Radio size={13} /> Live-Tabelle
        </button>
      </div>

      {live && (
        <p className="rounded-xl bg-[var(--surface-2)] px-3 py-2 text-[11px] leading-relaxed text-[var(--muted)]">
          Laufende Spiele sind mit dem aktuellen Stand eingerechnet — Sieg zählt 3 Punkte.
          Aktualisiert alle 15 Sekunden.
        </p>
      )}

      {laedt ? (
        <p className="py-12 text-center text-sm text-[var(--muted)]">Tabelle wird geladen …</p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)]">
          <table className="w-full text-[12px]">
            <thead className="bg-[var(--surface-2)] text-[9.5px] uppercase tracking-[0.08em] text-[var(--muted)]">
              <tr>
                <th className="px-2 py-2 text-left font-semibold">#</th>
                <th className="px-2 py-2 text-left font-semibold">Team</th>
                <th className="px-1.5 py-2 text-right font-semibold">Sp</th>
                <th className="px-1.5 py-2 text-right font-semibold">T</th>
                <th className="px-1.5 py-2 text-right font-semibold">GT</th>
                <th className="px-1.5 py-2 text-right font-semibold">+/-</th>
                <th className="px-2 py-2 text-right font-semibold">P</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {zeilen.map((z) => {
                const ich = z.team.toLowerCase() === eigener;
                const rang = live ? z.liveRang ?? z.rang : z.rang;
                const punkte = live ? z.livePunkte ?? z.punkte : z.punkte;
                const delta = live ? (z.livePunkte ?? z.punkte) - z.punkte : 0;
                return (
                  <tr key={z.kurz || z.team} className={ich ? 'bg-[var(--accent-soft)]' : undefined}>
                    <td className="px-2 py-1.5 tabular-nums text-[var(--muted)]">{rang}</td>
                    <td className={`px-2 py-1.5 ${ich ? 'font-semibold' : ''}`}>
                      <span className="truncate">{z.team}</span>
                    </td>
                    <td className="px-1.5 py-1.5 text-right tabular-nums">{z.spiele}</td>
                    <td className="px-1.5 py-1.5 text-right tabular-nums">{z.tore}</td>
                    <td className="px-1.5 py-1.5 text-right tabular-nums">{z.gegentore}</td>
                    <td className="px-1.5 py-1.5 text-right tabular-nums text-[var(--muted)]">
                      {z.diff > 0 ? '+' : ''}
                      {z.diff}
                    </td>
                    <td className="px-2 py-1.5 text-right font-semibold tabular-nums">
                      {punkte}
                      {delta > 0 && (
                        <span className="ml-1 text-[9.5px] font-bold text-[var(--accent)]">
                          +{delta}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {stand > 0 && (
        <p className="text-[10.5px] text-[var(--muted)]">
          Stand: {new Date(stand).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
        </p>
      )}
    </div>
  );
}
