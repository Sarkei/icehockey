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
 *
 * **Nachladen (2.9.3):** Die Seite holt *einen* Datenstrom — die live
 * gerechnete Tabelle — und zeigt daraus wahlweise die normale Tabelle oder die
 * Live-Ansicht. Vorher hing der 15-Sekunden-Takt am Live-Reiter, der nur beim
 * Öffnen einmal bestimmt wurde: wer die Tabelle vor dem Anpfiff öffnete, behielt
 * den Stand von vor dem Spiel, und der Fuß zeigte weiter den Zeitstempel der
 * Basistabelle. Tim: „Die live tabelle in der app aktualisiert sich auch nicht
 * automatisch." Jetzt läuft der Takt immer (15 s im Spieltag-Fenster, sonst
 * 60 s), schaltet selbst auf Live und zurück und schreibt den Rechenzeitpunkt
 * sekundengenau in den Fuß.
 */

import { Fragment, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight, Radio, Table2 } from 'lucide-react';
import { api, LIGA_LABEL, type Konto, type SpieltagBlock, type TabellenZeile } from '../lib/api';

type Zone = NonNullable<TabellenZeile['zone']>;

const ZONEN: Record<Zone, { label: string; hinweis: string }> = {
  heimrecht: { label: 'Playoffs mit Heimrecht', hinweis: 'Plätze 1–4' },
  playoffs: { label: 'Playoffs', hinweis: 'Plätze 5–6' },
  pre: { label: 'Pre-Playoffs', hinweis: 'Plätze 7–10' },
  playdown: { label: 'Playdowns', hinweis: 'Plätze 11–14' },
};

/** Takt: am Spieltag so oft wie die Live-Ansicht, sonst ruhig. */
const TAKT_LIVE = 15_000;
const TAKT_RUHE = 60_000;

