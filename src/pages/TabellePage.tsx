/**
 * Tabelle — kompakt, mit aufklappbaren Zeilen.
 *
 * Standardmäßig zeigt jede Zeile nur Rang, Logo, Name, Spiele und Punkte. Wer
 * mehr wissen will, tippt die Zeile an und bekommt Form, Tore und Tordifferenz
 * darunter. So bleibt die Tabelle auf dem Handy luftig, ohne dass Informationen
 * fehlen.
 *
 * Die Saisonzonen kommen aus dem offiziellen Spielmodus 2026/27 von del-2.org:
 *   Plätze 1–4   Playoffs mit Heimrecht
 *   Plätze 5–6   direkt in die Playoffs
 *   Plätze 7–10  Pre-Playoffs
 *   Plätze 11–14 Playdowns
 *
 * Heimrecht und Playoffs waren beide grün und nur in der Helligkeit
 * unterschieden — kaum zu erkennen. Deshalb bekommen die Plätze 1–4 jetzt ein
 * **gefülltes Abzeichen** statt einer bloßen Farbkante: die Form unterscheidet,
 * nicht nur der Farbton. Das trägt auch bei Farbsehschwäche.
 */

import { Fragment, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Radio, Table2 } from 'lucide-react';
import { api, LIGA_LABEL, type Konto, type TabellenZeile } from '../lib/api';

type Zone = 'heimrecht' | 'playoffs' | 'pre' | 'playdown';

const ZONEN: Record<Zone, { label: string; farbe: string; hinweis: string }> = {
  heimrecht: { label: 'Playoffs mit Heimrecht', farbe: 'var(--accent)', hinweis: 'Plätze 1–4' },
  playoffs: { label: 'Playoffs', farbe: '#2f7d5a', hinweis: 'Plätze 5–6' },
  pre: { label: 'Pre-Playoffs', farbe: 'var(--warn)', hinweis: 'Plätze 7–10' },
  playdown: { label: 'Playdowns', farbe: 'var(--danger)', hinweis: 'Plätze 11–14' },
};

/** Zone aus dem Tabellenplatz ableiten. */
function zoneFuer(rang: number, gesamt: number): Zone | null {
  if (!Number.isFinite(rang) || rang <= 0) return null;
  if (rang <= 4) return 'heimrecht';
  if (rang <= 6) return 'playoffs';
  if (rang <= 10) return 'pre';
  // Bei weniger als 14 Teams alles ab Platz 11 als Playdowns
  if (rang <= gesamt) return 'playdown';
  return null;
}

