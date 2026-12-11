/**
 * Spiele: eine Karte je Spieltag, darüber der Spieltag als Überschrift.
 *
 * Drei Ansichten als Umschalter:
 *   „Nächster Spieltag" — nur der kommende Tag
 *   „Zukünftige"        — alle noch nicht gespielten, der nächste oben
 *   „Vergangene"        — alle gespielten, der neueste oben
 *
 * Alle Karten sind aufgeklappt: kein Klicken, um ein Ergebnis zu sehen.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Radio, SlidersHorizontal } from 'lucide-react';
import { api, LIGA_LABEL, type Konto, type Spiel } from '../lib/api';

export default function SpielePage({ konto }: { konto: Konto }) {
  const [spiele, setSpiele] = useState<Spiel[]>([]);
  const [laedt, setLaedt] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);
  const [filterOffen, setFilterOffen] = useState(false);
  const [heimFilter, setHeimFilter] = useState('');
  const [gastFilter, setGastFilter] = useState('');
  const [ansicht, setAnsicht] = useState<'naechster' | 'zukunft' | 'vergangen'>('naechster');

  useEffect(() => {
    let ab = false;
    setLaedt(true);
    api
      .spiele(konto.liga)
      .then((r) => {
        if (ab) return;
        setSpiele(r.spiele ?? []);
        setFehler(null);
      })
      .catch((e: unknown) => {
        if (!ab) setFehler(e instanceof Error ? e.message : 'Unbekannter Fehler');
      })
      .finally(() => {
        if (!ab) setLaedt(false);
      });
    const t = window.setInterval(() => {
      void api.spiele(konto.liga).then((r) => { if (!ab) setSpiele(r.spiele ?? []); }).catch(() => {});
    }, 30_000);
    return () => { ab = true; window.clearInterval(t); };
  }, [konto.liga]);

  const teams = useMemo(() => {
    const s = new Set<string>();
    for (const x of spiele) { s.add(x.heim.name); s.add(x.gast.name); }
    return [...s].sort((a, b) => a.localeCompare(b, 'de'));
  }, [spiele]);

  const tage = useMemo(() => {
    const gefiltert = spiele.filter((s) => {
      if (heimFilter && s.heim.name !== heimFilter) return false;
      if (gastFilter && s.gast.name !== gastFilter) return false;
      return true;
    });
    const karte = new Map<number, Spiel[]>();
    for (const s of gefiltert) {
      if (s.spieltag == null) continue;
      if (!karte.has(s.spieltag)) karte.set(s.spieltag, []);
      karte.get(s.spieltag)!.push(s);
    }
    return [...karte.entries()]
      .map(([tag, liste]) => ({
        tag,
        liste: liste.sort((a, b) =>
          String(a.datum).localeCompare(String(b.datum)) || String(a.zeit).localeCompare(String(b.zeit)),
        ),
        datum: liste.find((s) => s.datum)?.datum ?? null,
        proTag: [...new Map(liste.map((s) => [s.datum ?? '', s.datum ?? ''])).entries()]
          .filter(([k]) => k)
          .map(([datum]) => ({
            datum,
            spiele: liste.filter((s) => s.datum === datum),
          }))
          .sort((a, b) => a.datum.localeCompare(b.datum)),
        gespielt: liste.every((s) => s.beendet),
      }))
      .sort((a, b) => a.tag - b.tag);
  }, [spiele, heimFilter, gastFilter]);

  const naechsterTag = useMemo(
    () => tage.find((t) => !t.gespielt)?.tag ?? tage[tage.length - 1]?.tag ?? null,
    [tage],
  );

  const sichtbar = useMemo(() => {
    if (ansicht === 'naechster') {
      const t = tage.find((x) => x.tag === naechsterTag);
      return t ? [t] : [];
    }
    if (ansicht === 'zukunft') return tage.filter((t) => !t.gespielt);
    return tage.filter((t) => t.gespielt).slice().reverse();
  }, [tage, ansicht, naechsterTag]);

  const filterAnzahl = (heimFilter ? 1 : 0) + (gastFilter ? 1 : 0);

  return (
    <div className="seite">
      <header className="seite__kopf">
        <span className="app-eyebrow">{LIGA_LABEL[konto.liga]}</span>
        <h1 className="app-title">Spiele</h1>
        <p className="app-lede">Spieltag für Spieltag — filterbar nach Heim- und Auswärtsmannschaft.</p>
      </header>

      <div className="reiter" role="tablist" aria-label="Ansicht">
        {([
          ['naechster', 'Nächster Spieltag'],
          ['zukunft', 'Zukünftige'],
          ['vergangen', 'Vergangene'],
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

      <div>
        <button
          type="button"
          onClick={() => setFilterOffen((x) => !x)}
          className="app-btn app-btn--ghost app-btn--klein"
          aria-expanded={filterOffen}
        >
          <SlidersHorizontal size={13} />
          Filter
          {filterAnzahl > 0 && <span className="app-badge app-badge--verein">{filterAnzahl}</span>}
        </button>

        {filterOffen && (
          <div className="app-card" style={{ marginTop: 10 }}>
            <div className="app-grid app-grid--2">
              <label className="app-feld">
                <span className="app-label">Heimmannschaft</span>
                <select className="app-select" value={heimFilter} onChange={(e) => setHeimFilter(e.target.value)}>
                  <option value="">Alle</option>
                  {teams.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              <label className="app-feld">
                <span className="app-label">Auswärtsmannschaft</span>
                <select className="app-select" value={gastFilter} onChange={(e) => setGastFilter(e.target.value)}>
                  <option value="">Alle</option>
                  {teams.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
            </div>
            {filterAnzahl > 0 && (
              <button
                type="button"
                onClick={() => { setHeimFilter(''); setGastFilter(''); }}
                className="app-btn app-btn--klein"
                style={{ marginTop: 12 }}
              >
                Filter zurücksetzen
              </button>
            )}
          </div>
        )}
      </div>

      {laedt ? (
        <div className="stapel" aria-busy="true" aria-live="polite">
          <div className="skelett" style={{ height: 220 }} />
          <div className="skelett" style={{ height: 220 }} />
          <span className="leise klein">Spiele werden geladen …</span>
        </div>
      ) : fehler ? (
        <div className="fehler" role="alert">
          <strong>Spielplan konnte nicht geladen werden</strong>
          <span>{fehler}</span>
          <button
            type="button"
            className="app-btn app-btn--klein"
            onClick={() => { setFehler(null); setLaedt(true); window.location.reload(); }}
          >
            Seite neu laden
          </button>
        </div>
      ) : sichtbar.length === 0 ? (
        <div className="leer">
          <strong>Keine Spiele für diese Auswahl</strong>
          <span>Andere Ansicht wählen oder Filter zurücksetzen.</span>
        </div>
      ) : (
        sichtbar.map(({ tag, liste, datum, proTag }) => {
          const istNaechster = tag === naechsterTag;
          return (
            <section key={tag} className="app-section">
              <div className="spieltag-kopf">
                <div style={{ minWidth: 0 }}>
                  <h2>
                    {tag}. Spieltag
                    {istNaechster && <span className="app-badge app-badge--verein">als Nächstes</span>}
                  </h2>
                  {proTag.length > 1 ? (
                    <p>{proTag.map((g) => formatKurz(g.datum)).join(' und ')} · {proTag.length} Termine</p>
                  ) : (
                    datum && <p>{formatLang(datum)}</p>
                  )}
                </div>
                <span className="leise klein mono-zahl">
                  {liste.length} {liste.length === 1 ? 'Spiel' : 'Spiele'}
                </span>
              </div>

              {proTag.length > 1 ? (
                <div className="stapel">
                  {proTag.map((g) => (
                    <div key={g.datum} className="app-list">
                      <div
                        className="zeile zeile--zwischen"
                        style={{ padding: '8px 14px', borderBottom: '1px solid var(--line)', background: 'var(--surface-2)' }}
                      >
                        <span className="zeile" style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.09em' }}>
                          <CalendarDays size={12} style={{ color: 'var(--accent)' }} />
                          {formatLang(g.datum)}
                        </span>
                        <span className="leise mono-zahl" style={{ fontSize: 10.5 }}>
                          {g.spiele.length} {g.spiele.length === 1 ? 'Spiel' : 'Spiele'}
                        </span>
                      </div>
                      {g.spiele.map((s) => <Zeile key={s.id} s={s} naechsterSpieltag={istNaechster} />)}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="app-list">
                  {liste.map((s) => <Zeile key={s.id} s={s} naechsterSpieltag={istNaechster} />)}
                </div>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}

/**
 * Eine Spielzeile.
 * Beendet oder live → Spielbericht. Kommender Spieltag → Duell-Vergleich.
 * Alles Weitere in der Zukunft → keine Verlinkung, nur Vorschau.
 */
