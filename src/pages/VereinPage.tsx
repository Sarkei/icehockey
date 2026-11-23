/** Vereinsseite: Kader, Spiele und Tabellenplatz eines Clubs. */

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Users } from 'lucide-react';
import { api, type KaderSpieler, type Konto, type News, type Spiel, type TabellenZeile } from '../lib/api';

export default function VereinPage({ konto }: { konto: Konto }) {
  const { name } = useParams<{ name: string }>();
  const verein = decodeURIComponent(name ?? '');
  const [tabelle, setTabelle] = useState<TabellenZeile | null>(null);
  const [spiele, setSpiele] = useState<Spiel[]>([]);
  const [news, setNews] = useState<News[]>([]);
  const [kader, setKader] = useState<{ torhueter: KaderSpieler[]; verteidiger: KaderSpieler[]; stuermer: KaderSpieler[] } | null>(null);
  const [laedt, setLaedt] = useState(true);

  useEffect(() => {
    let ab = false;
    const laufen = async () => {
      const [t, s, n] = await Promise.all([
        api.tabelle(konto.liga).catch(() => ({ zeilen: [], stand: 0, liveBerechnet: false })),
        api.spiele(konto.liga, false, verein).catch(() => ({ spiele: [], stand: 0 })),
        api.news(konto.liga).catch(() => ({ news: [], stand: 0 })),
      ]);
      if (ab) return;
      const eigener = (t.zeilen ?? []).find((z) => {
        const n2 = z.team.toLowerCase();
        return n2.includes(verein.toLowerCase()) || verein.toLowerCase().includes(n2.replace(/\s+[a-z]{2,4}$/i, '').trim());
      });
      setTabelle(eigener ?? null);
      setSpiele(s.spiele ?? []);
      setNews((n.news ?? []).slice(0, 4));
      setLaedt(false);
    };
    void laufen();
    return () => { ab = true; };
  }, [verein, konto.liga]);

  const beendet = spiele.filter((s) => s.beendet).slice(0, 8);
  const kommend = spiele.filter((s) => !s.beendet).slice(0, 5);

  return (
    <>
      <section className="app-container pt-6">
        <Link to="/tabelle" className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-accent">
          <ArrowLeft size={14} /> Zurück zur Tabelle
        </Link>
      </section>

      <header className="app-hero">
        <div className="app-container">
          <div className="flex items-center gap-5">
            {tabelle?.logo && <img src={tabelle.logo} alt="" className="h-20 w-20 shrink-0 object-contain" />}
            <div className="min-w-0">
              <h1 className="app-title">{verein.replace(/\s+[A-Z]{2,4}$/, '')}</h1>
              <p className="app-lede mt-1">
                {tabelle ? `${tabelle.rang}. Platz · ${tabelle.punkte} Punkte · ${tabelle.tore}:${tabelle.gegentore} Tore` : 'Vereinsdaten'}
              </p>
            </div>
          </div>
        </div>
      </header>

      {tabelle && (
        <section className="app-container pb-8">
          <dl className="stat-row">
            <div className="stat">
              <dt className="stat__value">{tabelle.rang}.</dt>
              <dd className="stat__label">Platz</dd>
            </div>
            <div className="stat">
              <dt className="stat__value">{tabelle.punkte}</dt>
              <dd className="stat__label">Punkte</dd>
            </div>
            <div className="stat">
              <dt className="stat__value">{tabelle.spiele}</dt>
              <dd className="stat__label">Spiele</dd>
            </div>
            <div className="stat">
              <dt className="stat__value">{tabelle.diff > 0 ? '+' : ''}{tabelle.diff}</dt>
              <dd className="stat__label">Tordifferenz</dd>
            </div>
          </dl>
        </section>
      )}

      {kommend.length > 0 && (
        <section className="app-container pb-8">
          <h2 className="app-section-title">Kommende Spiele</h2>
          <ul className="app-card mt-3 divide-y divide-line p-0">
            {kommend.map((s) => (
              <li key={s.id} className="flex items-center gap-2 px-4 py-2 text-[12.5px]">
                <span className="w-11 shrink-0 text-[10px] tabular-nums text-muted">
                  {s.datum ? `${s.datum.slice(8, 10)}.${s.datum.slice(5, 7)}.` : '—'}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {s.heim.name} – {s.gast.name}
                </span>
                <span className="shrink-0 text-[11px] text-muted">{s.zeit ?? '–'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {beendet.length > 0 && (
        <section className="app-container pb-8">
          <h2 className="app-section-title">Letzte Spiele</h2>
          <ul className="app-card mt-3 divide-y divide-line p-0">
            {beendet.map((s) => (
              <li key={s.id} className="flex items-center gap-2 px-4 py-2 text-[12.5px]">
                <span className="w-11 shrink-0 text-[10px] tabular-nums text-muted">
                  {s.datum ? `${s.datum.slice(8, 10)}.${s.datum.slice(5, 7)}.` : '—'}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {s.heim.name} – {s.gast.name}
                </span>
                <span className="shrink-0 rounded bg-surface-2 px-2 py-0.5 font-semibold tabular-nums">
                  {s.heimTore}:{s.gastTore}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {news.length > 0 && (
        <section className="app-container pb-12">
          <h2 className="app-section-title">Meldungen</h2>
          <ul className="mt-3 space-y-2">
            {news.map((n) => (
              <li key={n.url}>
                <Link
                  to={`/artikel?url=${encodeURIComponent(n.url)}`}
                  className="flex items-start gap-3 rounded-xl p-2 transition hover:bg-surface-2"
                >
                  {n.bild && <img src={n.bild} alt="" className="h-14 w-20 shrink-0 rounded-lg object-cover" loading="lazy" />}
                  <span className="text-[13px] leading-snug">{n.titel}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {laedt && <p className="app-container pb-10 text-sm text-muted">Daten werden geladen …</p>}
    </>
  );
}
