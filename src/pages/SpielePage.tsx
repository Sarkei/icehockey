/** Spiele: laufend, kommend, beendet — mit Logos und Dritteln. */

import { useEffect, useState } from 'react';
import { Radio } from 'lucide-react';
import { api, LIGA_LABEL, type Konto, type Spiel } from '../lib/api';

export default function SpielePage({ konto }: { konto: Konto }) {
  const [spiele, setSpiele] = useState<Spiel[]>([]);
  const [laedt, setLaedt] = useState(true);
  const [nurVerein, setNurVerein] = useState(false);

  useEffect(() => {
    let ab = false;
    setLaedt(true);
    const laden = () =>
      api.spiele(konto.liga, false, nurVerein ? konto.verein_name : undefined)
        .then((r) => { if (!ab) setSpiele(r.spiele ?? []); })
        .catch(() => {});
    void laden().finally(() => { if (!ab) setLaedt(false); });
    const t = window.setInterval(() => { if (!ab) void laden(); }, 15_000);
    return () => { ab = true; window.clearInterval(t); };
  }, [konto.liga, konto.verein_name, nurVerein]);

  const live = spiele.filter((s) => s.live);
  const kommend = spiele.filter((s) => !s.live && !s.beendet);
  const beendet = spiele.filter((s) => s.beendet);

  return (
    <>
      <header className="app-hero">
        <div className="app-container">
          <p className="app-badge">
            <span className="app-badge__dot" />
            {LIGA_LABEL[konto.liga]}
          </p>
          <h1 className="app-title">Spiele</h1>
          <p className="app-lede">
            Laufende, kommende und beendete Partien — aktualisiert alle 15 Sekunden.
          </p>
        </div>
      </header>

      <section className="app-container pb-4">
        <button
          type="button"
          onClick={() => setNurVerein((v) => !v)}
          className={`app-tab${nurVerein ? ' is-active' : ''}`}
        >
          Nur {konto.verein_name}
        </button>
      </section>

      <section className="app-container space-y-4 pb-12">
        {laedt ? (
          <p className="app-card text-sm text-muted">Spiele werden geladen …</p>
        ) : (
          <>
            {live.length > 0 && <Block titel="Läuft gerade" live>{live.map((s) => <Zeile key={s.id} s={s} />)}</Block>}
            {kommend.length > 0 && <Block titel="Kommende Spiele">{kommend.map((s) => <Zeile key={s.id} s={s} />)}</Block>}
            {beendet.length > 0 && <Block titel="Beendet">{beendet.map((s) => <Zeile key={s.id} s={s} />)}</Block>}
            {spiele.length === 0 && <p className="app-card text-sm text-muted">Keine Spiele gefunden.</p>}
          </>
        )}
      </section>
    </>
  );
}

function Block({ titel, live, children }: { titel: string; live?: boolean; children: React.ReactNode }) {
  return (
    <div className="app-card p-0">
      <p className={`flex items-center gap-1.5 px-4 pt-3 text-[10px] font-bold uppercase tracking-[0.14em] ${live ? 'text-danger' : 'text-muted'}`}>
        {live && <Radio size={11} className="animate-pulse" />}
        {titel}
      </p>
      <ul className="mt-1 divide-y divide-line">{children}</ul>
    </div>
  );
}

function Zeile({ s }: { s: Spiel }) {
  return (
    <li className="flex items-center gap-2.5 px-4 py-2.5 text-[12.5px]">
      <span className="w-11 shrink-0 text-[10px] tabular-nums text-muted">
        {s.datum ? `${s.datum.slice(8, 10)}.${s.datum.slice(5, 7)}.` : '—'}
      </span>
      <span className="flex min-w-0 flex-1 items-center justify-end gap-2 truncate">
        <span className="truncate">{s.heim.name}</span>
        {s.heim.logo && <img src={s.heim.logo} alt="" className="h-5 w-5 shrink-0 object-contain" loading="lazy" />}
      </span>
      <span className={`shrink-0 rounded px-2 py-0.5 font-semibold tabular-nums ${s.live ? 'bg-danger-soft text-danger' : 'bg-surface-2'}`}>
        {s.heimTore != null ? `${s.heimTore}:${s.gastTore}` : s.zeit ?? '–'}
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
        {s.gast.logo && <img src={s.gast.logo} alt="" className="h-5 w-5 shrink-0 object-contain" loading="lazy" />}
        <span className="truncate">{s.gast.name}</span>
      </span>
    </li>
  );
}
