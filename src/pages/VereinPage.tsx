/**
 * Vereinsseite — derselbe Umfang wie die Startseite des Lieblingsvereins:
 * Kennzahlen, nächstes Spiel, letzte Spiele, Kader und Meldungen.
 *
 * Erreichbar über jeden Eintrag in der Tabelle.
 */

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Activity, ArrowLeft, CalendarDays, ChevronRight, ClipboardList, Users } from 'lucide-react';
import {
  api, VEREINE, type ClubInfo, type KaderSpieler, type Konto, type News, type Spiel, type TabellenZeile,
} from '../lib/api';
import { clubIdFuer } from '../lib/api';
import { letzteSpiele } from '../lib/spiele';

export default function VereinPage({ konto }: { konto: Konto }) {
  const { name } = useParams<{ name: string }>();
  const vereinRoh = decodeURIComponent(name ?? '');
  /** Kürzel am Ende abschneiden — die API findet den Verein sonst nicht. */
  const verein = vereinRoh.replace(/\s+[A-Z]{2,4}$/, '').trim();
  const [tabelle, setTabelle] = useState<TabellenZeile | null>(null);
  const [spiele, setSpiele] = useState<Spiel[]>([]);
  const [news, setNews] = useState<News[]>([]);
  const [club, setClub] = useState<ClubInfo | null>(null);
  const [laedt, setLaedt] = useState(true);

  useEffect(() => {
    let ab = false;
    const clubId = clubIdFuer(konto.liga, verein);
    const laufen = async () => {
      const [t, s, n] = await Promise.all([
        api.tabelle(konto.liga).catch(() => ({ zeilen: [], stand: 0, liveBerechnet: false })),
        api.spiele(konto.liga, false, verein).catch(() => ({ spiele: [], stand: 0 })),
        api.news(konto.liga, clubId).catch(() => ({ news: [], stand: 0 })),
      ]);
      if (ab) return;
      const eigener = (t.zeilen ?? []).find((z) => {
        const n2 = z.team.toLowerCase();
        return n2.includes(verein.toLowerCase()) || verein.toLowerCase().includes(n2.replace(/\s+[a-z]{2,4}$/i, '').trim());
      });
      setTabelle(eigener ?? null);
      setSpiele(s.spiele ?? []);
      setNews((n.news ?? []).slice(0, 4));

      // Club-Daten (Kader, Arena) nur für DEL2 — die ID kommt aus der Vereinsliste.
      if (konto.liga === 'del2') {
        const id = VEREINE.del2.find((v) => v.name === eigener?.team || verein.includes(v.name))?.id;
        if (id) {
          const c = await api.club(konto.liga, id).catch(() => null);
          if (!ab) setClub(c);
        }
      }
      if (!ab) setLaedt(false);
    };
    void laufen();
    return () => { ab = true; };
  }, [verein, konto.liga]);

  const heute = new Date().toISOString().slice(0, 10);
  const anzeigeName = (tabelle?.team ?? verein).replace(/\s+[A-Z]{2,4}$/, '');
  const naechstes = spiele
    .filter((s) => !s.beendet && (!s.datum || s.datum >= heute))
    .sort((a, b) => String(a.datum).localeCompare(String(b.datum)))[0];
  // Neuestes Spiel oben, fünftletztes unten (Quelle liefert aufsteigend).
  const letzte = letzteSpiele(spiele, 5);
  // Quelle liefert die Form-Zellen bereits neuestes zuerst — nicht umdrehen.
  const form = tabelle?.form ? tabelle.form.split('').slice(0, 5) : [];
  const kader = club?.kader;
  const anzahlSpieler = kader ? kader.torhueter.length + kader.verteidiger.length + kader.stuermer.length : 0;

  return (
    <>
      <section className="app-container pt-6">
        <Link to="/tabelle" className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-accent">
          <ArrowLeft size={14} /> Zurück zur Tabelle
        </Link>
      </section>

      <header className="app-hero">
        <div className="app-container">
          <div className="flex items-center gap-5">
            {tabelle?.logo && <img src={tabelle.logo} alt="" className="h-20 w-20 shrink-0 object-contain" />}
            <div className="min-w-0">
              <h1 className="app-title">{anzeigeName}</h1>
              <p className="app-lede mt-1">
                {tabelle
                  ? `${tabelle.rang}. Platz · ${tabelle.punkte} Punkte · ${tabelle.tore}:${tabelle.gegentore} Tore`
                  : 'Vereinsdaten'}
              </p>
            </div>
          </div>
        </div>
      </header>

      {tabelle && (
        <section className="app-container pb-9">
          <dl className="stat-row">
            <div className="stat">
              <dt className="stat__value">{tabelle.rang}.</dt>
              <dd className="stat__label">Tabellenplatz</dd>
            </div>
            <div className="stat">
              <dt className="stat__value">{tabelle.punkte}</dt>
              <dd className="stat__label">Punkte</dd>
            </div>
            <div className="stat">
              <dt className="stat__value">
                {tabelle.tore}:{tabelle.gegentore}
                {/* Tordifferenz in Klammern: grün bei positiv, rot bei negativ. */}
                <span className={`tordiff ${tabelle.diff > 0 ? 'tordiff--plus' : tabelle.diff < 0 ? 'tordiff--minus' : ''}`}>
                  ({tabelle.diff > 0 ? '+' : ''}{tabelle.diff})
                </span>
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
      )}

      {naechstes && (
        <section className="app-container pb-9">
          <Link
            to={`/duell/${encodeURIComponent(naechstes.heim.name)}/${encodeURIComponent(naechstes.gast.name)}`}
            className="app-card app-card--link"
          >
            <p className="app-label"><CalendarDays size={12} /> Nächstes Spiel</p>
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
        </section>
      )}

      {letzte.length > 0 && (
        <section className="app-container pb-9">
          <h2 className="app-section-title flex items-center gap-2">
            <Activity size={18} className="text-accent" /> Letzte Spiele
          </h2>
          <div className="app-card mt-3 overflow-x-auto p-0">
            <table className="w-full text-[11.5px]">
              <thead>
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Datum</th>
                  <th className="px-2 py-2 text-left font-semibold">Gegner</th>
                  <th className="px-2 py-2 text-center font-semibold">H/A</th>
                  <th className="px-2 py-2 text-center font-semibold">Ergebnis</th>
                  <th className="px-3 py-2 text-center font-semibold">S/N</th>
                </tr>
              </thead>
              <tbody>
                {letzte.map((s) => {
                  const heim = s.heim.name.toLowerCase().includes(anzeigeName.toLowerCase());
                  const eigTore = heim ? s.heimTore : s.gastTore;
                  const gegTore = heim ? s.gastTore : s.heimTore;
                  const gewonnen = eigTore != null && gegTore != null && eigTore > gegTore;
                  const gegner = heim ? s.gast : s.heim;
                  return (
                    <tr
                      key={s.id}
                      onClick={() => {
                        if (s.id) {
                          window.location.hash = `#/spiel/${s.id}?heim=${encodeURIComponent(s.heim.name)}&gast=${encodeURIComponent(s.gast.name)}`;
                        }
                      }}
                      className="cursor-pointer border-t border-line transition hover:bg-surface-2"
                    >
                      <td className="px-3 py-2 tabular-nums text-muted">
                        {s.datum ? `${s.datum.slice(8, 10)}.${s.datum.slice(5, 7)}.` : '—'}
                      </td>
                      <td className="px-2 py-2">
                        <span className="flex items-center gap-2">
                          {gegner.logo && <img src={gegner.logo} alt="" className="h-6 w-6 object-contain" loading="lazy" />}
                          <span className="truncate">{gegner.name}</span>
                        </span>
                      </td>
                      <td className="px-2 py-2 text-center text-[10.5px] text-muted">{heim ? 'H' : 'A'}</td>
                      <td className="px-2 py-2 text-center font-semibold tabular-nums">{eigTore}:{gegTore}</td>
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

      {kader && anzahlSpieler > 0 && (
        <section className="app-container pb-6">
          <h2 className="app-section-title flex items-center gap-2">
            <Users size={18} className="text-accent" /> Kader
          </h2>
          {/* Auf dem Desktop drei Spalten über die volle Breite, mobil untereinander. */}
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <KaderBlock titel="Torhüter" spieler={kader.torhueter} von={`/verein/${encodeURIComponent(anzeigeName)}`} />
            <KaderBlock titel="Verteidiger" spieler={kader.verteidiger} von={`/verein/${encodeURIComponent(anzeigeName)}`} />
            <KaderBlock titel="Stürmer" spieler={kader.stuermer} von={`/verein/${encodeURIComponent(anzeigeName)}`} />
          </div>
        </section>
      )}

      {/* Trainer und Offizielle — ganz unten im Kader, jede Zeile mit eigener Seite */}
      {club?.offizielle?.length ? (
        <section className="app-container pb-9">
          <h2 className="app-section-title flex items-center gap-2">
            <ClipboardList size={18} className="text-accent" /> Trainer &amp; Offizielle
          </h2>
          <div className="app-card mt-3 p-0">
            {club.offizielle.map((o) => (
              <Link
                key={`${o.name}-${o.rolle}`}
                to={`/trainer/${encodeURIComponent(o.name)}?rolle=${encodeURIComponent(o.rolle)}&verein=${encodeURIComponent(anzeigeName)}&bild=${encodeURIComponent(o.bild ?? '')}&nation=${encodeURIComponent(o.nation ?? '')}`}
                className="flex items-center gap-3 border-t border-line px-3 py-2.5 transition first:border-t-0 hover:bg-surface-2"
              >
                {o.bild ? (
                  <img src={o.bild} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover object-top" loading="lazy" />
                ) : (
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-2 text-[10.5px] text-muted">
                    {o.name.split(/\s+/).slice(0, 2).map((t) => t[0]).join('')}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-medium">{o.name}</span>
                  <span className="block truncate text-[10.5px] text-muted">
                    {o.rolle}
                    {o.nation ? ` · ${o.nation}` : ''}
                  </span>
                </span>
                <ChevronRight size={15} className="shrink-0 text-muted" />
              </Link>
            ))}
          </div>
        </section>
      ) : null}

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
        </section>
      )}

      {laedt && <p className="app-container pb-10 text-sm text-muted">Daten werden geladen …</p>}
    </>
  );
}

/** Eine Kadergruppe, nach Nummer sortiert. */
function KaderBlock({ titel, spieler, von }: { titel: string; spieler: KaderSpieler[]; von: string }) {
  if (!spieler.length) return null;
  return (
    <div className="app-card">
      <p className="app-label flex items-center justify-between">
        <span>{titel}</span>
        <span className="text-[10px] font-normal normal-case tracking-normal">{spieler.length}</span>
      </p>
      {/* Jede Zeile: Nummer, Name, darunter die Werte — zwei Zeilen statt einer
          gequetschten, damit Name und Zahlen nicht um Platz konkurrieren. */}
      <ul className="mt-3 divide-y divide-line">
        {[...spieler].sort((a, b) => Number(a.nummer) - Number(b.nummer)).map((s) => {
          const werte = [
            s.alter ? `${s.alter} J.` : null,
            s.groesse ? `${s.groesse} cm` : null,
            s.gewicht ? `${s.gewicht} kg` : null,
          ].filter(Boolean).join(' · ');
          const inhalt = (
            <>
              {s.bild ? (
                <img
                  src={s.bild}
                  alt=""
                  className="h-8 w-8 shrink-0 rounded-full border border-line bg-surface-2 object-cover object-top"
                  loading="lazy"
                />
              ) : (
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-2 text-[9.5px] font-semibold text-muted">
                  {s.name.split(/\s+/).slice(0, 2).map((t) => t[0]).join('')}
                </span>
              )}
              <span className="w-6 shrink-0 text-right text-[11.5px] font-semibold tabular-nums text-muted">{s.nummer}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12px] leading-tight">{s.name}</span>
                {werte && <span className="mt-0.5 block text-[10.5px] tabular-nums text-muted">{werte}</span>}
              </span>
              {s.marker && (
                <span className="shrink-0 rounded bg-surface-2 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-muted">
                  {s.marker}
                </span>
              )}
            </>
          );
          return (
            <li key={`${s.nummer}-${s.name}`}>
              {s.slug ? (
                <Link to={`/spieler/${s.slug}`} state={{ von }} className="flex items-center gap-3 py-2.5 transition hover:text-accent">
                  {inhalt}
                </Link>
              ) : (
                <span className="flex items-center gap-3 py-2.5">{inhalt}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function formatDatum(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: 'long' });
}
