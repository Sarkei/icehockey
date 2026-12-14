/**
 * Spiele: der Spielplan als Tageskarten.
 *
 * Drei Ansichten, wie man sie beim Zuschauen braucht:
 *   „Live"      — der ganze heutige Spieltag: was läuft mit Stand, was schon
 *                 gespielt ist und was heute noch kommt; läuft heute nichts,
 *                 steht dort der nächste Anpfiff samt Countdown statt einer
 *                 leeren Fläche
 *   „Kommend"   — noch nicht gespielt, nächster Termin oben
 *   „Vergangen" — gespielt, neuestes oben
 *
 * Jeder Spieltag ist eine Karte: Kopf mit Tag, Datum und Spieltagsnummer,
 * darunter eine Zeile je Partie mit beiden Mannschaften untereinander. Vorher
 * war die Seite eine endlose Folge von Trennlinien — dieselbe Information, aber
 * ohne Halt fürs Auge und als einziger Bereich der App ohne Karten. Ab 900 px
 * stehen zwei Spieltage nebeneinander.
 *
 * Gruppiert wird nach Datum, nicht nach Spieltag: DEL und NHL liefern keinen
 * Spieltag, und ein verlegtes Spiel hängt sonst unter dem falschen Tag. Stehen
 * alle Partien eines Tages unter derselben Spieltagsnummer, wird sie im Kopf
 * genannt.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, SlidersHorizontal } from 'lucide-react';
import { api, LIGA_LABEL, type Konto, type Spiel } from '../lib/api';
import { Countdown } from '../components/Countdown';

type Ansicht = 'live' | 'kommend' | 'vergangen';

/** Takt der Aktualisierung. Der Server antwortet mit zwei Zahlen, solange sich nichts geändert hat. */
const TAKT_MS = 20_000;
/** So viele Spieltage werden je Schritt gezeigt. 57 Tage am Stück scrollt niemand. */
const TAGE_PRO_SCHRITT = 4;

