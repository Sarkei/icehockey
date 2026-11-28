/**
 * Ein einzelnes Spiel in voller Tiefe.
 *
 * Alles, was del-2.org zur Partie hergibt: Ergebnis, Drittel, Torschützen mit
 * Assists und Spielsituation, Strafzeiten, Top-Spieler, Drittelstatistik,
 * Mannschaftsvergleich, Zuschauer, Arena und Spielbericht.
 *
 * Erreichbar aus der Spieltagsansicht, der Vereinsseite und der Startseite —
 * überall dort, wo ein Spiel angeklickt wird.
 */

import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, MapPin, Play, Shield, Ticket, Timer, TrendingUp, Users, X } from 'lucide-react';
import { api, type Konto, type SpielDetail } from '../lib/api';
import { UebertragungTabelle } from '../components/UebertragungTabelle';
import { Aufstellung } from '../components/Aufstellung';
import type { Liga } from '../lib/uebertragung';

/** Situation eines Tors in Klartext. */
function situationLabel(s: string | null): string | null {
  if (!s) return null;
  if (s.startsWith('PP')) return 'Überzahl';
  if (s.startsWith('SH')) return 'Unterzahl';
  if (s === 'EQ') return 'Gleichzahl';
  if (s === 'EN') return 'Leeres Tor';
  if (s === 'PS') return 'Penalty';
  return s;
}

/** Erste Zahl eines Statistikwerts — „56 %" → 56, „12:30" → 12. */
function wertZahl(text: string): number | null {
  const treffer = text.replace(',', '.').match(/-?\d+(\.\d+)?/);
  return treffer ? Number(treffer[0]) : null;
}

