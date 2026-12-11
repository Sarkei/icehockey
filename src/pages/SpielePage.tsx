/**
 * Spiele: der komplette Spielplan, nicht nur der nächste Spieltag.
 *
 * Drei Ansichten:
 *   „Kommend"    — alles, was noch nicht beendet ist, nächster Termin oben
 *   „Ergebnisse" — alles Gespielte, neuestes oben
 *   „Saison"     — die ganze Saison in Reihenfolge, beim Öffnen auf heute gesetzt
 *
 * Gruppiert wird nach Datum, nicht nach Spieltag: DEL und NHL liefern keinen
 * Spieltag, und ein verlegtes Spiel hängt sonst unter dem falschen Tag. Stehen
 * alle Partien eines Tages unter derselben Spieltagsnummer, wird sie im Kopf
 * genannt.
 *
 * Eine Zeile je Partie statt einer Karte: Zeit, beide Mannschaften, Stand,
 * Status. Dadurch passen an einem Spieltag sieben Partien auf einen
 * Handybildschirm statt auf drei.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, SlidersHorizontal } from 'lucide-react';
import { api, LIGA_LABEL, type Konto, type Spiel } from '../lib/api';

type Ansicht = 'kommend' | 'ergebnisse' | 'saison';

export default function SpielePage({ konto }: { konto: Konto }) {
  const [spiele, setSpiele] = useState<Spiel[]>([]);
  const [laedt, setLaedt] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);
  const [filterOffen, setFilterOffen] = useState(false);
  const [vereinFilter, setVereinFilter] = useState('');
  const [ansicht, setAnsicht] = useState<Ansicht>('kommend');
  const standRef = useRef(0);

  useEffect(() => {
    let ab = false;
    setLaedt(true);

    const holen = async (mitStand: boolean) => {
      const r = await api.spiele(konto.liga, false, undefined, mitStand ? standRef.current : undefined);
      if (ab) return;
      if (!r.unveraendert) {
        standRef.current = r.stand;
        setSpiele(r.spiele ?? []);
      }
      setFehler(null);
    };

    holen(false)
      .catch((e: unknown) => {
        if (!ab) setFehler(e instanceof Error ? e.message : 'Unbekannter Fehler');
      })
      .finally(() => {
        if (!ab) setLaedt(false);
      });

    /*
     * 20 Sekunden sind der Takt der Startseite. Solange der Server nichts
     * Neues hat, kostet die Abfrage nur zwei Zahlen (`seit`/`stand`) statt des
     * ganzen Saisonplans.
     */
    const takt = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      void holen(true).catch(() => {});
    }, 20_000);

    /*
     * Zurück aus dem Hintergrund: sofort nachsehen. In der installierten App
     * liegt sie oft stundenlang im Hintergrund — dann soll der erste Blick
     * stimmen und nicht bis zu 20 Sekunden alt sein.
     */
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

  const vereine = useMemo(() => {
    const s = new Set<string>();
    for (const x of spiele) { s.add(x.heim.name); s.add(x.gast.name); }
    return [...s].sort((a, b) => a.localeCompare(b, 'de'));
  }, [spiele]);

  const gefiltert = useMemo(
    () => (vereinFilter ? spiele.filter((s) => s.heim.name === vereinFilter || s.gast.name === vereinFilter) : spiele),
    [spiele, vereinFilter],
  );

  const heute = new Date().toLocaleDateString('sv-SE');

  const tage = useMemo(() => {
    const karte = new Map<string, Spiel[]>();
    for (const s of gefiltert) {
      const tag = s.datum ?? '0000-00-00';
      if (!karte.has(tag)) karte.set(tag, []);
      karte.get(tag)!.push(s);
    }
    return [...karte.entries()]
      .map(([datum, liste]) => {
        const tags = new Set(liste.map((s) => s.spieltag).filter((t): t is number => t != null));
        return {
          datum,
          liste: liste.sort((a, b) => String(a.zeit).localeCompare(String(b.zeit))),
          spieltag: tags.size === 1 ? [...tags][0] : null,
          gespielt: liste.every((s) => s.beendet),
          live: liste.some((s) => s.live),
        };
      })
      .sort((a, b) => a.datum.localeCompare(b.datum));
  }, [gefiltert]);

  const gezeigt = useMemo(() => {
    if (ansicht === 'kommend') return tage.filter((t) => !t.gespielt);
    if (ansicht === 'ergebnisse') return tage.filter((t) => t.gespielt).reverse();
    return tage;
  }, [tage, ansicht]);

  const live = useMemo(() => spiele.filter((s) => s.live), [spiele]);
  const gespielt = useMemo(() => spiele.filter((s) => s.beendet).length, [spiele]);

  /* In der Saisonansicht beim heutigen Tag landen, nicht im September. */
  useEffect(() => {
    if (ansicht !== 'saison') return;
    const ziel = document.querySelector<HTMLElement>(`[data-tag="${heute}"]`)
      ?? [...document.querySelectorAll<HTMLElement>('[data-tag]')].find((el) => (el.dataset.tag ?? '') > heute);
    ziel?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [ansicht, heute]);

  return (
    <div className="seite">
      <header className="seite__kopf">
        <span className="app-eyebrow">{LIGA_LABEL[konto.liga]}</span>
        <h1 className="app-title">Spiele</h1>
        <p className="app-lede">
          {laedt ? 'Spielplan wird geladen …' : `${spiele.length} Partien · ${gespielt} gespielt`}
          {vereinFilter ? ` · nur ${vereinFilter}` : ''}
        </p>
      </header>

      <div className="reiter" role="tablist" aria-label="Ansicht">
        {([
          ['kommend', 'Kommend'],
          ['ergebnisse', 'Ergebnisse'],
          ['saison', 'Saison'],
        ] as const).map(([wert, label]) => (
          <button
            key={wert}
            type="button"
            role="tab"
            aria-selected={ansicht === wert}
            onClick={() => setAnsicht(wert)}
            className={`reiter__knopf${ansicht === wert ? ' is-active' : ''}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="zeile zeile--zwischen">
        <button
          type="button"
          onClick={() => setFilterOffen((x) => !x)}
          className="app-btn app-btn--ghost app-btn--klein"
          aria-expanded={filterOffen}
        >
          <SlidersHorizontal size={13} />
          {vereinFilter || 'Alle Vereine'}
        </button>
        {ansicht === 'saison' && (
          <button
            type="button"
            className="app-btn app-btn--ghost app-btn--klein"
            onClick={() => document.querySelector<HTMLElement>(`[data-tag="${heute}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })}
          >
            Zu heute
          </button>
        )}
      </div>

      {filterOffen && (
        <div className="app-card">
          <label className="app-feld">
            <span className="app-label">Verein</span>
            <select className="app-select" value={vereinFilter} onChange={(e) => setVereinFilter(e.target.value)}>
              <option value="">Alle Vereine</option>
              {vereine.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
        </div>
      )}

      {live.length > 0 && ansicht !== 'ergebnisse' && (
        <section className="app-section" aria-label="Laufende Spiele">
          <div className="live-band">
            <p className="live-band__label"><span className="punkt" /> Läuft gerade</p>
            {live.map((s) => <Zeile key={s.id} s={s} heute={heute} />)}
          </div>
        </section>
      )}

      {laedt ? (
        <div className="stapel" aria-busy="true" aria-live="polite">
          <div className="skelett" style={{ height: 180 }} />
          <div className="skelett" style={{ height: 180 }} />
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
      ) : gezeigt.length === 0 ? (
        <div className="leer">
          <strong>Keine Spiele für diese Auswahl</strong>
          <span>{vereinFilter ? 'Filter zurücksetzen oder andere Ansicht wählen.' : 'Der Spielplan ist für diesen Zeitraum leer.'}</span>
        </div>
      ) : (
        <div className="spiel-liste">
          {gezeigt.map((t) => (
            <section key={t.datum} className="spiel-tag" data-tag={t.datum === '0000-00-00' ? undefined : t.datum}>
              <div className="spiel-tag__kopf">
                <span className="spiel-tag__datum">
                  {t.datum === '0000-00-00' ? 'Termin offen' : formatTag(t.datum)}
                </span>
                {t.spieltag != null && <span className="spiel-tag__tag">{t.spieltag}. Spieltag</span>}
                <span className="spiel-tag__zahl">{t.liste.length}</span>
              </div>
              {t.liste.map((s) => <Zeile key={s.id} s={s} heute={heute} />)}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Eine Partie als Zeile.
 *
 * Verlinkt wird nur, wohin es etwas zu sehen gibt: beendet oder laufend in den
 * Spielbericht, der nächste Termin in den Duell-Vergleich. Alles Weitere bleibt
 * Text — ein Link, der auf eine leere Vorschau führt, ist eine Sackgasse.
 */
function Zeile({ s, heute }: { s: Spiel; heute: string }) {
  const hatErgebnis = s.heimTore != null && s.gastTore != null;
  const naechste = !s.beendet && (s.datum ?? '') <= heute;

  const ziel = s.beendet || s.live
    ? `/spiel/${s.id}?heim=${encodeURIComponent(s.heim.name)}&gast=${encodeURIComponent(s.gast.name)}`
    : naechste
      ? `/duell/${encodeURIComponent(s.heim.name)}/${encodeURIComponent(s.gast.name)}`
      : null;

  const inhalt = (
    <>
      <span className="spiel-zeile__team spiel-zeile__team--heim">
        {s.heim.logo && <img src={s.heim.logo} alt="" className="spiel-zeile__wappen" loading="lazy" />}
        <span className="spiel-zeile__kurz">{s.heim.kurz || s.heim.name}</span>
        <span className="spiel-zeile__name">{s.heim.name}</span>
      </span>
      {/*
       * Die mittlere Spalte trägt beides: das Ergebnis, sobald es eins gibt,
       * sonst die Anstoßzeit. Vorher stand die Uhrzeit zweimal in der Zeile und
       * bei jedem kommenden Spiel ein Platzhalter-„–:–".
       */}
      <span className={`spiel-zeile__stand${s.live ? ' is-live' : ''}${hatErgebnis ? '' : ' is-offen'}`}>
        {hatErgebnis ? `${s.heimTore}:${s.gastTore}` : (s.zeit ?? '–')}
      </span>
      <span className="spiel-zeile__team">
        <span className="spiel-zeile__kurz">{s.gast.kurz || s.gast.name}</span>
        <span className="spiel-zeile__name">{s.gast.name}</span>
        {s.gast.logo && <img src={s.gast.logo} alt="" className="spiel-zeile__wappen" loading="lazy" />}
      </span>
      <span className={`spiel-zeile__status${s.live ? ' is-live' : ''}`}>
        {s.live ? 'Live' : s.beendet ? 'Ende' : <ArrowRight size={13} />}
      </span>
    </>
  );

  if (!ziel) return <div className="spiel-zeile spiel-zeile--stumm">{inhalt}</div>;
  return <Link to={ziel} className="spiel-zeile">{inhalt}</Link>;
}

/** Datum mit Wochentag: „Samstag, 13. Dezember". */
function formatTag(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  const heute = new Date();
  const gestern = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === heute.toDateString()) return 'Heute';
  if (d.toDateString() === gestern.toDateString()) return 'Gestern';
  return d.toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: 'long' });
}