export default function SpielePage({ konto }: { konto: Konto }) {
  const [spiele, setSpiele] = useState<Spiel[]>([]);
  const [liveSpiele, setLiveSpiele] = useState<Spiel[]>([]);
  const [laedt, setLaedt] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);
  const [filterOffen, setFilterOffen] = useState(false);
  const [vereinFilter, setVereinFilter] = useState('');
  const [nurEigen, setNurEigen] = useState(false);
  const [gewaehlt, setGewaehlt] = useState<Ansicht | null>(null);
  const [schritte, setSchritte] = useState(1);
  const standRef = useRef(0);

  useEffect(() => {
    let ab = false;
    setLaedt(true);

    const holen = async (mitStand: boolean) => {
      const [plan, live] = await Promise.all([
        api.spiele(konto.liga, false, undefined, mitStand ? standRef.current : undefined),
        api.spiele(konto.liga, true).catch(() => null),
      ]);
      if (ab) return;
      if (!plan.unveraendert) {
        standRef.current = plan.stand;
        setSpiele(plan.spiele ?? []);
      }
      if (live) setLiveSpiele(live.spiele ?? []);
      setFehler(null);
    };

    holen(false)
      .catch((e: unknown) => {
        if (!ab) setFehler(e instanceof Error ? e.message : 'Unbekannter Fehler');
      })
      .finally(() => {
        if (!ab) setLaedt(false);
      });

    const takt = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      void holen(true).catch(() => {});
    }, TAKT_MS);

    /* Zurück aus dem Hintergrund: sofort nachsehen, nicht bis zu 20 s warten. */
    const beiSichtbar = () => {
      if (document.visibilityState === 'visible') void holen(true).catch(() => {});
    };
    document.addEventListener('visibilitychange', beiSichtbar);

    return () => {
      ab = true;
      window.clearInterval(takt);
      document.removeEventListener('visibilitychange', beiSichtbar);
    };
  }, [konto.liga]);

  /* Blatt mit der Vereinsliste: Escape schließt, wie überall in der App. */
  useEffect(() => {
    if (!filterOffen) return;
    const beiTaste = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFilterOffen(false);
    };
    document.addEventListener('keydown', beiTaste);
    return () => document.removeEventListener('keydown', beiTaste);
  }, [filterOffen]);

  /**
   * Verein, auf den die Liste eingegrenzt ist: der eigene oder ein gewählter.
   * `null` = alle. Getrennt vom eigenen Verein, weil die Markierung der eigenen
   * Partie auch dann bleiben soll, wenn gerade nicht gefiltert wird.
   */
  const bezug = nurEigen
    ? konto.verein_name.toLowerCase()
    : vereinFilter
      ? vereinFilter.toLowerCase()
      : null;

  const seiteIn = (s: Spiel, name: string | null): 'heim' | 'gast' | null => {
    if (!name) return null;
    if (s.heim.name.toLowerCase().includes(name)) return 'heim';
    if (s.gast.name.toLowerCase().includes(name)) return 'gast';
    return null;
  };

  /** Seite des eigenen Vereins — für Markierung und S/N/U. */
  const seiteEigen = (s: Spiel) => seiteIn(s, konto.verein_name.toLowerCase());
  /** Seite des gefilterten Vereins — für die Eingrenzung der Liste. */
  const seiteBezug = (s: Spiel) => seiteIn(s, bezug);

  const vereine = useMemo(() => {
    const karte = new Map<string, string | undefined>();
    for (const s of spiele) {
      karte.set(s.heim.name, s.heim.logo);
      karte.set(s.gast.name, s.gast.logo);
    }
    return [...karte.entries()]
      .map(([name, logo]) => ({ name, logo }))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }, [spiele]);

  const heute = new Date().toLocaleDateString('sv-SE');

  const passt = (s: Spiel) => (bezug ? seiteBezug(s) !== null : true);

  const kommend = useMemo(
    () => spiele.filter((s) => !s.beendet && !s.live && passt(s)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [spiele, bezug],
  );
  const vergangen = useMemo(
    () => spiele.filter((s) => s.beendet && passt(s)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [spiele, bezug],
  );
  const live = useMemo(
    () => liveSpiele.filter((s) => passt(s)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [liveSpiele, bezug],
  );

  /*
   * Tim: „bei den Live spielen dann alle vom heutigen tag sieht" — die
   * Live-Ansicht ist der komplette Spieltag, nicht nur die Partien, die gerade
   * laufen. Beendete stehen mit Ergebnis darin, kommende mit Anpfiffzeit.
   */
  const heuteSpiele = useMemo(
    () =>
      spiele
        .filter((s) => s.datum === heute && passt(s))
        .sort((a, b) => String(a.zeit ?? '').localeCompare(String(b.zeit ?? ''))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [spiele, heute, bezug],
  );
  const spieltagHeute = useMemo(() => {
    const tags = new Set(heuteSpiele.map((s) => s.spieltag).filter((t): t is number => t != null));
    return tags.size === 1 ? [...tags][0] : null;
  }, [heuteSpiele]);

  /*
   * Die Ansicht „Live" gibt es nur an Spieltagen: heute eine Partie angesetzt
   * oder eine läuft noch. Sonst wäre der Reiter eine leere Versprechung.
   */
  const spieltagAktiv = heuteSpiele.length > 0 || live.length > 0;

  /* Ohne eigene Wahl startet die Seite dort, wo gerade etwas passiert. Ist die
     Live-Ansicht weg (oder fällt sie über Mitternacht weg), greift der Standard. */
  const standard: Ansicht = spieltagAktiv && live.length > 0 ? 'live' : 'kommend';
  const ansicht: Ansicht = gewaehlt === 'live' && !spieltagAktiv ? standard : gewaehlt ?? standard;

  useEffect(() => setSchritte(1), [ansicht, bezug]);

  const tageVon = (liste: Spiel[], richtung: 'auf' | 'ab') => {
    const karte = new Map<string, Spiel[]>();
    for (const s of liste) {
      const tag = s.datum ?? '0000-00-00';
      if (!karte.has(tag)) karte.set(tag, []);
      karte.get(tag)!.push(s);
    }
    return [...karte.entries()]
      .map(([datum, gruppe]) => {
        const tags = new Set(gruppe.map((s) => s.spieltag).filter((t): t is number => t != null));
        return {
          datum,
          liste: gruppe.sort((a, b) => String(a.zeit ?? '').localeCompare(String(b.zeit ?? ''))),
          spieltag: tags.size === 1 ? [...tags][0] : null,
        };
      })
      .sort((a, b) => (richtung === 'auf' ? a.datum.localeCompare(b.datum) : b.datum.localeCompare(a.datum)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  };

  const tage = useMemo(
    () => tageVon(ansicht === 'vergangen' ? vergangen : kommend, ansicht === 'vergangen' ? 'ab' : 'auf'),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ansicht, kommend, vergangen],
  );
  const gezeigt = tage.slice(0, schritte * TAGE_PRO_SCHRITT);

  /* Bilanz des Bezugsvereins — nur wenn nach einem Verein gefiltert wird. */
  const bilanz = useMemo(() => {
    if (!bezug) return null;
    const fertig = vergangen.filter((s) => s.heimTore != null && s.gastTore != null);
    let siege = 0;
    let niederlagen = 0;
    for (const s of fertig) {
      const seite = seiteBezug(s);
      if (!seite) continue;
      const eigen = seite === 'heim' ? s.heimTore! : s.gastTore!;
      const gegner = seite === 'heim' ? s.gastTore! : s.heimTore!;
      if (eigen > gegner) siege += 1;
      else if (eigen < gegner) niederlagen += 1;
    }
    return { siege, niederlagen, unentschieden: fertig.length - siege - niederlagen, gesamt: fertig.length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vergangen, bezug]);

  const naechstes = kommend
    .filter((s) => !s.datum || s.datum >= heute)
    .sort((a, b) => String(a.datum).localeCompare(String(b.datum)) || String(a.zeit ?? '').localeCompare(String(b.zeit ?? '')))[0];

  const knopf = (wert: Ansicht, text: string, zahl?: number) => (
    <button
      key={wert}
      type="button"
      role="tab"
      aria-selected={ansicht === wert}
      onClick={() => setGewaehlt(wert)}
      className={`reiter__knopf${ansicht === wert ? ' is-active' : ''}`}
    >
      {text}
      {wert === 'live' && (zahl ?? 0) > 0 && <span className="reiter__punkt" aria-hidden="true" />}
    </button>
  );

  const kopf = laedt
    ? 'Spielplan wird geladen …'
    : ansicht === 'live'
      ? live.length > 0
        ? `${live.length} von ${heuteSpiele.length} ${heuteSpiele.length === 1 ? 'Partie' : 'Partien'} laufen — der ganze Spieltag`
        : heuteSpiele.length > 0
          ? `Heute ${heuteSpiele.length} ${heuteSpiele.length === 1 ? 'Partie' : 'Partien'}, keine läuft gerade`
          : 'Gerade läuft kein Spiel'
      : ansicht === 'kommend'
        ? `${kommend.length} ${kommend.length === 1 ? 'Partie steht' : 'Partien stehen'} noch aus`
        : `${vergangen.length} ${vergangen.length === 1 ? 'Partie gespielt' : 'Partien gespielt'}`;

  return (
    <div className="seite">
      <header className="seite__kopf">
        <span className="app-eyebrow">{LIGA_LABEL[konto.liga]}</span>
        <h1 className="app-title">Spiele</h1>
        <p className="app-lede">{kopf}</p>
      </header>

      <div className="reiter" role="tablist" aria-label="Ansicht">
        {spieltagAktiv && knopf('live', 'Live', live.length)}
        {knopf('kommend', 'Kommend')}
        {knopf('vergangen', 'Vergangen')}
      </div>

      <div className="chip-reihe" role="group" aria-label="Vereinsfilter">
        <button
          type="button"
          className={`chip${!bezug ? ' is-active' : ''}`}
          onClick={() => { setNurEigen(false); setVereinFilter(''); }}
          aria-pressed={!bezug}
        >
          Alle
        </button>
        <button
          type="button"
          className={`chip${nurEigen ? ' is-active' : ''}`}
          onClick={() => { setNurEigen(true); setVereinFilter(''); }}
          aria-pressed={nurEigen}
        >
          Mein Verein
        </button>
        <button
          type="button"
          className="chip"
          onClick={() => setFilterOffen(true)}
          aria-expanded={filterOffen}
        >
          <SlidersHorizontal size={13} aria-hidden="true" />
          {vereinFilter || 'Verein wählen'}
        </button>
      </div>

      {filterOffen && (
        <div className="sheet-welt" role="dialog" aria-modal="true" aria-label="Verein wählen">
          <button
            type="button"
            className="sheet-schleier"
            aria-label="Schließen"
            onClick={() => setFilterOffen(false)}
          />
          <div className="sheet">
            <span className="sheet__griff" aria-hidden="true" />
            <div className="sheet__kopf">
              <h2>Verein wählen</h2>
              <button type="button" className="app-btn app-btn--klein app-btn--ghost" onClick={() => setFilterOffen(false)}>
                Schließen
              </button>
            </div>
            <div className="sheet__liste">
              <button
                type="button"
                className={`sheet__eintrag${!vereinFilter ? ' is-active' : ''}`}
                onClick={() => { setVereinFilter(''); setNurEigen(false); setFilterOffen(false); }}
              >
                <span>Alle Vereine</span>
              </button>
              {vereine.map((v) => (
                <button
                  key={v.name}
                  type="button"
                  className={`sheet__eintrag${vereinFilter === v.name ? ' is-active' : ''}`}
                  onClick={() => { setVereinFilter(v.name); setNurEigen(false); setFilterOffen(false); }}
                >
                  {v.logo
                    ? <img src={v.logo} alt="" className="sheet__wappen" loading="lazy" />
                    : <span className="sheet__wappen" />}
                  <span>{v.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {laedt ? (
        <div className="stapel" aria-busy="true" aria-live="polite">
          <div className="skelett" style={{ height: 16, width: 140 }} />
          {[0, 1].map((i) => <div key={i} className="skelett" style={{ height: 190 }} />)}
          <span className="leise klein">Spielplan wird geladen …</span>
        </div>
      ) : fehler ? (
        <div className="fehler" role="alert">
          <strong>Spielplan konnte nicht geladen werden</strong>
          <span>{fehler}</span>
          <button type="button" className="app-btn app-btn--klein" onClick={() => window.location.reload()}>
            Seite neu laden
          </button>
        </div>
      ) : ansicht === 'live' ? (
        heuteSpiele.length > 0 ? (
          <div className="spiel-raster">
            <section className="tag-karte tag-karte--heute" data-tag={heute}>
              <header className="tag-karte__kopf">
                <span className="tag-karte__tag">Heute</span>
                <span className="tag-karte__datum">
                  {new Date(`${heute}T12:00:00`).toLocaleDateString('de-DE', {
                    day: '2-digit',
                    month: 'long',
                  })}
                </span>
                {spieltagHeute != null && (
                  <span className="tag-karte__spieltag">{spieltagHeute}. Spieltag</span>
                )}
              </header>
              {heuteSpiele.map((s) => (
                <Partie key={s.id} s={s} seite={seiteEigen(s)} markieren={!bezug} />
              ))}
            </section>
          </div>
        ) : (
          <section className="app-section">
            <div className="app-section__head">
              <h2 className="app-section__title">Nächster Anpfiff</h2>
              {naechstes?.spieltag != null && (
                <span className="app-section__note">{naechstes.spieltag}. Spieltag</span>
              )}
            </div>
            {naechstes ? (
              <Link to={zielVon(naechstes)} className="app-card app-card--link">
                <div className="duell">
                  <span className="duell__team">
                    {naechstes.heim.logo && <img src={naechstes.heim.logo} alt="" className="duell__wappen" loading="lazy" />}
                    <span className="duell__name" style={{ color: 'var(--ink)' }}>{naechstes.heim.name}</span>
                  </span>
                  <span className="duell__vs">VS</span>
                  <span className="duell__team">
                    {naechstes.gast.logo && <img src={naechstes.gast.logo} alt="" className="duell__wappen" loading="lazy" />}
                    <span className="duell__name" style={{ color: 'var(--ink)' }}>{naechstes.gast.name}</span>
                  </span>
                </div>
                <div className="zeile zeile--zwischen" style={{ marginTop: 14 }}>
                  <span className="leise klein">
                    {naechstes.datum ? formatTag(naechstes.datum) : 'Termin offen'}
                    {naechstes.zeit ? ` · ${naechstes.zeit} Uhr` : ''}
                  </span>
                  <span className="leise klein">Vergleich ansehen →</span>
                </div>
                <Countdown datum={naechstes.datum} zeit={naechstes.zeit} />
              </Link>
            ) : (
              <div className="leer">
                <strong>Kein Spiel angesetzt</strong>
                <span>Sobald der Spielplan steht, taucht die nächste Partie hier auf.</span>
              </div>
            )}
          </section>
        )
      ) : gezeigt.length === 0 ? (
        <div className="leer">
          <strong>{ansicht === 'kommend' ? 'Kein Spiel angesetzt' : 'Noch nichts gespielt'}</strong>
          <span>
            {bezug
              ? 'Für diesen Verein ist in diesem Zeitraum nichts eingetragen.'
              : ansicht === 'kommend'
                ? 'Der Spielplan ist für diesen Zeitraum leer.'
                : 'Sobald gespielt wird, stehen die Ergebnisse hier.'}
          </span>
          {bezug && (
            <button
              type="button"
              className="app-btn app-btn--klein"
              onClick={() => { setNurEigen(false); setVereinFilter(''); }}
            >
              Alle Vereine zeigen
            </button>
          )}
        </div>
      ) : (
        <>
          {ansicht === 'vergangen' && bilanz && bilanz.gesamt > 0 && (
            <div className="stat-row stat-row--3">
              <div className="stat">
                <p className="stat__value">{bilanz.siege}</p>
                <p className="stat__label">Siege</p>
              </div>
              <div className="stat">
                <p className="stat__value">{bilanz.niederlagen}</p>
                <p className="stat__label">Niederlagen</p>
              </div>
              <div className="stat">
                <p className="stat__value">{bilanz.unentschieden}</p>
                <p className="stat__label">Unentschieden</p>
              </div>
            </div>
          )}

          <div className="spiel-raster">
            {gezeigt.map((t) => {
              const kopfTag = tagKopf(t.datum);
              return (
                <section
                  key={t.datum}
                  className={`tag-karte${t.datum === heute ? ' tag-karte--heute' : ''}`}
                  data-tag={t.datum === '0000-00-00' ? undefined : t.datum}
                >
                  <header className="tag-karte__kopf">
                    <span className="tag-karte__tag">{kopfTag.tag}</span>
                    {kopfTag.datum && <span className="tag-karte__datum">{kopfTag.datum}</span>}
                    {t.spieltag != null && <span className="tag-karte__spieltag">{t.spieltag}. Spieltag</span>}
                  </header>
                  {t.liste.map((s) => (
                      <Partie key={s.id} s={s} seite={seiteEigen(s)} markieren={!bezug} />
                    ))}
                </section>
              );
            })}
          </div>

          {tage.length > gezeigt.length && (
            <button
              type="button"
              className="app-btn app-btn--ghost mehr-knopf"
              onClick={() => setSchritte((x) => x + 1)}
            >
              {ansicht === 'vergangen' ? 'Ältere Spieltage' : 'Weitere Spieltage'}
              <span className="leise klein"> · noch {tage.length - gezeigt.length}</span>
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** Wohin eine Partie führt: gespielt/laufend in den Bericht, sonst in den Vergleich. */
function zielVon(s: Spiel): string {
  return s.beendet || s.live
    ? `/spiel/${s.id}?heim=${encodeURIComponent(s.heim.name)}&gast=${encodeURIComponent(s.gast.name)}`
    : `/duell/${encodeURIComponent(s.heim.name)}/${encodeURIComponent(s.gast.name)}`;
}

/**
 * Eine Partie als Zeile: Uhrzeit, beide Mannschaften untereinander, Tore rechts.
 *
 * Die Namen stehen ausgeschrieben und untereinander statt als Kürzel
 * nebeneinander — „SBR 2:7 ECK" muss man übersetzen, „Starbulls Rosenheim"
 * nicht. Die Tore sitzen in einer Spalte, damit man sie runterlesen kann.
 */
function Partie({ s, seite, markieren }: { s: Spiel; seite: 'heim' | 'gast' | null; markieren: boolean }) {
  const hatErgebnis = s.heimTore != null && s.gastTore != null;
  const heimSiegt = hatErgebnis && s.heimTore! > s.gastTore!;
  const gastSiegt = hatErgebnis && s.gastTore! > s.heimTore!;

  /* Ergebnis aus Sicht des Bezugsvereins — „2:7" allein sagt nicht, für wen. */
  let zeichen: 'S' | 'N' | 'U' | null = null;
  if (seite && s.beendet && hatErgebnis) {
    const meins = seite === 'heim' ? s.heimTore! : s.gastTore!;
    const anderes = seite === 'heim' ? s.gastTore! : s.heimTore!;
    zeichen = meins > anderes ? 'S' : meins < anderes ? 'N' : 'U';
  }

  return (
    <Link to={zielVon(s)} className={`partie${seite && markieren ? ' partie--eigen' : ''}`}>
      <span className={`partie__zeit${s.live ? ' is-live' : ''}`}>
        {s.live ? 'live' : s.zeit ?? '–'}
      </span>

      <span className="partie__teams">
        <span className={`partie__team${heimSiegt ? ' partie__team--sieger' : gastSiegt ? ' partie__team--verlierer' : ''}`}>
          {s.heim.logo && <img src={s.heim.logo} alt="" className="partie__wappen" loading="lazy" />}
          <span className="partie__name">{s.heim.name}</span>
          {hatErgebnis && <span className="partie__tore">{s.heimTore}</span>}
        </span>
        <span className={`partie__team${gastSiegt ? ' partie__team--sieger' : heimSiegt ? ' partie__team--verlierer' : ''}`}>
          {s.gast.logo && <img src={s.gast.logo} alt="" className="partie__wappen" loading="lazy" />}
          <span className="partie__name">{s.gast.name}</span>
          {hatErgebnis && <span className="partie__tore">{s.gastTore}</span>}
        </span>
      </span>

      <span className="partie__marke">
        {zeichen ? (
          <span className={`app-badge app-badge--${zeichen === 'S' ? 'ok' : zeichen === 'N' ? 'danger' : 'warn'}`}>{zeichen}</span>
        ) : s.live ? (
          <span className="punkt" aria-hidden="true" />
        ) : (
          <ChevronRight size={15} aria-hidden="true" />
        )}
      </span>
    </Link>
  );
}

/** Kopf eines Spieltags: „Heute", „Morgen", sonst der Wochentag — plus Datum. */
function tagKopf(iso: string): { tag: string; datum: string } {
  if (!iso || iso === '0000-00-00') return { tag: 'Termin offen', datum: '' };
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return { tag: iso, datum: '' };
  const heute = new Date();
  const gestern = new Date(Date.now() - 86_400_000);
  const morgen = new Date(Date.now() + 86_400_000);
  const datum = d.toLocaleDateString('de-DE', { day: '2-digit', month: 'long' });
  if (d.toDateString() === heute.toDateString()) return { tag: 'Heute', datum };
  if (d.toDateString() === morgen.toDateString()) return { tag: 'Morgen', datum };
  if (d.toDateString() === gestern.toDateString()) return { tag: 'Gestern', datum };
  return { tag: d.toLocaleDateString('de-DE', { weekday: 'long' }), datum };
}

/** Datum mit Wochentag für die Live-Karte: „Fr., 11. Dezember". */
function formatTag(iso: string | null): string {
  if (!iso) return 'Termin offen';
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: 'long' });
}