export default function SpielPage({ konto }: { konto?: Konto }) {
  const { id } = useParams<{ id: string }>();
  const [params] = useSearchParams();
  const heim = params.get('heim') ?? '';
  const gast = params.get('gast') ?? '';

  const [tendenz, setTendenz] = useState<{ heim: any; gast: any } | null>(null);
  const [d, setD] = useState<SpielDetail | null>(null);
  /** Liga des Kontos — bestimmt, welche Übertragungs-Anbieter gelten. */
  const liga: Liga = (konto?.liga as Liga) ?? 'del2';
  const [fehler, setFehler] = useState<string | null>(null);
  /** Gerade abgespieltes Video (YouTube-ID) — erst auf Klick wird geladen. */
  const [videoAktiv, setVideoAktiv] = useState<string | null>(null);
  /** Bild, das groß angezeigt wird (Index in d.bilder). */
  const [bildAktiv, setBildAktiv] = useState<number | null>(null);

  useEffect(() => {
    if (!id) {
      setFehler('Spiel konnte nicht geladen werden.');
      return;
    }
    let abbruch = false;

    const laden = () => {
      api
        .spielDetail(id, heim, gast, true, liga)
        .then((x) => {
          if (!abbruch) setD(x);
          /*
           * Solange die echte Aufstellung fehlt, die Tendenz aus den letzten
           * Spielen holen. Ist die Aufstellung schon da, wird der Aufruf
           * gespart — er kostet auf dem Server acht Seitenabrufe.
           */
          const hatAufstellung = (x.lineup ?? []).some((t) => (t.reihen ?? []).some((r) => (r.spieler ?? []).length > 0));
          if (!hatAufstellung) {
            api.tendenz(id).then((t) => { if (!abbruch && 'heim' in t) setTendenz(t); }).catch(() => {});
          }
        })
        .catch(() => {
          if (!abbruch) setFehler('Spiel konnte nicht geladen werden.');
        });
    };

    laden();
    // Laufende Spiele alle 30 s nachladen
    const takt = setInterval(() => {
      laden();
    }, 30_000);
    return () => {
      abbruch = true;
      clearInterval(takt);
    };
  }, [id, heim, gast]);

  /*
   * Logos der beiden Mannschaften. Sie stehen nicht im Spiel-Datensatz (der
   * Spielplan liefert nur Namen), deshalb werden sie aus der Tabelle geholt.
   *
   * Diese Hooks müssen VOR den frühen Returns stehen — React verlangt bei jedem
   * Render dieselbe Hook-Reihenfolge, sonst bricht die ganze Seite ab.
   */
  const [logoMap, setLogoMap] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    api
      .tabelle(konto?.liga ?? 'del2')
      .then((t) => {
        const m = new Map<string, string>();
        for (const z of t.zeilen ?? []) {
          const lg = (z as { logo?: string | null }).logo;
          if (!lg) continue;
          m.set(z.team.toLowerCase(), lg);
          if (z.kurz) m.set(z.kurz.toLowerCase(), lg);
        }
        setLogoMap(m);
      })
      .catch(() => undefined);
  }, [konto?.liga]);

  if (fehler) {
    return (
      <section className="app-container py-10">
        <p className="app-card text-sm text-muted">{fehler}</p>
        <Link to="/spiele" className="mt-4 inline-flex items-center gap-2 text-sm text-accent">
          <ArrowLeft size={15} /> Zu den Spielen
        </Link>
      </section>
    );
  }

  if (!d) {
    return (
      <section className="app-container py-10">
        <p className="app-card text-sm text-muted">Spiel wird geladen …</p>
      </section>
    );
  }

  const logoFuer = (name: string, kurz: string | null): string | null => {
    const n = (name ?? '').toLowerCase().trim();
    /*
     * Ohne Namen darf nichts gematcht werden: `k.startsWith('')` ist immer wahr
     * und lieferte das erste Wappen der Tabelle — dann stand bei beiden Teams
     * dasselbe Logo.
     */
    if (n.length < 3) return kurz ? logoMap.get(kurz.toLowerCase()) ?? null : null;
    if (logoMap.has(n)) return logoMap.get(n) ?? null;
    if (kurz && logoMap.has(kurz.toLowerCase())) return logoMap.get(kurz.toLowerCase()) ?? null;
    for (const [k, v] of logoMap) {
      if (k.length < 3) continue;
      if (k.startsWith(n) || n.startsWith(k)) return v;
    }
    return null;
  };

  const heimLogo = logoFuer(d.heim, d.heimKurz);
  const gastLogo = logoFuer(d.gast, d.gastKurz);
  const tore = d.tore;
  const hatDetails = tore.length > 0 || d.strafen.length > 0 || d.teamStats.length > 0;

  /*
   * Spielverlauf als eine chronologische Liste aus Toren UND Strafen.
   *
   * Vorher standen nur Tore im Verlauf, die Strafzeiten hingen als eigener
   * Block weit unten — beim Lesen fehlte der Zusammenhang („warum fiel das Tor
   * in Überzahl?"). Timeouts liefert del-2.org nicht: die Timeline-Seite kennt
   * nur die Ereignis-Typen TOR und STRAFE.
   */
  type Verlauf =
    | { art: 'tor'; zeit: string; t: (typeof tore)[number] }
    | { art: 'strafe'; zeit: string; s: (typeof d.strafen)[number] };

  const verlauf: Verlauf[] = [
    ...tore.map((t) => ({ art: 'tor' as const, zeit: t.zeit, t })),
    ...d.strafen.map((x) => ({ art: 'strafe' as const, zeit: x.zeit, s: x })),
  ].sort((a, b) => a.zeit.localeCompare(b.zeit));

  return (
    <>
      {/* Kopf mit Ergebnis */}
      <header className="app-hero">
        <div className="app-container">
          <Link to="/spiele" className="inline-flex items-center gap-1.5 text-[11px] text-muted transition hover:text-accent">
            <ArrowLeft size={13} /> Spiele
          </Link>

          <div className="mt-4 flex items-center justify-center gap-3">
            <p className="app-badge">
              <span className="app-badge__dot" />
              {d.live ? 'Läuft gerade' : d.beendet ? 'Beendet' : 'Anstehend'}
            </p>
            {d.spieltag != null && <span className="app-badge">Spieltag {d.spieltag}</span>}
          </div>

          {/* Ergebnis gross */}
          <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            <div className="flex min-w-0 flex-col items-end gap-1">
              {heimLogo && <img src={heimLogo} alt="" className="h-11 w-11 object-contain" />}
              <p className="max-w-full truncate text-[12px] font-semibold leading-tight sm:text-base">{d.heim}</p>
              {d.heimKurz && <p className="text-[10px] uppercase tracking-wide text-muted">{d.heimKurz}</p>}
            </div>
            <div className="px-2 text-center">
              <p className="text-2xl font-bold tabular-nums sm:text-3xl">
                {d.heimTore ?? '–'} : {d.gastTore ?? '–'}
              </p>
              {d.zeit && <p className="mt-1 text-[11px] text-muted">{d.zeit} Uhr</p>}
            </div>
            <div className="flex min-w-0 flex-col items-start gap-1">
              {gastLogo && <img src={gastLogo} alt="" className="h-11 w-11 object-contain" />}
              <p className="max-w-full truncate text-[12px] font-semibold leading-tight sm:text-base">{d.gast}</p>
              {d.gastKurz && <p className="text-[10px] uppercase tracking-wide text-muted">{d.gastKurz}</p>}
            </div>
          </div>

          {/* Drittel */}
          {d.drittel.length > 0 && (
            <div className="mt-4 flex justify-center gap-4">
              {d.drittel.map((x, i) => (
                <div key={i} className="text-center">
                  <p className="text-[9.5px] uppercase tracking-wide text-muted">{i + 1}. Drittel</p>
                  <p className="text-[12px] font-semibold tabular-nums">{x.heim ?? '–'} : {x.gast ?? '–'}</p>
                </div>
              ))}
            </div>
          )}

          {/* Ort und Zuschauer */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-muted">
            {d.arena && (
              <span className="inline-flex items-center gap-1">
                <MapPin size={11} /> {d.arena}
              </span>
            )}
            {d.zuschauer != null && (
              <span className="inline-flex items-center gap-1">
                <Users size={11} /> {d.zuschauer.toLocaleString('de-DE')} Zuschauer
              </span>
            )}
            {d.datum && (
              <span>
                {new Date(`${d.datum}T12:00:00`).toLocaleDateString('de-DE', {
                  weekday: 'short',
                  day: '2-digit',
                  month: 'long',
                  year: 'numeric',
                })}
              </span>
            )}
          </div>
        </div>
      </header>

      <div className="app-container py-5">
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Spielverlauf: Tore und Strafen chronologisch */}
          {verlauf.length > 0 && (
            <section className="app-card">
              <h2 className="app-section-title flex items-center gap-2">
                <TrendingUp size={16} className="text-accent" /> Spielverlauf
              </h2>
              <ul className="mt-3 space-y-1">
                {verlauf.map((v, i) => {
                  const vorher = i > 0 ? verlauf[i - 1] : null;
                  const minute = Number(v.zeit.split(':')[0]);
                  const davorMinute = vorher ? Number(vorher.zeit.split(':')[0]) : -1;
                  const neuesDrittel =
                    !vorher ||
                    (minute > 20 && davorMinute <= 20) ||
                    (minute > 40 && davorMinute <= 40);

                  return (
                    <li key={`${v.art}-${v.zeit}-${i}`}>
                      {neuesDrittel && (
                        <p className="mb-1.5 mt-3 text-[9.5px] uppercase tracking-[0.1em] text-muted first:mt-0">
                          {minute <= 20 ? '1.' : minute <= 40 ? '2.' : '3.'} Drittel
                        </p>
                      )}

                      {v.art === 'tor' ? (
                        <div className="flex items-start gap-2.5 py-1">
                          <span className="w-10 shrink-0 text-[11px] tabular-nums text-muted">{v.t.zeit}</span>
                          <span className="shrink-0 text-[12px] font-bold tabular-nums">
                            {v.t.heim}:{v.t.gast}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[11.5px] leading-tight">
                              <span className="font-semibold">Tor</span>{' '}
                              {v.t.schuetzeNr && <span className="text-muted">#{v.t.schuetzeNr} </span>}
                              {v.t.schuetze}
                            </p>
                            {v.t.assists.length > 0 && (
                              <p className="mt-0.5 text-[10.5px] leading-tight text-muted">
                                Assists: {v.t.assists.join(', ')}
                              </p>
                            )}
                          </div>
                          {situationLabel(v.t.situation) && (
                            <span className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase ${
                              v.t.situation?.startsWith('PP')
                                ? 'bg-accent/15 text-accent'
                                : 'bg-surface-2 text-muted'
                            }`}>
                              {situationLabel(v.t.situation)}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-start gap-2.5 py-1">
                          <span className="w-10 shrink-0 text-[11px] tabular-nums text-muted">{v.s.zeit}</span>
                          <span className="shrink-0 rounded bg-warn/15 px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-warn">
                            {v.s.minuten ? `${v.s.minuten} Min` : 'Strafe'}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[11.5px] leading-tight">
                              {v.s.spielerNr && <span className="text-muted">#{v.s.spielerNr} </span>}
                              {v.s.spieler}
                              {v.s.grund ? <span className="text-muted"> · {v.s.grund}</span> : null}
                            </p>
                            {v.s.art && v.s.art !== 'Kleine Strafe' && (
                              <p className="mt-0.5 text-[10.5px] leading-tight text-muted">{v.s.art}</p>
                            )}
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 text-[10px] leading-relaxed text-muted">
                Tore und Strafzeiten. Auszeiten (Timeouts) veröffentlicht del-2.org nicht.
              </p>
            </section>
          )}

          <div className="grid gap-4">
            {/* Top-Spieler */}
            {d.topSpieler.length > 0 && (
              <section className="app-card">
                <h2 className="app-section-title flex items-center gap-2">
                  <Shield size={16} className="text-accent" /> Top-Spieler
                </h2>
                <ul className="mt-3 divide-y divide-line">
                  {d.topSpieler.map((s) => (
                    <li key={s.nummer} className="flex items-center gap-3 py-2">
                      <span className="w-7 shrink-0 text-right text-[12px] font-semibold tabular-nums text-muted">
                        {s.nummer}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[12px]">{s.name}</span>
                      <span className="shrink-0 text-[10.5px] tabular-nums text-muted">
                        {s.tore} T · {s.assists} A
                      </span>
                      <span className="w-8 shrink-0 text-right text-[12px] font-bold tabular-nums text-accent">
                        {s.punkte}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Mannschaftsvergleich */}
            {d.teamStats.length > 0 && (
              <section className="app-card p-0">
                {/*
                 * Statt der Mannschaftsnamen stehen über den zwei Spalten die
                 * Wappen — Tim wollte die Zuordnung auf einen Blick.
                 */}
                <div className="spiel-stat-kopf">
                  {heimLogo ? (
                    <img src={heimLogo} alt={d.heim} className="spiel-stat-kopf__logo spiel-stat-kopf__logo--links" />
                  ) : (
                    <span className="spiel-stat-zeile__wert spiel-stat-zeile__wert--links text-muted">
                      {d.heimKurz ?? ''}
                    </span>
                  )}
                  <span className="spiel-stat-kopf__titel">Mannschaften</span>
                  {gastLogo ? (
                    <img src={gastLogo} alt={d.gast} className="spiel-stat-kopf__logo spiel-stat-kopf__logo--rechts" />
                  ) : (
                    <span className="spiel-stat-zeile__wert spiel-stat-zeile__wert--rechts text-muted">
                      {d.gastKurz ?? ''}
                    </span>
                  )}
                </div>
                {d.teamStats.map((s) => {
                  const a = wertZahl(s.heim);
                  const b = wertZahl(s.gast);
                  const max = Math.max(a ?? 0, b ?? 0, 1);
                  /* Bei Strafen ist weniger besser — dort keine Hervorhebung. */
                  const strafen = /straf/i.test(s.label);
                  const besserA = a != null && b != null && !strafen && a > b;
                  const besserB = a != null && b != null && !strafen && b > a;
                  return (
                    <div key={s.label} className="spiel-stat-zeile">
                      <span className="spiel-stat-zeile__wert spiel-stat-zeile__wert--links">{s.heim}</span>
                      <span className="spiel-stat-zeile__label">{s.label}</span>
                      <span className="spiel-stat-zeile__wert spiel-stat-zeile__wert--rechts">{s.gast}</span>
                      {a != null && b != null && (
                        <div className="spiel-stat-balken" aria-hidden="true">
                          <div className="spiel-stat-balken__spur spiel-stat-balken__spur--links">
                            <span
                              className={`spiel-stat-balken__fuellung ${besserA ? '' : 'spiel-stat-balken__fuellung--schwach'}`}
                              style={{ width: `${Math.round((a / max) * 100)}%` }}
                            />
                          </div>
                          <div className="spiel-stat-balken__spur">
                            <span
                              className={`spiel-stat-balken__fuellung ${besserB ? '' : 'spiel-stat-balken__fuellung--schwach'}`}
                              style={{ width: `${Math.round((b / max) * 100)}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            )}

            {/* Zuschauer als Kachel */}
            {d.zuschauer != null && (
              <section className="app-card flex items-center gap-3">
                <Ticket size={18} className="shrink-0 text-accent" />
                <div>
                  <p className="text-[16px] font-bold tabular-nums">{d.zuschauer.toLocaleString('de-DE')}</p>
                  <p className="text-[10.5px] uppercase tracking-wide text-muted">Zuschauer</p>
                </div>
              </section>
            )}
          </div>
        </div>

        {/* Aufstellung: erscheint, sobald der Verein sie bekannt gibt */}
        <div className="mb-4">
          <Aufstellung
            lineup={d.lineup}
            heim={d.heim}
            gast={d.gast}
            tendenz={tendenz}
            zeit={d.zeit}
            datum={d.datum}
            /*
             * Herkunft für den Zurück-Pfeil im Spielerprofil: die volle URL
             * dieser Seite. Ohne sie landet man nach dem Spieler auf der
             * Vereinsseite statt wieder bei der Aufstellung.
             */
            herkunft={`/spiel/${encodeURIComponent(id ?? '')}${heim || gast ? `?heim=${encodeURIComponent(heim)}&gast=${encodeURIComponent(gast)}` : ''}`}
          />
        </div>

        {/* Drittelstatistik */}
        {d.drittelWerte.length > 0 && (
          <section className="app-card mt-4">
            <h2 className="app-section-title flex items-center gap-2">
              <Timer size={16} className="text-accent" /> Drittel für Drittel
            </h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead className="text-[9.5px] uppercase tracking-[0.08em] text-muted">
                  <tr>
                    <th className="py-1.5 text-left font-semibold">Abschnitt</th>
                    <th className="py-1.5 text-right font-semibold">Tore</th>
                    <th className="py-1.5 text-right font-semibold">Schüsse</th>
                    <th className="py-1.5 text-right font-semibold">Strafen</th>
                  </tr>
                </thead>
                <tbody>
                  {d.drittelWerte.map((x) => (
                    <tr key={x.abschnitt} className="border-t border-line">
                      <td className="py-1.5">{x.abschnitt}</td>
                      <td className="py-1.5 text-right tabular-nums">
                        {x.heimTore ?? '–'}:{x.gastTore ?? '–'}
                      </td>
                      <td className="py-1.5 text-right tabular-nums">
                        {x.heimSchuesse ?? '–'}:{x.gastSchuesse ?? '–'}
                      </td>
                      <td className="py-1.5 text-right tabular-nums">
                        {x.heimStrafen ?? '–'}:{x.gastStrafen ?? '–'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Spielbericht */}
        {(d.berichtTitel || d.berichtText) && (
          <section className="app-card mt-4">
            <h2 className="app-section-title">Spielbericht</h2>
            {d.berichtTitel && <p className="mt-2 text-[12.5px] font-semibold leading-snug">{d.berichtTitel}</p>}
            {d.berichtText && <p className="mt-2 text-[12px] leading-relaxed text-muted">{d.berichtText}</p>}
          </section>
        )}

        {/* Videos: Highlights und Pressekonferenz */}
        {d.videos.length > 0 && (
          <section className="app-card mt-4">
            <h2 className="app-section-title flex items-center gap-2">
              <Play size={16} className="text-accent" /> Videos zum Spiel
            </h2>
            <div className="spiel-videos mt-3">
              {d.videos.map((v) => {
                const art = /pressekonferenz|pk\b/i.test(v.titel) ? 'Pressekonferenz' : 'Highlights';
                return videoAktiv === v.id ? (
                  <div key={v.id}>
                    <iframe
                      className="spiel-video__rahmen"
                      src={`https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0`}
                      title={v.titel}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                    />
                  </div>
                ) : (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setVideoAktiv(v.id)}
                    className="spiel-video"
                    aria-label={`${v.titel} abspielen`}
                  >
                    <img src={v.bild} alt="" className="spiel-video__thumb" loading="lazy" />
                    <span className="spiel-video__schleier">
                      <span className="spiel-video__play">
                        <span>
                          <Play size={20} />
                        </span>
                      </span>
                      <span className="spiel-video__text">
                        <span className="spiel-video__art">{art}</span>
                        <span className="block">{v.titel}</span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[10px] text-muted">Videos von DEL-2.TV (YouTube). Erst mit dem Klick wird geladen.</p>
          </section>
        )}

        {/* Fotos aus dem Spielbericht — nur echte Bilder, keine Logos */}
        {d.bilder.length > 0 && (
          <section className="app-card mt-4">
            <h2 className="app-section-title">Fotos</h2>
            <div className="spiel-galerie mt-3">
              {d.bilder.map((b, i) => (
                <button
                  key={b}
                  type="button"
                  className="spiel-galerie__kachel"
                  onClick={() => setBildAktiv(i)}
                  aria-label={`Foto ${i + 1} groß anzeigen`}
                >
                  <img src={b} alt="" loading="lazy" />
                </button>
              ))}
            </div>
            <p className="mt-2 text-[10px] text-muted">Tippen vergrößert das Foto.</p>
          </section>
        )}

        {/*
         * Wo läuft das Spiel — bewusst ganz unten. Oben stand sie im Weg: Wer
         * die Seite öffnete, wollte Aufstellung und Verlauf sehen, nicht
         * zuerst eine Preistabelle.
         */}
        <div className="mt-6">
          <UebertragungTabelle
            liga={liga}
            datum={d.datum}
            zustand={d.beendet ? 'beendet' : d.live ? 'live' : 'geplant'}
          />
        </div>

        {/* Großansicht */}
        {bildAktiv != null && d.bilder[bildAktiv] && (
          <div className="spiel-lightbox" onClick={() => setBildAktiv(null)} role="presentation">
            <button type="button" className="spiel-lightbox__zu" aria-label="Schließen" onClick={() => setBildAktiv(null)}>
              <X size={20} />
            </button>
            {d.bilder.length > 1 && (
              <>
                <button
                  type="button"
                  className="spiel-lightbox__nav spiel-lightbox__nav--links"
                  aria-label="Vorheriges Bild"
                  onClick={(e) => { e.stopPropagation(); setBildAktiv((bildAktiv - 1 + d.bilder.length) % d.bilder.length); }}
                >
                  <ChevronLeft size={22} />
                </button>
                <button
                  type="button"
                  className="spiel-lightbox__nav spiel-lightbox__nav--rechts"
                  aria-label="Nächstes Bild"
                  onClick={(e) => { e.stopPropagation(); setBildAktiv((bildAktiv + 1) % d.bilder.length); }}
                >
                  <ChevronRight size={22} />
                </button>
                <span className="spiel-lightbox__zaehler">
                  {bildAktiv + 1} / {d.bilder.length}
                </span>
              </>
            )}
            <img src={d.bilder[bildAktiv]} alt="" onClick={(e) => e.stopPropagation()} />
          </div>
        )}

        {!hatDetails && (
          <p className="app-card mt-4 text-sm text-muted">
            Für dieses Spiel liegen noch keine Details vor. Sie erscheinen, sobald del-2.org sie veröffentlicht.
          </p>
        )}

        <p className="mt-4 text-center text-[10px] text-muted">
          Daten von{' '}
          <a
            href={`https://www.del-2.org/spiel/${d.id}`}
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            del-2.org
          </a>
        </p>
      </div>
    </>
  );
}
