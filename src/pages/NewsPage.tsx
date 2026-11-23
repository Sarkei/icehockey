/** News: native Liste mit Bildern, Klick öffnet den Artikel in der App. */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, LIGA_LABEL, type Konto, type News } from '../lib/api';

export default function NewsPage({ konto }: { konto: Konto }) {
  const [news, setNews] = useState<News[]>([]);
  const [laedt, setLaedt] = useState(true);

  useEffect(() => {
    let ab = false;
    api
      .news(konto.liga)
      .then((r) => { if (!ab) setNews(r.news ?? []); })
      .catch(() => {})
      .finally(() => { if (!ab) setLaedt(false); });
    return () => { ab = true; };
  }, [konto.liga]);

  return (
    <>
      <header className="app-hero">
        <div className="app-container">
          <p className="app-badge">
            <span className="app-badge__dot" />
            {LIGA_LABEL[konto.liga]}
          </p>
          <h1 className="app-title">News</h1>
          <p className="app-lede">
            Meldungen aus der Liga — vollständig hier in der App zu lesen.
          </p>
        </div>
      </header>

      <section className="app-container pb-12">
        {laedt ? (
          <p className="app-card text-sm text-muted">Meldungen werden geladen …</p>
        ) : news.length === 0 ? (
          <p className="app-card text-sm text-muted">Zurzeit keine Meldungen.</p>
        ) : (
          <ul className="space-y-3">
            {news.map((n) => (
              <li key={n.url}>
                <Link
                  to={`/artikel?url=${encodeURIComponent(n.url)}`}
                  className="app-card app-card--link flex items-start gap-4"
                >
                  {n.bild ? (
                    <img
                      src={n.bild}
                      alt=""
                      className="h-24 w-32 shrink-0 rounded-xl object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <span className="h-24 w-32 shrink-0 rounded-xl bg-surface-2" />
                  )}
                  <span className="min-w-0">
                    <span className="block font-serif text-[16px] leading-snug">{n.titel}</span>
                    {n.datum && (
                      <span className="mt-1 block text-[11.5px] text-muted">
                        {new Date(`${n.datum}T12:00:00`).toLocaleDateString('de-DE', {
                          day: '2-digit',
                          month: 'long',
                          year: 'numeric',
                        })}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