export default function TabellePage({ konto }: { konto: Konto }) {
  const [zeilen, setZeilen] = useState<TabellenZeile[]>([]);
  const [live, setLive] = useState(false);
  const [laedt, setLaedt] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);
  const [stand, setStand] = useState(0);
  /** Aufgeklappte Zeilen, Schlüssel ist Kürzel oder Name. */
  const [offen, setOffen] = useState<Set<string>>(new Set());

  useEffect(() => {
    let ab = false;
    setLaedt(true);
    api
      .tabelle(konto.liga, live)
      .then((r) => {
        if (!ab) {
          setZeilen(r.zeilen ?? []);
          setStand(r.stand ?? 0);
          setFehler(null);
        }
      })
      .catch((e: unknown) => {
        /*
         * Vorher blieb bei einem Fehler einfach die leere Tabelle stehen —
         * ohne Meldung. Wer die App öffnet und nichts sieht, denkt an einen
         * Fehler bei sich statt an die Quelle.
         */
        if (!ab) setFehler(e instanceof Error ? e.message : 'Unbekannter Fehler');
      })
      .finally(() => {
        if (!ab) setLaedt(false);
      });
    return () => {
      ab = true;
    };
  }, [live, konto.liga]);

  useEffect(() => {
    if (!live) return;
    const t = window.setInterval(() => {
      void api
        .tabelle(konto.liga, true)
        .then((r) => setZeilen(r.zeilen ?? []))
        .catch(() => {});
    }, 15_000);
    return () => window.clearInterval(t);
  }, [live, konto.liga]);

  const eigener = konto.verein_name.toLowerCase();
  const gesamt = zeilen.length;

  /*
   * Bei DEL und NHL gelten andere Zonen. Die Markierungen zeigen deshalb nur in
   * der DEL2, wo der Modus bekannt ist.
   */
  const mitZonen = konto.liga === 'del2';

  const umschalten = (key: string) =>
    setOffen((alt) => {
      const neu = new Set(alt);
      if (neu.has(key)) neu.delete(key);
      else neu.add(key);
      return neu;
    });

  return (
    <>
      <header className="app-hero">
        <div className="app-container">
          <p className="app-badge">
            <span className="app-badge__dot" />
            {live ? 'Live-Berechnung' : LIGA_LABEL[konto.liga]}
          </p>
          <h1 className="app-title">Tabelle</h1>
          <p className="app-lede">
            {live
              ? 'Laufende Spiele sind mit dem aktuellen Stand eingerechnet — Sieg zählt drei Punkte.'
              : 'Tippe auf einen Verein für Form, Tore und Tordifferenz.'}
          </p>
        </div>
      </header>

      <section className="app-container pb-4">
        <div className="flex gap-1.5">
          <button type="button" onClick={() => setLive(false)} className={`app-tab${!live ? ' is-active' : ''}`}>
            <Table2 size={13} className="mr-1 inline" /> Tabelle
          </button>
          <button type="button" onClick={() => setLive(true)} className={`app-tab${live ? ' is-active' : ''}`}>
            <Radio size={13} className="mr-1 inline" /> Live
          </button>
        </div>
      </section>

      <section className="app-container pb-6">
        {laedt ? (
          <p className="app-card text-sm text-muted" role="status" aria-live="polite">Tabelle wird geladen …</p>
        ) : fehler ? (
          <div className="app-card" role="alert">
            <p className="text-sm font-semibold text-danger">Tabelle konnte nicht geladen werden</p>
            <p className="mt-1 text-sm text-muted">{fehler}</p>
            <button
              type="button"
              className="mt-3 rounded-lg border border-line px-3 py-1.5 text-sm hover:bg-surface-2"
              onClick={() => {
                setFehler(null);
                setLaedt(true);
                void api
                  .tabelle(konto.liga, live)
                  .then((r) => {
                    setZeilen(r.zeilen ?? []);
                    setStand(r.stand ?? 0);
                  })
                  .catch((e: unknown) => setFehler(e instanceof Error ? e.message : 'Unbekannter Fehler'))
                  .finally(() => setLaedt(false));
              }}
            >
              Erneut versuchen
            </button>
          </div>
        ) : (
          <div className="app-card p-0">
            <table className="app-table tabelle">
              <thead>
                <tr>
                  <th className="col-rang text-left">#</th>
                  <th className="text-left">Verein</th>
                  <th className="col-zahl text-right" title="Spiele">Sp</th>
                  <th className="col-punkte text-right" title="Punkte">P</th>
                  <th className="col-pfeil" aria-label="Details" />
                </tr>
              </thead>
              <tbody>
                {zeilen.map((z) => {
                  const key = z.kurz || z.team;
                  const ich = z.team.toLowerCase().includes(eigener);
                  const rang = live ? z.liveRang ?? z.rang : z.rang;
                  const punkte = live ? z.livePunkte ?? z.punkte : z.punkte;
                  const delta = live ? (z.livePunkte ?? z.punkte) - z.punkte : 0;
                  const zone = mitZonen ? zoneFuer(rang, gesamt) : null;
                  const istOffen = offen.has(key);
                  const name =
                    z.kurz && z.team.endsWith(z.kurz)
                      ? z.team.slice(0, -z.kurz.length).trim()
                      : z.team;

                  return (
                    <Fragment key={key}>
                      <tr
                        className={`zeile${ich ? ' is-me' : ''}`}
                        onClick={() => umschalten(key)}
                        onKeyDown={(e) => {
                          /*
                           * Die Zeile ist klickbar, also muss sie auch mit der
                           * Tastatur bedienbar sein. Vorher ging das nur mit
                           * der Maus; wer ohne Maus arbeitet, kam an Form, Tore
                           * und Tordifferenz gar nicht heran.
                           */
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            umschalten(key);
                          }
                        }}
                        tabIndex={0}
                        role="button"
                        aria-expanded={istOffen}
                        aria-label={`${z.team}, Platz ${rang}, ${punkte} Punkte — Details ${istOffen ? 'schließen' : 'öffnen'}`}
                      >
                        <td className="col-rang">
                          <span className="rang-zelle">
                            {/*
                              Plätze 1–4: gefülltes Abzeichen. Alle anderen:
                              Rang plus Farbstreifen ihrer Zone. Die Form
                              unterscheidet, nicht nur der Farbton.
                            */}
                            {/*
                              Jeder Rang ist ein farbiges Abzeichen in der Farbe
                              seiner Zone. Heimrecht ist gefüllt, Playoffs
                              zart hinterlegt mit Rahmen — bei voller Füllung
                              wären sich die beiden Grüntöne zu ähnlich.
                            */}
                            {zone ? (
                              <span className={`rang-chip rang-chip--${zone}`}>{rang}</span>
                            ) : (
                              <span className="rang-zahl">{rang}</span>
                            )}
                          </span>
                        </td>
                        <td className={ich ? 'font-semibold' : ''}>
                          <Link
                            to={`/verein/${encodeURIComponent(z.team)}`}
                            className="flex items-center gap-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {z.logo && (
                              <img
                                src={z.logo}
                                alt=""
                                className="h-7 w-7 shrink-0 object-contain"
                                loading="lazy"
                              />
                            )}
                            <span className="min-w-0 flex-1 leading-tight">{name}</span>
                          </Link>
                        </td>
                        <td className="col-zahl">{z.spiele}</td>
                        <td className="col-punkte">
                          {punkte}
                          {delta > 0 && (
                            <span className="ml-0.5 text-[9px] font-bold text-accent">+{delta}</span>
                          )}
                        </td>
                        <td className="col-pfeil">
                          <ChevronDown
                            size={13}
                            className={`text-muted transition-transform ${istOffen ? 'rotate-180' : ''}`}
                          />
                        </td>
                      </tr>

                      {istOffen && (
                        <tr className="detail">
                          <td colSpan={5}>
                            <div className="detail-inhalt">
                              <div className="detail-block">
                                <span className="detail-label">Form</span>
                                <span className="form-reihe">
                                  {z.form ? (
                                    /*
                                     * Neuestes links: die Quelle liefert die
                                     * Zellen schon in dieser Reihenfolge,
                                     * deshalb nicht umdrehen.
                                     */
                                    [...z.form].slice(0, 5).map((b, i) => (
                                      <span key={i} className={b === 'S' ? 'badge-w' : 'badge-l'}>
                                        {b}
                                      </span>
                                    ))
                                  ) : (
                                    <span className="text-muted">–</span>
                                  )}
                                </span>
                              </div>
                              <div className="detail-block">
                                <span className="detail-label">Tore</span>
                                <span className="tabular-nums">
                                  {z.tore || '–'}:{z.gegentore || '–'}
                                </span>
                              </div>
                              <div className="detail-block">
                                <span className="detail-label">Differenz</span>
                                <span
                                  className={`tabular-nums font-semibold ${
                                    z.diff > 0 ? 'text-accent' : z.diff < 0 ? 'text-danger' : ''
                                  }`}
                                >
                                  {z.diff > 0 ? '+' : ''}
                                  {z.diff}
                                </span>
                              </div>
                              {zone && (
                                <div className="detail-block">
                                  <span
                                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                                    style={{ background: ZONEN[zone].farbe }}
                                  />
                                  <span className="text-[11.5px]">{ZONEN[zone].label}</span>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Legende: Abzeichen für Heimrecht, Streifen für die übrigen Zonen */}
        {mitZonen && !laedt && (
          <div className="app-card mt-3">
            <p className="app-label mb-2">Was die Markierungen bedeuten</p>
            <ul className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
              {(Object.keys(ZONEN) as Zone[]).map((k) => (
                <li key={k} className="flex items-center gap-2 text-[11.5px]">
                  <span className={`rang-chip rang-chip--klein rang-chip--${k}`}>1</span>
                  <span className="min-w-0 flex-1">{ZONEN[k].label}</span>
                  <span className="shrink-0 text-muted">{ZONEN[k].hinweis}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2.5 border-t border-line pt-2 text-[10.5px] leading-relaxed text-muted">
              Plätze 1–10 und der Playdown-Sieger halten die Klasse. Der Verlierer der zweiten
              Playdown-Runde steigt sportlich ab.
            </p>
          </div>
        )}

        {stand > 0 && (
          <p className="mt-3 text-[10.5px] text-muted">
            Stand:{' '}
            {new Date(stand).toLocaleString('de-DE', {
              day: '2-digit',
              month: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </p>
        )}
      </section>
    </>
  );
}
