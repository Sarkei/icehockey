/**
 * Startseite: Übersicht zum Lieblingsverein.
 */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowRight, CalendarDays, ListOrdered, Newspaper, Radio } from 'lucide-react';
import { api, LIGA_LABEL, type Konto, type News, type Spiel, type TabellenZeile } from '../lib/api';

export default function StartPage({ konto }: { konto: Konto }) {
  const [spiele, setSpiele] = useState<Spiel[]>([]);
  const [live, setLive] = useState<Spiel[]>([]);
  const [news, setNews] = useState<News[]>([]);
  const [zeile, setZeile] = useState<TabellenZeile | null>(null);
  const [anzahl, setAnzahl] = useState(0);
  const [laedt, setLaedt] = useState(true);

  useEffect(() => {
    let ab = false;
    const verein = konto.verein_name.toLowerCase();

    const laden = async () => {
      const [s, l, n, t] = await Promise.all([
        api.spiele(konto.liga, false, verein).catch(() => ({ spiele: [], stand: 0 })),
        api.spiele(konto.liga, true).catch(() => ({ spiele: [], stand: 0 })),
        api.news(konto.liga).catch(() => ({ news: [], stand: 0 })),
        api.tabelle(konto.liga).catch(() => ({ zeilen: [], stand: 0, liveBerechnet: false })),
      ]);
      if (ab) return;
      setSpiele(s.spiele ?? []);
      setLive(l.spiele ?? []);
      setNews((n.news ?? []).slice(0, 4));
      setAnzahl((t.zeilen ?? []).length);
      const eigener = (t.zeilen ?? []).find((z) => {
        const name = z.team.toLowerCase();
        return name.includes(verein) || verein.includes(name.replace(/\s+[a-z]{2,4}$/i, '').trim());
      });
      setZeile(eigener ?? null);
      setLaedt(false);
    };

    void laden();
    const takt = window.setInterval(() => {
      void api.spiele(konto.liga, true).then((r) => { if (!ab) setLive(r.spiele ?? []); }).catch(() => {});
    }, 15_000);
    return () => { ab = true; window.clearInterval(takt); };
  }, [konto.liga, konto.verein_name]);

  const heute = new Date().toISOString().slice(0, 10);
  const eigeneLive = live.filter(
    (s) =>
      s.heim.name.toLowerCase().includes(konto.verein_name.toLowerCase()) ||
      s.gast.name.toLowerCase().includes(konto.verein_name.toLowerCase()),
  );
  const naechstes = spiele
    .filter((s) => !s.beendet && (!s.datum || s.datum >= heute))
    .sort((a, b) => String(a.datum).localeCompare(String(b.datum)))[0];
  const letzte = spiele.filter((s) => s.beendet).slice(0, 3);
  const form = zeile?.form ? zeile.form.split('').slice(-5) : [];

  return (
    <>
      <header className="app-hero">
        <div className="app-container">
          <p className="app-badge">
            <span className="app-badge__dot" />
            {LIGA_LABEL[konto.liga]} · Saison 2026/27
          </p>
          <div className="mt-4 flex items-center gap-4">
            {zeile?.logo && (
              <img src={zeile.logo} alt="" className="h-16 w-16 shrink-0 object-contain" />
            )}
            <div>
              <h1 className="app-title">{konto.verein_name}</h1>
              <p className="app-lede mt-2">
                Tabellenplatz, das nächste Spiel und alle Meldungen — live aus der Liga.
              </p>
            </div>
          </div>
        </div>
      </header>

      {eigeneLive.length > 0 && (
        <section className="app-container pb-5">
          <div className="app-live">
            <p className="app-live__label">
              <Radio size={12} className="animate-pulse" /> Läuft gerade
            </p>
            {eigeneLive.map((s) => (
              <Link key={s.id} to="/spiele" className="app-live__row">
                <span className="flex items-center justify-end gap-2 truncate">
                  {s.heim.name}
                  {s.heim.logo && <img src={s.heim.logo} alt="" className="h-6 w-6 object-contain" />}
                </span>
                <span className="app-live__score">{s.heimTore} : {s.gastTore}</span>
                <span className="flex items-center gap-2 truncate">
                  {s.gast.logo && <img src={s.gast.logo} alt="" className="h-6 w-6 object-contain" />}
                  {s.gast.name}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="app-container pb-9">
        <dl className="stat-row">
          <div className="stat">
            <dt className="stat__value">{zeile ? `${zeile.rang}.` : '—'}</dt>
            <dd className="stat__label">Tabellenplatz</dd>
          </div>
          <div className="stat">
            <dt className="stat__value">{zeile?.punkte ?? '—'}</dt>
            <dd className="stat__label">Punkte</dd>
          </div>
          <div className="stat">
            <dt className="stat__value">{zeile ? `${zeile.tore}:${zeile.gegentore}` : '—'}</dt>
            <dd className="stat__label">Tore</dd>
          </div>
          <div className="stat">
            <dt className="stat__value">{form.length ? form.join('') : '—'}</dt>
            <dd className="stat__label">Form (letzte 5)</dd>
          </div>
        </dl>
      </section>

      <section className="app-container pb-9">
        <div className="app-grid">
          <article className="app-card">
            <p className="app-label"><CalendarDays size={12} /> Nächstes Spiel</p>
            {naechstes ? (
              <>
                <div className="mt-3 flex items-center gap-3">
                  {naechstes.heim.logo && <img src={naechstes.heim.logo} alt="" className="h-9 w-9 object-contain" />}
                  <span className="font-serif text-[17px] leading-tight">{naechstes.heim.name}</span>
                </div>
                <div className="mt-2 flex items-center gap-3">
                  {naechstes.gast.logo && <img src={naechstes.gast.logo} alt="" className="h-9 w-9 object-contain" />}
                  <span className="font-serif text-[17px] leading-tight">{naechstes.gast.name}</span>
                </div>
                <p className="mt-3 text-[13px] text-muted">
                  {naechstes.datum ? formatDatum(naechstes.datum) : 'Termin offen'}
                  {naechstes.zeit ? ` · ${naechstes.zeit} Uhr` : ''}
                  {naechstes.spieltag ? ` · ${naechstes.spieltag}. Spieltag` : ''}
                </p>
              </>
            ) : (
              <p className="mt-2 text-[13px] text-muted">Kein Spiel angesetzt.</p>
            )}
          </article>

          <article className="app-card">
            <p className="app-label"><Activity size={12} /> Letzte Spiele</p>
            {letzte.length ? (
              <ul className="mt-2 space-y-2">
                {letzte.map((s) => (
                  <li key={s.id} className="flex items-center gap-2 text-[12.5px]">
                    {s.heim.logo && <img src={s.heim.logo} alt="" className="h-6 w-6 shrink-0 object-contain" />}
                    <span className="min-w-0 flex-1 truncate">{s.heim.kurz || s.heim.name}</span>
                    <span className="shrink-0 rounded bg-surface-2 px-2 py-0.5 font-semibold tabular-nums">
                      {s.heimTore}:{s.gastTore}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{s.gast.kurz || s.gast.name}</span>
                    {s.gast.logo && <img src={s.gast.logo} alt="" className="h-6 w-6 shrink-0 object-contain" />}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[13px] text-muted">Noch keine Ergebnisse.</p>
            )}
          </article>
        </div>
      </section>

      <section className="app-band">
        <div className="app-container">
          <div className="app-grid">
            <Link to="/tabelle" className="app-card app-card--link">
              <span className="app-card__head"><ListOrdered size={17} className="text-accent" /><ArrowRight size={15} className="text-muted" /></span>
              <span className="app-card__title">Tabelle</span>
              <span className="app-card__text">Alle {anzahl || 14} Clubs — umschaltbar auf die Live-Tabelle mit laufenden Spielen.</span>
            </Link>
            <Link to="/spiele" className="app-card app-card--link">
              <span className="app-card__head"><CalendarDays size={17} className="text-accent" /><ArrowRight size={15} className="text-muted" /></span>
              <span className="app-card__title">Spiele</span>
              <span className="app-card__text">Laufende, kommende und beendete Partien mit Ergebnissen und Dritteln.</span>
            </Link>
            <Link to="/news" className="app-card app-card--link">
              <span className="app-card__head"><Newspaper size={17} className="text-accent" /><ArrowRight size={15} className="text-muted" /></span>
              <span className="app-card__title">News</span>
              <span className="app-card__text">Meldungen zum Verein und aus der Liga — vollständig in der App lesbar.</span>
            </Link>
          </div>
        </div>
      </section>

      {news.length > 0 && (
        <section className="app-container py-9">
          <h2 className="app-section-title">Zuletzt gemeldet</h2>
          <ul className="mt-4 space-y-3">
            {news.map((n) => (
              <li key={n.url}>
                <Link
                  to={`/artikel?url=${encodeURIComponent(n.url)}`}
                  className="flex items-start gap-3 rounded-xl p-2 transition hover:bg-surface-2"
                >
                  {n.bild && (
                    <img src={n.bild} alt="" className="h-16 w-24 shrink-0 rounded-lg object-cover" />
                  )}
                  <span className="text-[13.5px] leading-snug">{n.titel}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {laedt && <p className="app-container pb-9 text-sm text-muted">Daten werden geladen …</p>}
    </>
  );
}

function formatDatum(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: 'long' });
}
