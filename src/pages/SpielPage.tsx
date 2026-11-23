/**
 * Spiel-Detail: Ergebnis, Drittel, Top-Spieler und Spielerstatistiken.
 *
 * Was die kostenlose Quelle nicht hat, steht als Hinweis da — kein
 * Tor-für-Tor-Verlauf mit Minute.
 */

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { api, type SpielDetail } from '../lib/api';

export default function SpielPage() {
  const { id } = useParams<{ id: string }>();
  const [d, setD] = useState<SpielDetail | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laedt, setLaedt] = useState(true);

  useEffect(() => {
    if (!id) return;
    let abgebrochen = false;
    setLaedt(true);
    api
      .spiel(id)
      .then((r) => {
        if (!abgebrochen) setD(r);
      })
      .catch((e) => {
        if (!abgebrochen) setFehler(e instanceof Error ? e.message : 'Spiel nicht ladbar.');
      })
      .finally(() => {
        if (!abgebrochen) setLaedt(false);
      });
    return () => {
      abgebrochen = true;
    };
  }, [id]);

  if (laedt) return <p className="py-12 text-center text-sm text-[var(--muted)]">Spiel wird geladen …</p>;

  if (fehler || !d) {
    return (
      <div className="space-y-3">
        <Link to="/spiele" className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--accent)]">
          <ArrowLeft size={14} /> Zurück zu den Spielen
        </Link>
        <p className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 text-[12.5px] text-[var(--muted)]">
          {fehler ?? 'Spiel nicht gefunden.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Link to="/spiele" className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--accent)]">
        <ArrowLeft size={14} /> Zurück
      </Link>

      {/* Ergebnis */}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
        <div className="flex items-center justify-between gap-3">
          <span className="min-w-0 flex-1 text-right text-[14px] font-semibold">{d.heim.name}</span>
          <span className="shrink-0 rounded-lg bg-[var(--surface-2)] px-3 py-1.5 text-[19px] font-semibold tabular-nums">
            {d.heimTore ?? '–'} : {d.gastTore ?? '–'}
          </span>
          <span className="min-w-0 flex-1 text-[14px] font-semibold">{d.gast.name}</span>
        </div>
        <p className="mt-2 text-center text-[11px] text-[var(--muted)]">
          {d.beendet ? 'Beendet' : 'Läuft'}
          {d.spieltag ? ` · ${d.spieltag}. Spieltag` : ''}
          {d.zuschauer ? ` · ${d.zuschauer.toLocaleString('de-DE')} Zuschauer` : ''}
          {d.arena ? ` · ${d.arena}` : ''}
        </p>
      </section>

      {/* Drittel */}
      {d.drittel.length > 0 && (
        <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
            Drittel
          </p>
          <div className="flex gap-2">
            {d.drittel.map((x) => (
              <div key={x.nummer} className="flex-1 rounded-xl bg-[var(--surface-2)] px-2 py-2 text-center">
                <p className="text-[9.5px] text-[var(--muted)]">{x.nummer}. Drittel</p>
                <p className="text-[14px] font-semibold tabular-nums">
                  {x.heim}:{x.gast}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Top-Spieler */}
      {d.tore.length > 0 && (
        <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
            Top-Spieler
          </p>
          <ul className="space-y-1.5">
            {d.tore.map((t, i) => (
              <li key={`${t.spieler}-${i}`} className="flex items-baseline justify-between gap-2 text-[12.5px]">
                <span>{t.spieler}</span>
                <span className="text-[11px] text-[var(--muted)]">{t.assist}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Spielerstats */}
      {d.stats.length > 0 && (
        <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
            Spielerstats
          </p>
          <ul className="divide-y divide-[var(--line)]">
            {d.stats.map((s, i) => (
              <li key={`${s.label}-${i}`} className="flex items-baseline justify-between gap-2 py-1 text-[12px]">
                <span className="min-w-0 flex-1 truncate">{s.label}</span>
                <span className="shrink-0 tabular-nums text-[var(--muted)]">{s.heim}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="rounded-xl bg-[var(--surface-2)] px-3 py-2 text-[10.5px] leading-relaxed text-[var(--muted)]">
        Einen Tor-für-Tor-Verlauf mit Spielminute gibt es bei der kostenlosen Quelle nicht. Dafür
        wäre eine bezahlte Live-Schnittstelle nötig.
      </p>
    </div>
  );
}
