/** Spieler-Detailseite: Werte, Spiel für Spiel, Saisonhistorie. */

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Maximize2, User, X } from 'lucide-react';
import { api, type Konto, type SpielerInfo } from '../lib/api';

export default function SpielerPage({ konto }: { konto: Konto }) {
  const { slug } = useParams<{ slug: string }>();
  const [p, setP] = useState<SpielerInfo | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  /** Spielerbild in voller Größe anzeigen. */
  const [bildGross, setBildGross] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let ab = false;
    api
      .spieler(slug)
      .then((r) => { if (!ab) setP(r); })
      .catch((e) => { if (!ab) setFehler(e instanceof Error ? e.message : 'Spieler nicht ladbar.'); });
    return () => { ab = true; };
  }, [slug]);

  if (fehler) {
    return (
      <section className="app-container py-10">
        <p className="app-card text-sm text-danger">{fehler}</p>
      </section>
    );
  }

  if (!p) return <p className="app-container py-10 text-sm text-muted">Spieler wird geladen …</p>;

  return (
    <>
      <section className="app-container pt-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-accent">
          <ArrowLeft size={14} /> Zurück
        </Link>
      </section>

      <header className="app-hero">
        <div className="app-container">
          <p className="app-badge">
            <span className="app-badge__dot" />
            {konto.verein_name} · {p.position || 'Spieler'}
          </p>
          <div className="mt-4 flex items-center gap-5">
            {p.foto ? (
              <button
                type="button"
                onClick={() => setBildGross(true)}
                className="group relative h-28 w-[84px] shrink-0 overflow-hidden rounded-2xl bg-surface-2"
                aria-label="Spielerbild groß anzeigen"
              >
                {/* object-contain: das Bild ist hochkant, mit object-cover wurde oben und unten abgeschnitten. */}
                <img src={p.foto} alt={p.name} className="h-full w-full object-contain" loading="lazy" />
                <span className="absolute inset-0 hidden items-center justify-center bg-black/45 text-white group-hover:flex">
                  <Maximize2 size={18} />
                </span>
              </button>
            ) : (
              <span className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-surface-2 text-muted">
                <User size={34} />
              </span>
            )}
            <div className="min-w-0">
              <h1 className="app-title">{p.name}</h1>
              <p className="app-lede mt-1">
                {p.nummer ? `#${p.nummer}` : ''}
                {p.position ? ` · ${p.position}` : ''}
                {p.alter ? ` · ${p.alter} Jahre` : ''}
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Bild groß */}
      {bildGross && p.foto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setBildGross(false)}
          role="presentation"
        >
          <button
            type="button"
            onClick={() => setBildGross(false)}
            className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white"
            aria-label="Schließen"
          >
            <X size={20} />
          </button>
          <img
            src={p.foto}
            alt={p.name}
            className="max-h-[85vh] max-w-full rounded-xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Werte — nur Felder, die auch gefüllt sind. Fanghand und Vertrag waren
          bei allen Spielern leer und standen als Strich da. */}
      <section className="app-container pb-8">
        <dl className="stat-row">
          {p.groesse ? (
            <div className="stat">
              <dt className="stat__value">{p.groesse}</dt>
              <dd className="stat__label">Größe (cm)</dd>
            </div>
          ) : null}
          {p.gewicht ? (
            <div className="stat">
              <dt className="stat__value">{p.gewicht}</dt>
              <dd className="stat__label">Gewicht (kg)</dd>
            </div>
          ) : null}
          {p.fanghand && (
            <div className="stat">
              <dt className="stat__value">{p.fanghand}</dt>
              <dd className="stat__label">Fanghand</dd>
            </div>
          )}
          {p.vertrag && (
            <div className="stat">
              <dt className="stat__value">{p.vertrag}</dt>
              <dd className="stat__label">Vertrag bis</dd>
            </div>
          )}
        </dl>
      </section>

      {/* Spiel für Spiel */}
      {p.spiele.length > 0 && (
        <section className="app-container pb-8">
          <h2 className="app-section-title">Diese Saison</h2>
          <div className="app-card mt-3 overflow-x-auto p-0">
            <table className="w-full text-[12px]">
              <thead className="bg-surface-2 text-[9.5px] uppercase tracking-[0.08em] text-muted">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Datum</th>
                  <th className="px-2 py-2 text-left font-semibold">Gegner</th>
                  {p.spalten.map((s) => (
                    <th key={s} className="px-2 py-2 text-right font-semibold">{s}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {p.spiele.map((s, i) => (
                  <tr key={`${s.datum}-${i}`} className="border-t border-line">
                    <td className="px-3 py-1.5 tabular-nums text-muted">
                      {s.datum.slice(8, 10)}.{s.datum.slice(5, 7)}.
                    </td>
                    <td className="px-2 py-1.5">
                      <span className="text-[10px] text-muted">{s.heim ? 'vs' : '@'}</span> {s.gegner}
                    </td>
                    {s.werte.map((w, j) => (
                      <td key={j} className="px-2 py-1.5 text-right tabular-nums">{w}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Saisonhistorie */}
      {p.saisonen.length > 0 && (
        <section className="app-container pb-12">
          <h2 className="app-section-title">Bisherige Saisons</h2>
          <div className="app-card mt-3 overflow-x-auto p-0">
            <table className="w-full text-[12px]">
              <thead className="bg-surface-2 text-[9.5px] uppercase tracking-[0.08em] text-muted">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Saison</th>
                  <th className="px-2 py-2 text-left font-semibold">Club</th>
                  {p.saisonSpalten.map((s) => (
                    <th key={s} className="px-2 py-2 text-right font-semibold">{s}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {p.saisonen.map((s, i) => (
                  <tr key={`${s.saison}-${i}`} className="border-t border-line">
                    <td className="px-3 py-1.5 tabular-nums text-muted">{s.saison}</td>
                    <td className="px-2 py-1.5">{s.club}</td>
                    {s.werte.map((w, j) => (
                      <td key={j} className="px-2 py-1.5 text-right tabular-nums">{w}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
