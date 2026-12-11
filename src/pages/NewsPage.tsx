/** News: Liste mit Bildern, Klick öffnet den Artikel in der App. */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, LIGA_LABEL, type Konto, type News } from '../lib/api';

export default function NewsPage({ konto }: { konto: Konto }) {
  const [news, setNews] = useState<News[]>([]);
  const [laedt, setLaedt] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);

  useEffect(() => {
    let ab = false;
    api
      .news(konto.liga)
      .then((r) => { if (!ab) { setNews(r.news ?? []); setFehler(null); } })
      .catch((e: unknown) => { if (!ab) setFehler(e instanceof Error ? e.message : 'Meldungen nicht abrufbar.'); })
      .finally(() => { if (!ab) setLaedt(false); });
    return () => { ab = true; };
  }, [konto.liga]);

  return (
    <div className="seite">
      <header className="seite__kopf">
        <span className="app-eyebrow">{LIGA_LABEL[konto.liga]}</span>
        <h1 className="app-title">News</h1>
        <p className="app-lede">Meldungen aus der Liga — vollständig hier in der App zu lesen.</p>
      </header>

      {laedt ? (
        <div className="stapel" aria-busy="true" aria-live="polite">
          {[0, 1, 2].map((i) => <div key={i} className="skelett" style={{ height: 104 }} />)}
          <span className="leise klein">Meldungen werden geladen …</span>
        </div>
      ) : fehler ? (
        <div className="fehler" role="alert">
          <strong>Meldungen nicht abrufbar</strong>
          <span>{fehler}</span>
          <button type="button" className="app-btn app-btn--klein" onClick={() => window.location.reload()}>
            Seite neu laden
          </button>
        </div>
      ) : news.length === 0 ? (
        <div className="leer">
          <strong>Zurzeit keine Meldungen</strong>
          <span>Die Liga hat nichts veröffentlicht.</span>
        </div>
      ) : (
        <div className="stapel">
          {news.map((n) => (
            <Link key={n.url} to={`/artikel?url=${encodeURIComponent(n.url)}`} className="app-card app-card--link" style={{ padding: 14 }}>
              <span className="zeile" style={{ alignItems: 'flex-start', gap: 14 }}>
                {n.bild ? (
                  <img
                    src={n.bild}
                    alt=""
                    loading="lazy"
                    style={{ width: 104, height: 78, borderRadius: 'var(--radius-sm)', objectFit: 'cover', flex: 'none' }}
                  />
                ) : (
                  <span style={{ width: 104, height: 78, borderRadius: 'var(--radius-sm)', background: 'var(--surface-2)', flex: 'none' }} />
                )}
                <span style={{ minWidth: 0, flex: 1 }}>
                  <span style={{ display: 'block', fontSize: 14.5, fontWeight: 600, lineHeight: 1.35 }}>{n.titel}</span>
                  {n.datum && (
                    <span className="leise" style={{ display: 'block', fontSize: 11, marginTop: 4 }}>
                      {new Date(`${n.datum}T12:00:00`).toLocaleDateString('de-DE', {
                        day: '2-digit', month: 'long', year: 'numeric',
                      })}
                    </span>
                  )}
                  {n.anreisser && (
                    <span className="leise" style={{ display: 'block', fontSize: 12, lineHeight: 1.45, marginTop: 6 }}>
                      {n.anreisser}
                    </span>
                  )}
                </span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
