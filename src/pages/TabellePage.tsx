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
 * Die Zone wird über Form und Farbe unterschieden, nicht nur über den Farbton:
 * Platz 1–4 gefüllt, 5–6 mit Rahmen, 7–10 gestrichelt, 11–14 rot hinterlegt.
 */

import { Fragment, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Radio, Table2 } from 'lucide-react';
import { api, LIGA_LABEL, type Konto, type TabellenZeile } from '../lib/api';

type Zone = 'heimrecht' | 'playoffs' | 'pre' | 'playdown';

const ZONEN: Record<Zone, { label: string; hinweis: string }> = {
  heimrecht: { label: 'Playoffs mit Heimrecht', hinweis: 'Plätze 1–4' },
  playoffs: { label: 'Playoffs', hinweis: 'Plätze 5–6' },
  pre: { label: 'Pre-Playoffs', hinweis: 'Plätze 7–10' },
  playdown: { label: 'Playdowns', hinweis: 'Plätze 11–14' },
};

/** Zone aus dem Tabellenplatz ableiten. */
function zoneFuer(rang: number, gesamt: number): Zone | null {
  if (!Number.isFinite(rang) || rang <= 0) return null;
  if (rang <= 4) return 'heimrecht';
  if (rang <= 6) return 'playoffs';
  if (rang <= 10) return 'pre';
  if (rang <= gesamt) return 'playdown';
  return null;
}

