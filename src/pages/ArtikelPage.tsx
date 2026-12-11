/**
 * Artikel im Volltext.
 *
 * Die Meldungen lassen sich hier lesen — der Link zur Quelle steht nur unten
 * als Hinweis, nicht als einziger Weg.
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
    <div className="seite">
      <Link to="/news" className="app-btn app-btn--ghost app-btn--klein" style={{ alignSelf: 'flex-start' }}>
        <ArrowLeft size={14} /> Alle Meldungen
      </Link>

      {fehler && (
        <div className="fehler" role="alert">
          <strong>Artikel nicht lesbar</strong>
          <span>{fehler}</span>
        </div>
      )}

      {!artikel && !fehler && (
        <div aria-busy="true" aria-live="polite" className="stapel">
          <div className="skelett" style={{ height: 40 }} />
          <div className="skelett" style={{ height: 220 }} />
          <span className="leise klein">Artikel wird geladen …</span>
        </div>
      )}

      {artikel && (
        <article style={{ maxWidth: 720 }}>
          <p className="app-eyebrow" style={{ marginBottom: 12 }}>
            {LIGA_LABEL[konto.liga]}
            {artikel.datum && !Number.isNaN(new Date(`${artikel.datum}T12:00:00`).getTime())
              ? ` · ${new Date(`${artikel.datum}T12:00:00`).toLocaleDateString('de-DE', { day: '2-digit', month: 'long', year: 'numeric' })}`
              : ''}
          </p>

          <h1 className="app-title" style={{ fontSize: 'var(--fs-h1)', lineHeight: 1.15, marginBottom: 18 }}>
            {artikel.titel}
          </h1>

          {artikel.bild && (
            <img
              src={artikel.bild}
              alt=""
              style={{ width: '100%', maxHeight: 380, objectFit: 'cover', borderRadius: 'var(--radius-lg)' }}
            />
          )}

          <div className="stapel" style={{ marginTop: 20, gap: 16 }}>
            {artikel.absaetze.map((p, i) => (
              <p key={i} style={{ margin: 0, fontSize: 15, lineHeight: 1.7 }}>{p}</p>
            ))}
          </div>

          <p
            className="leise"
            style={{ marginTop: 28, paddingTop: 14, borderTop: '1px solid var(--line)', fontSize: 11.5 }}
          >
            Quelle:{' '}
            <a href={artikel.url} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>
              Original auf der Liga-Website öffnen
            </a>
          </p>
        </article>
      )}
    </div>
  );
}