export default function TabellePage({ konto }: { konto: Konto }) {
  const [zeilen, setZeilen] = useState<TabellenZeile[]>([]);
  /*
   * `null` heißt: automatisch. Am Spieltag ist das die Live-Ansicht, sonst die
   * normale Tabelle — Tim: „wenn ein spieltag ist will ich das links der live
   * schalter standardmäßig ausgewählt ist und rechts dann der normale
   * tabellen schalter quasi von vor dem spiel".
   */
  const [liveWahl, setLiveWahl] = useState<boolean | null>(null);
  const [fenster, setFenster] = useState(false);
  const [laedt, setLaedt] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);
  const [stand, setStand] = useState(0);
  const [berechnet, setBerechnet] = useState(0);
  const [spieltag, setSpieltag] = useState<SpieltagBlock | null>(null);
  const [neu, setNeu] = useState(0);
  const [offen, setOffen] = useState<Set<string>>(new Set());

  /*
   * Am Spieltag ist die Live-Ansicht vorgewählt; außerhalb des Fensters gibt es
   * sie nicht, auch wenn vorher jemand auf „Live" getippt hatte. Ohne diese
   * Bedingung bliebe nach dem letzten Abpfiff eine Live-Sortierung ohne
   * Umschalter stehen.
   */
  const live = fenster ? liveWahl ?? true : false;

  useEffect(() => {
    let ab = false;
    let timer = 0;
    let laeuft = false;
    let schnell = false;

    const holen = async (): Promise<boolean> => {
      try {
        const r = await api.tabelle(konto.liga, true);
        if (ab) return schnell;
        setZeilen(r.zeilen ?? []);
        setStand(r.stand ?? 0);
        setBerechnet(r.berechnet ?? r.stand ?? 0);
        setFenster(Boolean(r.ligaFenster));
        setSpieltag(r.spieltag ?? null);
        setFehler(null);
        return Boolean(r.ligaLive || r.ligaFenster);
      } catch (e: unknown) {
        if (!ab) setFehler(e instanceof Error ? e.message : 'Unbekannter Fehler');
        return schnell;
      } finally {
        if (!ab) setLaedt(false);
      }
    };

    const weiter = () => {
      window.clearTimeout(timer);
      if (ab || document.visibilityState === 'hidden') return;
      timer = window.setTimeout(lauf, schnell ? TAKT_LIVE : TAKT_RUHE);
    };

    const lauf = async () => {
      if (ab || laeuft) return;
      laeuft = true;
      try {
        schnell = await holen();
      } finally {
        laeuft = false;
      }
      weiter();
    };

    /*
     * Im Hintergrund pausieren und beim Zurückkehren sofort nachladen — sonst
     * zeigt die App nach dem Aufwachen den Stand von vorhin, bis der nächste
     * Takt fällig wäre.
     */
    const beiSicht = () => {
      if (document.visibilityState === 'visible') void lauf();
      else window.clearTimeout(timer);
    };

    void lauf();
    document.addEventListener('visibilitychange', beiSicht);
    return () => {
      ab = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', beiSicht);
    };
  }, [konto.liga, neu]);

  const eigener = konto.verein_name.toLowerCase();

  /* Bei DEL und NHL gelten andere Zonen — Markierungen nur in der DEL2. */
  const mitZonen = konto.liga === 'del2';
  /*
   * Live-Spalten und Umschalter nur am Spieltag: ab einer Stunde vor dem
   * ersten Anpfiff bis zum letzten Abpfiff. An spielfreien Tagen ist die
   * Tabelle einfach die Tabelle — ohne Umschalter, wie Tim es will.
   */
  const mitLiveSpalten = live && fenster;

  /* Ohne Live ist der echte Rang die Ordnung — die Live-Antwort sortiert nach Live-Punkten. */
  const angezeigt = live ? zeilen : [...zeilen].sort((a, b) => a.rang - b.rang);

  const umschalten = (key: string) =>
    setOffen((alt) => {
      const anzahl = new Set(alt);
      if (anzahl.has(key)) anzahl.delete(key);
      else anzahl.add(key);
      return anzahl;
    });

  const neuLaden = () => {
    setFehler(null);
    setLaedt(true);
    setNeu((n) => n + 1);
  };

  const zeit = (millis: number, mitSekunden: boolean) =>
    new Date(millis).toLocaleString('de-DE', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      ...(mitSekunden ? { second: '2-digit' } : {}),
    });

  return (
    <div className="seite">
      <header className="seite__kopf">
        <span className="app-eyebrow">{live ? 'Live-Berechnung' : LIGA_LABEL[konto.liga]}</span>
        <h1 className="app-title">Tabelle</h1>
        <p className="app-lede">
          {live
            ? 'Der ganze Spieltag gerechnet — laufende Partien zählen mit, beendete stehen in der Zeile.'
            : 'Tippe auf einen Verein für Form, Tore und Tordifferenz.'}
        </p>
      </header>

      {/*
       * Umschalter nur am Spieltag: vorher und nach dem letzten Abpfiff gäbe es
       * nichts zu wählen, weil beide Ansichten gleich wären. Live steht links
       * und ist vorgewählt, die Tabelle von vor dem Spiel rechts.
       */}
      {fenster && (
        <div className="reiter" role="tablist" aria-label="Ansicht">
          <button
            type="button"
            role="tab"
            aria-selected={live}
            className={`reiter__knopf${live ? ' is-active' : ''}`}
            onClick={() => setLiveWahl(true)}
          >
            <Radio size={14} aria-hidden />
            Live
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!live}
            className={`reiter__knopf${!live ? ' is-active' : ''}`}
            onClick={() => setLiveWahl(false)}
          >
            <Table2 size={14} aria-hidden />
            Tabelle
          </button>
        </div>
      )}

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
      ) : angezeigt.length === 0 ? (
        <div className="leer">
          <strong>Noch keine Tabelle</strong>
          <span>Die Liga hat für diese Saison keine Daten geliefert.</span>
        </div>
      ) : (
        <div
          className={`tabelle${mitLiveSpalten ? ' tabelle--fenster' : ''}`}
          role="table"
          aria-label="Tabelle"
        >
          <div className="tabelle__kopf" role="row">
            <span role="columnheader">#</span>
            <span role="columnheader">Verein</span>
            <span role="columnheader" title="Spiele">Sp</span>
            <span role="columnheader" title="Punkte">P</span>
            {mitLiveSpalten && (
              <span role="columnheader" title="Punkte aus der heutigen Partie">
                +
              </span>
            )}
            <span aria-hidden="true" />
          </div>

          {angezeigt.map((z) => {
            const key = z.kurz || z.team;
            const ich = z.team.toLowerCase().includes(eigener);
            const rang = live ? z.liveRang ?? z.rang : z.rang;
            const punkte = live ? z.livePunkte ?? z.punkte : z.punkte;
            /* Zone kommt vom Server — dieselbe Regel trägt das Widget. */
            const zone = mitZonen ? z.zone ?? null : null;
            const istOffen = offen.has(key);
            const name =
              z.kurz && z.team.endsWith(z.kurz)
                ? z.team.slice(0, -z.kurz.length).trim()
                : z.team;
            const marke = mitLiveSpalten ? z.marke ?? 'keine' : 'keine';
            /*
             * Am Spieltag zählt der Punktestand der heutigen Partie, nicht der
             * Unterschied zur Basistabelle: nach dem Abpfiff hat die Quelle das
             * Ergebnis längst eingerechnet, `zuwachs` wäre dann 0 — und die
             * Spalte leer, obwohl der Verein gerade drei Punkte geholt hat.
             */
            const punkteHeute = z.punkteHeute ?? 0;
            const zuKlasse =
              punkteHeute > 0 ? ' is-plus' : z.beendet && z.zeichen === 'N' ? ' is-minus' : '';
            /* Pfeil: Plätze gegenüber dem Stand vor dem Spieltag. */
            const bewegung = mitLiveSpalten ? z.plaetze ?? 0 : 0;
            const bewegungKlasse =
              bewegung > 0 ? ' is-hoch' : bewegung < 0 ? ' is-runter' : '';

            return (
              <Fragment key={key}>
                <div
                  className={`tabelle__zeile${ich ? ' is-eigen' : ''}`}
                  role="row"
                  tabIndex={0}
                  aria-expanded={istOffen}
                  aria-label={`${z.team}, Platz ${rang}, ${punkte} Punkte${
                    bewegung !== 0
                      ? `, ${Math.abs(bewegung)} ${bewegung > 0 ? 'Plätze gutgemacht' : 'Plätze verloren'}`
                      : ''
                  }${z.ergebnis ? `, heute ${z.ergebnis}` : ''}${
                    z.spieltHeute && (z.live || z.beendet)
                      ? `, ${punkteHeute} Punkte aus der Partie`
                      : ''
                  } — Details ${istOffen ? 'schließen' : 'öffnen'}`}
                  onClick={() => umschalten(key)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      umschalten(key);
                    }
                  }}
                >
                  <span className="tabelle__rang">
                    {bewegung !== 0 && (
                      <span
                        className={`tabelle__bewegung${bewegungKlasse}`}
                        aria-hidden="true"
                        title={
                          bewegung > 0
                            ? `${bewegung} ${bewegung === 1 ? 'Platz' : 'Plätze'} gutgemacht`
                            : `${Math.abs(bewegung)} ${bewegung === -1 ? 'Platz' : 'Plätze'} verloren`
                        }
                      >
                        {bewegung > 0 ? '▲' : '▼'}
                      </span>
                    )}
                    {zone ? (
                      <span className={`rang-chip rang-chip--${zone}`}>{rang}</span>
                    ) : (
                      <span className="mono-zahl leise">{rang}</span>
                    )}
                  </span>
                  <span className="tabelle__verein">
                    {z.logo && <img className="tabelle__wappen" src={z.logo} alt="" loading="lazy" />}
                    <span className="tabelle__namen">
                      <Link
                        className="tabelle__name"
                        to={`/verein/${encodeURIComponent(z.team)}`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {name}
                      </Link>
                      {marke === 'live' && (
                        <span
                          className={`tabelle__live${
                            z.lage === 'fuehrt'
                              ? ' is-fuehrt'
                              : z.lage === 'zurueck'
                                ? ' is-zurueck'
                                : ''
                          }`}
                        >
                          {z.stand ? `LIVE ${z.stand}` : 'LIVE'}
                        </span>
                      )}
                      {marke === 'bald' && (
                        <span className="tabelle__live is-bald">
                          {z.anpfiff ? `Anpfiff ${z.anpfiff}` : 'Heute'}
                        </span>
                      )}
                      {/*
                       * Ergebnis der heutigen Partie, auch nach dem Abpfiff.
                       * Tim: „das man immer sieht welches team hat wie gespielt".
                       */}
                      {marke !== 'live' && z.beendet && z.ergebnis && (
                        <span
                          className={`tabelle__live${
                            z.zeichen === 'S'
                              ? ' is-sieg'
                              : z.zeichen === 'N'
                                ? ' is-niederlage'
                                : ' is-unentschieden'
                          }`}
                        >
                          {z.ergebnis}{z.zeichen ? ` ${z.zeichen}` : ''}
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="tabelle__sp">{z.spiele}</span>
                  <span className="tabelle__p">{punkte}</span>
                  {mitLiveSpalten && (
                    <span className={`tabelle__zu${zuKlasse}`}>
                      {!z.spieltHeute || (!z.live && !z.beendet)
                        ? ''
                        : punkteHeute > 0
                          ? `+${punkteHeute}`
                          : '0'}
                    </span>
                  )}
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

      {/*
       * Alle Partien des Tages unter der Tabelle. Tim: „bei der tabelle an
       * Spieltagen immer alle spiele da drin stehen lassen ... das man quasi in
       * der tabelle und bei den spielen am ende vom spiel immer alle spiele
       * verfolgen kann". Die Zeilen sind dieselben wie im Spielplan.
       */}
      {live && spieltag && spieltag.spiele.length > 0 && (
        <section className="app-section">
          <div className="app-section__head">
            <h2 className="app-section__title">Spieltag</h2>
            <span className="app-section__note">
              {spieltag.nummer != null ? `${spieltag.nummer}. Spieltag` : 'Heute'}
            </span>
          </div>
          <div className="app-card" style={{ padding: 0, overflow: 'hidden' }}>
            {spieltag.spiele.map((s) => {
              const heimSiegt = s.heimTore != null && s.gastTore != null && s.heimTore > s.gastTore;
              const gastSiegt = s.heimTore != null && s.gastTore != null && s.gastTore > s.heimTore;
              const beteiligt =
                s.heim.toLowerCase().includes(eigener) || s.gast.toLowerCase().includes(eigener);
              return (
                <Link
                  key={s.id}
                  to={`/spiel/${s.id}?heim=${encodeURIComponent(s.heim)}&gast=${encodeURIComponent(s.gast)}`}
                  className={`partie${beteiligt ? ' partie--eigen' : ''}`}
                >
                  <span className={`partie__zeit${s.live ? ' is-live' : ''}`}>
                    {s.live ? 'live' : s.beendet ? 'Ende' : s.zeit ?? '–'}
                  </span>
                  <span className="partie__teams">
                    <span className={`partie__team${heimSiegt ? ' partie__team--sieger' : gastSiegt ? ' partie__team--verlierer' : ''}`}>
                      {s.heimLogo && <img src={s.heimLogo} alt="" className="partie__wappen" loading="lazy" />}
                      <span className="partie__name">{s.heim}</span>
                      {s.heimTore != null && <span className="partie__tore">{s.heimTore}</span>}
                    </span>
                    <span className={`partie__team${gastSiegt ? ' partie__team--sieger' : heimSiegt ? ' partie__team--verlierer' : ''}`}>
                      {s.gastLogo && <img src={s.gastLogo} alt="" className="partie__wappen" loading="lazy" />}
                      <span className="partie__name">{s.gast}</span>
                      {s.gastTore != null && <span className="partie__tore">{s.gastTore}</span>}
                    </span>
                  </span>
                  <span className="partie__marke">
                    {s.live ? <span className="punkt" aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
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

      {/*
       * Der Fuß muss zeigen, dass nachgeführt wird. Im Spieltag-Fenster zählt er
       * Sekunden („Stand 21:58:12") — vorher stand hier der Zeitstempel der
       * Basistabelle, der sich zehn Minuten nicht rührt und die Tabelle tot
       * aussehen ließ.
       */}
      {live && berechnet > 0 ? (
        <p className="leise" style={{ fontSize: 11 }}>
          Stand: {zeit(berechnet, mitLiveSpalten)} · live gerechnet
        </p>
      ) : (
        stand > 0 && (
          <p className="leise" style={{ fontSize: 11 }}>
            Stand: {zeit(stand, false)}
          </p>
        )
      )}
    </div>
  );
}