export default function TabellePage({ konto }: { konto: Konto }) {
  const [zeilen, setZeilen] = useState<TabellenZeile[]>([]);
  const [live, setLive] = useState(false);
  const [laedt, setLaedt] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);
  const [stand, setStand] = useState(0);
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
        if (!ab) setFehler(e instanceof Error ? e.message : 'Unbekannter Fehler');
      })
      .finally(() => {
        if (!ab) setLaedt(false);
      });
    return () => {
      ab = true;
    };
  }, [live, konto.liga]);

  /*
   * Live ist der Standard, solange irgendwo gespielt wird. Ohne diese Prüfung
   * blieb die Tabelle auf dem Stand von vor dem Anpfiff stehen, während das
   * Widget die Marken schon wandern ließ — Tim: „die live tabelle in der app
   * aktualisiert sich auch nicht automatisch". Wer die reine Tabelle sehen
   * will, schaltet sie um; der 15-Sekunden-Takt unten hängt am Reiter.
   */
  useEffect(() => {
    let ab = false;
    api
      .spiele(konto.liga, true)
      .then((r) => {
        if (!ab && (r.spiele ?? []).some((s) => s.live)) setLive(true);
      })
      .catch(() => {});
    return () => {
      ab = true;
    };
  }, [konto.liga]);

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

  /* Bei DEL und NHL gelten andere Zonen — Markierungen nur in der DEL2. */
  const mitZonen = konto.liga === 'del2';

  const umschalten = (key: string) =>
    setOffen((alt) => {
      const neu = new Set(alt);
      if (neu.has(key)) neu.delete(key);
      else neu.add(key);
      return neu;
    });

  const neuLaden = () => {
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
  };

  return (
    <div className="seite">
      <header className="seite__kopf">
        <span className="app-eyebrow">{live ? 'Live-Berechnung' : LIGA_LABEL[konto.liga]}</span>
        <h1 className="app-title">Tabelle</h1>
        <p className="app-lede">
          {live
            ? 'Laufende Spiele sind eingerechnet — Sieg zählt drei Punkte.'
            : 'Tippe auf einen Verein für Form, Tore und Tordifferenz.'}
        </p>
      </header>

      <div className="reiter" role="tablist" aria-label="Ansicht">
        <button
          type="button"
          role="tab"
          aria-selected={!live}
          className={`reiter__knopf${!live ? ' is-active' : ''}`}
          onClick={() => setLive(false)}
        >
          <Table2 size={14} aria-hidden />Tabelle
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={live}
          className={`reiter__knopf${live ? ' is-active' : ''}`}
          onClick={() => setLive(true)}
        >
          <Radio size={14} aria-hidden />Live
        </button>
      </div>

      {laedt ? (
        <div className="app-list" aria-busy="true" aria-live="polite">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="skelett" style={{ height: 46, margin: 8 }} />
          ))}
        </div>
      ) : fehler ? (
        <div className="fehler" role="alert">
          <strong>Tabelle konnte nicht geladen werden</strong>
          <span>{fehler}</span>
          <button type="button" className="app-btn app-btn--klein" onClick={neuLaden}>
            Erneut versuchen
          </button>
        </div>
      ) : zeilen.length === 0 ? (
        <div className="leer">
          <strong>Noch keine Tabelle</strong>
          <span>Die Liga hat für diese Saison keine Daten geliefert.</span>
        </div>
      ) : (
        <div className="tabelle" role="table" aria-label="Tabelle">
          <div className="tabelle__kopf" role="row">
            <span role="columnheader">#</span>
            <span role="columnheader">Verein</span>
            <span role="columnheader" title="Spiele">Sp</span>
            <span role="columnheader" title="Punkte">P</span>
            <span aria-hidden="true" />
          </div>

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
                <div
                  className={`tabelle__zeile${ich ? ' is-eigen' : ''}`}
                  role="row"
                  tabIndex={0}
                  aria-expanded={istOffen}
                  aria-label={`${z.team}, Platz ${rang}, ${punkte} Punkte — Details ${istOffen ? 'schließen' : 'öffnen'}`}
                  onClick={() => umschalten(key)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      umschalten(key);
                    }
                  }}
                >
                  <span className="tabelle__rang">
                    {zone ? (
                      <span className={`rang-chip rang-chip--${zone}`}>{rang}</span>
                    ) : (
                      <span className="mono-zahl leise">{rang}</span>
                    )}
                  </span>
                  <span className="tabelle__verein">
                    {z.logo && <img className="tabelle__wappen" src={z.logo} alt="" loading="lazy" />}
                    <Link
                      className="tabelle__name"
                      to={`/verein/${encodeURIComponent(z.team)}`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {name}
                    </Link>
                  </span>
                  <span className="tabelle__sp">{z.spiele}</span>
                  <span className="tabelle__p">
                    {punkte}
                    {delta !== 0 && (
                      <span
                        className="klein"
                        style={{ color: delta > 0 ? 'var(--success)' : 'var(--danger)' }}
                      >
                        {delta > 0 ? '+' : ''}
                        {delta}
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    className="tabelle__pfeil"
                    size={15}
                    style={{ transform: istOffen ? 'rotate(180deg)' : 'none', transition: 'transform 160ms ease' }}
                  />
                </div>
                {istOffen && (
                  <div className="tabelle__details">
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px 26px', fontSize: 12 }}>
                      <span>
                        <span className="app-label" style={{ marginBottom: 4 }}>Form</span>
                        {z.form ? (
                          <span className="form-pillen">
                            {[...z.form].slice(0, 5).map((b, i) => (
                              <span key={i} className={b === 'S' ? 'fk fk--s' : b === 'N' ? 'fk fk--n' : 'fk fk--u'}>{b}</span>
                            ))}
                          </span>
                        ) : (
                          <span className="leise">–</span>
                        )}
                      </span>
                      <span>
                        <span className="app-label" style={{ marginBottom: 4 }}>Tore</span>
                        <span className="mono-zahl">{z.tore || '–'}:{z.gegentore || '–'}</span>
                      </span>
                      <span>
                        <span className="app-label" style={{ marginBottom: 4 }}>Differenz</span>
                        <span
                          className="mono-zahl"
                          style={{ fontWeight: 600, color: z.diff > 0 ? 'var(--success)' : z.diff < 0 ? 'var(--danger)' : 'inherit' }}
                        >
                          {z.diff > 0 ? '+' : ''}{z.diff}
                        </span>
                      </span>
                      {zone && (
                        <span>
                          <span className="app-label" style={{ marginBottom: 4 }}>Zone</span>
                          <span>{ZONEN[zone].label}</span>
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </Fragment>
            );
          })}
        </div>
      )}

      {mitZonen && !laedt && !fehler && (
        <section className="app-section">
          <h2 className="app-section__title">Was die Markierungen bedeuten</h2>
          <div className="app-list" style={{ padding: '12px 16px', gap: 8 }}>
            {(Object.keys(ZONEN) as Zone[]).map((k) => (
              <div key={k} className="zeile zeile--zwischen" style={{ fontSize: 12.5 }}>
                <span className="zeile">
                  <span className={`rang-chip rang-chip--${k}`}>1</span>
                  <span>{ZONEN[k].label}</span>
                </span>
                <span className="leise">{ZONEN[k].hinweis}</span>
              </div>
            ))}
            <p className="leise" style={{ fontSize: 11, margin: '6px 0 0', borderTop: '1px solid var(--line)', paddingTop: 8 }}>
              Plätze 1–10 und der Playdown-Sieger halten die Klasse. Der Verlierer der zweiten
              Playdown-Runde steigt sportlich ab.
            </p>
          </div>
        </section>
      )}

      {stand > 0 && (
        <p className="leise" style={{ fontSize: 11 }}>
          Stand: {new Date(stand).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
        </p>
      )}
    </div>
  );
}
