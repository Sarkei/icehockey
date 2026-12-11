/**
 * Spiele: der komplette Spielplan, nach Zustand getrennt.
 *
 * Drei Ansichten, wie man sie beim Zuschauen braucht:
 *   „Live"      — was gerade läuft, mit Stand; läuft nichts, steht dort der
 *                 nächste Anpfiff statt einer leeren Fläche
 *   „Kommend"   — noch nicht gespielt, nächster Termin oben
 *   „Vergangen" — gespielt, neuestes oben
 *
 * Gruppiert wird nach Datum, nicht nach Spieltag: DEL und NHL liefern keinen
 * Spieltag, und ein verlegtes Spiel hängt sonst unter dem falschen Tag. Stehen
 * alle Partien eines Tages unter derselben Spieltagsnummer, wird sie im Kopf
 * genannt.
 *
 * Eine Zeile je Partie statt einer Karte: Zeit, beide Mannschaften, Stand,
 * Status. Dadurch passen an einem Spieltag sieben Partien auf einen
 * Handybildschirm statt auf drei. Partien des eigenen Vereins sind hinterlegt,
 * damit man sie in einem fremden Spieltag sofort findet.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, SlidersHorizontal } from 'lucide-react';
import { api, LIGA_LABEL, type Konto, type Spiel } from '../lib/api';

type Ansicht = 'live' | 'kommend' | 'vergangen';

/** Takt der Aktualisierung. Der Server antwortet mit zwei Zahlen, solange sich nichts geändert hat. */
const TAKT_MS = 20_000;
/** So viele Spieltage werden je Schritt gezeigt — 364 Partien am Stück will niemand scrollen. */
const TAGE_PRO_SCHRITT = 12;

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

  const eigener = konto.verein_name.toLowerCase();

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

  /** Auf welcher Seite steht der eigene Verein? `null` = fremde Partie. */
  const seiteVon = (s: Spiel): 'heim' | 'gast' | null =>
    s.heim.name.toLowerCase().includes(eigener)
      ? 'heim'
      : s.gast.name.toLowerCase().includes(eigener)
        ? 'gast'
        : null;
  const istEigen = (s: Spiel) => seiteVon(s) !== null;

  const vereine = useMemo(() => {
    const s = new Set<string>();
    for (const x of spiele) { s.add(x.heim.name); s.add(x.gast.name); }
    return [...s].sort((a, b) => a.localeCompare(b, 'de'));
  }, [spiele]);

  const heute = new Date().toLocaleDateString('sv-SE');

  /* Filter: eigener Verein, ein gewählter Verein oder alles. */
  const passt = (s: Spiel) => {
    if (nurEigen) return istEigen(s);
    if (!vereinFilter) return true;
    return s.heim.name === vereinFilter || s.gast.name === vereinFilter;
  };

  const kommend = useMemo(
    () => spiele.filter((s) => !s.beendet && passt(s)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [spiele, nurEigen, vereinFilter],
  );
  const vergangen = useMemo(
    () => spiele.filter((s) => s.beendet && passt(s)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [spiele, nurEigen, vereinFilter],
  );
  const live = useMemo(
    () => liveSpiele.filter((s) => passt(s)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [liveSpiele, nurEigen, vereinFilter],
  );

  /* Ohne eigene Wahl startet die Seite dort, wo gerade etwas passiert. */
  const ansicht: Ansicht = gewaehlt ?? (live.length > 0 ? 'live' : 'kommend');

  useEffect(() => setSchritte(1), [ansicht, nurEigen, vereinFilter]);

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
          eigene: gruppe.filter(istEigen).length,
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

  /* Eigenes Ergebnis der Saison — nur wenn der Verein der Filter ist. */
  const eigeneBilanz = useMemo(() => {
    if (!nurEigen && !vereinFilter) return null;
    const fertig = vergangen.filter((s) => s.heimTore != null && s.gastTore != null);
    let siege = 0;
    let niederlagen = 0;
    for (const s of fertig) {
      const seite = seiteVon(s);
      if (!seite) continue;
      const eigen = seite === 'heim' ? s.heimTore! : s.gastTore!;
      const gegner = seite === 'heim' ? s.gastTore! : s.heimTore!;
      if (eigen > gegner) siege += 1;
      else if (eigen < gegner) niederlagen += 1;
    }
    return { siege, niederlagen, unentschieden: fertig.length - siege - niederlagen, gesamt: fertig.length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vergangen, nurEigen, vereinFilter]);

  const heuteSpiele = spiele.filter((s) => s.datum === heute);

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

  return (
    <div className="seite">
      <header className="seite__kopf">
        <span className="app-eyebrow">{LIGA_LABEL[konto.liga]}</span>
        <h1 className="app-title">Spiele</h1>
        <p className="app-lede">
          {laedt
            ? 'Spielplan wird geladen …'
            : ansicht === 'live'
              ? live.length > 0
                ? `${live.length} ${live.length === 1 ? 'Partie läuft' : 'Partien laufen'} gerade`
                : `${heuteSpiele.length} ${heuteSpiele.length === 1 ? 'Partie' : 'Partien'} heute`
              : ansicht === 'kommend'
                ? `${kommend.length} ${kommend.length === 1 ? 'Partie steht' : 'Partien stehen'} noch aus`
                : `${vergangen.length} gespielt${eigeneBilanz ? ` · ${eigeneBilanz.siege}S ${eigeneBilanz.niederlagen}N${eigeneBilanz.unentschieden ? ` ${eigeneBilanz.unentschieden}U` : ''}` : ''}`}
        </p>
      </header>

      <div className="reiter" role="tablist" aria-label="Ansicht">
        {knopf('live', 'Live', live.length)}
        {knopf('kommend', 'Kommend')}
        {knopf('vergangen', 'Vergangen')}
      </div>

      <div className="chip-reihe" role="group" aria-label="Vereinsfilter">
        <button
          type="button"
          className={`chip${!nurEigen && !vereinFilter ? ' is-active' : ''}`}
          onClick={() => { setNurEigen(false); setVereinFilter(''); }}
          aria-pressed={!nurEigen && !vereinFilter}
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
        {vereinFilter && !nurEigen && (
          <span className="chip is-active chip--statisch">{vereinFilter}</span>
        )}
        <button
          type="button"
          className="chip chip--mehr"
          onClick={() => setFilterOffen((x) => !x)}
          aria-expanded={filterOffen}
        >
          <SlidersHorizontal size={13} aria-hidden="true" /> Verein
        </button>
      </div>

      {filterOffen && (
        <div className="app-card">
          <label className="app-feld">
            <span className="app-label">Verein wählen</span>
            <select
              className="app-select"
              value={vereinFilter}
              onChange={(e) => {
                setNurEigen(false);
                setVereinFilter(e.target.value);
                setFilterOffen(false);
              }}
            >
              <option value="">Alle Vereine</option>
              {vereine.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
        </div>
      )}

      {laedt ? (
        <div className="stapel" aria-busy="true" aria-live="polite">
          <div className="skelett" style={{ height: 16, width: 140 }} />
          {[0, 1, 2].map((i) => <div key={i} className="skelett" style={{ height: 46 }} />)}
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
        live.length > 0 ? (
          <div className="spiel-liste">
            <section className="spiel-tag">
              <div className="spiel-tag__kopf">
                <span className="spiel-tag__datum"><span className="punkt" /> Läuft gerade</span>
                <span className="spiel-tag__zahl">{live.length}</span>
              </div>
              {live.map((s) => <Zeile key={s.id} s={s} eigen={seiteVon(s)} />)}
            </section>
          </div>
        ) : (
          <div className="leer">
            <strong>Gerade läuft kein Spiel</strong>
            {naechstes ? (
              <span>
                Nächster Anpfiff {naechstes.datum === heute ? 'heute' : formatTag(naechstes.datum).toLowerCase()}
                {naechstes.zeit ? ` um ${naechstes.zeit} Uhr` : ''}: {naechstes.heim.name} gegen {naechstes.gast.name}.
              </span>
            ) : (
              <span>Sobald der Spielplan steht, erscheint hier das nächste Spiel.</span>
            )}
            <div className="zeile" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="app-btn app-btn--klein" onClick={() => setGewaehlt('kommend')}>
                Kommende Spiele
              </button>
              {naechstes && (
                <Link
                  to={`/duell/${encodeURIComponent(naechstes.heim.name)}/${encodeURIComponent(naechstes.gast.name)}`}
                  className="app-btn app-btn--klein app-btn--ghost"
                >
                  Vergleich ansehen
                </Link>
              )}
            </div>
          </div>
        )
      ) : gezeigt.length === 0 ? (
        <div className="leer">
          <strong>{ansicht === 'kommend' ? 'Kein Spiel angesetzt' : 'Noch nichts gespielt'}</strong>
          <span>
            {nurEigen || vereinFilter
              ? 'Für diesen Verein ist in diesem Zeitraum nichts eingetragen. Filter zurücksetzen?'
              : ansicht === 'kommend'
                ? 'Der Spielplan ist für diesen Zeitraum leer.'
                : 'Sobald gespielt wird, stehen die Ergebnisse hier.'}
          </span>
          {(nurEigen || vereinFilter) && (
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
          <div className="spiel-liste">
            {gezeigt.map((t) => (
              <section
                key={t.datum}
                className={`spiel-tag${t.datum === heute ? ' spiel-tag--heute' : ''}`}
                data-tag={t.datum === '0000-00-00' ? undefined : t.datum}
              >
                <div className="spiel-tag__kopf">
                  <span className="spiel-tag__datum">
                    {t.datum === '0000-00-00' ? 'Termin offen' : formatTag(t.datum)}
                  </span>
                  {t.spieltag != null && <span className="spiel-tag__tag">{t.spieltag}. Spieltag</span>}
                  <span className="spiel-tag__zahl">{t.liste.length}</span>
                </div>
                {t.liste.map((s) => <Zeile key={s.id} s={s} eigen={seiteVon(s)} />)}
              </section>
            ))}
          </div>

          {tage.length > gezeigt.length && (
            <button
              type="button"
              className="app-btn app-btn--ghost mehr-knopf"
              onClick={() => setSchritte((x) => x + 1)}
            >
              {ansicht === 'vergangen' ? 'Ältere Spiele' : 'Weitere Spieltage'} laden
              <span className="leise klein"> · noch {tage.length - gezeigt.length}</span>
            </button>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Eine Partie als Zeile.
 *
 * Verlinkt wird immer, wohin es etwas zu sehen gibt: gespielt oder laufend in
 * den Spielbericht, anstehend in den Duell-Vergleich. Vorher blieben kommende
 * Partien stumm und man wusste nicht, ob die Zeile tippbar ist.
 */
function Zeile({ s, eigen }: { s: Spiel; eigen: 'heim' | 'gast' | null }) {
  const hatErgebnis = s.heimTore != null && s.gastTore != null;
  const ziel = s.beendet || s.live
    ? `/spiel/${s.id}?heim=${encodeURIComponent(s.heim.name)}&gast=${encodeURIComponent(s.gast.name)}`
    : `/duell/${encodeURIComponent(s.heim.name)}/${encodeURIComponent(s.gast.name)}`;

  /* Ergebnis aus Sicht des eigenen Vereins — „2:7" allein sagt nicht, für wen. */
  let zeichen: 'S' | 'N' | 'U' | null = null;
  if (eigen && s.beendet && hatErgebnis) {
    const meins = eigen === 'heim' ? s.heimTore! : s.gastTore!;
    const anderes = eigen === 'heim' ? s.gastTore! : s.heimTore!;
    zeichen = meins > anderes ? 'S' : meins < anderes ? 'N' : 'U';
  }

  return (
    <Link to={ziel} className={`spiel-zeile${eigen ? ' spiel-zeile--eigen' : ''}`}>
      <span className="spiel-zeile__team spiel-zeile__team--heim">
        {s.heim.logo && <img src={s.heim.logo} alt="" className="spiel-zeile__wappen" loading="lazy" />}
        <span className="spiel-zeile__kurz">{s.heim.kurz || s.heim.name}</span>
        <span className="spiel-zeile__name">{s.heim.name}</span>
      </span>

      {/* Die mittlere Spalte trägt das Ergebnis, sobald es eins gibt, sonst die
          Anstoßzeit — vorher stand die Uhrzeit zweimal in der Zeile. */}
      <span className={`spiel-zeile__stand${s.live ? ' is-live' : ''}${hatErgebnis ? '' : ' is-offen'}`}>
        {hatErgebnis ? `${s.heimTore}:${s.gastTore}` : (s.zeit ?? '–')}
      </span>

      <span className="spiel-zeile__team">
        <span className="spiel-zeile__kurz">{s.gast.kurz || s.gast.name}</span>
        <span className="spiel-zeile__name">{s.gast.name}</span>
        {s.gast.logo && <img src={s.gast.logo} alt="" className="spiel-zeile__wappen" loading="lazy" />}
      </span>

      <span className={`spiel-zeile__status${s.live ? ' is-live' : ''}`}>
        {s.live
          ? 'Live'
          : zeichen
            ? <span className={`app-badge app-badge--${zeichen === 'S' ? 'ok' : zeichen === 'N' ? 'danger' : 'warn'}`}>{zeichen}</span>
            : <ChevronRight size={14} aria-hidden="true" />}
      </span>
    </Link>
  );
}

/** Datum mit Wochentag: „Heute", „Gestern", sonst „Samstag, 13. Dezember". */
function formatTag(iso: string | null): string {
  if (!iso) return 'Termin offen';
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  const heute = new Date();
  const gestern = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === heute.toDateString()) return 'Heute';
  if (d.toDateString() === gestern.toDateString()) return 'Gestern';
  return d.toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: 'long' });
}