function Zeile({ s, naechsterSpieltag }: { s: Spiel; naechsterSpieltag: boolean }) {
  const hatErgebnis = s.heimTore != null && s.gastTore != null;
  const datum = s.datum ? `${s.datum.slice(8, 10)}.${s.datum.slice(5, 7)}.` : '—';
  const offen = !s.beendet && !s.live;

  const ziel = offen
    ? naechsterSpieltag
      ? `/duell/${encodeURIComponent(s.heim.name)}/${encodeURIComponent(s.gast.name)}`
      : null
    : `/spiel/${s.id}?heim=${encodeURIComponent(s.heim.name)}&gast=${encodeURIComponent(s.gast.name)}`;

  const inhalt = (
    <>
      <span className="spiel__fuss">
        <span>{datum}{s.zeit ? ` · ${s.zeit}` : ''}</span>
        {s.live ? (
          <span className="app-badge app-badge--live"><span className="punkt" /> Läuft</span>
        ) : s.beendet ? (
          <span>Beendet</span>
        ) : (
          <span>Anpfiff {s.zeit ?? 'offen'}</span>
        )}
      </span>

      <span className="spiel__seite spiel__seite--rechts">
        <span className="spiel__name">{s.heim.name}</span>
        {s.heim.logo ? (
          <img src={s.heim.logo} alt="" className="spiel__wappen" loading="lazy" />
        ) : (
          <span className="spiel__wappen" style={{ background: 'var(--surface-2)', borderRadius: 6 }} />
        )}
      </span>

      <span
        className={`spiel__stand${s.live ? ' spiel__stand--live' : hatErgebnis ? '' : ' spiel__stand--offen'}`}
      >
        {hatErgebnis ? `${s.heimTore}:${s.gastTore}` : s.zeit ?? '–:–'}
      </span>

      <span className="spiel__seite">
        {s.gast.logo ? (
          <img src={s.gast.logo} alt="" className="spiel__wappen" loading="lazy" />
        ) : (
          <span className="spiel__wappen" style={{ background: 'var(--surface-2)', borderRadius: 6 }} />
        )}
        <span className="spiel__name">{s.gast.name}</span>
      </span>
    </>
  );

  if (!ziel) {
    return <div className="spiel spiel--stumm">{inhalt}</div>;
  }

  return (
    <Link to={ziel} className="spiel" style={{ borderTop: '1px solid var(--line)' }}>
      {inhalt}
    </Link>
  );
}

/** Datum mit Wochentag: „Samstag, 22. November". */
function formatLang(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: 'long' });
}

function formatKurz(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: 'short' });
}
