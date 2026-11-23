/** Tabelle mit Umschalter auf die Live-Berechnung. */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Radio, Table2 } from 'lucide-react';
import { api, LIGA_LABEL, type Konto, type TabellenZeile } from '../lib/api';

export default function TabellePage({ konto }: { konto: Konto }) {
  const [zeilen, setZeilen] = useState<TabellenZeile[]>([]);
  const [live, setLive] = useState(false);
  const [laedt, setLaedt] = useState(true);
  const [stand, setStand] = useState(0);

  useEffect(() => {
    let ab = false;
    setLaedt(true);
    api
      .tabelle(konto.liga, live)
      .then((r) => { if (!ab) { setZeilen(r.zeilen ?? []); setStand(r.stand ?? 0); } })
      .catch(() => {})
      .finally(() => { if (!ab) setLaedt(false); });
    return () => { ab = true; };
  }, [live, konto.liga]);

  useEffect(() => {
    if (!live) return;
    const t = window.setInterval(() => {
      void api.tabelle(konto.liga, true).then((r) => setZeilen(r.zeilen ?? [])).catch(() => {});
    }, 15_000);
    return () => window.clearInterval(t);
  }, [live, konto.liga]);

  const eigener = konto.verein_name.toLowerCase();

  return (
    <>
      <header className="app-hero">
        <div className="app-container">
          <p className="app-badge">
            <span className="app-badge__dot" />
            {live ? 'Live-Berechnung' : LIGA_LABEL[konto.liga]}
          </p>
          <h1 className="app-title">Tabelle</h1>
          <p className="app-lede">
            {live
              ? 'Laufende Spiele sind mit dem aktuellen Stand eingerechnet — Sieg zählt drei Punkte.'
              : 'Der aktuelle Stand. Umschalten auf live zeigt die Tabelle, wenn jetzt Schluss wäre.'}
          </p>
        </div>
      </header>

      <section className="app-container pb-4">
        <div className="flex gap-1.5">
          <button type="button" onClick={() => setLive(false)} className={`app-tab${!live ? ' is-active' : ''}`}>
            <Table2 size={13} className="mr-1 inline" /> Tabelle
          </button>
          <button type="button" onClick={() => setLive(true)} className={`app-tab${live ? ' is-active' : ''}`}>
            <Radio size={13} className="mr-1 inline" /> Live
          </button>
        </div>
      </section>

      <section className="app-container pb-12">
        {laedt ? (
          <p className="app-card text-sm text-muted">Tabelle wird geladen …</p>
        ) : (
          <div className="app-card overflow-x-auto p-0">
            <table className="w-full text-[12.5px]">
              <thead className="bg-surface-2 text-[9.5px] uppercase tracking-[0.08em] text-muted">
                <tr>
                  <th className="px-3 py-2.5 text-left font-semibold">#</th>
                  <th className="px-2 py-2.5 text-left font-semibold">Club</th>
                  <th className="px-2 py-2.5 text-right font-semibold">Sp</th>
                  <th className="px-2 py-2.5 text-right font-semibold">T</th>
                  <th className="px-2 py-2.5 text-right font-semibold">GT</th>
                  <th className="px-2 py-2.5 text-right font-semibold">+/-</th>
                  <th className="px-3 py-2.5 text-right font-semibold">P</th>
                </tr>
              </thead>
              <tbody>
                {zeilen.map((z) => {
                  const ich = z.team.toLowerCase().includes(eigener);
                  const rang = live ? z.liveRang ?? z.rang : z.rang;
                  const punkte = live ? z.livePunkte ?? z.punkte : z.punkte;
                  const delta = live ? (z.livePunkte ?? z.punkte) - z.punkte : 0;
                  return (
                    <tr key={z.kurz || z.team} className={`border-t border-line${ich ? ' app-row--ich' : ''} transition hover:bg-surface-2`}>
                      <td className="px-3 py-2 tabular-nums text-muted">{rang}</td>
                      <td className={`px-2 py-2 ${ich ? 'font-semibold' : ''}`}>
                        <Link to={`/verein/${encodeURIComponent(z.team)}`} className="flex items-center gap-2">
                          {z.logo && <img src={z.logo} alt="" className="h-5 w-5 shrink-0 object-contain" loading="lazy" />}
                          <span className="min-w-0 truncate">{z.team}</span>
                          <ChevronRight size={13} className="ml-auto shrink-0 text-muted" />
                        </Link>
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">{z.spiele}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{z.tore || '—'}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{z.gegentore || '—'}</td>
                      <td className="px-2 py-2 text-right tabular-nums text-muted">
                        {z.diff > 0 ? '+' : ''}{z.diff}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {punkte}
                        {delta > 0 && <span className="ml-1 text-[9.5px] font-bold text-accent">+{delta}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {stand > 0 && (
          <p className="mt-3 text-[10.5px] text-muted">
            Stand: {new Date(stand).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
          </p>
        )}
      </section>
    </>
  );
}
