/**
 * Spiele: laufende, beendete und kommende.
 *
 * Filter oben (Alle / Live / Verein) und eine Liste, in der jedes Spiel zur
 * Detailseite führt.
 */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Radio } from 'lucide-react';
import { api, ladeEinstellungen, type Spiel } from '../lib/api';

type Filter = 'alle' | 'live' | 'verein';

export default function SpielePage() {
  const [einst] = useState(() => ladeEinstellungen());
  const [spiele, setSpiele] = useState<Spiel[]>([]);
  const [filter, setFilter] = useState<Filter>('alle');
  const [laedt, setLaedt] = useState(true);

  const laden = () => {
    const verein = filter === 'verein' ? einst.vereinName : undefined;
    return api
      .spiele(filter === 'live', verein)
      .then((r) => setSpiele(r.spiele ?? []))
      .catch(() => {});
  };

  useEffect(() => {
    let abgebrochen = false;
    setLaedt(true);
    void laden().finally(() => {
      if (!abgebrochen) setLaedt(false);
    });
    const takt = window.setInterval(() => {
      if (!abgebrochen) void laden();
    }, 15_000);
    return () => {
      abgebrochen = true;
      window.clearInterval(takt);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  const live = spiele.filter((s) => s.live);
  const beendet = spiele.filter((s) => s.beendet);
  const kommend = spiele.filter((s) => !s.live && !s.beendet);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {([
          ['alle', 'Alle'],
          ['live', 'Live'],
          ['verein', einst.vereinName || 'Mein Verein'],
        ] as Array<[Filter, string]>).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            className={`rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition ${
              filter === id
                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                : 'border-[var(--line)] text-[var(--muted)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {laedt ? (
        <p className="py-12 text-center text-sm text-[var(--muted)]">Spiele werden geladen …</p>
      ) : (
        <>
          {live.length > 0 && (
            <Abschnitt titel="Läuft gerade" live>
              {live.map((s) => <Zeile key={s.id} spiel={s} />)}
            </Abschnitt>
          )}
          {kommend.length > 0 && (
            <Abschnitt titel="Kommende Spiele">
              {kommend.map((s) => <Zeile key={s.id} spiel={s} />)}
            </Abschnitt>
          )}
          {beendet.length > 0 && (
            <Abschnitt titel="Beendet">
              {beendet.map((s) => <Zeile key={s.id} spiel={s} />)}
            </Abschnitt>
          )}
          {spiele.length === 0 && (
            <p className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 text-[12.5px] text-[var(--muted)]">
              Keine Spiele gefunden.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function Abschnitt({
  titel,
  live,
  children,
}: {
  titel: string;
  live?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3">
      <p
        className={`mb-1 flex items-center gap-1.5 px-1 text-[10px] font-bold uppercase tracking-[0.14em] ${
          live ? 'text-[var(--danger)]' : 'text-[var(--muted)]'
        }`}
      >
        {live && <Radio size={11} className="animate-pulse" />}
        {titel}
      </p>
      <ul className="divide-y divide-[var(--line)]">{children}</ul>
    </section>
  );
}

function Zeile({ spiel: s }: { spiel: Spiel }) {
  const hatErgebnis = s.heimTore != null && s.gastTore != null;
  return (
    <li>
      <Link to={`/spiel/${s.id}`} className="flex items-center gap-2 py-2 text-[12.5px]">
        <span className="w-11 shrink-0 text-[10px] tabular-nums text-[var(--muted)]">
          {s.datum ? `${s.datum.slice(8, 10)}.${s.datum.slice(5, 7)}.` : '—'}
        </span>
        <span className="min-w-0 flex-1 truncate text-right">{s.heim.name}</span>
        <span
          className={`shrink-0 rounded px-2 py-0.5 font-semibold tabular-nums ${
            s.live ? 'bg-[var(--danger-soft)] text-[var(--danger)]' : 'bg-[var(--surface-2)]'
          }`}
        >
          {hatErgebnis ? `${s.heimTore}:${s.gastTore}` : s.zeit ?? '–'}
        </span>
        <span className="min-w-0 flex-1 truncate">{s.gast.name}</span>
      </Link>
    </li>
  );
}
