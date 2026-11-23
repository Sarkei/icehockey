/**
 * Artikel im Volltext.
 *
 * Tim will die Meldungen in der App lesen — der Link zur Quelle steht nur
 * unten als Hinweis, nicht als einziger Weg.
 */

import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { api, LIGA_LABEL, type Artikel, type Konto } from '../lib/api';

export default function ArtikelPage({ konto }: { konto: Konto }) {
  const [params] = useSearchParams();
  const url = params.get('url') ?? '';
  const [artikel, setArtikel] = useState<Artikel | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);

  useEffect(() => {
    if (!url) return;
    let ab = false;
    api
      .artikel(konto.liga, url)
      .then((a) => { if (!ab) setArtikel(a); })
      .catch((e) => { if (!ab) setFehler(e instanceof Error ? e.message : 'Artikel nicht lesbar.'); });
    return () => { ab = true; };
  }, [url, konto.liga]);

  return (
    <>
      <section className="app-container pt-6">
        <Link
          to="/news"
          className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-accent"
        >
          <ArrowLeft size={14} /> Alle Meldungen
        </Link>
      </section>

      {fehler && (
        <section className="app-container py-8">
          <p className="app-card text-sm text-danger">{fehler}</p>
        </section>
      )}

      {!artikel && !fehler && (
        <p className="app-container py-10 text-sm text-muted">Artikel wird geladen …</p>
      )}

      {artikel && (
        <article className="app-container max-w-3xl py-6">
          <h1 className="font-serif text-3xl leading-tight tracking-tight">{artikel.titel}</h1>
          <p className="mt-2 text-[12px] text-muted">
            {LIGA_LABEL[konto.liga]}
            {artikel.datum && !Number.isNaN(new Date(`${artikel.datum}T12:00:00`).getTime())
              ? ` · ${new Date(`${artikel.datum}T12:00:00`).toLocaleDateString('de-DE', { day: '2-digit', month: 'long', year: 'numeric' })}`
              : ''}
          </p>

          {artikel.bild && (
            <img
              src={artikel.bild}
              alt=""
              className="mt-5 w-full rounded-2xl object-cover"
              style={{ maxHeight: 380 }}
            />
          )}

          <div className="mt-6 space-y-4">
            {artikel.absaetze.map((p, i) => (
              <p key={i} className="text-[15px] leading-relaxed">{p}</p>
            ))}
          </div>

          <p className="mt-8 border-t border-line pt-4 text-[11px] leading-relaxed text-muted">
            Quelle:{' '}
            <a href={artikel.url} target="_blank" rel="noreferrer" className="underline">
              Original auf der Liga-Website öffnen
            </a>
          </p>
        </article>
      )}
    </>
  );
}
