/**
 * Spiele: eine Box je Spieltag, darüber der Spieltag als Überschrift.
 *
 * Drei Ansichten als Umschalter:
 *   „Nächster Spieltag"  — nur der kommende Tag
 *   „Zukünftige"         — alle noch nicht gespielten, der nächste oben
 *   „Vergangene"         — alle gespielten, der neueste oben
 *
 * Alle Boxen sind aufgeklappt: kein Klicken, um ein Ergebnis zu sehen. Die
 * Sortierung dreht sich je Ansicht, damit das Aktuelle immer oben steht und man
 * für Älteres nach unten scrollt.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Radio, SlidersHorizontal } from 'lucide-react';
import { api, LIGA_LABEL, type Konto, type Spiel } from '../lib/api';

export default function SpielePage({ konto }: { konto: Konto }) {
  const [spiele, setSpiele] = useState<Spiel[]>([]);
  const [laedt, setLaedt] = useState(true);
  /**
   * Filter sind standardmäßig zugeklappt — sie brauchen viel Platz und werden
   * selten gebraucht. Ein kleiner Knopf neben den Tabs öffnet sie.
   */
  const [filterOffen, setFilterOffen] = useState(false);
  const [heimFilter, setHeimFilter] = useState('');
  const [gastFilter, setGastFilter] = useState('');
  /**
   * Ansicht: naechster | zukunft | vergangen.
   *
   * `naechster` ist der Einstieg — man will beim Öffnen sehen, wann es
   * weitergeht, nicht die halbe Saison.
   */
  const [ansicht, setAnsicht] = useState<'naechster' | 'zukunft' | 'vergangen'>('naechster');

  useEffect(() => {
    let ab = false;
    setLaedt(true);
    api
      .spiele(konto.liga)
      .then((r) => { if (!ab) setSpiele(r.spiele ?? []); })
      .catch(() => {})
      .finally(() => { if (!ab) setLaedt(false); });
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

  /** Spieltage in Reihenfolge, gefiltert. */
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
    const alle = [...karte.entries()]
      .map(([tag, liste]) => ({
        tag,
        liste: liste.sort((a, b) =>
          String(a.datum).localeCompare(String(b.datum)) || String(a.zeit).localeCompare(String(b.zeit)),
        ),
        datum: liste.find((s) => s.datum)?.datum ?? null,
        /*
         * Ein Spieltag läuft normalerweise an einem Tag. Manchmal weicht ein
         * einzelnes Spiel auf einen anderen Tag aus (z. B. Mittwoch statt
         * Sonntag). Diese Fälle werden nach Datum getrennt, damit man auf einen
         * Blick sieht, wann gespielt wird.
         */
        proTag: [...new Map(liste.map((s) => [s.datum ?? '', s.datum ?? ''])).entries()]
          .filter(([k]) => k)
          .map(([datum]) => ({
            datum,
            spiele: liste.filter((s) => s.datum === datum),
          }))
          .sort((a, b) => a.datum.localeCompare(b.datum)),
        // Aktuell = der Tag mit einem noch nicht beendeten Spiel
        aktuell: liste.some((s) => !s.beendet),
        gespielt: liste.every((s) => s.beendet),
      }))
      .sort((a, b) => a.tag - b.tag);

    return alle;
  }, [spiele, heimFilter, gastFilter]);

  /** Der nächste Spieltag: der erste mit einem offenen Spiel. */
  const naechsterTag = useMemo(
    () => tage.find((t) => !t.gespielt)?.tag ?? tage[tage.length - 1]?.tag ?? null,
    [tage],
  );

  /**
   * Spieltage für die gewählte Ansicht.
   *
   * Vergangene kommen umgekehrt (neuester oben), zukünftige in normaler
   * Reihenfolge (nächster oben). So steht das Relevante immer ganz oben und
   * man scrollt nur für das, was weiter weg ist.
   */
  const sichtbar = useMemo(() => {
    if (ansicht === 'naechster') {
      const t = tage.find((x) => x.tag === naechsterTag);
      return t ? [t] : [];
    }
    if (ansicht === 'zukunft') {
      return tage.filter((t) => !t.gespielt);
    }
    return tage.filter((t) => t.gespielt).slice().reverse();
  }, [tage, ansicht, naechsterTag]);


  if (laedt) {
    return (
      <>
        <SpieleKopf konto={konto} />
        <p className="app-container pb-12 text-sm text-muted">Spiele werden geladen …</p>
      </>
    );
  }

  return (
    <>
      <SpieleKopf konto={konto} />

      {/* Ansicht: drei Tabs statt Kategorien-Karten */}
      <section className="app-container pb-4">
        <div className="flex gap-1 rounded-xl border border-line bg-surface-2 p-1">
          {([
            ['naechster', 'Nächster Spieltag'],
            ['zukunft', 'Zukünftige'],
            ['vergangen', 'Vergangene'],
          ] as const).map(([wert, label]) => (
            <button
              key={wert}
              type="button"
              onClick={() => setAnsicht(wert)}
              className={`flex-1 rounded-lg px-2 py-2 text-[11.5px] font-semibold transition ${
                ansicht === wert
                  ? 'bg-accent text-on-accent shadow-sm'
                  : 'text-muted hover:bg-surface hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* Filter — hinter einem kleinen Knopf, standardmäßig zu */}
      <section className="app-container pb-4">
        <button
          type="button"
          onClick={() => setFilterOffen((x) => !x)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[11px] font-semibold text-muted transition hover:border-accent hover:text-accent"
        >
          <SlidersHorizontal size={12} />
          Filter
          {(heimFilter || gastFilter) && (
            <span className="rounded-full bg-accent px-1.5 text-[9px] font-bold text-on-accent">
              {(heimFilter ? 1 : 0) + (gastFilter ? 1 : 0)}
            </span>
          )}
        </button>

        {filterOffen && (
        <div className="mt-2 rounded-xl border border-line p-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="block">
            <span className="app-label">Heimmannschaft</span>
            <select
              value={heimFilter}
              onChange={(e) => setHeimFilter(e.target.value)}
              className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-[11.5px] outline-none focus:border-accent"
            >
              <option value="">Alle</option>
              {teams.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="app-label">Auswärtsmannschaft</span>
            <select
              value={gastFilter}
              onChange={(e) => setGastFilter(e.target.value)}
              className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-[11.5px] outline-none focus:border-accent"
            >
              <option value="">Alle</option>
              {teams.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
        </div>
        {(heimFilter || gastFilter) && (
          <button
            type="button"
            onClick={() => { setHeimFilter(''); setGastFilter(''); }}
            className="mt-2 text-[11.5px] font-semibold text-accent"
          >
            Filter zurücksetzen
          </button>
        )}
        </div>
        )}
      </section>

      {/* Spieltags-Boxen */}
      <section className="app-container space-y-5 pb-12">
        {sichtbar.length === 0 && (
          <p className="app-card text-sm text-muted">Keine Spiele für diese Auswahl.</p>
        )}

        {sichtbar.map(({ tag, liste, datum, proTag }) => {
          const istNaechster = tag === naechsterTag;

          return (
            <div key={tag}>
              {/*
                Beschriftung über der Box: Spieltag als Überschrift, darunter
                Wochentag und volles Datum. Der Wochentag ist wichtig, weil man
                sonst erst das Datum im Kopf umrechnen muss.
              */}
              <div className="mb-2 flex items-end justify-between gap-2 px-1">
                <div className="min-w-0">
                  <h2 className="flex flex-wrap items-center gap-2 text-[12px] font-bold uppercase tracking-[0.12em]">
                    {tag}. Spieltag
                    {istNaechster && (
                      <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[9.5px] font-semibold normal-case tracking-normal text-accent-ink">
                        als Nächstes
                      </span>
                    )}
                  </h2>
                  {proTag.length > 1 ? (
                    <p className="mt-0.5 text-[11px] text-muted">
                      {proTag.map((g) => formatKurz(g.datum)).join(' und ')} · {proTag.length} Termine
                    </p>
                  ) : (
                    datum && <p className="mt-0.5 text-[11px] text-muted">{formatLang(datum)}</p>
                  )}
                </div>
                <span className="shrink-0 pb-0.5 text-[11px] tabular-nums text-muted">
                  {liste.length} {liste.length === 1 ? 'Spiel' : 'Spiele'}
                </span>
              </div>

              {/*
                Liegt ein Spieltag auf mehreren Tagen, bekommt jeder Tag eine
                **eigene Karte** mit Abstand dazwischen. Vorher lagen beide Tage
                in einer Box und waren nur durch eine Zeile getrennt — das ging
                in der Liste unter.
              */}
              {proTag.length > 1 ? (
                <div className="space-y-3">
                  {proTag.map((g) => (
                    <div key={g.datum}>
                      <div className="app-card overflow-hidden p-0">
                        <div className="flex items-center justify-between gap-2 border-b border-line bg-surface-2 px-3 py-2">
                          <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.09em]">
                            <CalendarDays size={12} className="text-accent" />
                            {formatLang(g.datum)}
                          </span>
                          <span className="tabular-nums text-[10.5px] text-muted">
                            {g.spiele.length} {g.spiele.length === 1 ? 'Spiel' : 'Spiele'}
                          </span>
                        </div>
                        <ul className="divide-y divide-line">
                          {g.spiele.map((s) => <Zeile key={s.id} s={s} naechsterSpieltag={istNaechster} />)}
                        </ul>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="app-card overflow-hidden p-0">
                  {/* Immer offen: kein Klick nötig, um Ergebnisse zu sehen. */}
                  <ul className="divide-y divide-line">
                    {liste.map((s) => <Zeile key={s.id} s={s} naechsterSpieltag={istNaechster} />)}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </section>
    </>
  );
}

function SpieleKopf({ konto }: { konto: Konto }) {
  return (
    <header className="app-hero">
      <div className="app-container">
        <p className="app-badge">
          <span className="app-badge__dot" />
          {LIGA_LABEL[konto.liga]}
        </p>
        <h1 className="app-title">Spiele</h1>
        <p className="app-lede">
          Spieltag für Spieltag — filterbar nach Heim- und Auswärtsmannschaft.
        </p>
      </div>
    </header>
  );
}

/**
 * Eine Spielzeile.
 *
 * Wohin der Klick führt, hängt am Status:
 *   - beendet oder live → Spielbericht
 *   - nächstes Spiel (kommender Spieltag) → Duell-Vergleich wie auf der Startseite
 *   - alles Weitere in der Zukunft → gar kein Link, nur Vorschau
 *
 * Tim wollte nicht, dass sich Spiele weiter hinten öffnen lassen — der nächste
 * Spieltag ist der einzige, für den ein Vergleich gerade Sinn ergibt.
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
        <div className="mb-1 flex items-center justify-between text-[10px] text-muted">
          <span className="tabular-nums">{datum}{s.zeit ? ` · ${s.zeit}` : ''}</span>
          {s.live ? (
            <span className="inline-flex items-center gap-1 font-semibold text-danger">
              <Radio size={9} className="animate-pulse" /> Läuft
            </span>
          ) : s.beendet ? (
            <span>Beendet</span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          {/* Heim */}
          <span className="flex min-w-0 flex-1 items-center justify-end gap-1.5">
            <span className="text-right text-[12px] leading-tight">{s.heim.name}</span>
            {s.heim.logo ? (
              <img src={s.heim.logo} alt="" className="h-7 w-7 shrink-0 object-contain" loading="lazy" />
            ) : (
              <span className="h-7 w-7 shrink-0 rounded bg-surface-2" />
            )}
          </span>

          {/* Ergebnis */}
          <span
            className={`shrink-0 rounded-md px-1.5 py-1 text-[11.5px] font-bold tabular-nums ${
              s.live ? 'bg-danger-soft text-danger' : hatErgebnis ? 'bg-surface-2' : 'text-muted'
            }`}
          >
            {hatErgebnis ? `${s.heimTore}:${s.gastTore}` : s.zeit ?? '–:–'}
          </span>

          {/* Gast */}
          <span className="flex min-w-0 flex-1 items-center gap-1.5">
            {s.gast.logo ? (
              <img src={s.gast.logo} alt="" className="h-7 w-7 shrink-0 object-contain" loading="lazy" />
            ) : (
              <span className="h-7 w-7 shrink-0 rounded bg-surface-2" />
            )}
            <span className="text-[12px] leading-tight">{s.gast.name}</span>
          </span>
        </div>
    </>
  );

  return (
    <li>
      {ziel ? (
        <Link to={ziel} className="block px-3 py-2.5 transition hover:bg-surface-2">
          {inhalt}
        </Link>
      ) : (
        <div className="block px-3 py-2.5 opacity-60">{inhalt}</div>
      )}
    </li>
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
