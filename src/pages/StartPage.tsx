/**
 * Startseite: alles zum Lieblingsverein.
 *
 * Tim wollte hier deutlich mehr als Tabellenplatz und nächstes Spiel — Kader,
 * Vereinsdaten und Statistik direkt auf der Startseite. Die Serif-Schrift ist
 * raus, alles läuft über die Sans-Serif des Design-Systems.
 */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Countdown } from '../components/Countdown';
import {
  Activity, ArrowRight, CalendarDays, ListOrdered, MapPin, Newspaper, Radio,
  Shield, Users, Trophy,
} from 'lucide-react';
import {
  api, LIGA_LABEL, type ClubInfo, type KaderSpieler, type Konto, type News, type Spiel, type TabellenZeile,
} from '../lib/api';
import { clubIdFuer } from '../lib/api';
import { letzteSpiele } from '../lib/spiele';

export default function StartPage({ konto }: { konto: Konto }) {
  const [spiele, setSpiele] = useState<Spiel[]>([]);
  const [live, setLive] = useState<Spiel[]>([]);
  const [news, setNews] = useState<News[]>([]);
  const [tabelle, setTabelle] = useState<TabellenZeile[]>([]);
  const [club, setClub] = useState<ClubInfo | null>(null);
  const [laedt, setLaedt] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);

  useEffect(() => {
    let ab = false;
    const verein = konto.verein_name.toLowerCase();
    const clubId = konto.verein_id ?? clubIdFuer(konto.liga, konto.verein_name);

    const laden = async () => {
      const [s, l, n, t, c] = await Promise.all([
        api.spiele(konto.liga, false, verein),
        api.spiele(konto.liga, true),
        api.news(konto.liga, clubId),
        api.tabelle(konto.liga),
        api.club(konto.liga, clubId ?? 16),
      ]);
      if (ab) return;
      setSpiele(s.spiele ?? []);
      setLive(l.spiele ?? []);
      setNews((n.news ?? []).slice(0, 5));
      setTabelle(t.zeilen ?? []);
      setClub(c);
      setFehler(null);
      setLaedt(false);
    };

    void laden().catch((e: unknown) => {
      if (ab) return;
      /*
       * Vorher verschluckte jede Anfrage ihren Fehler (.catch(() => …)) und
       * die Seite zeigte dann lauter leere Kästen — ohne Hinweis, woran es
       * liegt. Jetzt gibt es eine Meldung und einen zweiten Versuch.
       */
      setFehler(e instanceof Error ? e.message : 'Unbekannter Fehler');
      setLaedt(false);
    });

    /*
     * Zwei Takte, zwei Aufgaben.
     *
     * Vorher wurde alle 15 Sekunden nur `live` nachgeladen. `spiele` — die
     * Liste, aus der „nächstes Spiel" und die letzten Ergebnisse kommen — blieb
     * auf dem Stand vom Seitenaufruf. Lief ein Spiel aus oder wurde der
     * Anpfiff eines späteren erreicht, änderte sich in der App nichts; man
     * musste die Seite neu laden.
     *
     * Jetzt:
     *   20 s  — Tabelle, Spieleliste und Live-Liste nachziehen. Der Server
     *           hält die Daten selbst im Cache und holt bei laufendem Spiel alle
     *           15 s neue; ein Aufruf mehr kostet nichts.
     * Beides läuft nur, solange die Seite offen ist.
     */
    const takt = window.setInterval(() => {
      void Promise.all([
        api.spiele(konto.liga, false, verein).catch(() => null),
        api.spiele(konto.liga, true).catch(() => null),
        api.tabelle(konto.liga).catch(() => null),
      ]).then(([s2, l2, t2]) => {
        if (ab) return;
        if (s2) setSpiele(s2.spiele ?? []);
        if (l2) setLive(l2.spiele ?? []);
        if (t2) setTabelle(t2.zeilen ?? []);
      });
    }, 20_000);

    return () => { ab = true; window.clearInterval(takt); };
  }, [konto.liga, konto.verein_name, konto.verein_id]);

  const heute = new Date().toISOString().slice(0, 10);
  const vereinName = konto.verein_name.toLowerCase();
  const zeile = tabelle.find((z) => {
    const n = z.team.toLowerCase();
    return n.includes(vereinName) || vereinName.includes(n.replace(/\s+[a-z]{2,4}$/i, '').trim());
  });
  const eigeneLive = live.filter(
    (s) => s.heim.name.toLowerCase().includes(vereinName) || s.gast.name.toLowerCase().includes(vereinName),
  );
  const naechstes = spiele
    .filter((s) => !s.beendet && (!s.datum || s.datum >= heute))
    .sort((a, b) => String(a.datum).localeCompare(String(b.datum)))[0];
  // Neuestes Spiel oben, fünftletztes unten (Quelle liefert aufsteigend).
  const letzte = letzteSpiele(spiele, 5);

  // Quelle liefert die Form-Zellen bereits neuestes zuerst — nicht umdrehen.
  const form = zeile?.form ? zeile.form.split('').slice(0, 5) : [];

  // Heim- und Auswärtsbilanz aus den bekannten Spielen
  const fertig = spiele.filter((s) => s.beendet && s.heimTore != null);
  const siege = fertig.filter((s) => {
    const heim = s.heim.name.toLowerCase().includes(vereinName);
    return heim ? s.heimTore! > s.gastTore! : s.gastTore! > s.heimTore!;
  }).length;
  const tore = fertig.reduce((a, s) => {
    const heim = s.heim.name.toLowerCase().includes(vereinName);
    return a + (heim ? s.heimTore! : s.gastTore!);
  }, 0);
  const gegentore = fertig.reduce((a, s) => {
    const heim = s.heim.name.toLowerCase().includes(vereinName);
    return a + (heim ? s.gastTore! : s.heimTore!);
  }, 0);

  const kader = club?.kader;
  const anzahlSpieler = kader
    ? kader.torhueter.length + kader.verteidiger.length + kader.stuermer.length
    : 0;
  const durchschnittsalter = kader
    ? (() => {
        const alle = [...kader.torhueter, ...kader.verteidiger, ...kader.stuermer].filter((s) => s.alter);
        if (!alle.length) return null;
        return Math.round((alle.reduce((a, s) => a + (s.alter ?? 0), 0) / alle.length) * 10) / 10;
      })()
    : null;

  return (
    <>
      {/* Kopf mit Logo */}
      <header className="app-hero">
        <div className="app-container">
          <p className="app-badge">
            <span className="app-badge__dot" />
            {LIGA_LABEL[konto.liga]} · Saison 2026/27
          </p>
          <div className="mt-4 flex items-center gap-5">
            {zeile?.logo && <img src={zeile.logo} alt="" className="h-12 w-12 shrink-0 object-contain" />}
            <div className="min-w-0">
              <h1 className="app-title">{konto.verein_name}</h1>
              <p className="app-lede mt-2">
                Tabellenplatz, Kader, Vereinsdaten und alle Meldungen — live aus der Liga.
              </p>
            </div>
          </div>
        </div>
      </header>

      {eigeneLive.length > 0 && (
        <section className="app-container pb-5">
          <div className="app-live">
            <p className="app-live__label"><Radio size={12} className="animate-pulse" /> Läuft gerade</p>
            {eigeneLive.map((s) => (
              <div key={s.id} className="app-live__row">
                <span className="flex items-center justify-end gap-2 truncate">
                  {s.heim.name}
                  {s.heim.logo && <img src={s.heim.logo} alt="" className="h-6 w-6 object-contain" />}
                </span>
                <span className="app-live__score">{s.heimTore} : {s.gastTore}</span>
                <span className="flex items-center gap-2 truncate">
                  {s.gast.logo && <img src={s.gast.logo} alt="" className="h-6 w-6 object-contain" />}
                  {s.gast.name}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Kennzahlen */}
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
            <dt className="stat__value">
              {zeile ? (
                <>
                  {zeile.tore}:{zeile.gegentore}
                  {/* Tordifferenz in Klammern: grün bei positiv, rot bei negativ. */}
                  <span className={`tordiff ${zeile.diff > 0 ? 'tordiff--plus' : zeile.diff < 0 ? 'tordiff--minus' : ''}`}>
                    ({zeile.diff > 0 ? '+' : ''}{zeile.diff})
                  </span>
                </>
              ) : '—'}
            </dt>
            <dd className="stat__label">Tore</dd>
          </div>
          <div className="stat">
            <dt className="stat__value">
                {form.length ? (
                  <span className="form-kaestchen">
                    {form.map((b, i) => (
                      <span key={i} className={b === 'S' ? 'fk fk--s' : b === 'N' ? 'fk fk--n' : 'fk fk--u'} title={b === 'S' ? 'Sieg' : b === 'N' ? 'Niederlage' : 'Unentschieden'} />
                    ))}
                  </span>
                ) : '—'}
              </dt>
            <dd className="stat__label">Form (letzte 5)</dd>
          </div>
        </dl>
      </section>

      {/* Nächstes Spiel: beide Teams nebeneinander, Klick öffnet den Vergleich */}
      <section className="app-container pb-9">
        {naechstes ? (
          <Link
            to={`/duell/${encodeURIComponent(naechstes.heim.name)}/${encodeURIComponent(naechstes.gast.name)}`}
            className="app-card app-card--link"
          >
            <p className="app-label"><CalendarDays size={12} /> Nächstes Spiel</p>
            <Countdown datum={naechstes.datum} zeit={naechstes.zeit} />
            <div className="duell-mini">
              <span className="duell-team">
                {naechstes.heim.logo && <img src={naechstes.heim.logo} alt="" className="duell-team__logo" />}
                <span className="duell-team__name">{naechstes.heim.name}</span>
              </span>
              <span className="duell-mini__vs">VS</span>
              <span className="duell-team">
                {naechstes.gast.logo && <img src={naechstes.gast.logo} alt="" className="duell-team__logo" />}
                <span className="duell-team__name">{naechstes.gast.name}</span>
              </span>
            </div>
            <p className="mt-3 text-center text-[12px] text-muted">
              {naechstes.datum ? formatDatum(naechstes.datum) : 'Termin offen'}
              {naechstes.zeit ? ` · ${naechstes.zeit} Uhr` : ''}
              {naechstes.spieltag ? ` · ${naechstes.spieltag}. Spieltag` : ''}
            </p>
            <p className="duell-kopf__hinweis">Tippen für den Teamvergleich →</p>
          </Link>
        ) : (
          <div className="app-card">
            <p className="app-label"><CalendarDays size={12} /> Nächstes Spiel</p>
            <p className="mt-2 text-[12px] text-muted">Kein Spiel angesetzt.</p>
          </div>
        )}
      </section>

      {/* Letzte 5 Spiele als Tabelle */}
      {letzte.length > 0 && (
        <section className="app-container pb-9">
          <h2 className="app-section-title flex items-center gap-2">
            <Activity size={18} className="text-accent" /> Letzte Spiele
          </h2>
          <div className="app-card mt-3 p-0">
            <table className="app-table">
              <thead>
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Datum</th>
                  <th className="px-2 py-2 text-left font-semibold">Gegner</th>
                  <th className="hidden px-2 py-2 text-center font-semibold sm:table-cell">H/A</th>
                  <th className="px-2 py-2 text-center font-semibold">Ergebnis</th>
                  <th className="px-3 py-2 text-center font-semibold">S/N</th>
                </tr>
              </thead>
              <tbody>
                {letzte.map((s) => {
                  const heim = s.heim.name.toLowerCase().includes(vereinName);
                  const eigTore = heim ? s.heimTore : s.gastTore;
                  const gegTore = heim ? s.gastTore : s.heimTore;
                  const gewonnen = eigTore != null && gegTore != null && eigTore > gegTore;
                  return (
                    <tr
                      key={s.id}
                      onClick={() => {
                        // Zur Spielseite mit beiden Namen, damit der Slug stimmt.
                        window.location.hash = `#/spiel/${s.id}?heim=${encodeURIComponent(s.heim.name)}&gast=${encodeURIComponent(s.gast.name)}`;
                      }}
                      className="cursor-pointer border-t border-line transition hover:bg-surface-2"
                    >
                      <td className="px-3 py-2 tabular-nums text-muted">
                        {s.datum ? `${s.datum.slice(8, 10)}.${s.datum.slice(5, 7)}.` : '—'}
                      </td>
                      <td className="px-2 py-2">
                        <span className="flex items-center gap-2">
                          {(heim ? s.gast.logo : s.heim.logo) && (
                            <img src={heim ? s.gast.logo : s.heim.logo} alt="" className="h-6 w-6 object-contain" loading="lazy" />
                          )}
                          <span className="truncate">{heim ? s.gast.name : s.heim.name}</span>
                        </span>
                      </td>
                      <td className="hidden px-2 text-center text-[10.5px] text-muted sm:table-cell">{heim ? 'H' : 'A'}</td>
                      <td className="px-2 py-2 text-center font-semibold tabular-nums">
                        {eigTore}:{gegTore}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <span className={`text-[11px] font-bold ${gewonnen ? 'text-accent' : 'text-danger'}`}>
                          {gewonnen ? 'S' : 'N'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Kader */}
      {kader && anzahlSpieler > 0 && (
        <section className="app-container pb-9">
          <h2 className="app-section-title flex items-center gap-2">
            <Users size={18} className="text-accent" /> Kader
          </h2>
          <div className="mt-4 grid gap-3 lg:grid-cols-3">
            <KaderBlock titel="Torhüter" spieler={kader.torhueter} von="/" />
            <KaderBlock titel="Verteidiger" spieler={kader.verteidiger} von="/" />
            <KaderBlock titel="Stürmer" spieler={kader.stuermer} von="/" />
          </div>
        </section>
      )}

      {/* News — nur Meldungen des eigenen Vereins */}
      <section className="app-container py-9">
        <h2 className="app-section-title">Zuletzt gemeldet</h2>
        <p className="mt-1 text-[10.5px] text-muted">Nur Meldungen zu {konto.verein_name}</p>
        {news.length > 0 ? (
          <ul className="mt-4 space-y-3">
            {news.map((n) => (
              <li key={n.url}>
                <Link
                  to={`/artikel?url=${encodeURIComponent(n.url)}`}
                  className="flex items-start gap-3 rounded-xl p-2 transition hover:bg-surface-2"
                >
                  {n.bild && <img src={n.bild} alt="" className="h-16 w-24 shrink-0 rounded-lg object-cover" loading="lazy" />}
                  <span className="min-w-0">
                    <span className="block text-[12px] leading-snug">{n.titel}</span>
                    {n.anreisser && (
                      <span className="mt-1 block text-[11px] leading-snug text-muted">{n.anreisser}</span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-[12px] text-muted">
            Derzeit keine eigenen Meldungen.{' '}
            <Link to="/news" className="font-semibold text-accent">
              Liga-News ansehen
            </Link>
          </p>
        )}
      </section>

      {laedt && (
        <p className="app-container pb-9 text-sm text-muted" role="status" aria-live="polite">
          Daten werden geladen …
        </p>
      )}
      {fehler && !laedt && (
        <div className="app-container pb-9">
          <div className="app-card" role="alert">
            <p className="text-sm font-semibold text-danger">Daten konnten nicht geladen werden</p>
            <p className="mt-1 text-sm text-muted">{fehler}</p>
            <button
              type="button"
              className="mt-3 rounded-lg border border-line px-3 py-1.5 text-sm hover:bg-surface-2"
              onClick={() => {
                setFehler(null);
                setLaedt(true);
                window.location.reload();
              }}
            >
              Seite neu laden
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/** Eine Kadergruppe als Karte. */
function KaderBlock({ titel, spieler, von }: { titel: string; spieler: KaderSpieler[]; von: string }) {
  if (!spieler.length) return null;
  return (
    <div className="app-card">
      <p className="app-label flex items-center justify-between">
        <span>{titel}</span>
        <span className="text-[10px] font-normal normal-case tracking-normal">{spieler.length}</span>
      </p>
      <ul className="mt-2 divide-y divide-line">
        {/* Nach Nummer sortiert — kleinste oben. */}
        {[...spieler].sort((a, b) => Number(a.nummer) - Number(b.nummer)).map((s) => (
          <li key={`${s.nummer}-${s.name}`}>
            {s.slug ? (
              <Link
                to={`/spieler/${s.slug}`}
                state={{ von }}
                className="flex items-center gap-2 py-1.5 text-[11.5px] transition hover:text-accent"
              >
                {s.bild ? (
                  <img
                    src={s.bild}
                    alt=""
                    className="h-6 w-6 shrink-0 rounded-full border border-line bg-surface-2 object-cover object-top"
                    loading="lazy"
                  />
                ) : (
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-surface-2 text-[8px] font-semibold text-muted">
                    {s.name.split(/\s+/).slice(0, 2).map((t) => t[0]).join('')}
                  </span>
                )}
                <span className="w-5 shrink-0 tabular-nums text-muted">{s.nummer}</span>
                <span className="min-w-0 flex-1 truncate">{s.name}</span>
                <span className="shrink-0 text-[10.5px] tabular-nums text-muted">
                  {s.alter ? `${s.alter} J.` : ''}
                  {s.groesse ? ` · ${s.groesse} cm` : ''}
                </span>
              </Link>
            ) : (
              <span className="flex items-center gap-2 py-1.5 text-[11.5px]">
                {s.bild ? (
                  <img
                    src={s.bild}
                    alt=""
                    className="h-6 w-6 shrink-0 rounded-full border border-line bg-surface-2 object-cover object-top"
                    loading="lazy"
                  />
                ) : (
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-surface-2 text-[8px] font-semibold text-muted">
                    {s.name.split(/\s+/).slice(0, 2).map((t) => t[0]).join('')}
                  </span>
                )}
                <span className="w-5 shrink-0 tabular-nums text-muted">{s.nummer}</span>
                <span className="min-w-0 flex-1 truncate">{s.name}</span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function formatDatum(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: 'long' });
}
