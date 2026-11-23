/**
 * News: Liga und Lieblingsverein getrennt.
 */

import { useEffect, useState } from 'react';
import { api, ladeEinstellungen, type News } from '../lib/api';

export default function NewsPage() {
  const [einst] = useState(() => ladeEinstellungen());
  const [liga, setLiga] = useState<News[]>([]);
  const [verein, setVerein] = useState<News[]>([]);
  const [laedt, setLaedt] = useState(true);

  useEffect(() => {
    let abgebrochen = false;
    Promise.all([
      api.news().catch(() => ({ news: [] as News[] })),
      api.news(einst.vereinId ?? undefined).catch(() => ({ news: [] as News[] })),
    ])
      .then(([l, v]) => {
        if (abgebrochen) return;
        setLiga(l.news ?? []);
        setVerein(v.news ?? []);
      })
      .finally(() => {
        if (!abgebrochen) setLaedt(false);
      });
    return () => {
      abgebrochen = true;
    };
  }, [einst.vereinId]);

  if (laedt) return <p className="py-12 text-center text-sm text-[var(--muted)]">News werden geladen …</p>;

  return (
    <div className="space-y-3">
      <Block titel={`News · ${einst.vereinName}`} news={verein} />
      <Block titel="News · DEL2" news={liga} />
    </div>
  );
}

function Block({ titel, news }: { titel: string; news: News[] }) {
  return (
    <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
      <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
        {titel}
      </p>
      {news.length === 0 ? (
        <p className="text-[12.5px] text-[var(--muted)]">Keine Meldungen gefunden.</p>
      ) : (
        <ul className="space-y-2.5">
          {news.map((n) => (
            <li key={n.url}>
              <a
                href={n.url}
                target="_blank"
                rel="noreferrer"
                className="block text-[13px] leading-snug hover:text-[var(--accent)]"
              >
                {n.titel}
              </a>
              {n.datum && (
                <p className="text-[10.5px] text-[var(--muted)]">
                  {new Date(`${n.datum}T12:00:00`).toLocaleDateString('de-DE', {
                    day: '2-digit',
                    month: 'long',
                    year: 'numeric',
                  })}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
